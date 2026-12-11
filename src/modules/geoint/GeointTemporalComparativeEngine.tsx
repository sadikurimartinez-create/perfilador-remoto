"use client";

import { createPortal } from "react-dom";
import { useOperationalModalFocus } from "@/components/useOperationalModalFocus";
import React, { useState, useEffect, useCallback, useMemo } from "react";
import { useProject } from "@/context/ProjectContext";
import { perfiladorAnalysisArea } from "@/utils/perfiladorAnalysisArea";
import { evidenceComparisonCompatibility, evidenceComparisonMode } from "@/utils/evidenceComparisonPolicy";
import { GeoEvidence, GeoEvidenceSource } from "../../types/geointEvidence";
import {
  UniversalEvidenceComparison,
  PrimaryEvidenceRef,
  ContextualEvidenceRef,
  ComparisonType,
  AnalystValidationStatus,
} from "../../types/geointTemporalComparison";
import {
  isSameLocation,
  adaptStreetViewFindingToGeoEvidence,
  isValidCoordinate,
} from "../../utils/geoResolver";
import {
  compareTemporalEvidence,
  saveTemporalComparisonRecord,
  updateComparisonValidationStatus,
} from "../../services/geoint/temporalComparisonService";

function NearbyStreetViewDates({ reference }: { reference?: GeoEvidence | null }) {
  const [result, setResult] = useState<{ dates: string[]; failures: number } | null>(null);
  const lat = reference?.coordinates.lat;
  const lng = reference?.coordinates.lng;
  const valid = typeof lat === "number" && typeof lng === "number" && isValidCoordinate(lat, lng);

  useEffect(() => {
    if (!valid || !reference) return;
    const anchor = reference;
    const controller = new AbortController();
    setResult(null);
    const step = 12 / 111_320;
    const lngStep = step / Math.max(0.01, Math.cos(lat * Math.PI / 180));
    const probes = [[lat, lng], [lat + step, lng], [lat - step, lng], [lat, lng + lngStep], [lat, lng - lngStep]];

    async function lookup(probeLat: number, probeLng: number) {
      const query = new URLSearchParams({ lat: String(probeLat), lng: String(probeLng) });
      const response = await fetch(`/api/streetview/metadata?${query}`, {
        cache: "no-store",
        signal: AbortSignal.any([controller.signal, AbortSignal.timeout(10000)]),
      });
      if (!response.ok) throw new Error("STREET_VIEW_METADATA_UNAVAILABLE");
      const data = await response.json();
      if (data.status === "ZERO_RESULTS" || data.status === "NOT_FOUND") return null;
      if (data.status !== "OK") throw new Error("STREET_VIEW_METADATA_UNAVAILABLE");
      if (!data.location || !isSameLocation(anchor, { ...anchor, coordinates: data.location }, 25).isCompatible) return null;
      return typeof data.date === "string" && /^\d{4}(?:-(?:0[1-9]|1[0-2]))?$/.test(data.date) ? data.date : null;
    }

    void Promise.allSettled(probes.filter(([a, b]) => isValidCoordinate(a, b)).map(([a, b]) => lookup(a, b))).then(responses => {
      if (controller.signal.aborted) return;
      const dates = responses.flatMap(response => response.status === "fulfilled" && response.value ? [response.value] : []);
      setResult({ dates: [...new Set(dates)].sort(), failures: responses.filter(response => response.status === "rejected").length });
    });
    return () => controller.abort();
  }, [lat, lng, reference, valid]);

  if (!valid) return null;
  return <section aria-label="Búsqueda de fechas cercanas en Street View" className="mt-3 rounded border border-slate-600 p-3 text-sm">
    <p role="status">{!result ? "Consultando fechas cercanas en Street View…" : result.dates.length
      ? `Fechas de Street View dentro de un radio de 25 m: ${result.dates.join(", ")}.`
      : result.failures ? "No se pudieron confirmar fechas cercanas en Street View." : "Street View no devolvió tomas fechadas dentro del radio consultado."}</p>
    {result?.dates.length && result.failures > 0 ? <p>Algunas consultas no respondieron.</p> : null}
    <p className="mt-1">Son fechas de panorámicas cercanas. La API no devuelve el historial completo del punto.</p>
  </section>;
}

function TemporalSweepResults({ reference, candidates, readOnly, analystName, hypothesis, imageContext, onSaving }: {
  reference?: GeoEvidence | null;
  candidates?: GeoEvidence[];
  readOnly: boolean;
  analystName: string;
  hypothesis?: string;
  imageContext?: string;
  onSaving: (saving: boolean) => void;
}) {
  const [results, setResults] = useState<UniversalEvidenceComparison[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [saved, setSaved] = useState<string[]>([]);
  const [justification, setJustification] = useState("");
  const [progress, setProgress] = useState(0);
  const [failures, setFailures] = useState(0);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState(false);
  const persisted = React.useRef(new Set<string>());

  useEffect(() => {
    if (!reference || !candidates?.length) return;
    const controller = new AbortController();
    setResults([]);
    setSelected([]);
    setProgress(0);
    setFailures(0);

    async function sweep(anchor: GeoEvidence, history: GeoEvidence[]) {
      for (const candidate of history) {
        if (controller.signal.aborted) return;
        try {
          const result = await compareTemporalEvidence(anchor, candidate, 50, "TEMPORAL_VISUAL_DELTA", analystName,
            { hypothesis, imageContext }, controller.signal, undefined, {archive: !readOnly});
          if (controller.signal.aborted) return;
          if (result.comparison) {
            const comparison = result.comparison;
            setResults(previous => [...previous, comparison]);
          } else setFailures(count => count + 1);
        } catch {
          if (!controller.signal.aborted) setFailures(count => count + 1);
        }
        if (!controller.signal.aborted) setProgress(count => count + 1);
      }
    }

    void sweep(reference, candidates);
    return () => controller.abort();
  }, [reference, candidates, analystName, hypothesis, imageContext, readOnly]);

  async function incorporate() {
    const reason = justification.trim();
    if (saving || readOnly || !reason || !selected.length || analystName === "UNAVAILABLE") return;
    setSaving(true);
    onSaving(true);
    setSaveError(false);
    try {
      for (const comparison of results.filter(item => selected.includes(item.comparisonId))) {
        const { comparisonId, expedienteId, persistenceRecord } = comparison;
        if (!persistenceRecord) throw new Error("TEMPORAL_RECORD_MISSING");
        if (!comparison.historySaved) throw new Error("TEMPORAL_HISTORY_NOT_CONFIRMED");
        const comment = `${reason}\n\n${comparison.aiAnalysis.calibratedObservation}`.slice(0, 10000);
        await updateComparisonValidationStatus(comparisonId, expedienteId, "APPROVED_EVIDENCE", comment, analystName, true);
        setSaved(previous => [...previous, comparisonId]);
        setSelected(previous => previous.filter(id => id !== comparisonId));
      }
    } catch {
      setSaveError(true);
    } finally {
      setSaving(false);
      onSaving(false);
    }
  }

  if (!reference?.captureDate || reference.captureDate === "FECHA_NO_DISPONIBLE") {
    return <p role="status" className="mt-3 text-sm">La imagen de referencia requiere coordenadas y fecha de captura documentadas.</p>;
  }
  if (!candidates?.length) {
    return <p role="status" className="mt-3 text-sm">No hay tomas anteriores fechadas y comparables en el expediente durante los últimos cinco años.</p>;
  }

  return <section className="mt-3 space-y-3 text-sm" aria-label="Barrido cronológico del expediente">
    <p role="status">{progress < candidates.length ? `Analizando tomas del expediente con IA (${progress}/${candidates.length})…` : `${results.length} tomas analizadas de ${candidates.length}.`}</p>
    {failures > 0 && <p role="status">No se pudo analizar {failures === 1 ? "una toma" : `${failures} tomas`}.</p>}
    {results.map(({ comparisonId, evidenceB, aiAnalysis }) => {
      const incorporated = saved.includes(comparisonId);
      return <article key={comparisonId} className="flex gap-3 rounded border border-slate-600 p-2">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={evidenceB.imageReference} alt="" className="h-20 w-28 shrink-0 rounded object-contain" />
        <div className="space-y-1">
          <p className="font-semibold">{evidenceB.captureDate}</p>
          <p className="whitespace-pre-line">{aiAnalysis.calibratedObservation}</p>
          {incorporated ? <p>Incorporada al informe.</p> : !readOnly && aiAnalysis.observedChanges.length > 0 && (
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={selected.includes(comparisonId)} disabled={saving} onChange={event => {
                const checked = event.target.checked;
                setSelected(previous => checked ? [...previous, comparisonId] : previous.filter(id => id !== comparisonId));
              }} /> Seleccionar para el informe
            </label>
          )}
        </div>
      </article>;
    })}
    {selected.length > 0 && <label className="block">Justificación de la selección
      <textarea className="mt-1 w-full rounded border border-slate-600 bg-slate-900 p-2" value={justification}
        maxLength={2000} disabled={saving} onChange={event => setJustification(event.target.value)} />
    </label>}
    {selected.length > 0 && <button type="button" disabled={saving || !justification.trim() || progress < candidates.length}
      className="rounded bg-sky-700 px-3 py-2 font-semibold disabled:opacity-50" onClick={() => void incorporate()}>
      {saving ? "Incorporando…" : "Incorporar selección al informe"}
    </button>}
    {saveError && <p role="alert">No se confirmó toda la selección. Puedes reintentar con las tomas pendientes.</p>}
  </section>;
}

export interface GeointTemporalComparativeEngineProps {
  isOpen: boolean;
  projectId?: string;
  analystName?: string;
  evidenceA?: GeoEvidence | null;
  evidenceB?: GeoEvidence | null;
  // Soporte legacy retrocompatible
  primaryEvidenceCandidate?: Partial<PrimaryEvidenceRef>;
  contextualEvidenceCandidate?: Partial<ContextualEvidenceRef>;
  analysisContext?: { hypothesis?: string; imageContext?: string };
  imageSelection?: { items: { id: string; url: string; label: string }[]; selectedId: string; candidates?: GeoEvidence[]; readOnly: boolean; onSelect: (id: string) => void };
  toleranceMeters?: number;
  availableEvidence?: GeoEvidence[];
  onClose: () => void;
  autoAnalyze?: boolean;
  onComparisonGenerated?: (comparison: UniversalEvidenceComparison | any) => void;
}

/**
 * ADR-019.13-F3/F4 — Motor de Comparación Temporal Universal GeoEvidence A vs GeoEvidence B
 * Desacoplado de roles fijos (Campo vs Street View) con Convalidación Humana de Gabinete (ADR-016).
 */
export function GeointTemporalComparativeEngine({
  isOpen,
  projectId,
  analystName = "UNAVAILABLE",
  evidenceA: initialEvidenceA,
  evidenceB: initialEvidenceB,
  primaryEvidenceCandidate,
  contextualEvidenceCandidate,
  imageSelection,
  analysisContext,
  toleranceMeters = 50,
  availableEvidence,
  onClose,
  onComparisonGenerated,
  autoAnalyze = false,
}: GeointTemporalComparativeEngineProps) {
  const { project, isReadOnly } = useProject();
  const operation = React.useRef<AbortController | null>(null);
  const autoStarted=React.useRef<string|null>(null);
  const scope = React.useRef({projectId, isReadOnly});
  scope.current={projectId,isReadOnly};
  useEffect(() => () => {operation.current?.abort();operation.current=null;autoStarted.current=null;},[projectId,isReadOnly,isOpen]);
  const area = project?.id === projectId ? perfiladorAnalysisArea(project) : null;
  const [sceneConfirmed, setSceneConfirmed] = useState(false);
  const scene = useMemo(() => area ? { center: area.center, radiusMeters: area.radiusMeters, confirmed: sceneConfirmed } : undefined,
    [area?.center.lat, area?.center.lng, area?.radiusMeters, sceneConfirmed]);
  useEffect(() => { setSceneConfirmed(false); }, [initialEvidenceA, initialEvidenceB, primaryEvidenceCandidate, contextualEvidenceCandidate, projectId, area?.radiusMeters]);
  // Estado local para Evidencia A
  const [evA, setEvA] = useState<GeoEvidence | null>(() => {
    if (initialEvidenceA) return initialEvidenceA;
    if (primaryEvidenceCandidate) {
      return adaptStreetViewFindingToGeoEvidence(primaryEvidenceCandidate);
    }
    return null;
  });

  // Estado local para Evidencia B
  const [evB, setEvB] = useState<GeoEvidence | null>(() => {
    if (initialEvidenceB) return initialEvidenceB;
    if (contextualEvidenceCandidate) {
      return adaptStreetViewFindingToGeoEvidence(contextualEvidenceCandidate);
    }
    return null;
  });

  const [comparisonType, setComparisonType] = useState<ComparisonType>("TEMPORAL_VISUAL_DELTA");
  const [isAnalyzing, setIsAnalyzing] = useState<boolean>(false);
  const modalRef = React.useRef<HTMLDivElement>(null);
  useOperationalModalFocus(isOpen, modalRef, isAnalyzing ? undefined : onClose);
  const [analysisStatusMsg, setAnalysisStatusMsg] = useState<string>("");
  const [activeComparison, setActiveComparison] = useState<UniversalEvidenceComparison | null>(null);
  const [validationComment, setValidationComment] = useState<string>("");
  const [validationError, setValidationError] = useState<string | null>(null);

  // Sincronización reactiva con props
  useEffect(() => {
    if (initialEvidenceA) {
      setEvA(initialEvidenceA);
      return;
    }

    if (primaryEvidenceCandidate) {
      setEvA(adaptStreetViewFindingToGeoEvidence(primaryEvidenceCandidate));
      return;
    }

    setEvA(null);
  }, [initialEvidenceA, primaryEvidenceCandidate]);

  useEffect(() => {
    if (initialEvidenceB) {
      setEvB(initialEvidenceB);
      return;
    }

    if (contextualEvidenceCandidate) {
      setEvB(adaptStreetViewFindingToGeoEvidence(contextualEvidenceCandidate));
      return;
    }

    setEvB(null);
  }, [initialEvidenceB, contextualEvidenceCandidate]);

  const [pairMode, setPairMode] = useState('ALL');
  const [historyOpen,setHistoryOpen]=useState(false);
  useEffect(()=>setHistoryOpen(false),[evA?.id]);
  const historyCandidates=useMemo(()=>{
    if(!evA?.captureDate)return [];
    const date=Date.parse(evA.captureDate);if(!Number.isFinite(date))return [];
    return (availableEvidence??[]).filter(item=>item.id!==evA.id&&item.captureDate&&Number.isFinite(Date.parse(item.captureDate))&&Date.parse(item.captureDate)<date&&date-Date.parse(item.captureDate)<=5*366*86400000&&isSameLocation(evA,item,50).isCompatible);
  },[evA,availableEvidence]);
  useEffect(() => { setSceneConfirmed(false); setActiveComparison(null); }, [evA, evB]);
  const pairPicker = availableEvidence && <fieldset className="my-4 space-y-3 rounded-xl border border-slate-600 p-4 text-sm text-slate-100">
    <legend className="px-2 font-semibold">Comparar dos imágenes</legend>
    <p>Seleccione una toma en cada panel. A es la referencia y B la imagen con la que desea compararla. No puede elegir la misma fotografía dos veces.</p>
    <label className="block">Filtrar por tipo de imagen
      <select aria-label="Modalidad de comparación" value={pairMode} disabled={isAnalyzing} onChange={e => {setPairMode(e.target.value);setEvA(null);setEvB(null);}}
        className="mt-1 w-full rounded border border-slate-600 bg-slate-900 p-2">
        <option value="ALL">Todas las imágenes · modalidad automática</option>
        <option value="FIELD">In situ contra in situ</option><option value="STREET">StreetView contra StreetView</option><option value="MIXED">In situ contra StreetView</option>
      </select>
    </label>
    <div className="grid min-w-0 grid-cols-1 gap-4 md:grid-cols-2">
    {([['A',evA,setEvA],['B',evB,setEvB]] as const).map(([side,selected,setSelected]) => <fieldset key={side} className="min-w-0 rounded-lg border border-slate-500 p-3">
      <legend className="px-1 font-semibold">{side==='A'?'1. Imagen A · referencia':'2. Imagen B · comparar'}</legend>
      <p className="mb-2 text-xs">{selected?'Imagen seleccionada. Puede cambiarla abajo.':'Seleccione una de las fotografías disponibles.'}</p>
      {selected && <img src={selected.imageReference} alt={`Imagen ${side} seleccionada`} className="mb-3 h-36 w-full rounded object-contain" />}
      <div className="grid max-h-64 grid-cols-2 gap-2 overflow-y-auto">
      {availableEvidence.map((item,index)=>({item,index})).filter(({item}) => item.id !== (side==='A' ? evB?.id : evA?.id) && (pairMode==='FIELD' ? item.source==='FIELD_PHOTO' : pairMode==='STREET' ? item.source!=='FIELD_PHOTO' : pairMode==='MIXED' ? (side==='A' ? item.source==='FIELD_PHOTO' : item.source!=='FIELD_PHOTO') : true))
        .map(({item,index})=><label key={item.id} className={`min-w-0 cursor-pointer rounded border p-2 text-xs ${selected?.id===item.id?'border-sky-400 bg-sky-950':'border-slate-600'}`}>
          <input type="radio" name={`comparison-image-${side}`} aria-label={`Imagen ${side}: fotografía ${index+1}`} checked={selected?.id===item.id} disabled={isAnalyzing} onChange={()=>setSelected(item)}/>
          <img src={item.imageReference} alt={`Fotografía ${index+1}`} loading="lazy" className="my-1 aspect-video w-full rounded object-cover"/>
          <span className="block">Fotografía {index+1} · {item.source==='FIELD_PHOTO'?'In situ':'StreetView'}</span>
          <span className="block">{item.captureDate || 'Fecha no disponible'}</span>
        </label>)}
      </div>
      {!availableEvidence.some(item=>item.id!==(side==='A'?evB?.id:evA?.id)) && <p className="text-xs">Se requiere otra imagen del expediente.</p>}
    </fieldset>)}
    </div>
    {evA&&<div className="border-t border-slate-600 pt-3">
      <button type="button" className="rounded border border-slate-500 px-3 py-2" disabled={isAnalyzing} aria-expanded={historyOpen} onClick={()=>setHistoryOpen(!historyOpen)}>{historyOpen?'Cerrar historial':'Consultar historial fechado de la imagen A'}</button>
      {historyOpen&&<><NearbyStreetViewDates reference={evA}/><TemporalSweepResults reference={evA} candidates={historyCandidates} readOnly={imageSelection?.readOnly??true} analystName={analystName} hypothesis={analysisContext?.hypothesis} imageContext={analysisContext?.imageContext} onSaving={setIsAnalyzing}/></>}
    </div>}
  </fieldset>;

  // Validar compatibilidad espacio-geográfica in-memory
  const spatialCheck = useMemo(() => {
    if (!evA || !evB) {
      return {
        isCompatible: false,
        distanceMeters: Infinity,
        reason: "MISSING_EVIDENCE",
      };
    }

    return evidenceComparisonCompatibility(evA, evB, toleranceMeters, scene);
  }, [evA, evB, toleranceMeters, scene]);

  // Función de disparo del análisis comparativo universal
  const handleExecuteTemporalComparison = useCallback(async () => {
    if (operation.current) return;
    if (!projectId || !evA || !evB || evA.expedienteId!==projectId || evB.expedienteId!==projectId) {
      alert("⛔ COMPARACIÓN BLOQUEADA: Se requieren expediente válido y dos evidencias reales para ejecutar la comparación temporal.");
      return;
    }

    if (!spatialCheck.isCompatible) {
      alert(`⛔ COMPARACIÓN BLOQUEADA: La distancia entre Evidencia A y Evidencia B (${spatialCheck.distanceMeters}m) supera el límite máximo permitido (${toleranceMeters}m). Prohibido comparar puntos diferentes.`);
      return;
    }

    setIsAnalyzing(true);
    const controller=new AbortController();
    operation.current=controller;
    setAnalysisStatusMsg("Analizando ambas imágenes con IA y conservando el resultado en el historial…");
    setValidationError(null);

    try {
      const result = await compareTemporalEvidence(
        evA,
        evB,
        toleranceMeters,
        comparisonType,
        analystName,
        analysisContext,
        controller.signal,
        scene,
        {archive: !isReadOnly}
      );

      if(controller.signal.aborted || scope.current.projectId!==projectId) return;
      if (!result.isSuccess || result.isSpatialBlocked || !result.comparison) {
        alert("⚠️ Error en comparación: " + (result.error || "Validación fallida"));
        return;
      }

      setActiveComparison(result.comparison);
      setValidationComment(result.comparison.aiAnalysis.calibratedObservation);
      if(!isReadOnly && !result.comparison.historySaved) setValidationError("El análisis terminó, pero no se confirmó su guardado en el historial. La validación permanece deshabilitada; reintenta el análisis.");

      if (onComparisonGenerated) {
        onComparisonGenerated(result.comparison);
      }
    } catch (err: any) {
      if(!controller.signal.aborted) alert("Error inesperado en comparación temporal: " + err.message);
    } finally {
      setIsAnalyzing(false);
      setAnalysisStatusMsg("");
      if(operation.current===controller) operation.current=null;
    }
  }, [projectId, evA, evB, spatialCheck, toleranceMeters, comparisonType, analystName, analysisContext, onComparisonGenerated, scene, isReadOnly]);

  useEffect(()=>{
    if(!autoAnalyze || !isOpen || !evA || !evB || evA.expedienteId!==projectId || evB.expedienteId!==projectId || !spatialCheck.isCompatible) return;
    const key=`${projectId}:${evA.id}:${evB.id}`;
    if(autoStarted.current===key || operation.current) return;
    autoStarted.current=key;
    void handleExecuteTemporalComparison();
  },[autoAnalyze,isOpen,projectId,evA,evB,spatialCheck.isCompatible,handleExecuteTemporalComparison]);

  // Función de Convalidación Humana (ADR-016 / ADR-019.13-F4)
  const handleHumanValidation = async (status: AnalystValidationStatus) => {
    if (!activeComparison || operation.current || isReadOnly || activeComparison.expedienteId!==projectId) return;
    if(!activeComparison.historySaved){setValidationError("Primero debe confirmarse el guardado del análisis en el historial.");return;}

    const reviewerId = analystName.trim();
    if (!reviewerId || reviewerId.toUpperCase() === "UNAVAILABLE") {
      setValidationError("No hay una identidad humana acreditada disponible para registrar la convalidación.");
      return;
    }

    if (status === "APPROVED_EVIDENCE" && (!validationComment || validationComment.trim().length === 0)) {
      setValidationError("⚠️ Justificación/Comentario de convalidación obligatoria para promover a evidencia probatoria.");
      return;
    }

    const controller=new AbortController();
    operation.current=controller;
    setIsAnalyzing(true);
    setValidationError(null);

    try {
      const updatedRecord = await updateComparisonValidationStatus(
        activeComparison.comparisonId,
        activeComparison.expedienteId,
        status,
        validationComment.trim(),
        reviewerId,
        true
      );

      if(!updatedRecord || scope.current.projectId!==projectId || scope.current.isReadOnly) return;
      const updatedComparison: UniversalEvidenceComparison = {
        ...activeComparison,
        analystValidationStatus: updatedRecord.analystValidation.status,
        validationComment: updatedRecord.analystValidation.comments,
        validatedBy: updatedRecord.analystValidation.reviewerId,
        validatedAt: updatedRecord.analystValidation.reviewedAt,
        persistenceRecord: updatedRecord,
      };

      if (onComparisonGenerated) {
        onComparisonGenerated(updatedComparison);
      }

      alert(
        status === "APPROVED_EVIDENCE"
          ? `✅ Evidencia Aprobada e Integrada al Expediente [${activeComparison.comparisonId}]. Status: APPROVED_EVIDENCE.`
          : `🚫 Comparación Rechazada y Descartada de Informes [${activeComparison.comparisonId}]. Status: REJECTED_FINDING.`
      );
      onClose();
    } catch (err: any) {
      setValidationError("Error actualizando estado de convalidación: " + err.message);
    } finally {
      if(operation.current===controller) operation.current=null;
      setIsAnalyzing(false);
    }
  };

  // Auxiliar para etiquetas de fuente
  const getBadgeStyle = (source: GeoEvidenceSource) => {
    switch (source) {
      case "FIELD_PHOTO":
        return { label: "CAMPO IN SITU", color: "bg-emerald-500/20 text-emerald-300 border-emerald-500/40" };
      case "STREET_VIEW_AUTOMATIC":
        return { label: "STREET VIEW AUTO", color: "bg-cyan-500/20 text-cyan-300 border-cyan-500/40" };
      case "STREET_VIEW_MANUAL":
        return { label: "STREET VIEW MANUAL", color: "bg-blue-500/20 text-blue-300 border-blue-500/40" };
      case "STREET_VIEW_HISTORICAL":
        return { label: "STREET VIEW HISTÓRICO", color: "bg-amber-500/20 text-amber-300 border-amber-500/40" };
      default:
        return { label: "EVIDENCIA GEOINT", color: "bg-slate-800 text-slate-300 border-slate-700" };
    }
  };

  if (!isOpen) return null;

  const imagePicker = !availableEvidence && imageSelection && (
          <fieldset className="border-b border-slate-700 px-5 py-3">
            <legend className="px-1 font-semibold">Imágenes del expediente</legend>
            <div className="flex gap-3 overflow-x-auto pb-2">
              {imageSelection.items.map(item => (
                <label key={item.id} className="w-32 shrink-0 cursor-pointer rounded-lg border border-slate-600 p-2 text-xs">
                  <input type="radio" name="temporal-reference" checked={imageSelection.selectedId === item.id} disabled={isAnalyzing}
                    onChange={() => { setActiveComparison(null); setValidationError(null); setValidationComment(""); imageSelection.onSelect(item.id); }} />
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img className="mt-1 aspect-video w-full rounded object-cover" src={item.url} alt="" loading="lazy" />
                  <span className="mt-1 block break-words">{item.label}</span>
                </label>
              ))}
            </div>
            {!imageSelection.items.length && <p className="text-sm">Aún no hay imágenes en el expediente.</p>}
          </fieldset>
        );

  if (!projectId || !evA || !evB) {
    return createPortal(
      <div data-operational-modal="true" className="fixed inset-0 z-[1000] flex items-center justify-center bg-black/85 p-4 backdrop-blur-md">
        <div ref={modalRef} role="dialog" aria-modal="true" aria-label="Comparación temporal" tabIndex={-1} className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-amber-500/40 bg-slate-950 p-6 text-slate-100 shadow-2xl">
          <h2 className="text-lg font-bold text-amber-400">
            {imageSelection ? "Reloj de imágenes del expediente" : "Comparación temporal no disponible"}
          </h2>

          {pairPicker}
          {!availableEvidence && imageSelection && <p className="mt-3 text-sm text-slate-300">1. Elija una imagen de referencia. 2. Revise las tomas anteriores y sus resultados. 3. Seleccione y justifique los hallazgos que desea incorporar al informe.</p>}
          {imageSelection ? imagePicker : <p className="mt-3 text-sm text-slate-300">
            Para ejecutar una comparación temporal GEOINT se requiere un expediente válido y dos evidencias reales y trazables. El sistema no generará evidencias, fuentes ni identificadores sustitutos.
          </p>}

          {!availableEvidence && imageSelection?.selectedId && <NearbyStreetViewDates key={`street-view-${imageSelection.selectedId}`} reference={initialEvidenceA} />}
          {!availableEvidence && imageSelection?.selectedId && <TemporalSweepResults
            key={imageSelection.selectedId}
            reference={initialEvidenceA}
            candidates={imageSelection.candidates}
            readOnly={imageSelection.readOnly}
            analystName={analystName}
            hypothesis={analysisContext?.hypothesis}
            imageContext={analysisContext?.imageContext}
            onSaving={setIsAnalyzing}
          />}

          {!imageSelection && <div className="mt-4 space-y-1 rounded border border-slate-800 bg-slate-900 p-3 text-xs font-mono text-slate-400">
            <div>EXPEDIENTE: {projectId || "NO DISPONIBLE"}</div>
            <div>EVIDENCIA A: {evA ? "DISPONIBLE" : "NO DISPONIBLE"}</div>
            <div>EVIDENCIA B: {evB ? "DISPONIBLE" : "NO DISPONIBLE"}</div>
          </div>}

          <div className="mt-5 flex justify-end">
            <button
              type="button"
              onClick={onClose}
              disabled={isAnalyzing}
              className="rounded border border-slate-700 bg-slate-900 px-4 py-2 text-xs font-semibold text-slate-300 hover:bg-slate-800"
            >
              Cerrar
            </button>
          </div>
        </div>
      </div>, document.body
    );
  }

  return createPortal(
    <div data-operational-modal="true" className="fixed inset-0 z-[1000] flex items-center justify-center bg-black/85 p-4 backdrop-blur-md">
      <div ref={modalRef} role="dialog" aria-modal="true" aria-label="Comparación temporal" tabIndex={-1} className="flex max-h-[95vh] w-full max-w-[95vw] flex-col rounded-xl border border-amber-500/30 bg-slate-900 text-slate-100 shadow-2xl overflow-hidden">
        {imagePicker}
        {/* Encabezado Gobernado Universal */}
        <div className="flex items-center justify-between border-b border-slate-800 bg-slate-950 px-6 py-4">
          <div className="flex items-center space-x-3">
            <span className="rounded bg-amber-500/20 p-2 text-xl font-bold text-amber-400">⏳</span>
            <div>
              <h2 className="text-lg font-bold text-slate-100">
                Reloj de imágenes del expediente
              </h2>
              <p className="text-xs text-amber-400/80">
                Revise la comparación antes de incorporarla al informe.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded px-3 py-1 text-sm font-semibold text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            ✕ Cerrar
          </button>
        </div>

        {/* Panel Principal Comparativo Forense Dual */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          
          {pairPicker}
          <p className="text-sm font-semibold text-sky-200">{evidenceComparisonMode(evA, evB)}</p>
          {area && !isSameLocation(evA, evB, toleranceMeters).isCompatible && Number.isFinite(spatialCheck.distanceMeters) && <label className="flex items-start gap-3 rounded-lg border border-amber-500/50 p-3 text-sm text-amber-100">
            <input type="checkbox" checked={sceneConfirmed} disabled={isAnalyzing || Boolean(activeComparison)} onChange={e => setSceneConfirmed(e.target.checked)} />
            Confirmo que ambas imágenes muestran la misma escena desde posiciones o perspectivas distintas. Se conservarán las coordenadas y la distancia originales; ambas tomas deben estar dentro de la geografía de interés.
          </label>}
          <p className="text-xs text-slate-300">{spatialCheck.reason}</p>
          {/* Banner de Validación Espacial */}
          {!spatialCheck.isCompatible ? (
            <div className="rounded-lg border border-red-500 bg-red-950/80 p-4 text-red-200 shadow-lg flex items-center gap-3">
              <span className="text-2xl">⛔</span>
              <div>
                <h4 className="font-bold uppercase text-xs text-red-400 tracking-wider">
                  COMPARACIÓN BLOQUEADA POR INCOMPATIBILIDAD GEOGRÁFICA
                </h4>
                <p className="text-xs mt-0.5">
                  La distancia comprobada entre Evidencia A y Evidencia B (
                  <strong className="text-white font-mono">
                    {spatialCheck.distanceMeters === Infinity ? "Sin Coordenadas GPS" : `${spatialCheck.distanceMeters}m`}
                  </strong>
                  ) supera la tolerancia máxima (<strong>{toleranceMeters}m</strong>). Prohibido realizar análisis temporal sobre puntos geográficos distintos.
                </p>
              </div>
            </div>
          ) : (
            <div className="rounded-lg border border-emerald-500/40 bg-emerald-950/30 p-3 text-emerald-300 text-xs flex items-center justify-between font-mono">
              <span className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
                <strong>Comparación habilitada:</strong> Distancia de captura: {spatialCheck.distanceMeters.toFixed(2)}m {sceneConfirmed ? " · misma escena confirmada" : ` (≤ ${toleranceMeters} m)`}.
              </span>
              <span className="text-slate-400 text-[10px]">
                {evA.coordinates.lat != null && evA.coordinates.lng != null
                  ? `LAT: ${evA.coordinates.lat.toFixed(5)} / LNG: ${evA.coordinates.lng.toFixed(5)}`
                  : "SIN GEORREFERENCIA"}
              </span>
            </div>
          )}

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {/* PANEL IZQUIERDO: EVIDENCIA A */}
            <div className="flex flex-col rounded-lg border border-slate-700 bg-slate-950/80 p-5">
              <div className="mb-3 flex items-center justify-between border-b border-slate-800 pb-2">
                <span className={`px-2.5 py-1 rounded text-xs font-bold border ${getBadgeStyle(evA.source).color}`}>
                  EVIDENCIA A: {getBadgeStyle(evA.source).label}
                </span>
                <span className="text-xs text-slate-400 font-mono">ID: {evA.id}</span>
              </div>

              {/* Visor Imagen A */}
              <div className="relative aspect-[16/10] w-full overflow-hidden rounded-lg border border-slate-800 bg-slate-900 mb-4">
                {evA.imageReference ? (
                  <img
                    src={evA.imageReference}
                    alt="Evidencia A"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center text-xs text-slate-500">
                    Sin Vista Previa
                  </div>
                )}
              </div>

              <div className="space-y-2 text-xs mt-auto bg-slate-900/60 p-3 rounded border border-slate-800">
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <span className="text-slate-400 font-bold block">Fecha Captura:</span>
                    <span className="font-mono text-cyan-400">{evA.captureDate || "FECHA_NO_DISPONIBLE"}</span>
                  </div>
                  <div>
                    <span className="text-slate-400 font-bold block">Fuente:</span>
                    <span className="font-mono text-slate-200">{evA.source}</span>
                  </div>
                </div>
                <div className="text-[10px] text-slate-400 font-mono">
                  GPS: {isValidCoordinate(evA.coordinates?.lat, evA.coordinates?.lng)
                    ? `${Number(evA.coordinates.lat).toFixed(6)}, ${Number(evA.coordinates.lng).toFixed(6)}`
                    : "SIN COORDENADAS GPS VÁLIDAS"}
                </div>
              </div>
            </div>

            {/* PANEL DERECHO: EVIDENCIA B */}
            <div className="flex flex-col rounded-lg border border-slate-700 bg-slate-950/80 p-5">
              <div className="mb-3 flex items-center justify-between border-b border-slate-800 pb-2">
                <span className={`px-2.5 py-1 rounded text-xs font-bold border ${getBadgeStyle(evB.source).color}`}>
                  EVIDENCIA B: {getBadgeStyle(evB.source).label}
                </span>
                <span className="text-xs text-slate-400 font-mono">ID: {evB.id}</span>
              </div>

              {/* Visor Imagen B */}
              <div className="relative aspect-[16/10] w-full overflow-hidden rounded-lg border border-slate-800 bg-slate-900 mb-4">
                {evB.imageReference ? (
                  <img
                    src={evB.imageReference}
                    alt="Evidencia B"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center text-xs text-slate-500">
                    Sin Vista Previa
                  </div>
                )}
              </div>

              <div className="space-y-2 text-xs mt-auto bg-slate-900/60 p-3 rounded border border-slate-800">
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <span className="text-slate-400 font-bold block">Fecha Captura:</span>
                    <span className="font-mono text-cyan-400">{evB.captureDate || "FECHA_NO_DISPONIBLE"}</span>
                  </div>
                  <div>
                    <span className="text-slate-400 font-bold block">Fuente:</span>
                    <span className="font-mono text-slate-200">{evB.source}</span>
                  </div>
                </div>
                <div className="text-[10px] text-slate-400 font-mono">
                  GPS: {isValidCoordinate(evB.coordinates?.lat, evB.coordinates?.lng)
                    ? `${Number(evB.coordinates.lat).toFixed(6)}, ${Number(evB.coordinates.lng).toFixed(6)}`
                    : "SIN COORDENADAS GPS VÁLIDAS"}
                </div>
              </div>
            </div>
          </div>

          {/* Resultado de Análisis IA y Convalidación Humana */}
          {activeComparison && (
            <div className="rounded-lg border border-cyan-500/40 bg-slate-950 p-4 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                <h3 className="text-xs font-bold text-cyan-400 uppercase tracking-wider flex items-center gap-2">
                  <span>🤖</span> Resultado de Análisis Comparativo IA & Delta Temporal
                </h3>
                <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/40">
                  {activeComparison.analystValidationStatus}
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                <div className="bg-slate-900 p-2.5 rounded border border-slate-800">
                  <span className="text-slate-400 font-bold block mb-1">Delta Temporal:</span>
                  <span className="text-amber-400 font-mono text-sm">{activeComparison.temporalValidation.dateDifferenceFormatted}</span>
                </div>
                <div className="bg-slate-900 p-2.5 rounded border border-slate-800">
                  <span className="text-slate-400 font-bold block mb-1">Distancia Comprobada:</span>
                  <span className="text-emerald-400 font-mono text-sm">{activeComparison.spatialValidation.distanceMeters.toFixed(2)}m</span>
                </div>
                <div className="bg-slate-900 p-2.5 rounded border border-slate-800">
                  <span className="text-slate-400 font-bold block mb-1">Estado del análisis:</span>
                  <span className="text-cyan-400 font-mono text-sm">{activeComparison.historySaved ? "Guardado · pendiente de revisión" : "Sin guardado confirmado"}</span>
                </div>
              </div>

              <div>
                <label className="text-[10px] font-bold text-slate-300 uppercase block mb-1">
                  Observación Calibrada / Fundamentación del Analista <span className="text-red-400">*</span>
                </label>
                <textarea
                  value={validationComment}
                  onChange={(e) => {
                    setValidationComment(e.target.value);
                    if (e.target.value.trim().length > 0) setValidationError(null);
                  }}
                  placeholder="Escriba la fundamentación del análisis comparativo para promover la evidencia..."
                  className="w-full h-20 bg-slate-900 border border-slate-700 rounded p-2.5 text-xs text-slate-200 focus:outline-none focus:border-cyan-500 font-medium resize-none"
                />
              </div>

              {validationError && (
                <div className="p-2 rounded bg-red-950/60 border border-red-800 text-[10px] text-red-300 font-bold">
                  {validationError}
                </div>
              )}

              <div className="flex gap-3 pt-2 border-t border-slate-800">
                <button
                  type="button"
                  disabled={isAnalyzing || isReadOnly || !activeComparison.historySaved}
                  onClick={() => handleHumanValidation("REJECTED_FINDING")}
                  className="flex-1 py-2 rounded bg-slate-900 hover:bg-red-950/60 text-slate-400 hover:text-red-300 border border-slate-800 text-xs font-bold uppercase tracking-wider transition"
                >
                  🚫 Rechazar Comparación (REJECTED_FINDING)
                </button>
                <button
                  type="button"
                  disabled={isAnalyzing || isReadOnly || !activeComparison.historySaved || !activeComparison.temporalValidation.isValid}
                  onClick={() => handleHumanValidation("APPROVED_EVIDENCE")}
                  className="flex-1 py-2 rounded bg-gradient-to-r from-emerald-600 to-cyan-600 hover:from-emerald-500 hover:to-cyan-500 text-white text-xs font-bold uppercase tracking-wider shadow-lg transition"
                >
                  Validar y agregar al expediente
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Pie del Modal */}
        <div className="flex items-center justify-between border-t border-slate-800 bg-slate-950 p-4">
          <div className="text-xs text-slate-400">
            {isAnalyzing && <span className="animate-pulse text-amber-400">{analysisStatusMsg}</span>}
          </div>
          <div className="flex space-x-3">
            <button
              onClick={onClose}
              disabled={isAnalyzing}
              className="rounded px-4 py-2 text-xs font-semibold text-slate-400 hover:bg-slate-800 hover:text-white"
            >
              Cerrar
            </button>
            {!activeComparison && (
              <button
                onClick={handleExecuteTemporalComparison}
                disabled={isAnalyzing || !spatialCheck.isCompatible}
                className="rounded bg-gradient-to-r from-amber-600 to-amber-700 px-5 py-2 text-xs font-bold text-white shadow-lg hover:from-amber-500 hover:to-amber-600 disabled:opacity-40 disabled:cursor-not-allowed"
              >
                {isAnalyzing ? "Ejecutando IA..." : "Análisis temporal"}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>, document.body
  );
}
