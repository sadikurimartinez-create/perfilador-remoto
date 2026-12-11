"use client";
import {knownSweepImage,controlledSweepCaptureIdentity} from "@/utils/controlledSweepImages";
import {fetchStreetViewPanorama} from "@/services/geoint/streetViewProviderService";
import {perfiladorAnalysisArea} from "@/utils/perfiladorAnalysisArea";
import {inPerfiladorSweepArea} from "@/utils/perfiladorSweepCoverage";

import { createPortal } from "react-dom";
import { useOperationalModalFocus } from "@/components/useOperationalModalFocus";
import React, { useState, useCallback } from "react";
import { buildStreetViewUrl } from "@/lib/googleStreetView";
import {
  GeoIntSweepCategory,
  GeoIntSweepFindingPayload,
  GEOINT_SWEEP_CATEGORIES,
  GeointGovernanceStatus,
} from "@/types/geointSweep";
import { calculateHaversineDistanceMeters } from "@/utils/geoResolver";
import { buildGeointTraceabilityId } from "@/types/geointGovernance";
import {
  buildSweepGeographyContext,
  getCanonicalGeographyCoordinates,
  type CanonicalProjectGeography,
} from "@/utils/canonicalProjectGeography";
import { buildEvidenceLineage } from "@/utils/evidenceLineage";
import {
  adaptStreetViewToGoogleEvidence,
  deriveExplainableStreetViewCandidateFinding,
  type StreetViewObservableFactor,
} from "@/utils/googleIntelligenceContract";

interface GeointControlledSweepEngineProps {
  isOpen: boolean;
  lat: number;
  lng: number;
  projectId?: string;
  analystName?: string;
  canonicalGeography?: CanonicalProjectGeography | null;
  interestRadiusMeters?: number;
  existingImages?:any[];
  onClose: () => void;
  onFindingsGenerated?: (findings: GeoIntSweepFindingPayload[]) => void | Promise<void>;
}

export type SweepType = "MULTICAPA" | "RADIAL" | "CORREDOR";

export function buildControlledSweepEventIdentity(params: {
  projectId: string;
  lat: number;
  lng: number;
  radiusMeters: number;
  sweepType: SweepType;
  selectedCategories: GeoIntSweepCategory[];
  geographyId?: string | null;
}) {
  const categoryKey = [...params.selectedCategories].sort().join("-");
  const latKey = params.lat.toFixed(5);
  const lngKey = params.lng.toFixed(5);
  const stableKey = [
    params.projectId,
    params.geographyId || "NO_CANONICAL_GEOGRAPHY",
    latKey,
    lngKey,
    params.radiusMeters,
    params.sweepType,
    categoryKey,
  ].join("|");

  return {
    traceabilityId: buildGeointTraceabilityId("trace-sweep-start", [stableKey]),
    entityId: `sweep-${stableKey}`,
  };
}

/**
 * Muestreo visual — Barrido GEOINT · capturas verificadas
 * Motor orquestador único y gobernado para la ejecución de barridos GEOINT / Street View.
 * Regla Inmutable: Ningún barrido se ejecuta de forma automática.
 */
export function GeointControlledSweepEngine({
  isOpen,
  lat,
  lng,
  projectId = "",
  analystName = "UNAVAILABLE",
  canonicalGeography = null,
  interestRadiusMeters,
  existingImages=[],
  onClose,
  onFindingsGenerated,
}: GeointControlledSweepEngineProps) {
  const [sweepType, setSweepType] = useState<SweepType>("MULTICAPA");
  const radiusMeters = perfiladorAnalysisArea({canonicalGeography})?.radiusMeters ?? 1000;
  const [selectedCategories, setSelectedCategories] = useState<GeoIntSweepCategory[]>([
    "ACECHO_ESCONDITE",
    "GRAFFITI_PANDILLA",
    "DENUE_POI",
    "OSINT_GENERAL",
  ]);
  const [isSweeping, setIsSweeping] = useState<boolean>(false);
  const [sweepProgressMsg, setSweepMsg] = useState<string>("");
  const sweepExecutionLockedRef = React.useRef(false);
  const cancellation=React.useRef<AbortController|null>(null);
  React.useEffect(()=>()=>cancellation.current?.abort(),[projectId]);
  const modalRef = React.useRef<HTMLDivElement>(null);
  useOperationalModalFocus(isOpen, modalRef, isSweeping ? undefined : onClose);

  const handleToggleCategory = (cat: GeoIntSweepCategory) => {
    setSelectedCategories((prev) =>
      prev.includes(cat) ? prev.filter((c) => c !== cat) : [...prev, cat]
    );
  };

  /**
   * Acción Explícita del Analista: Disparador único para ejecutar el barrido gobernado.
   */
  const handleExecuteControlledSweep = useCallback(async () => {
    if (sweepExecutionLockedRef.current) return;
    if (selectedCategories.length === 0) {
      alert("⚠️ Seleccione al menos una categoría gobernada para ejecutar el barrido GEOINT.");
      return;
    }
    if (!projectId || !canonicalGeography || canonicalGeography.validationStatus !== "VALID") {
      alert("⚠️ Defina y confirme una geografía canónica válida antes de ejecutar el barrido GEOINT.");
      return;
    }

    sweepExecutionLockedRef.current = true;
    cancellation.current=new AbortController();
    setIsSweeping(true);
    setSweepMsg("Inicializando motor GEOINT Controlled Sweep...");
    const generatedFindings: GeoIntSweepFindingPayload[] = [];
    const sweepGeographyContext = buildSweepGeographyContext(canonicalGeography, radiusMeters);
    const canonicalPoints = getCanonicalGeographyCoordinates(canonicalGeography);
    const samplePoints =
      canonicalGeography.type === "INDIVIDUAL"
        ? [{ ...canonicalPoints[0], nodeOrder: undefined as number | undefined }]
        : Array.from({length:Math.min(4,canonicalPoints.length)},(_,i)=>{const index=Math.round(i*(canonicalPoints.length-1)/Math.max(1,Math.min(4,canonicalPoints.length)-1));return {...canonicalPoints[index],nodeOrder:index+1};});

    try {
      let globalCount = 0,existingCount=0;
      const radiusDegreeApprox = (radiusMeters / 1000) * 0.009;

      for (const cat of selectedCategories) {
        const catMeta = GEOINT_SWEEP_CATEGORIES[cat];
        setSweepMsg(`Ejecutando barrido ${sweepType} — Categoría: ${catMeta.label}...`);

        const imagesPerCategory = canonicalGeography.type === "INDIVIDUAL"
          ? sweepType === "RADIAL" ? 4 : sweepType === "CORREDOR" ? 2 : 3
          : Math.min(samplePoints.length, 4);

        for (let i = 0; i < imagesPerCategory; i++) {
          if (globalCount >= 16) break;

          let offsetLat = 0;
          let offsetLng = 0;
          let sweepHeading = 0;

          const canonicalSample = samplePoints[i % samplePoints.length];
          if (canonicalGeography.type !== "INDIVIDUAL") {
            offsetLat = 0;
            offsetLng = 0;
            sweepHeading = canonicalGeography.type === "CORRIDOR" ? (i % 2 === 0 ? 45 : 225) : (i * 90) % 360;
          } else if (sweepType === "CORREDOR") {
            const distanceRatio = (i + 1) / imagesPerCategory;
            offsetLat = radiusDegreeApprox * distanceRatio * (i % 2 === 0 ? 1 : -1);
            offsetLng = radiusDegreeApprox * 0.2 * (i % 2 === 0 ? 1 : -1);
            sweepHeading = i % 2 === 0 ? 0 : 180;
          } else {
            const angle = (i * 2 * Math.PI) / imagesPerCategory + (cat.charCodeAt(0) % 5);
            const r = radiusDegreeApprox * (0.3 + 0.3 * i);
            offsetLat = r * Math.sin(angle);
            offsetLng = r * Math.cos(angle);
            sweepHeading = (i * 120 + 45) % 360;
          }

          let sweepLat = canonicalGeography.type === "INDIVIDUAL" ? lat + offsetLat : canonicalSample.lat;
          let sweepLng = canonicalGeography.type === "INDIVIDUAL" ? lng + offsetLng : canonicalSample.lng;
          const sweepPitch = 5.0;
          const sweepFov = 90.0;

          // Validación de Integridad Geoespacial ADR-019.15: Haversine distance <= radiusMeters (Max 50m para evidencia directa)
          const distMeters = calculateHaversineDistanceMeters(lat, lng, sweepLat, sweepLng);

          if (canonicalGeography.type === "INDIVIDUAL" && distMeters > Math.max(radiusMeters, 50)) {
            console.warn(`[GeointControlledSweepEngine] Punto de muestreo desalineado a ${distMeters.toFixed(1)}m. Omitiendo.`);
            continue;
          }

          if(cancellation.current?.signal.aborted)throw Error('Barrido cancelado.');
          setSweepMsg(`Consultando panorámica real ${globalCount+1} (máximo 16). Categoría de búsqueda: ${catMeta.label}.`);
          const panorama=await fetchStreetViewPanorama(sweepLat,sweepLng,{size:'800x600',heading:sweepHeading,pitch:sweepPitch,fov:sweepFov,signal:cancellation.current?.signal});
          if(cancellation.current?.signal.aborted)throw Error('Barrido cancelado.');
          if(!panorama.isAvailable||!panorama.panoramaId||panorama.panoramaLat==null||panorama.panoramaLng==null||!panorama.dataUrl?.startsWith('data:image/'))continue;
          sweepLat=panorama.panoramaLat;sweepLng=panorama.panoramaLng;
          if(!inPerfiladorSweepArea(canonicalGeography,{lat:sweepLat,lng:sweepLng}))continue;
          if(knownSweepImage({panoramaId:panorama.panoramaId,captureDate:panorama.captureDate},sweepHeading,existingImages)){existingCount++;continue;}
          const staticUrl=panorama.url!,dataUrl=staticUrl;
          const panoramaKey = `${panorama.panoramaId}:${panorama.captureDate}:h${sweepHeading}`;
          if (generatedFindings.some((f) => (f.metadata as any)?.panoramaKey === panoramaKey)) {
            console.info(`[GeointControlledSweepEngine] Punto ${panoramaKey} duplicado. Omitiendo.`);
            continue;
          }

          const {findingId,sourceEvidenceId,traceabilityId}=await controlledSweepCaptureIdentity(projectId,panoramaKey);
          const lineage = buildEvidenceLineage({
            sourceId: "GOOGLE_STREET_VIEW",
            sourceReference: staticUrl,
            evidenceId: sourceEvidenceId,
            findingId,
            geographyId: canonicalGeography.geographyId,
            geographyType: canonicalGeography.type,
          });
          const observableFactors: StreetViewObservableFactor[] = [
            "street view panorama available",
            "canonical geography bounded",
            "captured heading pitch fov",
          ];
          if (canonicalGeography.type === "CORRIDOR" || sweepType === "CORREDOR") {
            observableFactors.push("access corridor proximity");
          }

          const googleIntelligenceEvidence = adaptStreetViewToGoogleEvidence({
            evidenceId: sourceEvidenceId,
            sourceEvidenceId,
            traceabilityId,
            expedienteId: projectId,
            geographyId: canonicalGeography.geographyId,
            coordinates: { lat: sweepLat, lng: sweepLng },
            heading: sweepHeading,
            pitch: sweepPitch,
            fov: sweepFov,
            imageReference: dataUrl,
            lineage,
            acquiredAt: new Date().toISOString(),
            streetViewMetadata: {
              captureDate:panorama.captureDate,
              panoId:panorama.panoramaId,
              heading: sweepHeading,
              pitch: sweepPitch,
              fov: sweepFov,
              panoramaLat: sweepLat,
              panoramaLng: sweepLng,
              imageReference: dataUrl,
            },
          });
          const googleCandidateFinding = deriveExplainableStreetViewCandidateFinding({
            evidence: googleIntelligenceEvidence,
            findingId,
            observableFactors,
            generatedBy: "GEOINT_CONTROLLED_SWEEP",
            spatialDistanceMeters: distMeters,
          });

          // Estructura de Datos Obligatoria Muestreo visual / ADR-019.15
          const payload: GeoIntSweepFindingPayload = {
            source: "GEOINT_CONTROLLED_SWEEP",
            category: "OSINT_GENERAL",
            status: GeointGovernanceStatus.PENDING_REVIEW,
            traceabilityId,
            sourceEvidenceId,
            geographyId: canonicalGeography.geographyId,
            geographyType: canonicalGeography.type,
            createdBy: analystName,
            originalFindingId: findingId,
            geometry: {
              lat: sweepLat,
              lng: sweepLng,
              heading: sweepHeading,
              pitch: sweepPitch,
              fov: sweepFov,
            },
            file_url: dataUrl,
            comentario: "Panorámica real de referencia, pendiente de revisión visual. Fecha de la imagen: "+panorama.captureDate+".",
            timestamp: new Date().toISOString(),
            googleIntelligenceEvidence,
            googleCandidateFinding,
            candidateType: googleCandidateFinding.candidateType,
            observableFactors: googleCandidateFinding.observableFactors,
            explanation: googleCandidateFinding.explanation,
            confidence: googleCandidateFinding.confidence,
            confidenceBasis: googleCandidateFinding.confidenceBasis,
            limitations: googleCandidateFinding.limitations,
            metadata: {
              sweepType,
              captureDate:panorama.captureDate,panoramaId:panorama.panoramaId,
              radiusMeters,
              panoramaLat: sweepLat,
              panoramaLng: sweepLng,
              panoramaKey,
              distanceMeters: distMeters,
              nodeOrder: canonicalSample.nodeOrder,
              sweepGeographyContext,
              googleIntelligenceEvidence,
              googleCandidateFinding,
            },
          };

          generatedFindings.push(payload);
          globalCount++;
        }
      }

      if (generatedFindings.length > 0) {
        if (onFindingsGenerated) {
          setSweepMsg(`Guardando ${generatedFindings.length} capturas verificadas. No cierres esta ventana…`);
          await onFindingsGenerated(generatedFindings);
        }
        onClose();
      } else {
        alert(existingCount?'Las panorámicas consultadas ya están guardadas en el expediente. Se conserva su contexto; no se crearon capturas duplicadas.':'No se obtuvieron nuevas panorámicas verificables dentro del área. Revisa la disponibilidad de Street View y vuelve a intentarlo.');
      }
    } catch (err: any) {
      alert("Error durante la ejecución del motor GEOINT Sweep: " + err.message);
    } finally {
      sweepExecutionLockedRef.current = false;
      setIsSweeping(false);
      setSweepMsg("");
    }
  }, [projectId, lat, lng, selectedCategories, sweepType, radiusMeters, analystName, canonicalGeography, existingImages, onFindingsGenerated, onClose]);

  if (!isOpen) return null;

  return createPortal(
    <div data-operational-modal="true" className="fixed inset-0 z-[9999] bg-slate-950/85 backdrop-blur-md flex items-center justify-center p-4 font-sans animate-in fade-in duration-200">
      <div ref={modalRef} role="dialog" aria-modal="true" aria-label="Barrido GEOINT" tabIndex={-1} className="max-h-[90vh] overflow-y-auto bg-slate-900 border border-slate-800 rounded-2xl max-w-xl w-full p-6 shadow-2xl relative text-slate-100 space-y-5">
        
        {/* Encabezado del Motor */}
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <div className="flex items-center gap-3">
            <span className="p-2 bg-cyan-950 border border-cyan-800 text-cyan-400 rounded-xl text-xl">
              🛰️
            </span>
            <div>
              <h3 className="text-sm font-black uppercase tracking-wider text-slate-100 flex items-center gap-2">
                Barrido GEOINT · capturas verificadas
                <span className="px-2 py-0.5 text-[9px] bg-cyan-950 text-cyan-400 border border-cyan-800/80 rounded-full font-mono">
                  Muestreo visual
                </span>
              </h3>
              <p className="text-[10px] text-slate-400 font-mono">
                Consulta panorámicas reales. Hasta 16 vistas, sin cobertura exhaustiva. Las categorías orientan la búsqueda; no acreditan delitos ni implican consultas DENUE u OSINT.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={()=>isSweeping?cancellation.current?.abort():onClose()}
            className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition text-base cursor-pointer"
          >
            {isSweeping?"Cancelar":"Cerrar ×"}
          </button>
        </div>

        {/* Formulario de Configuración de Barrido */}
        <div className="space-y-4 text-xs">
          
          {/* Modalidad de Barrido */}
          <div className="space-y-1.5">
            <label className="font-bold text-slate-300 block">Modalidad de Barrido Táctico:</label>
            <div className="grid grid-cols-3 gap-2">
              {(["MULTICAPA", "RADIAL", "CORREDOR"] as SweepType[]).map((type) => (
                <button
                  key={type}
                  type="button"
                  onClick={() => setSweepType(type)}
                  className={`py-2 px-3 rounded-xl border text-[11px] font-bold tracking-wider transition ${
                    sweepType === type
                      ? "bg-cyan-950 border-cyan-500 text-cyan-300 shadow-md shadow-cyan-950/50"
                      : "bg-slate-950 border-slate-800 text-slate-400 hover:border-slate-700"
                  }`}
                >
                  {type}
                </button>
              ))}
            </div>
          </div>

          {/* Radio de Exploración */}
          <div className="space-y-1.5">
            <div className="flex justify-between text-slate-300 font-bold">
              <span>Radio Periférico Gobernado:</span>
              <span className="text-cyan-400 font-mono">{radiusMeters} metros</span>
            </div>
            <p className="text-xs text-slate-400">Definido en la geografía del expediente.</p>
          </div>

          {/* Selección de Categorías Gobernadas (ADR-018) */}
          <div className="space-y-1.5">
            <label className="font-bold text-slate-300 block">Categorías Gobernadas de Inteligencia (ADR-018):</label>
            <div className="grid grid-cols-2 gap-2 bg-slate-950/80 p-3 rounded-xl border border-slate-800">
              {(Object.keys(GEOINT_SWEEP_CATEGORIES) as GeoIntSweepCategory[]).map((cat) => {
                const meta = GEOINT_SWEEP_CATEGORIES[cat];
                const isSelected = selectedCategories.includes(cat);
                return (
                  <label
                    key={cat}
                    className={`flex items-start gap-2 p-2 rounded-lg border text-[11px] cursor-pointer select-none transition ${
                      isSelected
                        ? "bg-slate-900 border-cyan-500/80 text-slate-100"
                        : "bg-slate-950/50 border-slate-800 text-slate-400"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={isSelected}
                      onChange={() => handleToggleCategory(cat)}
                      className="mt-0.5 rounded accent-cyan-500 h-3.5 w-3.5 bg-slate-950 border-slate-800"
                    />
                    <div>
                      <div className="font-bold flex items-center gap-1" style={{ color: meta.color }}>
                        <span>{meta.icon}</span>
                        <span>{meta.label}</span>
                      </div>
                      <p className="text-[9px] text-slate-400 leading-tight mt-0.5">
                        {meta.description}
                      </p>
                    </div>
                  </label>
                );
              })}
            </div>
          </div>

          {/* Telemetría de POI */}
          <div className="bg-slate-950 p-2.5 rounded-xl border border-slate-800/80 text-[10px] font-mono text-slate-400 flex justify-between">
            <span>Coordenadas POI: {lat.toFixed(5)}, {lng.toFixed(5)}</span>
            <span>Analista Solicitante: <strong className="text-slate-200">{analystName}</strong></span>
          </div>
        </div>

        {/* Overlay de Progreso */}
        {isSweeping && (
          <div className="p-4 bg-slate-950/90 border border-cyan-900 rounded-xl flex items-center gap-3 animate-pulse">
            <div className="animate-spin rounded-full h-5 w-5 border-2 border-cyan-400 border-t-transparent" />
            <span className="text-xs font-mono font-bold text-cyan-300">{sweepProgressMsg}</span>
          </div>
        )}

        {/* Acciones del Analista */}
        <div className="flex items-center gap-3 pt-2 border-t border-slate-800">
          <button
            type="button"
            onClick={()=>isSweeping?cancellation.current?.abort():onClose()}
            className="w-1/3 py-2.5 rounded-xl text-xs font-bold text-slate-400 hover:bg-slate-800 transition text-center"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={isSweeping || selectedCategories.length === 0}
            aria-label="Ejecutar barrido GEOINT" onClick={handleExecuteControlledSweep}
            className={`w-2/3 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider transition border shadow-lg flex items-center justify-center gap-2 cursor-pointer ${
              isSweeping || selectedCategories.length === 0
                ? "bg-slate-800 text-slate-500 border-slate-700 cursor-not-allowed"
                : "bg-cyan-600 hover:bg-cyan-500 text-slate-950 border-cyan-400/40 shadow-cyan-950/50"
            }`}
          >
            🚀 Ejecutar Barrido GEOINT
          </button>
        </div>

      </div>
    </div>, document.body
  );
}

export default GeointControlledSweepEngine;
