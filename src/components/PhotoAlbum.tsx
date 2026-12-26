"use client";
import {PerfiladorMultimodalPanel} from "./PerfiladorMultimodalPanel";
import {OrderedFlowAnalysisPanel} from '@/components/OrderedFlowAnalysisPanel';
import {AnalysisObjectivePanel} from "./AnalysisObjectivePanel";
import {PerfiladorFlowSection,PerfiladorReportActions,usePerfiladorWorkflow} from './PerfiladorWorkflow';
import {registeredSweepProgress} from '@/utils/perfiladorWorkflow';
import {ReplacedPhotoHistory} from "./ReplacedPhotoHistory";
import {storedInstitutionalReportDownloadUrl,downloadStoredInstitutionalReport} from '@/utils/downloadStoredInstitutionalReport';
import {PerfiladorIntelligenceCyclePanel} from './PerfiladorIntelligenceCyclePanel';
import {InstitutionalReportDownloads} from './InstitutionalReportDownloads';
import {ReportReadinessIssues} from './ReportReadinessIssues';
import {focusValidationTarget} from './FieldValidation';
import {beginProcess} from '@/utils/processClock';
import { CollapsibleWorkspaceModule } from "@/components/CollapsibleWorkspaceModule";
// @ts-nocheck
/* eslint-disable */

import React, { Fragment, useRef, useState, useEffect, useCallback, useMemo } from "react";
import html2canvas from "html2canvas";
import {newEvidenceCaptureId,queueEvidence,removeQueuedEvidence} from "@/services/projectEvidenceQueue";
import {usePendingProjectEvidenceState} from "@/services/usePendingProjectEvidence";
import {useProjectAttachmentDraft} from "@/services/useProjectAttachmentDraft";
import { useAuth } from "@/context/AuthContext";
import { useProject, AlbumPhoto } from "@/context/ProjectContext";
import { EvidenceRelationship, EvidenceRelationshipEngine } from "@/utils/evidenceRelationshipEngine";
import { PhotoRolePresentation } from "./PhotoRolePresentation";
import { ScinceHumanContextPanel } from "./ScinceHumanContextPanel";
import { perfiladorAnalysisArea, perfiladorInterestRadius } from "@/utils/perfiladorAnalysisArea";
import { PhotoContextReview } from "./EvidencePpcReviewPanel";
import { perfiladorEvidence } from '@/utils/perfiladorEvidenceScope';
import { TacticalMaps } from "./TacticalMaps";
import { ReportEngine, ReportEngineKernel, KernelGuard, generatePdfProgrammatic } from "@/lib/reportEngine";
import { exportToWord } from "@/lib/exportToWord";
import { getTelegramOsintData } from "@/lib/osintActions";
import { buildExpedientIncidenceCanonicalSpatialQuery } from "@/lib/projectIncidenceCanonicalSpatialQuery";
import {
  mergeCifaFindingObservations,
  mergeStructuredRecords,
  prepareCifaFindingsForProject,
  prepareCrimeIncidenceContractForProject,
} from "@/utils/institutionalStructuredPersistence";
import { composeCrimeIncidenceProductionWorkspace } from "@/utils/crimeIncidenceProductionComposition";
import PerfiladorInstitutionalIncidencePanel from './PerfiladorInstitutionalIncidencePanel';
import { enrichInstitutionalPayloadWithCrimeIncidenceVisuals } from "@/utils/crimeIncidenceInstitutionalPayloadBridge";

import { CifaCeipolPanel } from "./CifaCeipolPanel";
import { ProjectMap } from "./ProjectMap";

import { CrimeCharts } from "./CrimeCharts";
import { NetworkDashboard } from "./NetworkDashboard";
import { PerfiladorStreetViewSweep } from "./PerfiladorStreetViewSweep";
import {isPerfiladorVialSweep} from '@/utils/perfiladorStreetViewPolicy';

import { StreetViewConfirmationModal } from "@/modules/streetView/StreetViewConfirmationModal";
import { StreetViewDisclaimerModal } from "@/modules/streetView/StreetViewDisclaimerModal";
import { StreetViewPanoramaPicker } from "@/modules/streetView/streetViewPanoramaPicker";
import { mapStreetViewToAlbumPhoto, StreetViewCapturePayload } from "@/modules/streetView/streetViewMapper";
import { buildPhotoEvidenceGeoFields } from "@/utils/photoEvidenceGeoIntegrity";
import { markHumanApproved } from "@/utils/multimodalEvidenceContract";
import { processPerfiladorAttachment } from "@/lib/perfiladorAttachmentActions";
import { prepareInstitutionalProjectRead } from "@/lib/institutionalCollectionActions";
import type { PerfiladorAttachmentAnalysis } from "@/utils/perfiladorAttachmentAnalysis";
import {
  approveAiAnalyticalOutput,
  approveReportAnalysisOutput,
  compactReportAnalysisOutputs,
  createAiAnalyticalOutput,
  createInstitutionalReviewedAnalysisOutput,
} from "@/utils/aiAnalysisGovernance";
import { canProceedWithInstitutionalAnalysis } from "@/utils/hypothesisGovernance";
import {
  GENERATE_PROFILE_SESSION_EXPIRED_MESSAGE,
  assertGenerateProfileServerSession,
  shouldRetryGenerateProfileRequest,
} from "@/utils/generateProfileAuthPolicy";
import { assertGenerateProfileChapterAccepted } from "@/utils/generateProfileChapterProtocol";
import { resolveVisibleNumeroExpediente } from "@/utils/documentIdentity";
import { assessReportReadiness } from "@/utils/reportReadyGovernance";
import {
  buildInstitutionalProductExportOptions,
  buildInstitutionalProductExportPayload,
  buildInstitutionalProductsViewModel,
  collectInstitutionalAnalysisEvidenceIds,
  collectInstitutionalAnalysisFindingIds,
  isAdditionalPhotoEvidence,
  shouldShowInstitutionalAnalysisCreationTrigger,
  type InstitutionalReportKind,
} from "@/utils/institutionalProductsUi";
import {
  adaptDenueScinceSource,
  canAdmitSourceToInstitutionalContext,
  type ProductiveSourceIntegrityInput,
} from "@/services/geoint/denueScinceOrchestrationAdapter";
import type { MultisourceOrchestrationItem } from "@/types/multisourceOrchestration";
import {
  getReportPackageErrorDiagnostic,
  institutionalReportPackageService,
  isCompleteInstitutionalReportPackage,
  type InstitutionalReportPackageManifest,
} from "@/services/institutionalReportPackageService";

import { DynamicErrorBoundary } from "@/components/ui/DynamicErrorBoundary";

function averagePhotoCoordinate(album: any[], axis: "lat" | "lng"): number | null {
  const values = (album || [])
    .map((p) => buildPhotoEvidenceGeoFields(p)[axis])
    .filter((value): value is number => typeof value === "number" && Number.isFinite(value));

  if (values.length === 0) return null;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

import { PowerUpsModule } from "./powerups/PowerUpsModule";
import { VentanaResultadosPuente } from "./powerups/VentanaResultadosPuente";
import { geographicEvidenceRole, geographicRoleLabels, sortGeographicEvidence, photoResourceCollection } from "@/utils/geographicEvidencePresentation";
import { DynamicPopup } from "./DynamicPopup";

import { CEIPOLSectionHeader } from "./ui/CEIPOLSectionHeader";
import { CEIPOLBadge } from "./ui/CEIPOLBadge";
import { CEIPOLToast } from "./ui/CEIPOLToast";
import { CEIPOLLoader } from "./ui/CEIPOLLoader";
import { CEIPOLEmptyState } from "./ui/CEIPOLEmptyState";
import { CEIPOLCard } from "./ui/CEIPOLCard";
import { CEIPOLButton } from "./ui/CEIPOLButton";

type EvidencePhotoType = {
  id: string;
  previewUrl?: string;
  tipo?: string;
  comentario?: string;
};

type ProductiveSourceConfirmation = {
  content: string;
  integrity: ProductiveSourceIntegrityInput;
  sourceItem: MultisourceOrchestrationItem | null;
  payload?: any;
};

/** Redimensiona y comprime la imagen para que el payload quede bajo el límite de Vercel (~4.5 MB). */
async function resizeImageToBase64(file: File, maxSize = 640, quality = 0.5): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new window.Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      const w = img.naturalWidth;
      const h = img.naturalHeight;
      let dw = w;
      let dh = h;
      if (w > maxSize || h > maxSize) {
        if (w >= h) {
          dw = maxSize;
          dh = Math.round((h * maxSize) / w);
        } else {
          dh = maxSize;
          dw = Math.round((w * maxSize) / h);
        }
      }
      const canvas = document.createElement("canvas");
      canvas.width = dw;
      canvas.height = dh;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        reject(new Error("No se pudo crear canvas"));
        return;
      }
      ctx.drawImage(img, 0, 0, dw, dh);
      const dataUrl = canvas.toDataURL("image/jpeg", quality);
      const i = dataUrl.indexOf(",");
      resolve(i >= 0 ? dataUrl.slice(i + 1) : dataUrl);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Error al cargar la imagen"));
    };
    img.src = url;
  });
}

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result;
      if (typeof result !== "string") {
        reject(new Error("No se pudo leer el archivo"));
        return;
      }
      const i = result.indexOf(",");
      resolve(i >= 0 ? result.slice(i + 1) : result);
    };
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

function getChapterLabel(ch: number): string {
  const labels: Record<number, string> = {
    1: "Executive Summary",
    2: "Capítulo 1: Contexto del Análisis",
    3: "Capítulo 2: Hipótesis Criminológica",
    4: "Capítulo 3: Análisis Cartográfico",
    5: "Capítulo 4: Análisis Estadístico",
    6: "Capítulo 5: Evidencia Fotográfica",
    7: "Capítulo 6: Street View Intelligence",
    8: "Capítulo 7: Inteligencia OSINT",
    9: "Capítulo 8: Actores y Pandillas",
    10: "Capítulo 9: Grafo de Hipótesis",
    11: "Capítulo 10: Conclusiones Operativas"
  };
  return labels[ch] || `Sección ${ch}`;
}

function ElapsedTime({ running }: { running: boolean }) {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    if (!running) {
      setSeconds(0);
      return;
    }
    const interval = setInterval(() => setSeconds(s => s + 1), 1000);
    return () => clearInterval(interval);
  }, [running]);
  if (!running) return null;
  const m = Math.floor(seconds / 60).toString().padStart(2, '0');
  const s = (seconds % 60).toString().padStart(2, '0');
  return <span className="font-mono bg-black/20 px-1.5 py-0.5 rounded inline-block ml-1">{m}:{s}</span>;
}

type PersistAdditionalEvidenceParams = {
  files: File[];
  context: string;
  isReadOnly: boolean;
  uploadDocument: (file: File, context: string) => Promise<void>;
  setIsUploading: (isUploading: boolean) => void;
  clearError: () => void;
  onSuccess: () => void;
  onError: (message: string, failedFiles?: File[]) => void;
};

export async function persistAdditionalEvidenceFiles({
  files,
  context,
  isReadOnly,
  uploadDocument,
  setIsUploading,
  clearError,
  onSuccess,
  onError,
}: PersistAdditionalEvidenceParams): Promise<boolean> {
  const normalizedContext = context.trim();
  if (isReadOnly) {
    onError("El expediente está en modo lectura y no admite nuevas evidencias.");
    return false;
  }
  if (files.length === 0) {
    onError("Seleccione al menos un archivo de evidencia.");
    return false;
  }
  if (!normalizedContext) {
    onError("Capture el contexto de la evidencia antes de guardarla.");
    return false;
  }

  setIsUploading(true);
  clearError();
  try {
    const results:PromiseSettledResult<void>[]=[];
    for(const file of files){
      try{await uploadDocument(file,normalizedContext);results.push({status:"fulfilled",value:undefined});}
      catch(reason){results.push({status:"rejected",reason});}
    }
    const failedFiles = files.filter((_, index) => results[index].status === "rejected");
    if (failedFiles.length > 0) {
      const succeededCount = files.length - failedFiles.length;
      const firstFailure = results.find((result) => result.status === "rejected");
      const detail = firstFailure?.status === "rejected" && firstFailure.reason?.message
        ? ` ${firstFailure.reason.message}`
        : "";
      const message = succeededCount > 0
        ? `Carga parcial: ${succeededCount} archivo(s) se guardaron y ${failedFiles.length} fallaron. Sólo los archivos fallidos quedan preparados para reintento.${detail}`
        : `No fue posible guardar los ${failedFiles.length} archivo(s). Todos permanecen preparados para reintento.${detail}`;
      onError(message, failedFiles);
      return false;
    }
    onSuccess();
    return true;
  } catch (err: any) {
    const detail = err?.message ? ` ${err.message}` : "";
    onError(`No fue posible guardar la evidencia adicional.${detail}`);
    return false;
  } finally {
    setIsUploading(false);
  }
}

function PendingEvidenceEditor({ d, projectId, album, selectedIds, project, isReadOnly }: any) {
  const { documents: sharedDocuments, saveCustomDocument, removeDocument } = useProject();
  const documents = perfiladorEvidence(sharedDocuments);
  const { user } = useAuth();
  const [context, setContext] = useState(d.context === "PENDIENTE DE CONTEXTUALIZAR EN GABINETE" ? "" : d.context || "");
  const [suggestions, setSuggestions] = useState("");
  const [auditScore, setAuditScore] = useState<number | null>(null);
  const [isRefining, setIsRefining] = useState(false);
  const [isAudited, setIsAudited] = useState(d.multimodalEvidence?.humanValidationStatus === "APPROVED");
  const [isReadyForHumanReview, setIsReadyForHumanReview] = useState(
    d.multimodalEvidence?.analysisStatus === "READY_FOR_HUMAN_REVIEW" ||
    d.multimodalEvidence?.humanValidationStatus === "APPROVED"
  );
  const [isSaving, setIsSaving] = useState(false);
  const [localAnalysis, setLocalAnalysis] = useState<PerfiladorAttachmentAnalysis | null>(null);
  const [processingError, setProcessingError] = useState("");
  const analysis = localAnalysis ?? d.perfiladorAnalysis as PerfiladorAttachmentAnalysis | undefined;
  const currentAnalysis = analysis?.context === context ? analysis : undefined;
  const canProcess = Boolean(d.storagePath && d.multimodalEvidence?.forensicIntegrity?.rawSha256 && !d.photoAsset && !d.reportSource);

  async function handleAttachmentAnalysis(action: "ANALYZE" | "APPROVE") {
    setIsSaving(true);
    setProcessingError("");
    try {
      setLocalAnalysis(await processPerfiladorAttachment(projectId, d.id, action, action === "ANALYZE" ? context : undefined));
    } catch {
      setProcessingError("El anexo sigue guardado. No se pudo completar la operación. Verifica el acceso y vuelve a intentar.");
    } finally {
      setIsSaving(false);
    }
  }

  const parseJSONResponse = (suggestionsVal: string, scoreVal: number) => {
    let sVal = suggestionsVal;
    let scVal = scoreVal;
    if (sVal.includes("La respuesta de la IA") || sVal.includes("```") || sVal.includes("{")) {
      try {
        const match = sVal.match(/```(?:json)?\s*([\s\S]*?)\s*```/);
        const jsonStr = match && match[1] ? match[1] : sVal.match(/\{[\s\S]*\}/)?.[0];
        if (jsonStr) {
          const parsed = JSON.parse(jsonStr);
          if (parsed && typeof parsed === 'object') {
            if (typeof parsed.score === 'number') scVal = parsed.score;
            if (typeof parsed.suggestions === 'string') sVal = parsed.suggestions;
          }
        }
      } catch(e) {}
    }
    return { sVal, scVal };
  };

  const handleRequestSuggestions = async () => {
    setIsRefining(true);
    setSuggestions("");
    setAuditScore(null);
    try {
      const selected = album.filter((p: any) => selectedIds.includes(p.id));
      const photosToUse = selected.length > 0 ? selected : album.filter((p:any) => p.lat != null && p.lng != null);
      const minimalPhotos = photosToUse.map((p: any) => ({ id: p.id, evidenceId: p.evidenceId || p.id, lat: p.lat, lng: p.lng, tipo: p.tipo || "", comentario: p.comentario || "" }));
      const res = await fetch("/api/refine-context", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          context: context + `\n\n(INSTRUCCIÓN DEL SISTEMA: Eres un Arquitecto de Datos e IA. Evalúa la idoneidad técnica del contexto. Endurece tu criterio: el texto debe dar directrices claras para el procesamiento. Si es claro, score >= 80; si es vago, score < 80. OBLIGATORIO: Sin importar el score, SIEMPRE genera 3 sugerencias de refinamiento técnico usando estos Power-Ups según aplique: 1. IMAGEN/PDF: "Ejecuta OCR Avanzado y Extracción de Atributos Visuales". 2. AUDIO: "Aplica Análisis de Diarización y Sentimiento". 3. GEOESPACIAL: "Consulta de Proximidad ST_DWithin y Grounding Dinámico". 4. TEXTO: "Activa Extracción de Entidades Salientes". 5. HISTÓRICO: "Búsqueda Semántica en Discovery Engine". Explica por qué usar el término mejora la extracción. DEVUELVE ÚNICA Y EXCLUSIVAMENTE UN OBJETO JSON VÁLIDO con las claves 'score' (número) y 'suggestions' (string). NO uses markdown.)`,
          originalHumanText: context,
          photos: minimalPhotos,
          mode: "suggest",
          projectId,
          geographyId: project?.geographyId || project?.canonicalGeography?.geographyId || null,
          geometryType: project?.geometryType || "individual",
          projectDescription: project?.descripcion || "",
        }),
      });
      const textRes = await res.text();
      let data;
      try {
        data = JSON.parse(textRes);
      } catch (e) {
        throw new Error(`El servidor devolvió HTML en lugar de JSON (Status: ${res.status}). Verifica que la ruta exista.`);
      }
      if (res.ok) {
        const { sVal, scVal } = parseJSONResponse(data.suggestions ?? "", data.score ?? 0);
        setSuggestions(sVal);
        setAuditScore(scVal);
        if (scVal >= 80) setIsReadyForHumanReview(true);
      } else {
        alert(data.error || "No se pudieron obtener sugerencias.");
      }
    } catch(e: any) {
      alert("Error: " + e.message);
    } finally {
      setIsRefining(false);
    }
  };

  const handleSave = async () => {
    setIsSaving(true);
    try {
      if (!(await prepareInstitutionalProjectRead(projectId)).allowed) throw Error("No se pudo renovar el acceso al expediente.");
      const { getDb } = await import("@/lib/firebase");
      const { doc, updateDoc } = await import("firebase/firestore");
      const firestore = getDb();
      await updateDoc(doc(firestore, "projects", projectId, "documents", d.id), {
        context: context
      });
    } catch(e: any) {
      alert("Error al guardar: " + e.message);
    } finally {
      setIsSaving(false);
    }
  };

  const buildValidatorIdentity = () => {
    if (!user) return null;
    const identity: any = {};
    if (user.id != null && String(user.id).trim()) identity.id = user.id;
    if (user.username && user.username.trim()) identity.username = user.username.trim();
    if (user.name && user.name.trim()) identity.name = user.name.trim();
    return Object.keys(identity).length > 0 ? identity : null;
  };

  const handleHumanApproval = async () => {
    if (isReadOnly || !d.multimodalEvidence) return;
    setIsSaving(true);
    try {
      if (!(await prepareInstitutionalProjectRead(projectId)).allowed) throw Error("No se pudo renovar el acceso al expediente.");
      const { getDb } = await import("@/lib/firebase");
      const { doc, updateDoc } = await import("firebase/firestore");
      const firestore = getDb();
      const approvedEvidence = markHumanApproved(d.multimodalEvidence, {
        validatedAt: new Date().toISOString(),
        validatedBy: buildValidatorIdentity(),
      });
      await updateDoc(doc(firestore, "projects", projectId, "documents", d.id), {
        multimodalEvidence: approvedEvidence,
      });
      d.multimodalEvidence = approvedEvidence;
      setIsAudited(true);
    } catch(e: any) {
      alert("Error al persistir aprobación humana: " + e.message);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="mt-2 flex flex-col gap-2 p-3 bg-slate-900 border border-amber-600/50 rounded-lg shadow-inner">
       <p className="text-[11px] text-amber-400 font-semibold mb-1 flex items-center gap-1">
         <span>Archivo fuente persistido:</span> <span className="text-slate-200">{d.name}</span>
       </p>
       <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-slate-400">
         <span>{d.type || "Tipo no identificado"}</span>
         {d.url && (
           <a href={d.url} target="_blank" rel="noopener noreferrer" className="font-semibold text-sky-400 hover:text-sky-300">
             Abrir archivo fuente
           </a>
         )}
       </div>
       <textarea value={context} disabled={isReadOnly} onChange={(e) => { setContext(e.target.value); setIsAudited(false); }} className="w-full bg-slate-800 text-slate-200 border border-slate-600 rounded-md p-2 text-xs outline-none focus:border-sky-500 min-h-[80px]" placeholder="Describa el contexto y justificación de esta evidencia capturada en campo..." />
       {canProcess && <div className="space-y-2 text-xs text-slate-200">
         <p role="status">{currentAnalysis?.status === "READY"
           ? currentAnalysis.approvedAt ? "Cruce revisado e incorporable al informe." : "Cruce pendiente de revisión."
           : currentAnalysis?.status === "SIZE_LIMIT" ? "El original está guardado. El análisis admite archivos de hasta 50 MB; reintenta procesarlo para aplicar este límite."
           : currentAnalysis?.status === "UNSUPPORTED" ? "El original está guardado. Este formato requiere una versión legible para el análisis."
           : "Procesamiento pendiente para el contexto actual."}</p>
         {currentAnalysis?.status === "READY" && <div className="whitespace-pre-wrap">
           <p>{currentAnalysis.summary}</p>
           {currentAnalysis.matches?.map((match, index) => <p key={index}>{match.locator} · {match.excerpt} · {match.relevance}</p>)}
           {currentAnalysis.limitations?.map((limitation, index) => <p key={index}>{limitation}</p>)}
         </div>}
         {processingError && <p role="alert" className="text-red-300">{processingError}</p>}
         {!isReadOnly && <div className="flex flex-wrap gap-2">
           <CEIPOLButton type="button" variant="secondary" size="sm" loading={isSaving} disabled={!context.trim() || isSaving}
             onClick={() => void handleAttachmentAnalysis("ANALYZE")}>Procesar y cruzar anexo</CEIPOLButton>
           {currentAnalysis?.status === "READY" && !currentAnalysis.approvedAt &&
             <CEIPOLButton type="button" variant="confirm" size="sm" disabled={isSaving}
               onClick={() => void handleAttachmentAnalysis("APPROVE")}>Aprobar cruce para el informe</CEIPOLButton>}
         </div>}
       </div>}
       
       {!isReadOnly && (
         <div className="mt-1.5 mb-1.5">
           <PowerUpsModule
             fileUrl={d.url} mimeType={d.type||d.mimeType}
             onApplyPowerUp={(text) => {setContext((previous:string)=>[previous,text].filter(Boolean).join("\n"));setIsAudited(false);}}
             isReadOnly={isReadOnly}
             insumoText={context || ""}
             insumoType="document_pending"
             insumoId={d.id}
             insumoName={d.name || "Evidencia de Campo"}
             isContextualized={isAudited}
             onApplyDetailedAnalysis={async (results) => {
               for (const res of results) {
                 res.insumoId = d.id;
                 await saveCustomDocument(
                   `Resultados Puente Contextual: ${res.powerUpTitle}`,
                   "powerup_execution",
                   JSON.stringify(res)
                 );
               }
             }}
           />
         </div>
       )}

       {/* Persisted Puente Results */}
       {documents && documents
         .filter((doc: any) => doc.type === "powerup_execution")
         .map((doc: any) => {
           try {
             const parsed = JSON.parse(doc.context);
             if (parsed.insumoId === d.id) {
               return (
                 <div key={doc.id} className="mt-2 text-left">
                   <VentanaResultadosPuente
                     data={parsed}
                     onRemove={isReadOnly ? undefined : () => removeDocument(doc.id)}
                   />
                 </div>
               );
             }
           } catch (err) {
             console.error("Error parsing powerup_execution doc.context", err);
           }
           return null;
         })
       }

       <div className="flex items-center gap-2 mt-1">
          <CEIPOLButton
            type="button"
            variant="secondary"
            onClick={handleRequestSuggestions}
            disabled={!context.trim() || isReadOnly}
            loading={isRefining}
          >
            Sugerir Refinamiento
          </CEIPOLButton>
       </div>
       {suggestions && (
           <div className="p-3 bg-yellow-900/30 border border-yellow-700/50 rounded-md text-xs text-yellow-200 mt-2 space-y-2">
               <div className="flex justify-between items-center"><p className="font-semibold">Sugerencias IA:</p>{auditScore !== null && (<span className={`px-2 py-0.5 rounded font-bold ${auditScore >= 80 ? 'bg-emerald-600 text-white' : 'bg-red-600 text-white'}`}>Lógica: {auditScore}%</span>)}</div>
               <textarea value={suggestions} onChange={(e) => setSuggestions(e.target.value)} className="w-full bg-yellow-950/50 border border-yellow-700/50 rounded p-2 text-yellow-100 min-h-[60px] focus:outline-none" />
               <div className="flex gap-2">
                 <CEIPOLButton
                   type="button"
                   variant="ghost"
                   size="sm"
                   onClick={() => { setContext((c: string) => c + "\n\n" + suggestions); setSuggestions(""); setIsReadyForHumanReview(true); setIsAudited(false); }}
                 >
                   + Añadir plantilla...
                 </CEIPOLButton>
                 <button type="button" onClick={() => { setSuggestions(""); setAuditScore(null); setIsReadyForHumanReview(false); setIsAudited(false); }} className="bg-red-900/50 border border-red-800 text-red-200 hover:bg-red-800/50 px-2 py-1 rounded font-medium text-[11px]">Descartar</button>
               </div>
           </div>
       )}
       {isReadyForHumanReview && !isAudited && (
         <div className="flex justify-end">
           <CEIPOLButton
             type="button"
             variant="secondary"
             size="sm"
             onClick={handleHumanApproval}
             disabled={isReadOnly || !d.multimodalEvidence || isSaving}
           >
             Confirmar revisión humana
           </CEIPOLButton>
         </div>
       )}
       <div className="flex justify-end mt-2">
         <CEIPOLButton
           type="button"
           variant="confirm"
           onClick={handleSave}
           disabled={!context.trim() || (!canProcess && !isAudited) || isReadOnly}
           loading={isSaving}
         >
           Guardar Dictamen
         </CEIPOLButton>
       </div>
    </div>
  );
}

type PhotoAlbumProps = {
  beforeSweepWorkspace?: React.ReactNode;
  onDeletePhoto?: (id: string) => void;
  projectId?: string;
  onSaveAnalysisToCloud?: (
    content: string,
    attachedPhotos?: string[],
    summary?: string,
    metadata?: { reportEngineOutput?: boolean; source?: string }
  ) => Promise<void>;
  onReportReadinessGuidance?: (domains: string[]) => void;
};

const DELITOS_CATEGORIES = [
  { id: "homicidios", label: "Homicidios y Feminicidios" },
  { id: "fraude_extorsion", label: "Fraude y Extorsión" },
  { id: "robo_persona", label: "Robo a Persona / Transeúnte" },
  { id: "robo_casa", label: "Robo a Casa Habitación" },
  { id: "robo_negocio", label: "Robo a Negocio" },
  { id: "robo_vehicular", label: "Robo Vehicular" },
  { id: "robo_motocicleta", label: "Robo de Motocicleta" },
  { id: "robo_transporte", label: "Robo a Transporte Público" },
  { id: "cristalazo_autopartes", label: "Cristalazo y Autopartes" },
  { id: "otros", label: "Otros Delitos" }
];

const CRIME_SEMANTIC_MAP: Record<string, string> = {
  "robo a casa": "Robo a Casa Habitación",
  "robo a casa habitación": "Robo a Casa Habitación",
  "robo a casa habitacion": "Robo a Casa Habitación",
  "robo domiciliario": "Robo a Casa Habitación",
  "robo a domicilio": "Robo a Casa Habitación",

  "robo de vehiculo": "Robo Vehicular",
  "robo de vehículo": "Robo Vehicular",
  "robo vehicular": "Robo Vehicular",
  "robo automotor": "Robo Vehicular",

  "robo a transeunte": "Robo a Persona / Transeúnte",
  "robo a transeúnte": "Robo a Persona / Transeúnte",
  "robo a persona": "Robo a Persona / Transeúnte",
  "robo a personas": "Robo a Persona / Transeúnte"
};

const getNormalizedCrimeCategory = (rawCrime: string): string => {
  if (!rawCrime) {
    return "Delito No Especificado";
  }
  const normalizedKey = rawCrime.trim().toLowerCase();
  return CRIME_SEMANTIC_MAP[normalizedKey] || rawCrime;
};

const getCategoryForFilename = (filename: string): string => {
  const name = String(filename || "").toLowerCase();
  if (name.includes("homicidio") || name.includes("feminicidio")) return "homicidios";
  if (name.includes("cristalazo") || name.includes("autopartes")) return "cristalazo_autopartes";
  if (name.includes("casa") || name.includes("rch")) return "robo_casa";
  if (name.includes("negocio")) return "robo_negocio";
  if (name.includes("motocicleta")) return "robo_motocicleta";
  if (name.includes("vehicular") || name.includes("vehiculo")) return "robo_vehicular";
  if (name.includes("persona") || name.includes("transeunte") || name.includes("transeúnte")) return "robo_persona";
  if (name.includes("transporte")) return "robo_transporte";
  if (name.includes("fraude") || name.includes("extorsion") || name.includes("extorsión")) return "fraude_extorsion";
  return "otros";
};

const createSweepId = (sweep: any) => {
  const raw = [
    sweep?.engine || "unknown",
    sweep?.timestamp || sweep?.createdAt || sweep?.updatedAt || "no-time",
    sweep?.source || sweep?.type || "no-source",
  ].join("|");
  let hash = 0;
  for (let i = 0; i < raw.length; i += 1) {
    hash = (hash * 31 + raw.charCodeAt(i)) >>> 0;
  }
  return `sweep-${hash.toString(16)}`;
};

const dedupeSweeps = (sweeps: any[] = []) => {
  const seen = new Set<string>();
  const seenType = new Set<string>();
  return sweeps.filter((sweep) => {
    const uniqueSweepId = sweep?.uniqueSweepId || createSweepId(sweep);
    const sourceType = `${sweep?.engine || "unknown"}:${sweep?.source || sweep?.type || "unknown"}`;
    if (seen.has(uniqueSweepId) || seenType.has(sourceType)) return false;
    seen.add(uniqueSweepId);
    seenType.add(sourceType);
    sweep.uniqueSweepId = uniqueSweepId;
    return true;
  });
};

function SweepSummaryItemRow({ sweep, updateSweep }: { sweep: any; updateSweep: any }) {
  const [comments, setComments] = useState(sweep.comments || "");
  const [isSaved, setIsSaved] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    setComments(sweep.comments || "");
  }, [sweep.comments]);

  const handleSave = async () => {
    setIsSaving(true);
    try {
      await updateSweep(sweep.id, { comments });
      setIsSaved(true);
      setTimeout(() => setIsSaved(false), 2000);
    } catch (err) {
      console.error(err);
      alert("Error al guardar los ajustes.");
    } finally {
      setIsSaving(false);
    }
  };

  const relevanceColors = {
    Alta: "bg-red-500/10 text-red-400 border-red-500/30",
    Media: "bg-amber-500/10 text-amber-400 border-amber-500/30",
    Baja: "bg-blue-500/10 text-blue-400 border-blue-500/30",
    Nula: "bg-slate-500/10 text-slate-400 border-slate-500/30",
  };

  const statusColors = {
    Integrado: "bg-emerald-500/10 text-emerald-400 border-emerald-500/30",
    Pendiente: "bg-amber-500/10 text-amber-400 border-amber-500/30",
    Rechazado: "bg-red-500/10 text-red-400 border-red-500/30",
  };

  return (
    <div className="bg-slate-900/60 p-4 rounded-xl border border-slate-800 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="font-black text-slate-100 text-xs tracking-wide">
            📡 Motor: {sweep.engine}
          </span>
          <span className={`text-[10px] px-1.5 py-0.5 rounded-full border ${relevanceColors[sweep.relevance as keyof typeof relevanceColors] || relevanceColors.Baja}`}>
            Relevancia: {sweep.relevance}
          </span>
          <span className="text-[10px] bg-slate-850 text-slate-300 px-1.5 py-0.5 rounded-full border border-slate-700">
            {sweep.type === "Directa" ? "⚡ Integración Directa" : "🧠 Contextualizado"}
          </span>
        </div>
        <span className={`text-[10px] px-2 py-0.5 rounded-md border ${statusColors[sweep.status as keyof typeof statusColors] || statusColors.Pendiente}`}>
          ● {sweep.status}
        </span>
      </div>

      <div className="bg-slate-950/40 p-2.5 rounded-lg border border-slate-850 text-[11px] text-slate-300 max-h-[80px] overflow-y-auto font-mono whitespace-pre-wrap">
        {sweep.extractedData}
      </div>

      <div className="flex items-end gap-3 pt-1">
        <div className="flex-1 space-y-1">
          <label className="text-[10px] text-slate-400 uppercase tracking-wider font-bold">
            ✍️ Ajustes y Contextualización del Analista
          </label>
          <textarea
            value={comments}
            onChange={(e) => setComments(e.target.value)}
            placeholder="Agregue consideraciones tácticas, exclusiones o notas que la IA deba tomar en cuenta para el análisis general..."
            className="w-full text-xs bg-slate-950 border border-slate-800 rounded-lg p-2 text-slate-100 focus:outline-none focus:border-sky-500 min-h-[50px] resize-y"
          />
        </div>
        <CEIPOLButton
          variant="primary"
          size="sm"
          loading={isSaving}
          disabled={comments === (sweep.comments || "")}
          onClick={handleSave}
        >
          {isSaving
            ? "Guardando..."
            : isSaved
            ? "✓ Guardado"
            : "💾 Guardar Ajustes"}
        </CEIPOLButton>
      </div>
    </div>
  );
}

export function PhotoAlbum({
  beforeSweepWorkspace,
  onDeletePhoto,
  projectId,
  onSaveAnalysisToCloud,
  onReportReadinessGuidance,
}: PhotoAlbumProps = {}) {
  const { user, refreshUser } = useAuth();
  const {
    project,
    album: sharedAlbum,
    selectedIds,
    analysisResult,
    togglePhotoSelection,
    selectAllPhotos,
    clearSelection,
    setAnalysisResult,
    updatePhotoMeta,
    updatePhotoCoordinates,
    updatePhotoRelationship,
    removePhotoFromAlbum,
    removeAllPhotosFromAlbum,
    documents: sharedDocuments,
    uploadDocument,
    removeDocument,
    saveCustomDocument,
    isReadOnly,
    markAsPrinted,
    uploadAndAddPhoto,
    createGeographicEntity,
    datosGobMxResult, // <-- Obtener del contexto
    setDatosGobMxResult,
    softDeleteDoc,
    savePhotoContextualization,
    applyPhotoReviewResult,
    updateProjectDetails,
    saveHumanHypothesis,
    loadProject,
    registerSweep,
    reloadDenueAnalyticalWorkflow,
    updateSweep,
    setActiveSweepForModal,
    logAuditAction,
  } = useProject();

  const rawAlbum = useMemo(() => perfiladorEvidence(sharedAlbum), [sharedAlbum]);
  const documents = useMemo(() => perfiladorEvidence(sharedDocuments), [sharedDocuments]);

  // 1. Auditoría y validación de Street View (Gobernanza FIX-GEO-01)
  const streetViewValidation = useMemo(() => {
    const svPhotos = (rawAlbum || []).filter((p: any) =>
      p.tipo === "STREET_VIEW" ||
      p.tipo === "REMOTE_STREET_VIEW" ||
      p.evidenceType === "VIRTUAL_STREET_VIEW"
    );

    const getStatus = (count: number) => {
      if (count === 0) return "EMPTY";
      if (count < 2) return "INSUFFICIENT";
      if (count > 4) return "CAPPED";
      return "VALID";
    };

    const hideouts = svPhotos.filter((p: any) => p.streetViewCategory === "hideout");
    const graffitis = svPhotos.filter((p: any) => p.streetViewCategory === "graffiti");
    const denues = svPhotos.filter((p: any) => p.streetViewCategory === "denue_interest");

    return {
      hideout: {
        count: hideouts.length,
        status: getStatus(hideouts.length),
        photos: hideouts,
        label: "Lugares de acecho o escondite",
      },
      graffiti: {
        count: graffitis.length,
        status: getStatus(graffitis.length),
        photos: graffitis,
        label: "Grafitis de pandillas",
      },
      denue_interest: {
        count: denues.length,
        status: getStatus(denues.length),
        photos: denues,
        label: "Puntos de interés DENUE",
      },
    };
  }, [rawAlbum]);

  // 2. Normalización de fotos del Álbum al vuelo (Gobernanza FIX-GEO-01)
  const normalizedAlbum = useMemo(() => {
    if (!rawAlbum) return [];

    // Conservar todas las fotos de usuario intactas
    const userPhotos = rawAlbum.filter((p: any) => {
      const isStreetView =
        p.tipo === "STREET_VIEW" ||
        p.tipo === "REMOTE_STREET_VIEW" ||
        p.evidenceType === "VIRTUAL_STREET_VIEW";
      const isAnalyticalSweep = typeof p.tipo === "string" && p.tipo.startsWith("Barrido");
      return !isStreetView && !isAnalyticalSweep;
    });

    const hideouts = streetViewValidation.hideout.photos;
    const graffitis = streetViewValidation.graffiti.photos;
    const denues = streetViewValidation.denue_interest.photos;

    // Otras fotos Street View que no pertenezcan a las categorías principales
    const otherSvs = rawAlbum.filter((p: any) => 
      (p.tipo === "STREET_VIEW" || p.tipo === "REMOTE_STREET_VIEW" || p.evidenceType === "VIRTUAL_STREET_VIEW") &&
      !["hideout", "graffiti", "denue_interest"].includes(p.streetViewCategory)
    );

    const seenEvidenceIds = new Set<string>();
    return [...userPhotos, ...hideouts, ...graffitis, ...denues, ...otherSvs].filter((photo: any) => {
      const stableId = photo?.evidenceId || photo?.id;
      if (!stableId) return true;
      if (seenEvidenceIds.has(stableId)) return false;
      seenEvidenceIds.add(stableId);
      return true;
    });
  }, [rawAlbum, streetViewValidation]);

  // Sobrescribir "album" local para que todo el componente herede las reglas gobernadas
  const album: AlbumPhoto[] = useMemo(() => sortGeographicEvidence(normalizedAlbum.filter(photo => !photo.replacedByInitialPhotoId), project?.canonicalGeography), [normalizedAlbum, project?.canonicalGeography]);
  const additionalPhotoEvidence = useMemo(
    () => album.filter(isAdditionalPhotoEvidence),
    [album]
  );
  const geometricPhotoEvidence = useMemo(
    () => album.filter((photo) => !isAdditionalPhotoEvidence(photo)),
    [album]
  );

  const [activeDelitos, setActiveDelitos] = useState<string[]>(DELITOS_CATEGORIES.map(d => d.id));
  const [incidents, setIncidents] = useState<any[]>([]);
  const [isCheckingIncidencia, setIsCheckingIncidencia] = useState(false);
  const [delitoText, setDelitoText] = useState("");

  useEffect(() => {
    if (project) {
      if (project.contextoIncidencia) {
        setDelitoText(project.contextoIncidencia);
      }
      if (project.delitosSeleccionados && project.delitosSeleccionados.length > 0) {
        setActiveDelitos(project.delitosSeleccionados);
      }
      if ((project as any).incidents && Array.isArray((project as any).incidents)) {
        setIncidents((project as any).incidents);
      } else {
        setIncidents([]);
      }

      if (project.sweeps && Array.isArray(project.sweeps)) {
        const sweeps = project.sweeps;
        const hasSweep = (engineKeyword: string) => 
          sweeps.some((s: any) => s.engine?.toLowerCase().includes(engineKeyword) && s.status === "Integrado");
        
        setSelectedAnnexes({
          mapInteractive: true,
          mapDensity: true,
          mapMobility: true,
          mapAttractors: true,
          mapPredictive: true,
          chartTemporal: true,
          chartTopology: true,
          chartEnvironmental: true,
          chartPrediction: true,
          sweepDenue: hasSweep("denue") || hasSweep("inegi"),
          sweepIncidencia: hasSweep("incidencia") || hasSweep("delitos"),
          sweepRepuve: hasSweep("vehicular") || hasSweep("repuve"),
          sweepRnpdno: hasSweep("desaparecidos") || hasSweep("rnpdno"),
          sweepMultimodal: hasSweep("multimodal"),
          sweepCifa: hasSweep("cifa"),
          graphConnections: true,
          includeOsintAppendix: false,
        });
      } else {
        setSelectedAnnexes({
          mapInteractive: true,
          mapDensity: true,
          mapMobility: true,
          mapAttractors: true,
          mapPredictive: true,
          chartTemporal: true,
          chartTopology: true,
          chartEnvironmental: true,
          chartPrediction: true,
          sweepDenue: false,
          sweepIncidencia: false,
          sweepRepuve: false,
          sweepRnpdno: false,
          sweepMultimodal: false,
          sweepCifa: false,
          graphConnections: true,
          includeOsintAppendix: false,
        });
      }
    }
  }, [project]);



  const [error, setError] = useState<string | null>(null);
  const [incidenceError, setIncidenceError] = useState<string | null>(null);
  const [savingPhotoId, setSavingPhotoId] = useState<string | null>(null);
  const [deleteModal, setDeleteModal] = useState<{
    isOpen: boolean;
    type: "Proyecto" | "Fotografía" | "Documento";
    id: string;
    projectId?: string;
  } | null>(null);
  const [deleteReason, setDeleteReason] = useState("");
  const [imageDeleteFlow, setImageDeleteFlow] = useState<{
    isOpen: boolean;
    photo: any;
    step: 1 | 2;
  } | null>(null);
  const [temporaryCintilla, setTemporaryCintilla] = useState<{
    id: string;
    url: string;
    lat: number;
    lng: number;
    heading: number;
    pitch: number;
    comentario: string;
    streetViewCategory: "hideout" | "graffiti" | "denue_interest" | "other";
  }[]>([]);
  const [mapTemporaryCintilla, setMapTemporaryCintilla] = useState<{
    id: string;
    url: string;
    lat: number;
    lng: number;
    geometryType: "POLYGON" | "LINE";
    captureContext: "vertex_add" | "vertex_edit";
    targetPhotoId?: string;
    comentario: string;
    streetViewCategory: "hideout" | "graffiti" | "denue_interest" | "other";
  }[]>([]);
  const [isCapturingMap, setIsCapturingMap] = useState(false);
  const [mapConfirmModal, setMapConfirmModal] = useState<{
    isOpen: boolean;
  } | null>(null);

  // --- MÓDULO STREET VIEW EVIDENCE GOVERNANCE v2.1 ---
  const [svFlowTarget, setSvFlowTarget] = useState<{ lat: number; lng: number } | null>(null);
  const [isSvModal1Open, setIsSvModal1Open] = useState(false);
  const [isSvModal2Open, setIsSvModal2Open] = useState(false);
  const [isSvPickerOpen, setIsSvPickerOpen] = useState(false);

  const handleStartStreetViewFlow = useCallback((poiOrLat: any, legacyLng?: number) => {
    let targetLat = 0;
    let targetLng = 0;
    if (poiOrLat && typeof poiOrLat === "object" && typeof poiOrLat.lat === "number") {
      targetLat = poiOrLat.lat;
      targetLng = poiOrLat.lng;
    } else if (typeof poiOrLat === "number" && typeof legacyLng === "number") {
      targetLat = poiOrLat;
      targetLng = legacyLng;
    } else if (poiOrLat && typeof poiOrLat.lat === "number") {
      targetLat = Number(poiOrLat.lat);
      targetLng = Number(poiOrLat.lng);
    }

    if (targetLat !== 0 && targetLng !== 0) {
      setSvFlowTarget({ lat: targetLat, lng: targetLng });
      setIsSvModal1Open(true);
    }
  }, []);

  const handleConfirmSvModal1 = useCallback(() => {
    setIsSvModal1Open(false);
    setIsSvModal2Open(true);
  }, []);

  const handleAcceptSvModal2 = useCallback((acceptance: { acceptedTerms: boolean; acceptedAt: number; acceptedBy: string }) => {
    setIsSvModal2Open(false);
    setIsSvPickerOpen(true);
  }, []);

  const handleCompleteStreetViewCapture = useCallback(async (payload: StreetViewCapturePayload) => {
    setIsSvPickerOpen(false);
    try {
      const albumPhoto = mapStreetViewToAlbumPhoto(payload);
      if (uploadAndAddPhoto) {
        const blobRes = await fetch(albumPhoto.previewUrl);
        const blob = await blobRes.blob();
        const file = new File([blob], `Remote_StreetView_${Date.now()}.jpg`, { type: "image/jpeg" });

        await uploadAndAddPhoto(file, albumPhoto.lat!, albumPhoto.lng!, {
          tipo: albumPhoto.tipo,
          comentario: albumPhoto.comentario,
          gpsSource: albumPhoto.gpsSource,
          validado: true,
          isIndependentPoi: true,
          evidenceOrigin: albumPhoto.evidenceOrigin,
          collectionMethod: albumPhoto.collectionMethod,
          evidenceCategoryClass: albumPhoto.evidenceCategoryClass,
          sourceProvider: albumPhoto.sourceProvider,
          confidenceLevel: albumPhoto.confidenceLevel,
          confidencePercentage: albumPhoto.confidencePercentage,
          confidenceFactors: albumPhoto.confidenceFactors,
          streetViewCategory: albumPhoto.streetViewCategory,
          streetViewSource: albumPhoto.streetViewSource,
          streetViewMetadata: albumPhoto.streetViewMetadata,
          humanValidationStatus: albumPhoto.humanValidationStatus,
          validationSource: albumPhoto.validationSource,
          lineage: albumPhoto.lineage,
          lineageStatus: albumPhoto.lineageStatus,
          aiAnalyticalOutput: albumPhoto.aiAnalyticalOutput,
        } as any);
        alert("Evidencia remota Street View v2.1 incorporada exitosamente al expediente.");
      }
    } catch (err: any) {
      console.error("STREETVIEW_CAPTURE_ERROR", err);
      const code = err?.code || "SV_CAPTURE_001";
      const component = err?.component || "PhotoAlbum";
      const endpoint = err?.endpoint || "/api/proxy-image";
      const message = err?.message || "Google rechazó la imagen solicitada";
      alert(
        `ERROR STREET VIEW\n\nCódigo: ${code}\nComponente: ${component}\nEndpoint: ${endpoint}\nDetalle: ${message}`
      );
    } finally {
      setSvFlowTarget(null);
    }
  }, [uploadAndAddPhoto]);

  const handleCompleteMultipleStreetViewCaptures = useCallback(async (payloads: StreetViewCapturePayload[]) => {
    setIsSvPickerOpen(false);
    try {
      let savedCount = 0;
      for (const payload of payloads) {
        const albumPhoto = mapStreetViewToAlbumPhoto(payload);
        if (uploadAndAddPhoto) {
          const blobRes = await fetch(albumPhoto.previewUrl);
          const blob = await blobRes.blob();
          const file = new File([blob], `Remote_StreetView_${Date.now()}_${savedCount}.jpg`, { type: "image/jpeg" });

          await uploadAndAddPhoto(file, albumPhoto.lat!, albumPhoto.lng!, {
            tipo: albumPhoto.tipo,
            comentario: albumPhoto.comentario,
            gpsSource: albumPhoto.gpsSource,
            validado: true,
            isIndependentPoi: true,
            evidenceOrigin: albumPhoto.evidenceOrigin,
            collectionMethod: albumPhoto.collectionMethod,
            evidenceCategoryClass: albumPhoto.evidenceCategoryClass,
            sourceProvider: albumPhoto.sourceProvider,
            confidenceLevel: albumPhoto.confidenceLevel,
            confidencePercentage: albumPhoto.confidencePercentage,
            confidenceFactors: albumPhoto.confidenceFactors,
            streetViewCategory: albumPhoto.streetViewCategory,
            streetViewSource: albumPhoto.streetViewSource,
            streetViewMetadata: albumPhoto.streetViewMetadata,
            humanValidationStatus: albumPhoto.humanValidationStatus,
            validationSource: albumPhoto.validationSource,
            lineage: albumPhoto.lineage,
            lineageStatus: albumPhoto.lineageStatus,
            aiAnalyticalOutput: albumPhoto.aiAnalyticalOutput,
          } as any);
          savedCount++;
        }
      }
      alert(`Barrido Asistido Multicapa completado con éxito: ${savedCount} imágenes incorporadas al expediente.`);
    } catch (err: any) {
      console.error("STREETVIEW_CAPTURE_ERROR", err);
      const code = err?.code || "SV_CAPTURE_001";
      const component = err?.component || "PhotoAlbum";
      const endpoint = err?.endpoint || "/api/proxy-image";
      const message = err?.message || "Google rechazó la imagen solicitada";
      alert(
        `ERROR STREET VIEW\n\nCódigo: ${code}\nComponente: ${component}\nEndpoint: ${endpoint}\nDetalle: ${message}`
      );
    } finally {
      setSvFlowTarget(null);
    }
  }, [uploadAndAddPhoto]);

  const handleCandidateCapture = useCallback((
    lat: number,
    lng: number,
    context: { geometryType: "POLYGON" | "LINE"; captureContext: "vertex_add" | "vertex_edit"; previousPhotoId?: string }
  ) => {
    const apiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY ?? "";
    if (!apiKey) {
      alert("Google Maps no está disponible porque falta NEXT_PUBLIC_GOOGLE_MAPS_API_KEY.");
      return;
    }
    const staticUrl = `https://maps.googleapis.com/maps/api/staticmap?center=${lat},${lng}&zoom=17&size=600x400&maptype=hybrid&markers=color:red%7C${lat},${lng}&key=${apiKey}`;

    const newCapture = {
      id: `temp-map-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      url: staticUrl,
      lat,
      lng,
      geometryType: context.geometryType,
      captureContext: context.captureContext,
      targetPhotoId: context.previousPhotoId,
      comentario: "",
      streetViewCategory: "other" as const
    };

    setMapTemporaryCintilla(prev => [...prev, newCapture]);
  }, []);

  const [aiProfile, setAiProfile] = useState<string | null>(null);
  const [editableProfile, setEditableProfile] = useState<string>("");
  const [isGeneratingAI, setIsGeneratingAI] = useState(false);
  const [generationLogs, setGenerationLogs] = useState<string[]>([]);
  const [generationChapter, setGenerationChapter] = useState<number>(0);
  const [isSweepsListExpanded, setIsSweepsListExpanded] = useState(true);
  const [isSavingAnalysis, setIsSavingAnalysis] = useState(false);
  const [showReportPreflightModal, setShowReportPreflightModal] = useState(false);
  const [reportReadinessGuidanceActive, setReportReadinessGuidanceActive] = useState(false);
  const [hasSavedAnalysis, setHasSavedAnalysis] = useState(false);
  const [activeReportTab, setActiveReportTab] = useState<"institutional" | "edit" | "preview">("institutional");
  const [showLegacyReportTools, setShowLegacyReportTools] = useState(false);
  const [previewPageIdx, setPreviewPageIdx] = useState<number>(0);
  const [kernelState, setKernelState] = useState(ReportEngineKernel.getState());
  const [showHistoryModal, setShowHistoryModal] = useState(false);
  const [historyDossiers, setHistoryDossiers] = useState<any[]>([]);
  const [isLoadingHistory, setIsLoadingHistory] = useState(false);
  const [showInstitutionalReportHistory, setShowInstitutionalReportHistory] = useState(false);
  const [institutionalReportPackages, setInstitutionalReportPackages] = useState<InstitutionalReportPackageManifest[]>([]);
  const [isLoadingInstitutionalReportHistory, setIsLoadingInstitutionalReportHistory] = useState(false);
  const institutionalGenerationInFlightRef = useRef(false);
  const [isSavingExpediente, setIsSavingExpediente] = useState(false);

  useEffect(() => {
    return ReportEngineKernel.subscribe((s) => {
      setKernelState(s);
    });
  }, []);
  const [clickCoords, setClickCoords] = useState<{ x: number; y: number } | null>(null);
  const [showConfigModal, setShowConfigModal] = useState(false);
  const [denueDataConfirm, setDenueDataConfirm] = useState<ProductiveSourceConfirmation | null>(null);
  const [showReportModal, setShowReportModal] = useState(false);
  const [reportExportError, setReportExportError] = useState<string | null>(null);
  const getDynamicModalStyle = (_estimatedW = 950, _estimatedH = 600) => ({
    position: "fixed" as const, top: "50%", left: "50%", transform: "translate(-50%, -50%)", margin: 0
  });
  const handleAddMapPoint = async (lat: number, lng: number, details: { name: string; isIndependentPoi: boolean; isVertex: boolean }) => {
    if (isReadOnly) return;
    try {
      if (createGeographicEntity) {
        await createGeographicEntity({
          lat,
          lng,
          type: details.isIndependentPoi ? "POI" : "VERTEX",
          name: details.name,
          comentario: details.name || (details.isIndependentPoi ? "POI creado desde mapa." : "Vértice de trazado."),
          isIndependentPoi: details.isIndependentPoi,
          isVertex: details.isVertex,
        });
      }
    } catch (err: any) {
      const errorMsg = err?.message || (typeof err === "string" ? err : err?.code || "Error desconocido al agregar punto geográfico");
      alert("Error al agregar punto geográfico: " + errorMsg);
    }
  };
  const [preparedInstitutionalReport,setPreparedInstitutionalReport]=useState<InstitutionalReportPackageManifest|null>(null);
  const [reportGenerationBusy,setReportGenerationBusy]=useState(false);
  const [isPreparingGeoint,setIsPreparingGeoint]=useState(false);
  const [requestedReportFormat,setRequestedReportFormat]=useState<'PDF'|'WORD'|null>(null);
  useEffect(()=>setPreparedInstitutionalReport(null),[projectId]);
  const [reportGenerationMeta, setReportGenerationMeta] = useState<{ date: string; time: string; user: string } | null>(null);
  const [datasetReport, setDatasetReport] = useState<any | null>(null);
  const [isValidatingDataset, setIsValidatingDataset] = useState(false);

  const fetchReport = useCallback(async () => {
    setIsValidatingDataset(true);
    try {
      const res = await fetch("/api/validate-crime-dataset");
      if (res.ok) {
        const json = await res.json();
        if (json.success && json.report) {
          setDatasetReport(json.report);
        }
      }
    } catch (e) {
      console.error("Error fetching crime dataset validation:", e);
    } finally {
      setIsValidatingDataset(false);
    }
  }, []);

  useEffect(() => {
    fetchReport();
  }, [fetchReport]);


  const analysisRadius = perfiladorInterestRadius(project);
  const [qaIteration, setQaIteration] = useState(0);
  const [aiQuestionsList, setAiQuestionsList] = useState<string[]>([]);
  const [userAnswersMap, setUserAnswersMap] = useState<Record<number, string>>({});
  const [focusAreas, setFocusAreas] = useState<string[]>([]);

  const [isRefining, setIsRefining] = useState(false);
  const [profileRiskLevel, setProfileRiskLevel] = useState<
    "bajo" | "medio" | "alto" | null
  >(null);
  const [analysisPolygon, setAnalysisPolygon] = useState<{ lat: number; lng: number }[]>([]);
  const [manualPois, setManualPois] = useState<{ lat: number; lng: number; label?: string }[]>([]);
  const [visionData, setVisionData] = useState<Record<string, { faces: { count: number; headwear: boolean }; extractedText: string }>>({});
  const [debugData, setDebugData] = useState<any>(null);
  const [docFiles, setDocFiles] = useState<File[]>([]);
  const [docContext, setDocContext] = useState("");
  const [isUploadingDoc, setIsUploadingDoc] = useState(false);
  const [docUploadError, setDocUploadError] = useState<string | null>(null);
  const pendingEvidenceState=usePendingProjectEvidenceState(user?.id?String(user.id):null,project?.id||projectId||null);
  const attachmentDraft=useProjectAttachmentDraft({actorId:user?.id?String(user.id):null,projectId:project?.id||projectId||null,
    files:docFiles,context:docContext,setFiles:setDocFiles,setContext:setDocContext,setError:setDocUploadError,onRestore:()=>setIsDocContextAudited(false)});
  const sweepBusyRef=useRef(false);
  const pendingEvidenceCount=pendingEvidenceState.count;
  const workflow=usePerfiladorWorkflow();
  const localContextPending=Boolean(workflow?.localPending.album);
  const localPlanningPending=Boolean(workflow?.localPending.objective);
  const [photoContextVisited,setPhotoContextVisited]=useState<string[]>([]);
  const [reportFailureTarget,setReportFailureTarget]=useState('');
  const ingestionPending=pendingEvidenceCount===undefined||pendingEvidenceCount>0||docFiles.length>0||isUploadingDoc||localContextPending;
  const setWorkflowLocalPending=workflow?.setLocalPending;
  useEffect(()=>{if(!setWorkflowLocalPending)return;const pending=pendingEvidenceCount===undefined||pendingEvidenceCount>0||docFiles.length>0||isUploadingDoc;setWorkflowLocalPending(previous=>{const next={...previous};if(pending)next.capture='Hay archivos seleccionados o capturas pendientes de guardar.';else delete next.capture;return previous.capture===next.capture?previous:next;});},[pendingEvidenceCount,docFiles.length,isUploadingDoc,setWorkflowLocalPending]);

  const [isRefiningDoc, setIsRefiningDoc] = useState(false);
  const [docSuggestions, setDocSuggestions] = useState("");
  const [isAuditingDoc, setIsAuditingDoc] = useState(false);
  const [mapSnapshots, setMapSnapshots] = useState<{ title: string; dataUrl: string }[]>([]);
  const [listeningField, setListeningField] = useState<string | null>(null);
  const recognitionRef = useRef<any | null>(null);
  const lastTranscriptRef = useRef<string>("");
  const [isValidatingPhotos, setIsValidatingPhotos] = useState(false);
  const [docAuditScore, setDocAuditScore] = useState<number | null>(null);
  const [analysisAuditScore, setAnalysisAuditScore] = useState<number | null>(null);

  const [isGeneratingSummary, setIsGeneratingSummary] = useState(false);
  const [reportSummary, setReportSummary] = useState("");
  const [reportNumber, setReportNumber] = useState("");
  const [isApprovingReportAnalysis, setIsApprovingReportAnalysis] = useState(false);
  const visibleNumeroExpediente = useMemo(
    () => resolveVisibleNumeroExpediente(project),
    [project?.numeroExpediente, project?.ceipolId]
  );

  const [isHypothesisValidatedInWorkspace, setIsHypothesisValidatedInWorkspace] = useState(false);
  const [selectedAnnexes, setSelectedAnnexes] = useState({
    mapInteractive: true,
    mapDensity: true,
    mapMobility: true,
    mapAttractors: true,
    mapPredictive: true,
    chartTemporal: true,
    chartTopology: true,
    chartEnvironmental: true,
    chartPrediction: true,
    sweepDenue: true,
    sweepIncidencia: true,
    sweepRepuve: true,
    sweepRnpdno: true,
    sweepMultimodal: true,
    sweepCifa: true,
    graphConnections: true,
    includeOsintAppendix: false,
  });

  const [sweepsComments, setSweepsComments] = useState("");
  const reportReadyAssessment = useMemo(() => {
    const liveProject = {
      ...(project || {}),
      album,
      photoEvidence: (project as any)?.photoEvidence || album,
      documents,
      analysisOutputs: (project as any)?.analysisOutputs || (analysisResult as any)?.analysisOutputs || [],
      findings: (project as any)?.findings || (analysisResult as any)?.findings || [],
    };
    return assessReportReadiness(liveProject);
  }, [project, album, documents, analysisResult]);
  const reportAnalysisCandidates = useMemo(() => {
    return [
      ...(((project as any)?.analysisOutputs || []) as any[]),
      ...(((project as any)?.aiAnalyticalOutputs || []) as any[]),
      ...(((project as any)?.analyses || []) as any[]),
      ...(((analysisResult as any)?.analysisOutputs || []) as any[]),
      ...(((analysisResult as any)?.aiAnalyticalOutputs || []) as any[]),
      ...(((analysisResult as any)?.analyses || []) as any[]),
    ].filter((item) => item && item.usedInReport !== false);
  }, [project, analysisResult]);
  const acceptedReportAnalysisCount = useMemo(() => {
    return reportAnalysisCandidates.filter((item: any) => {
      const supported = item.lineageStatus === "SUPPORTED" || item.lineageStatus === "PARTIALLY_SUPPORTED";
      const reviewed = item.validationStatus === "APPROVED" || item.humanValidationStatus === "APPROVED";
      return supported && reviewed;
    }).length;
  }, [reportAnalysisCandidates]);
  const pendingReportAnalysisCount=useMemo(()=>reportAnalysisCandidates.filter((item:any)=>!['APPROVED'].includes(item.humanValidationStatus||item.validationStatus)).length,[reportAnalysisCandidates]);
  const institutionalAnalysisEvidenceIds = useMemo(() => {
    return collectInstitutionalAnalysisEvidenceIds({ project, album, documents, analysisResult });
  }, [project, album, documents, analysisResult]);
  const institutionalAnalysisFindingIds = useMemo(() => {
    return collectInstitutionalAnalysisFindingIds({ project, analysisResult });
  }, [project, analysisResult]);
  const institutionalProducts = useMemo(
    () => buildInstitutionalProductsViewModel(reportReadyAssessment, project),
    [reportReadyAssessment, project]
  );
  const showInstitutionalAnalysisCreationTrigger = useMemo(() => shouldShowInstitutionalAnalysisCreationTrigger(
    reportReadyAssessment,
    { candidateCount: reportAnalysisCandidates.length, acceptedCount: acceptedReportAnalysisCount, isReadOnly }
  ), [reportReadyAssessment, reportAnalysisCandidates.length, acceptedReportAnalysisCount, isReadOnly]);
  useEffect(() => {
    console.info("[REPORT READY]", {
      projectId: projectId || project?.id || reportReadyAssessment.projectId,
      readyForInstitutionalReport: institutionalProducts.readyForInstitutionalReport,
      hasInstitutionalIdentity: institutionalProducts.hasInstitutionalIdentity,
      geographyReady: reportReadyAssessment.geographyReady,
      hypothesisReady: reportReadyAssessment.hypothesisReady,
      evidenceReady: reportReadyAssessment.evidenceReady,
      findingsReady: reportReadyAssessment.findingsReady,
      analysisReady: reportReadyAssessment.analysisReady,
      lineageReady: reportReadyAssessment.lineageReady,
      humanValidationReady: reportReadyAssessment.humanValidationReady,
      forensicIntegrityReady: reportReadyAssessment.forensicIntegrityReady,
      sourceIntegrityReady: reportReadyAssessment.sourceIntegrityReady,
      blockingReasonCodes: reportReadyAssessment.blockingReasons.map((reason: any) => reason.code),
      unresolvedItemCodes: reportReadyAssessment.unresolvedItems.map((reason: any) => reason.code),
    });
  }, [projectId, project?.id, reportReadyAssessment, institutionalProducts.readyForInstitutionalReport, institutionalProducts.hasInstitutionalIdentity]);
  useEffect(() => {
    console.info("[REPORT ANALYSIS READINESS]", {
      projectId: projectId || project?.id || reportReadyAssessment.projectId,
      candidateCount: reportAnalysisCandidates.length,
      acceptedCount: acceptedReportAnalysisCount,
      candidates: reportAnalysisCandidates.map((item: any) => ({
        id: item.outputId || item.analysisId || item.id || null,
        outputType: item.outputType || null,
        acquisitionMode: item.acquisitionMode || null,
        validationStatus: item.validationStatus || item.humanValidationStatus || null,
        lineageStatus: item.lineageStatus || null,
        supported: item.lineageStatus === "SUPPORTED" || item.lineageStatus === "PARTIALLY_SUPPORTED",
        reviewed: item.validationStatus === "APPROVED" || item.humanValidationStatus === "APPROVED",
        hasEvidenceRefs: Array.isArray(item.evidenceIds) && item.evidenceIds.length > 0,
        hasFindingRefs: Array.isArray(item.findingIds) && item.findingIds.length > 0,
        hasLineage: Array.isArray(item.lineage) && item.lineage.length > 0,
      })),
    });
  }, [projectId, project?.id, reportReadyAssessment.projectId, reportAnalysisCandidates, acceptedReportAnalysisCount]);
  useEffect(() => {
    console.info("[INSTITUTIONAL ANALYSIS CTA]", {
      projectId: projectId || project?.id || reportReadyAssessment.projectId,
      visible: showInstitutionalAnalysisCreationTrigger,
      evidenceReady: reportReadyAssessment.evidenceReady,
      findingsReady: reportReadyAssessment.findingsReady,
      analysisReady: reportReadyAssessment.analysisReady,
      candidateCount: reportAnalysisCandidates.length,
      acceptedCount: acceptedReportAnalysisCount,
      blockingConditionCodes: [
        ...reportReadyAssessment.blockingReasons.map((reason: any) => reason.code),
        ...reportReadyAssessment.unresolvedItems.map((reason: any) => reason.code),
      ],
    });
  }, [projectId, project?.id, reportReadyAssessment, showInstitutionalAnalysisCreationTrigger, reportAnalysisCandidates.length, acceptedReportAnalysisCount]);

  const buildValidatorIdentity = useCallback(() => {
    if (!user) return null;
    const identity: any = {};
    if (user.id != null && String(user.id).trim()) identity.id = user.id;
    if (user.username && user.username.trim()) identity.username = user.username.trim();
    if (user.name && user.name.trim()) identity.name = user.name.trim();
    return Object.keys(identity).length > 0 ? identity : null;
  }, [user]);

  const handleApproveReportAnalysis = useCallback(async () => {
    if (isReadOnly || reportAnalysisCandidates.length === 0) return;
    setIsApprovingReportAnalysis(true);
    try {
      const validation = {
        validatedAt: new Date().toISOString(),
        validatedBy: buildValidatorIdentity(),
      };
      const approvedAnalysisOutputs = compactReportAnalysisOutputs(reportAnalysisCandidates.map((item: any) =>
        (item.humanValidationStatus==='APPROVED'||item.validationStatus==='APPROVED')?item:item.acquisitionMode === "AI_GENERATED" || item.epistemicClass === "AI_GENERATED"
          ? approveAiAnalyticalOutput(item, validation)
          : approveReportAnalysisOutput(item, validation)
      ));
      const nextAnalysisResult = {
        ...((analysisResult as any) || {}),
        analysisOutputs: approvedAnalysisOutputs,
      };
      setAnalysisResult(nextAnalysisResult as any);
      await updateProjectDetails({
        analysisOutputs: approvedAnalysisOutputs,
      } as any);
    } catch (err: any) {
      setError(err?.message || "No fue posible confirmar la revisión humana del análisis.");
    } finally {
      setIsApprovingReportAnalysis(false);
    }
  }, [isReadOnly, reportAnalysisCandidates, analysisResult, setAnalysisResult, updateProjectDetails, buildValidatorIdentity]);

  const handleCreateInstitutionalAnalysis = useCallback(async () => {
    if (isReadOnly || acceptedReportAnalysisCount > 0) return;
    setIsApprovingReportAnalysis(true);
    try {
      if (institutionalAnalysisEvidenceIds.length === 0 || institutionalAnalysisFindingIds.length === 0) {
        const reasonCode = "INSTITUTIONAL_ANALYSIS_CANONICAL_REFS_INSUFFICIENT";
        console.error("[INSTITUTIONAL ANALYSIS CREATE BLOCKED]", {
          projectId: project?.id || projectId || reportReadyAssessment.projectId,
          evidenceRefCount: institutionalAnalysisEvidenceIds.length,
          findingRefCount: institutionalAnalysisFindingIds.length,
          reasonCode,
        });
        throw new Error("No existen referencias canónicas suficientes para crear el análisis institucional.");
      }
      const output = createInstitutionalReviewedAnalysisOutput({
        projectId: String(project?.id || projectId || "UNAVAILABLE"),
        geographyId: (project as any)?.geographyId || (project as any)?.canonicalGeography?.geographyId || null,
        geographyType: (project as any)?.canonicalGeography?.type || (project as any)?.geometryType || null,
        evidenceIds: institutionalAnalysisEvidenceIds,
        findingIds: institutionalAnalysisFindingIds,
        sourceReferences: ["src/components/PhotoAlbum.tsx:handleCreateInstitutionalAnalysis"],
        validatedAt: new Date().toISOString(),
        validatedBy: buildValidatorIdentity(),
      });
      const approvedAnalysisOutputs = [
        ...reportAnalysisCandidates
          .filter((item: any) => (item.outputId || item.analysisId || item.id) !== output.outputId)
          .map((item: any) => ({ ...item, usedInReport: false })),
        output,
      ];
      const compactAnalysisOutputs = compactReportAnalysisOutputs(approvedAnalysisOutputs);
      const nextAnalysisResult = {
        ...((analysisResult as any) || {}),
        analysisOutputs: compactAnalysisOutputs,
      };
      setAnalysisResult(nextAnalysisResult as any);
      await updateProjectDetails({
        analysisOutputs: compactAnalysisOutputs,
      } as any);
      console.info("[INSTITUTIONAL ANALYSIS CREATED]", {
        projectId: project?.id || projectId || reportReadyAssessment.projectId,
        evidenceRefCount: institutionalAnalysisEvidenceIds.length,
        findingRefCount: institutionalAnalysisFindingIds.length,
        analysisOutputCount: compactAnalysisOutputs.length,
        candidateCount: compactAnalysisOutputs.length,
        acceptedCount: compactAnalysisOutputs.filter((item: any) => {
          const supported = item.lineageStatus === "SUPPORTED" || item.lineageStatus === "PARTIALLY_SUPPORTED";
          const reviewed = item.validationStatus === "APPROVED" || item.humanValidationStatus === "APPROVED";
          return supported && reviewed;
        }).length,
      });
    } catch (err: any) {
      setError(err?.message || "No fue posible crear el análisis institucional revisado.");
    } finally {
      setIsApprovingReportAnalysis(false);
    }
  }, [
    isReadOnly,
    reportAnalysisCandidates,
    acceptedReportAnalysisCount,
    project,
    projectId,
    institutionalAnalysisEvidenceIds,
    institutionalAnalysisFindingIds,
    buildValidatorIdentity,
    analysisResult,
    setAnalysisResult,
    updateProjectDetails,
    reportReadyAssessment.projectId,
  ]);

  const handleAcceptReportPreflight = useCallback(() => {
    setShowReportPreflightModal(false);
    setReportReadinessGuidanceActive(true);

    const reasons = [
      ...reportReadyAssessment.blockingReasons,
      ...reportReadyAssessment.unresolvedItems,
    ];

    const reasonDomains = new Set(
      reasons.map((reason: any) => reason.domain)
    );

    onReportReadinessGuidance?.(Array.from(reasonDomains));

    let targetId = "report-readiness-institutional";

    if (!institutionalProducts.hasInstitutionalIdentity) {
      targetId = "report-readiness-institutional";
    } else if (reasonDomains.has("GEOGRAPHY")) {
      targetId = "perfilador-step-geography";
    } else if (reasonDomains.has("HYPOTHESIS")) {
      targetId = "report-readiness-hypothesis";
    } else if (reasonDomains.has("SWEEP_LIFECYCLE")) {
      targetId = "report-readiness-sweeps";
    } else if(reasonDomains.has('FINDING')||reasonDomains.has('EVIDENCE')||reasonDomains.has('FORENSIC_INTEGRITY')){
      targetId='perfilador-step-album';
    } else if (
      reasonDomains.has("ANALYSIS") ||
      reasonDomains.has("HUMAN_VALIDATION") ||
      reasonDomains.has("LINEAGE") ||
      reasonDomains.has("SOURCE_INTEGRITY")
    ) {
      targetId = "perfilador-step-album";
    }

    window.dispatchEvent(new CustomEvent('perfilador:reveal',{detail:{targetId}}));
    window.setTimeout(() => {
      document.getElementById(targetId)?.scrollIntoView({
        behavior: "smooth",
        block: "center",
      });
    }, 80);
  }, [
    institutionalProducts.hasInstitutionalIdentity,
    onReportReadinessGuidance,
    reportReadyAssessment.blockingReasons,
    reportReadyAssessment.unresolvedItems,
  ]);

  // Sincroniza los dominios readiness mientras la guía contextual permanece activa.
  useEffect(() => {
    if (!reportReadinessGuidanceActive || !onReportReadinessGuidance) return;

    const activeDomains = Array.from(
      new Set([
        ...reportReadyAssessment.blockingReasons,
        ...reportReadyAssessment.unresolvedItems,
      ].map((reason: any) => reason.domain))
    );

    onReportReadinessGuidance(activeDomains);
  }, [
    onReportReadinessGuidance,
    reportReadinessGuidanceActive,
    reportReadyAssessment.blockingReasons,
    reportReadyAssessment.unresolvedItems,
  ]);

  const handleInstitutionalProductExport = useCallback(async (reportKind: InstitutionalReportKind,selectedFormat:'PDF'|'WORD'='PDF') => {
    if(localPlanningPending){setReportExportError('Hay cambios de planeación sin guardar. Revisa el objetivo y confirma el encargo antes de generar el informe.');setReportFailureTarget('report-readiness-hypothesis');focusValidationTarget('report-readiness-hypothesis');return;}
    if(workflow?.status?.steps.find(step=>step.step==='objective')?.pending.length){setReportExportError('La planeación requiere atención. Abre Objetivo y planeación para revisar los campos y confirmar el encargo vigente.');setReportFailureTarget('report-readiness-hypothesis');focusValidationTarget('report-readiness-hypothesis');return;}
    if(sweepBusyRef.current){setToast({type:"warning",message:"Espera a que terminen las consultas y los barridos antes de generar el informe."});return;}
    if(ingestionPending){setToast({type:"warning",message:"Guarda los contextos y completa o retira las imágenes pendientes antes de generar el informe."});return;}
    if (institutionalGenerationInFlightRef.current) return;
    if (!institutionalProducts.readyForInstitutionalReport) {
      setReportReadinessGuidanceActive(true);
      setShowReportPreflightModal(true);
      return;
    }
    institutionalGenerationInFlightRef.current = true;
    setReportGenerationBusy(true);setRequestedReportFormat(selectedFormat);
    setReportExportError(null);
    setReportFailureTarget('');
    console.info(`[REPORT PRODUCT] ${reportKind}`);
    setIsSavingAnalysis(true);
    setError(null);
    try {
      // The server reloads authorized evidence and builds every visual. Send only the case identity.
      const generatedPackage = await exportToWord(
        { projectId: projectId || project?.id || "" },
        project?.nombre || "Expediente",
        institutionalProducts.numeroExpediente,
        user,
        { ...buildInstitutionalProductExportOptions(reportKind), downloadFormat: "ALL" }
      );
      if (!generatedPackage || !isCompleteInstitutionalReportPackage(generatedPackage)) {
        throw new Error("REPORT_PACKAGE_COMPLETE_PRODUCT_REQUIRED");
      }
      setPreparedInstitutionalReport(generatedPackage);

      
      if (generatedPackage?.packageId) {
        setInstitutionalReportPackages((current) => [
          generatedPackage,
          ...current.filter((item) => item.packageId !== generatedPackage.packageId),
        ].sort((a, b) => b.version - a.version));
      }
      await downloadStoredInstitutionalReport(generatedPackage.projectId,generatedPackage.packageId,selectedFormat);
    } catch (err: any) {
      if(err instanceof Error&&err.message.startsWith('Generación cancelada.'))return;
      const diagnostic = getReportPackageErrorDiagnostic(err);
      const diagnosticLabel = diagnostic.stage
        ? `[${diagnostic.stage}/${diagnostic.code}] ${diagnostic.message}`
        : diagnostic.message;
      console.error("[INSTITUTIONAL REPORT GENERATION ERROR]", {
        message: diagnostic.message,
        stage: diagnostic.stage,
        code: diagnostic.code,
      });
      setReportExportError(diagnosticLabel || "No fue posible generar el producto institucional.");
      setReportFailureTarget(typeof err?.targetId==='string'?err.targetId:'institutional-report-downloads');
      setError(diagnosticLabel || "No fue posible generar el producto institucional.");
      setToast({ type: "error", message: diagnosticLabel || "No fue posible generar el producto institucional." });
    } finally {
      institutionalGenerationInFlightRef.current = false;
      setReportGenerationBusy(false);setRequestedReportFormat(null);
      setIsSavingAnalysis(false);
    }
  }, [institutionalProducts, project, projectId, user, editableProfile, aiProfile, reportSummary, reportReadyAssessment, album, documents, mapSnapshots, analysisResult, analysisRadius, ingestionPending,localPlanningPending,workflow?.status]);

  const handleConsultarHistorialInstitucional = useCallback(async () => {
    const currentProjectId = project?.id || projectId;
    if (!currentProjectId) return;
    setShowInstitutionalReportHistory(true);
    setIsLoadingInstitutionalReportHistory(true);
    try {
      setInstitutionalReportPackages(await institutionalReportPackageService.listPackages(currentProjectId));
    } catch (err: any) {
      setError(err?.message || "No fue posible consultar el historial institucional.");
    } finally {
      setIsLoadingInstitutionalReportHistory(false);
    }
  }, [project?.id, projectId]);

  // 🔒 5. REACT RENDER ISOLATION LAYER
  useEffect(() => {
    if (ReportEngineKernel.isActive()) {
      console.warn("[ReportEngineKernel] Kernel is locked during render, isolating lifecycle.");
    }
  }, []);

  useEffect(() => {
    if (project) {
      if ((project as any).sweepsComments) {
        setSweepsComments((project as any).sweepsComments);
      }
      if ((project as any).incidents) {
        setIncidents((project as any).incidents);
      }
    }
  }, [project]);

  // Refleja la compuerta institucional persistida; no equivale a aprobación humana.
  useEffect(() => {
    const gate = canProceedWithInstitutionalAnalysis(project);
    setIsHypothesisValidatedInWorkspace(gate.hypothesisRequirementSatisfied);
  }, [project]);

  const sweepsSummaryText = React.useMemo(() => {
    if (!project?.sweeps || project.sweeps.length === 0) {
      return "No hay barridos registrados en este expediente todavía.";
    }
    return dedupeSweeps(project.sweeps)
      .map((s: any) => `• [Barrido ${s.engine}] Tipo: ${s.type} | Relevancia: ${s.relevance}\n  Datos: ${s.extractedData || "Sin datos"}`)
      .join("\n\n");
  }, [project?.sweeps]);

  const getNextReportNumber = async (projId: string) => {
    try {
      const { getDb } = await import("@/lib/firebase");
      const db = getDb();
      const { getDocs, query, where, collection } = await import("firebase/firestore");
      
      const now = new Date();
      const dd = String(now.getDate()).padStart(2, '0');
      const mm = String(now.getMonth() + 1).padStart(2, '0');
      const yyyy = now.getFullYear();
      const dateStr = `${dd}${mm}${yyyy}`;
      
      const q = query(collection(db, "dossiers"), where("projectId", "==", projId));
      const snap = await getDocs(q);
      const count = snap.size;
      
      if (count === 0) {
        return `${dateStr}/001`;
      } else {
        return `${dateStr}/001.${count}`;
      }
    } catch (err) {
      console.error("Error calculating next report number:", err);
      const now = new Date();
      const dd = String(now.getDate()).padStart(2, '0');
      const mm = String(now.getMonth() + 1).padStart(2, '0');
      const yyyy = now.getFullYear();
      return `${dd}${mm}${yyyy}/001`;
    }
  };

  useEffect(() => {
    if (project?.id) {
      setReportNumber(visibleNumeroExpediente);
    }
  }, [project?.id, visibleNumeroExpediente]);

  useEffect(() => {
    setReportSummary(project?.reportSummary || "");
  }, [project?.id, project?.reportSummary]);



  // Estado para Consulta Vehicular OSINT



  // Estado para Consulta TELEGRAM OSINT
  const [telegramQuery, setTelegramQuery] = useState("");
  const [isCheckingTelegram, setIsCheckingTelegram] = useState(false);
  const [telegramContext, setTelegramContext] = useState("");
  const [osintSuiteTab, setOsintSuiteTab] = useState<"telegram" | "territorial">("territorial");

  // Estado para Consulta RNPDNO (Desaparecidos)

  // Estado para Consulta INEGI SCINCE

  // Estado para Consulta INEGI DENUE
  const [isCheckingDenue, setIsCheckingDenue] = useState(false);

  // Estado para Fusión OSINT RSS
  const [isCheckingRss, setIsCheckingRss] = useState(false);

  // Estado para Búsqueda Multimodal Geo-Espacial
  const [isCheckingStreetViewSweep, setIsCheckingStreetViewSweep] = useState(false);
  const [isCheckingGeo, setIsCheckingGeo] = useState(false);


  // FASE 3: Indicadores de Conexión en tiempo real (Telemetría)
  const [statusDenue, setStatusDenue] = useState<"unverified" | "online" | "empty" | "offline">("unverified");
  const [denueQueryError,setDenueQueryError]=useState<string|null>(null);
  const [isIncorporatingDenue,setIsIncorporatingDenue]=useState(false);
  const denueRequestSequence=useRef(0),denueProjectScope=useRef(project?.id);denueProjectScope.current=project?.id;
  const [toast, setToast] = useState<{ type: "success" | "warning" | "error" | "info"; message: string } | null>(null);

  // FASE 2: Estados de validación de auditoría (semáforo)
  const [isDocContextAudited, setIsDocContextAudited] = useState(false);

  const [editingPhoto, setEditingPhoto] = useState<any>(null); // Estado para la ventana de edición
  const [reviewImageAvailability,setReviewImageAvailability]=useState<Record<string,{source:string;available:boolean}>>({});

  const handlePersistAdditionalEvidence = useCallback(async () => {
    if(!attachmentDraft.ready){setDocUploadError("Espera a que se recuperen los archivos pendientes.");return;}
    await persistAdditionalEvidenceFiles({
      files: docFiles,
      context: docContext,
      isReadOnly,
      uploadDocument:(file,context)=>attachmentDraft.upload(file,context,uploadDocument),
      setIsUploading: setIsUploadingDoc,
      clearError: () => {
        setError(null);
        setDocUploadError(null);
      },
      onSuccess: () => {
        if(!attachmentDraft.isCurrent())return;
        setDocFiles([]);
        setDocContext("");
        setDocSuggestions("");
        setDocAuditScore(null);
        setIsDocContextAudited(false);
      },
      onError: (message, failedFiles) => {
        if(!attachmentDraft.isCurrent())return;
        if (failedFiles) setDocFiles(failedFiles);
        setDocUploadError(message);
        setError(message);
      },
    });
  }, [docFiles, docContext, isReadOnly, uploadDocument, attachmentDraft]);

  // Validación mínima de fotografías según geometría
const minimumPhotos = {
  individual: 1,
  lineal: 2,
  poligono: 3,
} as const;

const geom = (project?.geometryType as keyof typeof minimumPhotos) || "individual";
const requiredPhotos =
  minimumPhotos[geom] || 1;

const currentPhotos = geometricPhotoEvidence.length;

const hasMinimumPhotos =
  currentPhotos >= requiredPhotos;

  // A local ping cannot establish provider connectivity. Reset for each dossier.
  useEffect(() => {
    denueRequestSequence.current++;
    setStatusDenue("unverified");
    setDenueQueryError(null);setIsCheckingDenue(false);setIsIncorporatingDenue(false);setDenueDataConfirm(null);
  }, [project?.id]);

  const toggleDictation = (fieldId: string, onUpdate: (text: string) => void) => {
    if (typeof window === "undefined") return;
    const SpeechRecognition =
      (window as any).SpeechRecognition ||
      (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) {
      alert("Este navegador no soporta dictado por voz. Use la versión de escritorio o Chrome/Android.");
      return;
    }

    try {
      if (listeningField === fieldId) {
        if (recognitionRef.current) recognitionRef.current.stop();
        setListeningField(null);
        return;
      }
      if (recognitionRef.current && listeningField) {
        recognitionRef.current.stop();
      }

      const recognition = new SpeechRecognition();
      recognition.lang = "es-MX";
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.maxAlternatives = 1;

      recognition.onstart = () => setListeningField(fieldId);
      recognition.onerror = () => setListeningField(null);
      recognition.onend = () => setListeningField(null);
      recognition.onresult = (event: any) => {
        let finalTranscript = "";
        for (let i = event.resultIndex; i < event.results.length; i++) {
          if (event.results[i].isFinal) finalTranscript += (event.results[i][0]?.transcript || "").trim() + " ";
        }
        const normalized = finalTranscript.trim();
        if (!normalized || normalized === lastTranscriptRef.current) return;
        lastTranscriptRef.current = normalized;
        onUpdate(normalized);
      };

      recognitionRef.current = recognition;
      lastTranscriptRef.current = "";
      recognition.start();
    } catch (e) {
      console.error("Error micrófono:", e);
      setListeningField(null);
    }
  };

  const [isRetrievingAnalysisData, setIsRetrievingAnalysisData] = useState(false);

  const loadAnalysisData = async () => {
    if(isReadOnly||!project)return;const requestProjectId=project.id;
    const selected = album.filter((p) => selectedIds.includes(p.id));
    const withCoords = selected.filter(
      (p) =>
        p.lat != null &&
        p.lng != null &&
        Number.isFinite(Number(p.lat)) &&
        Number.isFinite(Number(p.lng))
    );
    if (withCoords.length === 0) return;

    setIsRetrievingAnalysisData(true);
    try {
      const photosPayload = await Promise.all(
        selected.map(async (p) => {
          let imageBase64: string | null = null;
          let sourceFile=p.file;
          if(!sourceFile&&p.previewUrl){try{const downloaded=await fetch(p.previewUrl);if(downloaded.ok){const blob=await downloaded.blob();if(blob.type.startsWith("image/")&&blob.size<=15*1024*1024)sourceFile=new File([blob],"evidence.jpg",{type:blob.type});}}catch{/* Missing bytes are disclosed by the server. */}}
          if (sourceFile) {
            try {
              imageBase64 = await resizeImageToBase64(sourceFile, 640, 0.5);
            } catch {
              const sizeMb = sourceFile.size / (1024 * 1024);
              if (sizeMb <= 2) imageBase64 = await readFileAsBase64(sourceFile);
            }
          }
          return {
            id: p.id,
            lat: p.lat,
            lng: p.lng,
            tipo: p.tipo,
            comentario: p.comentario,
            imageBase64: imageBase64 ?? undefined,
          };
        })
      );

      const centerLat = withCoords.reduce((acc, p) => acc + Number(p.lat), 0) / withCoords.length;
      const centerLng = withCoords.reduce((acc, p) => acc + Number(p.lng), 0) / withCoords.length;

      const res = await fetch("/api/analyze-selection", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId:project?.id||projectId,
          photos: photosPayload,
          analysisRadius,
          analysisPolygon,
          manualPois,
        }),
      });

      const mapData=await res.json().catch(()=>null);
      if(!res.ok||!mapData)throw Error(mapData?.error||"No se pudo completar el barrido. Conserva la selección y reintenta.");
      if(attachmentDraft.isCurrent()&&requestProjectId===project.id)setAnalysisResult(mapData);
    } catch (err) {
      if(attachmentDraft.isCurrent())setError(err instanceof Error?err.message:"No se pudo completar el barrido.");
    } finally {
      setIsRetrievingAnalysisData(false);
    }
  };


  const autoCaptureSnapshots = async (): Promise<{ title: string; dataUrl: string }[]> => {
    // Ya no se requiere captura en pantalla del DOM (html2canvas) ya que
    // el motor de maquetación genera todos los mapas, gráficas y grafos vectoriales
    // de forma nativa e independiente a nivel de kernel utilizando VectorRenderEngine.
    return [];
  };

  const handleAttachMapSnapshot = async () => {
    await autoCaptureSnapshots();
    alert("Mapas capturados exitosamente para el dictamen oficial.");
  };

  const handleSaveExpediente = async () => {
    const kernelContext = ReportEngineKernel.getContext();
    if (!kernelContext || !kernelContext.editorialPayload) {
      alert("⚠️ Por favor, genere el dictamen con la IA antes de guardarlo en la bitácora institucional.");
      return;
    }
    setIsSavingExpediente(true);
    try {
      const { getDb } = await import("@/lib/firebase");
      const { addDoc, collection } = await import("firebase/firestore");
      const db = getDb();
      const activeComponents = Object.entries(selectedAnnexes)
        .filter(([_, val]) => !!val)
        .map(([key]) => key);
        
      const dataToSave = {
        projectId: project?.id || "EXP_TACTICO",
        poligono: project?.nombre || (project as any)?.name || "Zona de Estudio",
        analyst: user?.username || "UNAVAILABLE",
        fecha: Date.now(),
        version: "v9.0",
        componentes: activeComponents,
        fuentes: (project?.sweeps || []).map((s: any) => s.engine || s.name).filter(Boolean),
        visualsCount: (album || []).length + (mapSnapshots || []).length,
        editorialPayload: kernelContext.editorialPayload,
        briefing: kernelContext.briefing || null
      };

      await addDoc(collection(db, "dossiers"), dataToSave);
      alert("¡Expediente guardado correctamente en la bitácora institucional!");
    } catch (err) {
      console.error("Error al guardar expediente:", err);
      alert("No se pudo guardar el expediente.");
    } finally {
      setIsSavingExpediente(false);
    }
  };

  const verifyAndPasswordCheck = async (): Promise<boolean> => {
    if (!user || !user.username) {
      alert("No hay ningún usuario autenticado en la sesión actual.");
      return false;
    }
    const passwordEntered = window.prompt("Por favor, introduzca su contraseña de usuario para autorizar la eliminación:");
    if (passwordEntered === null) return false;
    if (!passwordEntered.trim()) {
      alert("La contraseña no puede estar vacía.");
      return false;
    }
    try {
      const { verifyInstitutionalPassword } = await import("@/lib/institutionalProfileActions");
      if (!(await verifyInstitutionalPassword(passwordEntered))) {
        alert("Contraseña incorrecta o identidad institucional no disponible.");
        return false;
      }
      return true;
    } catch (err) {
      console.error("Error al validar contraseña:", err);
      alert("Error de comunicación al validar credenciales.");
      return false;
    }
  };

  const handleDeleteDossier = async (dossierId: string) => {
    const verified = await verifyAndPasswordCheck();
    if (!verified) return;

    const confirm1 = window.confirm("⚠️ PRIMERA CONFIRMACIÓN: ¿Está totalmente seguro de eliminar definitivamente este dictamen oficial de la bitácora institucional?");
    if (!confirm1) return;

    const confirm2 = window.confirm("🚨 SEGUNDA CONFIRMACIÓN DE SEGURIDAD: Esta acción es irreversible y se registrará en la bitácora de auditoría. ¿Confirmar eliminación definitiva?");
    if (!confirm2) return;

    try {
      if (!project?.id) throw new Error("Proyecto no especificado.");
      const { mutateInstitutionalLifecycle } = await import("@/lib/institutionalLifecycleActions");
      await mutateInstitutionalLifecycle({ projectId: project.id, entityId: dossierId, kind: "DOSSIER", operation: "DELETE", operationId: `delete-dossier:${project.id}:${dossierId}`, reason: "Eliminación de dictamen tras confirmación institucional" });

      alert("El dictamen oficial ha sido eliminado correctamente.");
      setHistoryDossiers(prev => prev.filter(h => h.id !== dossierId));
    } catch (err: any) {
      alert("Error al eliminar el dictamen: " + err.message);
    }
  };

  const handleConsultarHistorial = async () => {
    setIsLoadingHistory(true);
    setShowHistoryModal(true);
    try {
      const { getDb } = await import("@/lib/firebase");
      const db = getDb();
      const { getDocs, query, where, collection } = await import("firebase/firestore");
      const q = query(collection(db, "dossiers"), where("projectId", "==", project?.id || "EXP_TACTICO"));
      const querySnapshot = await getDocs(q);
      const list: any[] = [];
      querySnapshot.forEach((doc) => {
        list.push({ id: doc.id, ...doc.data() });
      });
      setHistoryDossiers(list.sort((a, b) => b.fecha - a.fecha));
    } catch (err) {
      console.error("Error al consultar historial:", err);
    } finally {
      setIsLoadingHistory(false);
    }
  };

  const handleFinalizeAndExport = async (format: "WORD" | "PDF") => {
    const rawContent = editableProfile || aiProfile || (project as any)?.analysisContent;
    if (!rawContent) {
      setError("No hay contenido para exportar. Genere o guarde el dictamen primero.");
      return;
    }
    setIsSavingAnalysis(true);
    setError(null);
    
    try {
      const snapshotsToExport = await autoCaptureSnapshots();
      const content = rawContent.replace(/!\[([^\]]*)\]\((https?:\/\/[^\s)]+)\)/g, "[$1]");

      const chartsSnaps = snapshotsToExport.filter((s) => {
        const isChart = s.title.toLowerCase().includes("gráfica") || s.title.toLowerCase().includes("grafica");
        if (!isChart) return false;
        if (s.title.includes("1") && !selectedAnnexes.chartTemporal) return false;
        if (s.title.includes("2") && !selectedAnnexes.chartTopology) return false;
        if (s.title.includes("3") && !selectedAnnexes.chartEnvironmental) return false;
        if (s.title.includes("4") && !selectedAnnexes.chartPrediction) return false;
        return true;
      });

      const mapsSnaps = snapshotsToExport.filter((s) => {
        const isChart = s.title.toLowerCase().includes("gráfica") || s.title.toLowerCase().includes("grafica");
        if (isChart) return false;
        if (s.title.toLowerCase().includes("densidad") && !selectedAnnexes.mapDensity) return false;
        if (s.title.toLowerCase().includes("corredores") && !selectedAnnexes.mapMobility) return false;
        if (s.title.toLowerCase().includes("atracción") && !selectedAnnexes.mapAttractors) return false;
        if (s.title.toLowerCase().includes("proyección") && !selectedAnnexes.mapPredictive) return false;
        return true;
      });

      const sortedSnapshotsToExport = [...mapsSnaps, ...chartsSnaps];
      let photosToExport = album.filter((p) => selectedIds.includes(p.id) && p.previewUrl);
      if (photosToExport.length === 0) {
        photosToExport = album.filter((p) => p.previewUrl);
      }

      const photosToExportData = photosToExport.map((p) => {
        const geoFields = buildPhotoEvidenceGeoFields(p);
        return {
          id: p.id,
          previewUrl: p.previewUrl,
          url: (p as any).url,
          tipo: p.tipo || "Evidencia Táctica",
          comentario: p.comentario || "Sin comentario.",
          lat: geoFields.lat,
          lng: geoFields.lng,
          gpsLat: geoFields.gpsLat,
          gpsLng: geoFields.gpsLng,
          gpsAccuracy: p.gpsAccuracy ?? null,
          gpsTimestamp: p.gpsTimestamp ?? null,
          gpsSource: p.gpsSource,
          geolocationSource: geoFields.geolocationSource,
          geolocationIntegrity: geoFields.geolocationIntegrity,
          fecha: (p as any).fecha,
          createdAt: (p as any).createdAt,
          evidenceId: p.evidenceId,
          traceabilityId: p.traceabilityId,
          sourceEvidenceId: p.sourceEvidenceId,
          expedienteId: p.expedienteId,
          humanValidationStatus: p.humanValidationStatus,
          validationSource: p.validationSource,
          lineage: p.lineage,
          lineageStatus: p.lineageStatus,
          geographyId: p.geographyId,
          geographyType: p.geographyType,
          coordinates: p.coordinates,
          evidenceClass: p.evidenceClass,
          acquisitionMode: (p as any).acquisitionMode,
          epistemic: (p as any).epistemic,
          epistemicIntegrity: (p as any).epistemicIntegrity,
          isSimulated: (p as any).isSimulated,
          isConnectivityOnly: (p as any).isConnectivityOnly,
          status: (p as any).status,
          estado: (p as any).estado,
          estado_revision: (p as any).estado_revision,
          analystValidationStatus: (p as any).analystValidationStatus,
          evidenceOrigin: p.evidenceOrigin,
          collectionMethod: p.collectionMethod,
          evidenceCategoryClass: p.evidenceCategoryClass,
          confidenceLevel: p.confidenceLevel,
          confidencePercentage: p.confidencePercentage,
          sourceProvider: p.sourceProvider,
          streetViewMetadata: p.streetViewMetadata,
          confidenceFactors: p.confidenceFactors,
          streetViewCategory: p.streetViewCategory,
          streetViewSource: p.streetViewSource,
          evidenceRelationship: p.evidenceRelationship
        };
      });

      const selectedSweeps = (project?.sweeps || []).filter((s: any) => {
        const engineLower = s.engine.toLowerCase();
        if (engineLower.includes("denue") && !selectedAnnexes.sweepDenue) return false;
        if (engineLower.includes("incidencia") && !selectedAnnexes.sweepIncidencia) return false;
        if (engineLower.includes("vehicular") && !selectedAnnexes.sweepRepuve) return false;
        if (engineLower.includes("desaparecidos") && !selectedAnnexes.sweepRnpdno) return false;
        if (engineLower.includes("multimodal") && !selectedAnnexes.sweepMultimodal) return false;
        if (engineLower.includes("cifa") && !selectedAnnexes.sweepCifa) return false;
        return s.status === "Integrado";
      });

      const powerupsToExport = (documents || [])
        .filter((d: any) => d.type === "powerup_execution")
        .map((d: any) => {
          try {
            return JSON.parse(d.context);
          } catch {
            return null;
          }
        })
        .filter(Boolean);

      const realAceReport = (analysisResult as any)?.aceReport ?? null;
      const aceStatus = realAceReport?.globalStatus;
      const hasUsableAce = aceStatus === "PASS" || aceStatus === "WARNING";

      const intelligenceContext = {
        projectId: project?.id ?? "",
        schemaVersion: "2.0",
        analysisReadiness: (hasUsableAce ? "READY" : "NOT_READY") as "READY" | "NOT_READY",
        qualityControl: {
          status: (aceStatus === "PASS" || aceStatus === "WARNING" || aceStatus === "FAILED"
            ? aceStatus
            : "WARNING") as "PASS" | "WARNING" | "FAILED",
          confidenceScore: realAceReport?.overallConfidence ?? 0,
          ...(realAceReport?.metadata?.auditedAt
            ? { auditedAt: realAceReport.metadata.auditedAt }
            : {})
        },
        evidenceSources: {
          SEM: {
            status: "PASS",
            totalCanonicalEvents: (analysisResult as any)?.historicalCrimes?.length || 0,
            data: (analysisResult as any)?.sieData || null
          },
          TCE: {
            status: (analysisResult as any)?.tceData ? "PASS" : "WARNING",
            data: (analysisResult as any)?.tceData || null
          },
          CIE: { status: "PASS" },
          HIE: {
            status: (analysisResult as any)?.hieData ? "PASS" : "WARNING",
            data: (analysisResult as any)?.hieData || null
          },
          ACE: realAceReport
        }
      };

      const activeId = `exec-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;

      // 1. INIT_KERNEL
      await KernelGuard({ type: "INIT_KERNEL", payload: { executionId: activeId } });

      // 2. LOCK_INPUT
      const centroidLat = project?.latitude ?? averagePhotoCoordinate(album, "lat");
      const centroidLng = project?.longitude ?? averagePhotoCoordinate(album, "lng");

      await KernelGuard({
        type: "LOCK_INPUT",
        payload: {
          executionId: activeId,
          project: {
            ...project,
            latitude: centroidLat,
            longitude: centroidLng,
            analysisRadius,
            historicalIncidents: (analysisResult as any)?.historicalCrimes || [],
            incidents: (analysisResult as any)?.historicalCrimes || [],
            incidenciaCompleta: (analysisResult as any)?.historicalCrimes || [],
            incidenciaLocal: (analysisResult as any)?.historicalCrimes || []
          },
          content,
          album: photosToExportData,
          mapSnapshots: sortedSnapshotsToExport,
          riskLevel: profileRiskLevel ?? undefined,
          scinceDemographics: (analysisResult as any)?.scinceDemographics,
          reportNumber: reportNumber || visibleNumeroExpediente,
          reportSummary,
          user: { id: user?.id ? String(user.id) : "unknown", username: user?.username || "Usuario", role: user?.role || "USER" },
          markAsPrinted: !isReadOnly ? markAsPrinted : undefined,
          sweeps: selectedSweeps,
          powerups: powerupsToExport,
          selectedAnnexes: {
            ...selectedAnnexes,
            sweepDenue: { selected: selectedAnnexes.sweepDenue, available: (project?.sweeps || []).some((s: any) => s.engine.toLowerCase().includes("denue") && s.status === "Integrado") },
            sweepIncidencia: { selected: selectedAnnexes.sweepIncidencia, available: (project?.sweeps || []).some((s: any) => s.engine.toLowerCase().includes("incidencia") && s.status === "Integrado") },
            sweepRepuve: { selected: selectedAnnexes.sweepRepuve, available: (project?.sweeps || []).some((s: any) => s.engine.toLowerCase().includes("vehicular") && s.status === "Integrado") },
            sweepRnpdno: { selected: selectedAnnexes.sweepRnpdno, available: (project?.sweeps || []).some((s: any) => s.engine.toLowerCase().includes("desaparecidos") && s.status === "Integrado") },
            sweepMultimodal: { selected: selectedAnnexes.sweepMultimodal, available: (project?.sweeps || []).some((s: any) => s.engine.toLowerCase().includes("multimodal") && s.status === "Integrado") },
            sweepCifa: { selected: selectedAnnexes.sweepCifa, available: (project?.sweeps || []).some((s: any) => s.engine.toLowerCase().includes("cifa") && s.status === "Integrado") },
          },
          includeOsintAppendix: selectedAnnexes.includeOsintAppendix,
          intelligenceContext
        }
      });

      // 3. APPLY_POWERUPS
      await KernelGuard({ type: "APPLY_POWERUPS", payload: { executionId: activeId } });

      // 4. DERIVE_LAYOUT
      await KernelGuard({ type: "DERIVE_LAYOUT", payload: { executionId: activeId } });

      // 5. VALIDATE_KERNEL
      await KernelGuard({ type: "VALIDATE_KERNEL", payload: { executionId: activeId } });

      // 6. EXECUTE_EXPORT (WORD or PDF - Sequential Auto-completing)
      await KernelGuard({
        type: "EXECUTE_EXPORT",
        payload: { format, activeId, exportMode: "DRAFT" }
      });

      // Verify the final kernel state is COMPLETE
      if (ReportEngineKernel.getState() !== "COMPLETE") {
        throw new Error("STATE_MACHINE_INCOMPLETE");
      }

      setHasSavedAnalysis(true);
      window.alert("¡Dictamen Oficial generado, exportado y guardado con éxito!");
    } catch (err) {
      console.error("[PhotoAlbum] Error al finalizar y exportar el dictamen:", err);
      let errMsg = "No se pudo generar y exportar el informe.";
      if (err instanceof Error) {
        if (err.message.includes("VALIDATION_FAILED_CRITERIA")) {
          errMsg = "ERROR DE VALIDACIÓN INSTITUCIONAL: El informe excede las 12 páginas, contiene comandos internos prohibidos o carece de los anexos obligatorios (mapas, gráficas, resumen o conclusiones).";
        } else if (err.message === "STATE_MACHINE_OVERFLOW_BLOCKED") {
          errMsg = "BLOQUEO DE STATE MACHINE: El informe excede los límites máximos permitidos. Simplifique el dictamen.";
        } else {
          errMsg = err.message;
        }
      }
      setError(errMsg);
    } finally {
      setIsSavingAnalysis(false);
    }
  };

    useEffect(()=>{
      if(!(reportGenerationBusy||isGeneratingAI||isGeneratingSummary||isCheckingIncidencia||isCheckingTelegram||isCheckingDenue||isCheckingRss||isCheckingGeo||isCheckingStreetViewSweep||isRetrievingAnalysisData||isSavingAnalysis))return;
      return beginProcess(reportGenerationBusy?'Preparando el informe institucional':isCheckingStreetViewSweep?'Ejecutando barrido vial':isGeneratingAI||isGeneratingSummary?'Procesando el análisis':'Procesando información del expediente');
    },[reportGenerationBusy,isGeneratingAI,isGeneratingSummary,isCheckingIncidencia,isCheckingTelegram,isCheckingDenue,isCheckingRss,isCheckingGeo,isCheckingStreetViewSweep,isRetrievingAnalysisData,isSavingAnalysis]);
    const activeReportProcesses=[isCheckingIncidencia&&'consulta de incidencia',isCheckingTelegram&&'consulta de Telegram',isCheckingDenue&&'consulta DENUE',isCheckingRss&&'consulta de noticias',isCheckingGeo&&'barrido del entorno',isCheckingStreetViewSweep&&'barrido vial Street View',isRetrievingAnalysisData&&'análisis de imágenes seleccionadas',isSavingAnalysis&&'generación o guardado del informe'].filter(Boolean);
    sweepBusyRef.current=isCheckingIncidencia||isCheckingTelegram||isCheckingDenue||isCheckingRss||isCheckingGeo||isCheckingStreetViewSweep||isRetrievingAnalysisData;
return (
    <>
      <section className={workflow?"contents":"bg-slate-900/60 backdrop-blur-md border border-slate-700/50 shadow-2xl rounded-xl p-4 md:p-6 space-y-4 col-span-full w-full"}>
      {error && (
        <div className="bg-red-900/40 border border-red-500 text-red-200 px-4 py-3 rounded-lg text-xs font-semibold relative mb-4 flex justify-between items-center gap-2">
          <span>{error}</span>
          <button
            type="button"
            onClick={() => setError(null)}
            className="text-red-200 hover:text-red-100 font-bold px-2"
          >
            ✕
          </button>
        </div>
      )}
      <PerfiladorFlowSection step="album"><header className="flex flex-wrap items-center justify-between gap-2 print:hidden">
        <h3 className="text-lg font-semibold text-slate-100">Álbum fotográfico</h3>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={selectAllPhotos}
            className="text-xs px-2 py-1 rounded border border-slate-600 text-slate-300 hover:bg-slate-800 hidden md:block"
          >
            Seleccionar todas
          </button>
          <button
            type="button"
            onClick={clearSelection}
            className="text-xs px-2 py-1 rounded border border-slate-600 text-slate-300 hover:bg-slate-800 hidden md:block"
          >
            Limpiar selección
          </button>
          {!isReadOnly && projectId && (
            <button
              type="button"
              onClick={async () => {
                try {
                  const { getDb } = await import("@/lib/firebase");
                  const { doc, writeBatch } = await import("firebase/firestore");
                  const firestore = getDb();
                  const batch = writeBatch(firestore);
                  album.forEach(p => {
                    batch.update(doc(firestore, "projects", projectId, photoResourceCollection(p), p.sourceDocumentId || p.id), { tipo: p.tipo || "", geometryRole: geographicEvidenceRole(p), territorialRef: p.territorialRef || null, comentario: p.comentario || "", ...(p.sourceDocumentId ? { context: p.comentario || "" } : {}) });
                  });
                  await batch.commit();
                  window.alert("Contextualizaciones guardadas correctamente.");
                } catch (err) {
                  console.error(err);
                  window.alert("Error al guardar.");
                }
              }}
              className="text-xs px-2 py-1 rounded border border-emerald-600 text-emerald-100 bg-emerald-900/40 hover:bg-emerald-800"
            >
              💾 Guardar Cambios
            </button>
          )}
          {!isReadOnly && (
            <button
              type="button"
              onClick={async () => {
                if (window.confirm("¿Seguro que desea borrar TODAS las fotografías de este proyecto?")) {
                  try { if (project) await removeAllPhotosFromAlbum(project.id); } catch { window.alert("El borrado se detuvo. Revise los recursos pendientes antes de reintentar."); }
                }
              }}
              className="text-xs px-2 py-1 rounded border border-red-900/50 text-red-400 hover:bg-red-900/30"
            >
              Borrar todas
            </button>
          )}
        </div>
      </header>

      {/* Panel de Auditoría Street View - FIX-GEO-01 */}
      <div className="bg-slate-950/80 border border-slate-800/80 rounded-xl p-4 space-y-3 font-sans shadow-xl print:hidden">
        <div className="flex items-center gap-2 border-b border-slate-800 pb-2">
          <span className="text-base">📍</span>
          <h4 className="text-xs font-black text-slate-200 uppercase tracking-wider">
            Auditoría de Gobernanza: Evidencia Street View
          </h4>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {Object.entries(streetViewValidation).map(([key, value]: [string, any]) => {
            const isInsufficient = value.status === "INSUFFICIENT";
            const isCapped = value.status === "CAPPED";
            const isEmpty = value.status === "EMPTY";
            const isValid = value.status === "VALID";

            let bgClass = "bg-slate-900/40 border-slate-800/50 text-slate-400";
            let badgeClass = "bg-slate-800 text-slate-400 border border-slate-700";
            let statusText = "Sin capturas";

            if (isValid) {
              bgClass = "bg-emerald-950/20 border-emerald-500/20 text-emerald-300";
              badgeClass = "bg-emerald-950/60 text-emerald-400 border border-emerald-800/60";
              statusText = "✓ Conforme";
            } else if (isInsufficient) {
              bgClass = "bg-amber-950/20 border-amber-500/20 text-amber-300";
              badgeClass = "bg-amber-950/60 text-amber-400 border border-amber-800/60";
              statusText = "⚠ Requiere captura adicional";
            } else if (isCapped) {
              bgClass = "bg-blue-950/20 border-blue-500/20 text-blue-300";
              badgeClass = "bg-blue-950/60 text-blue-400 border border-blue-800/60";
              statusText = "ⓘ Exceso (Capped at 4)";
            }

            return (
              <div
                key={key}
                className={`p-3 rounded-lg border flex flex-col justify-between gap-2.5 transition-all hover:bg-slate-900/30 ${bgClass}`}
              >
                <div className="space-y-1">
                  <div className="flex justify-between items-start gap-1">
                    <span className="text-[11px] font-bold text-slate-100 uppercase tracking-wide">
                      {value.label}
                    </span>
                    <span className={`px-2 py-0.5 text-[9px] font-black uppercase tracking-wider rounded-full ${badgeClass}`}>
                      {statusText}
                    </span>
                  </div>
                  <p className="text-[10px] text-slate-400">
                    Capturas en el expediente: <strong className="text-slate-200">{value.count}</strong>
                  </p>
                </div>
                {isInsufficient && (
                  <div className="text-[9px] text-amber-400 leading-normal border-t border-amber-500/10 pt-1.5 flex items-center gap-1">
                    <span>⚠</span>
                    <span>Evidencia Street View insuficiente. Se requieren mínimo 2 capturas.</span>
                  </div>
                )}
                {isCapped && (
                  <div className="text-[9px] text-blue-400 leading-normal border-t border-blue-500/10 pt-1.5 flex items-center gap-1">
                    <span>ⓘ</span>
                    <span>Mostrando únicamente 4 capturas en el reporte y visualización para evitar contaminación.</span>
                  </div>
                )}
                {isEmpty && (
                  <div className="text-[9px] text-slate-500 leading-normal border-t border-slate-800/50 pt-1.5">
                    No se han registrado capturas de Street View en esta categoría.
                  </div>
                )}
                {isValid && (
                  <div className="text-[9px] text-emerald-400 leading-normal border-t border-emerald-500/10 pt-1.5 flex items-center gap-1">
                    <span>✓</span>
                    <span>Gobernanza conforme. Evidencia validada correctamente.</span>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      <p className="mb-4 rounded border border-cyan-800 p-3 text-sm text-cyan-100">Describe lo que se observa y su relación con el expediente. Escribe el contexto una sola vez y pulsa «Guardar contexto y confirmar imagen».</p>
      <PerfiladorFlowSection step="clock"><ReplacedPhotoHistory photos={normalizedAlbum.filter(photo=>!photo.deleted && photo.replacedByInitialPhotoId&&!photo.initialEvidenceOrigin&&!photo.territorialRef&&!photo.isIndependentPoi)}/></PerfiladorFlowSection>
      {(() => {
        let groups = [
          { title: "Evidencia territorial", photos: geometricPhotoEvidence },
          { title: "Evidencias Fotográficas Adicionales · Sin función geométrica", photos: additionalPhotoEvidence },
        ];
        groups = groups.filter((g) => g.photos.length > 0);

        return groups.map((group, gIdx) => (
          <div key={gIdx} className="mb-4">
            {(
              <h4 className="text-sm font-semibold text-sky-300 mb-2 border-b border-slate-700 pb-1">{group.title}</h4>
            )}
            <div className="flex flex-col gap-6 w-full">
              {group.photos.map((p) => (
          <div
            key={p.id}
            id={`evidence-${p.id}`}
            data-resource-id={p.sourceDocumentId || p.id}
            data-geographic-role={geographicEvidenceRole(p)}
            className={`rounded-lg border overflow-hidden bg-slate-900/80 ${
              selectedIds.includes(p.id) ? "border-sky-500 ring-1 ring-sky-500/50" : "border-slate-700"
            }`}
          >
            <div className="flex flex-col">
              <div className="flex flex-col items-center gap-4 p-4 w-full">
                <p className="text-xs text-sky-200">{geographicRoleLabels[geographicEvidenceRole(p)][0]} · {geographicRoleLabels[geographicEvidenceRole(p)][1]} · Recurso: {p.sourceDocumentId || p.id}</p>
                <input
                  type="checkbox"
                  checked={selectedIds.includes(p.id)}
                  onChange={async () => {
                    togglePhotoSelection(p.id);
                    if (!visionData[p.id] && p.file instanceof Blob) {
                      try {
                        const base64 = await readFileAsBase64(p.file);
                        const res = await fetch("/api/analyze-vision", {
                          method: "POST",
                          headers: { "Content-Type": "application/json" },
                          body: JSON.stringify({ imageBase64: base64 }),
                        });
                        if (res.ok) {
                          const data = (await res.json()) as {
                            faces: { count: number; headwear: boolean };
                            extractedText: string;
                          };
                          setVisionData((prev) => ({
                            ...prev,
                            [p.id]: data,
                          }));
                        }
                      } catch (err) {
                        console.error("[PhotoAlbum] Error en analyze-vision:", err);
                      }
                    }
                  }}
                    className="mt-1 rounded border-slate-600 hidden md:block"
                />
                <div className="flex-1 w-full min-w-0 relative">
                  <div className="w-full relative rounded overflow-hidden bg-black">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={(() => {
                        const url = p.previewUrl || (p as any).url || "";
                        if ((url.includes("staticmap") || url.includes("cartocdn") || url.includes("openstreetmap")) && p.lat != null && p.lng != null) {
                          return `/api/proxy-image?lat=${p.lat}&lng=${p.lng}&heading=0&pitch=0&fov=90&size=600x400`;
                        }
                        return url || "/no-image.png";
                      })()}
                      alt="Fotografía del expediente para contextualizar y validar"
                      onLoad={()=>setReviewImageAvailability(previous=>({...previous,[`${project?.id}/${p.id}`]:{source:p.previewUrl||(p as any).url||'',available:!!(p.previewUrl||(p as any).url)}}))}
                      onError={()=>setReviewImageAvailability(previous=>({...previous,[`${project?.id}/${p.id}`]:{source:p.previewUrl||(p as any).url||'',available:false}}))}
                      className="w-full h-auto min-h-[280px] max-h-[75vh] object-contain"
                    />
                  </div>
                  {!isReadOnly && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.preventDefault();
                        setClickCoords({ x: e.clientX, y: e.clientY });
                        setImageDeleteFlow({
                          isOpen: true,
                          photo: p,
                          step: 1
                        });
                      }}
                      className="absolute top-2 right-2 rounded-lg p-2 bg-red-600/90 text-white hover:bg-red-500 shadow-lg border border-red-500/20 transition-all duration-150 backdrop-blur-sm"
                      title="🗑️ Eliminar imagen"
                      aria-label="Eliminar imagen"
                    >
                      <svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                        <polyline points="3 6 5 6 21 6" />
                        <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                        <line x1="10" y1="11" x2="10" y2="17" />
                        <line x1="14" y1="11" x2="14" y2="17" />
                      </svg>
                    </button>
                  )}
                  
                  {/* Campo de comentarios (Obligatorio) - Visible en móvil y PC */}
                  <div className="relative w-full mt-2">
                    <label htmlFor={`photo-context-${p.id}`} className="mb-2 block text-sm font-semibold">Contexto de la imagen</label>
                    <textarea
                      id={`photo-context-${p.id}`}
                      aria-invalid={(photoContextVisited.includes(p.id)||reportReadinessGuidanceActive)&&(p.comentario||'').trim().length<10}
                      aria-describedby={(photoContextVisited.includes(p.id)||reportReadinessGuidanceActive)&&(p.comentario||'').trim().length<10?`photo-context-${p.id}-error`:undefined}
                      style={(photoContextVisited.includes(p.id)||reportReadinessGuidanceActive)&&(p.comentario||'').trim().length<10?{borderColor:'#ef4444',borderWidth:2}:undefined}
                      onBlur={()=>setPhotoContextVisited(previous=>previous.includes(p.id)?previous:[...previous,p.id])}
                      spellCheck={true}
                      placeholder="Describe qué se observa, dónde y por qué es relevante para el expediente."
                      value={p.comentario || ""}
                      disabled={isReadOnly}
                      onChange={(e) => updatePhotoMeta(p.id, { tipo: p.tipo, comentario: e.target.value })}
                      className={`w-full bg-slate-800 text-slate-200 border rounded-md p-2 pr-14 text-sm outline-none focus:border-sky-500 disabled:opacity-50 resize-y min-h-[120px] ${!p.comentario?.trim() ? 'border-amber-500/70 bg-amber-900/10' : 'border-slate-700'}`}
                    />
                    {(photoContextVisited.includes(p.id)||reportReadinessGuidanceActive)&&(p.comentario||'').trim().length<10&&<p id={`photo-context-${p.id}-error`} role="alert" className="mt-1 text-sm text-red-300">Completa el contexto de esta imagen; se requieren al menos 10 caracteres.</p>}
                    {!isReadOnly && (
                      <>
                        <button
                          type="button"
                          onClick={(e) => { setClickCoords({ x: e.clientX, y: e.clientY }); setEditingPhoto(p); }}
                          className="absolute right-8 top-2 text-slate-400 hover:text-sky-400"
                          title="Editar en ventana ampliada"
                        >
                          🪟
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleDictation(`comentario-${p.id}`, (text) => updatePhotoMeta(p.id, { tipo: p.tipo, comentario: ((p.comentario || "") + " " + text).trim() }))}
                          className={`absolute right-2 top-2 ${listeningField === 'comentario-'+p.id ? 'text-red-400 animate-pulse' : 'text-slate-400 hover:text-sky-400'}`}
                          title="Dictar comentario por voz"
                        >
                          🎙️
                        </button>
                      </>
                    )}
                  </div>
{project&&<PhotoContextReview key={`${project.id}:${p.id}`} projectId={project.id} item={p} integrated readOnly={isReadOnly||savingPhotoId===p.id}
                    imageAvailable={reviewImageAvailability[`${project.id}/${p.id}`]?.source===(p.previewUrl||(p as any).url||'')?reviewImageAvailability[`${project.id}/${p.id}`]?.available:undefined}
                    onConfirmed={record=>applyPhotoReviewResult(p.id,record)} onRegistered={()=>loadProject(project.id)} otherActions={onDraftSaved=><>
                  {!isReadOnly && (
                    <div className="mt-1.5 mb-1.5">
                      <PowerUpsModule
                        file={p.file} fileUrl={p.previewUrl} mimeType="image/jpeg"
                        onApplyPowerUp={(text) => {void updatePhotoMeta(p.id,{tipo:p.tipo,comentario:[p.comentario,text].filter(Boolean).join("\n")});}}
                        isReadOnly={isReadOnly}
                        insumoText={p.comentario || ""}
                        insumoType="photo"
                        insumoId={p.id}
                        insumoName={p.tipo || "Evidencia Fotográfica"}
                        locationCoords={p.lat && p.lng ? { lat: p.lat, lng: p.lng } : undefined}
                        isContextualized={p.isContextualized}
                        onApplyDetailedAnalysis={async (results) => {
                          for (const res of results) {
                            res.insumoId = p.id;
                            await saveCustomDocument(
                              `Resultados Puente Contextual: ${res.powerUpTitle}`,
                              "powerup_execution",
                              JSON.stringify(res)
                            );
                          }
                        }}
                      />
                    </div>
                  )}

                  {/* Persisted Puente Results for this photo */}
                  {documents && documents
                    .filter((doc: any) => doc.type === "powerup_execution")
                    .map((doc: any) => {
                      try {
                        const parsed = JSON.parse(doc.context);
                        if (parsed.insumoId === p.id) {
                          return (
                            <div key={doc.id} className="mt-2 text-left">
                              <VentanaResultadosPuente
                                data={parsed}
                                onRemove={isReadOnly ? undefined : () => removeDocument(doc.id)}
                              />
                            </div>
                          );
                        }
                      } catch (err) {
                        console.error("Error parsing powerup_execution doc.context", err);
                      }
                      return null;
                    })
                  }

                  <div className="mt-1 mb-2">
                    <div className="flex justify-between items-center text-[9px] mb-0.5">
                      <span className="text-slate-400">Aptitud de contenido (Longitud mínima):</span>
                      <span className={`font-bold ${(p.comentario || "").length < 40 ? "text-red-400" : (p.comentario || "").length < 120 ? "text-amber-400" : "text-emerald-400"}`}>
                        {(p.comentario || "").length === 0 ? "Sin contexto" : (p.comentario || "").length < 40 ? "Básico" : (p.comentario || "").length < 120 ? "Aceptable" : "Óptimo"}
                      </span>
                    </div>
                    <div className="w-full bg-slate-800 rounded-full h-1">
                      <div 
                        className={`h-1 rounded-full transition-all duration-300 ${(p.comentario || "").length < 40 ? "bg-red-500" : (p.comentario || "").length < 120 ? "bg-amber-500" : "bg-emerald-500"}`}
                        style={{ width: `${Math.min(((p.comentario || "").length / 200) * 100, 100)}%` }}
                      ></div>
                    </div>
                  </div>

                  {/* BADGE DE GOBERNANZA DE EVIDENCIA REMOTE GABINETE v2.1 */}
                  {(p.evidenceCategoryClass === "REMOTE_VISUAL" || p.evidenceOrigin === "REMOTE" || p.tipo === "REMOTE_STREET_VIEW") && (
                    <div className="mt-2 mb-2 p-2 bg-amber-950/40 border border-amber-500/40 rounded-lg space-y-1 text-left font-sans">
                      <div className="flex items-center justify-between gap-1 flex-wrap">
                        <span className="px-1.5 py-0.5 text-[8px] font-black uppercase bg-amber-500 text-slate-950 rounded tracking-wider">
                          🌐 TRABAJO DE GABINETE
                        </span>
                        <span className="text-[9px] font-bold text-amber-400">
                          {p.confidencePercentage || 100}% ({p.confidenceLevel || "HIGH"})
                        </span>
                      </div>
                      <div className="text-[8px] text-slate-300 font-mono leading-tight space-y-0.5">
                        <div>Fuente: <strong className="text-slate-200">{p.streetViewSource || p.sourceProvider || "Google Street View"}</strong></div>
                        <div>Fecha Toma Google: <strong className="text-slate-200">{p.streetViewMetadata?.captureDate || "N/D"}</strong></div>
                        {p.streetViewMetadata && (
                          <div>POV: HDG <strong className="text-cyan-400">{p.streetViewMetadata.heading}°</strong> | PITCH <strong className="text-cyan-400">{p.streetViewMetadata.pitch}°</strong> | FOV <strong className="text-cyan-400">{p.streetViewMetadata.fov}°</strong></div>
                        )}
                      </div>
                    </div>
                  )}

                  {/* BOTÓN Y ESTADO DE GUARDAR CONTEXTUALIZACIÓN (REQUERIMIENTO 1) */}
                  <details className="mt-3 rounded border border-slate-700 p-2 text-sm"><summary>Guardar borrador del contexto</summary>
                  <div className="mt-2.5 mb-2.5 bg-slate-900/50 p-2 rounded-lg border border-slate-800/40 flex flex-col gap-2">
                    {p.evidenceId ? (
                      <div className="flex flex-col gap-1">
                        <div className="flex justify-between items-center">
                          <span className="text-[10px] font-extrabold text-emerald-400 bg-emerald-950/80 px-2 py-0.5 rounded border border-emerald-800/40">
                            🛡️ EVIDENCIA: {p.evidenceId}
                          </span>
                          <span className="text-[9px] font-bold text-slate-400">
                            Guardado el {new Date(p.contextualizedAt || Date.now()).toLocaleDateString()}
                          </span>
                        </div>
                        <span className="text-[8px] text-slate-400 leading-normal">
                          Usuario: <strong className="text-slate-300">@{p.contextualizedBy || "Local"}</strong> | Coords: <strong className="text-slate-300">{p.lat?.toFixed(5)}, {p.lng?.toFixed(5)}</strong>
                        </span>
                        {!isReadOnly && (
                          <button
                            type="button"
                            disabled={savingPhotoId === p.id}
                            onClick={async () => {
                              try {
                                setSavingPhotoId(p.id);
                                const evId = await savePhotoContextualization(p.id);
                                onDraftSaved(p.comentario || '');
                                alert(`¡Contextualización actualizada!\nFolio: ${evId}`);
                              } catch (err: any) {
                                alert("Error: " + err.message);
                              } finally {
                                setSavingPhotoId(null);
                              }
                            }}
                            className="mt-1 text-center w-full bg-slate-800 hover:bg-slate-750 text-slate-300 text-[10px] py-1 px-2 rounded border border-slate-700 font-semibold transition"
                          >
                            {savingPhotoId === p.id ? "Actualizando..." : "Actualizar Contextualización"}
                          </button>
                        )}
                      </div>
                    ) : (
                      <div className="flex flex-col gap-1.5">
                        <div className="text-[9px] text-amber-400 font-medium leading-relaxed flex items-center gap-1">
                          ⚠️ Pendiente de guardar en Cadena de Custodia.
                        </div>
                        {!isReadOnly && (
                          <button
                            type="button"
                            disabled={savingPhotoId === p.id}
                            onClick={async () => {
                              try {
                                setSavingPhotoId(p.id);
                                const evId = await savePhotoContextualization(p.id);
                                onDraftSaved(p.comentario || '');
                                alert(`¡Evidencia contextualizada y guardada con éxito!\nFolio único generado: ${evId}`);
                              } catch (err: any) {
                                alert("Error: " + err.message);
                              } finally {
                                setSavingPhotoId(null);
                              }
                            }}
                            className="w-full bg-gradient-to-r from-sky-700 to-indigo-850 hover:from-sky-600 hover:to-indigo-750 text-white font-bold text-[10px] py-1.5 px-3 rounded shadow-md hover:shadow-lg transition-all duration-200 active:scale-[0.98] flex items-center justify-center gap-1"
                          >
                            {savingPhotoId === p.id ? "Guardando..." : "💾 Guardar Contextualización"}
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  </details>
                  


                  {visionData[p.id]?.extractedText && (
                    <span className="mt-0.5 inline-flex items-center gap-1 bg-blue-900/80 text-blue-200 text-[10px] px-2 py-0.5 rounded border border-blue-700">
                      🏷️ OCR:{" "}
                      <span className="truncate max-w-[7rem]">
                        {visionData[p.id].extractedText}
                      </span>
                    </span>
                  )}
                  {(visionData[p.id]?.faces?.count ?? 0) > 0 && (
                    <span className="mt-0.5 inline-flex items-center gap-1 bg-red-900/80 text-red-200 text-[10px] px-2 py-0.5 rounded border border-red-700">
                      👤 Rostros: {visionData[p.id].faces.count}
                    </span>
                  )}
                  <PhotoRolePresentation photo={p}>
                  <select
                    value={isAdditionalPhotoEvidence(p) ? "Evidencia Fotográfica Adicional" : p.tipo || ""}
                    onChange={(e) =>
                      updatePhotoMeta(p.id, {
                        tipo: e.target.value,
                        comentario: p.comentario,
                      })
                    }
                    disabled={isReadOnly || isAdditionalPhotoEvidence(p)}
                    className={`w-full mt-2 bg-gray-800 text-gray-200 border rounded-md p-1 text-sm outline-none focus:border-blue-500 hidden md:block disabled:opacity-50 ${!p.tipo ? 'border-amber-500/70 bg-amber-900/10' : 'border-gray-600'}`}
                  >
                    {p.tipo && <option value={p.tipo}>Rol persistido: {p.tipo}</option>}
                    {isAdditionalPhotoEvidence(p) ? <option value="Evidencia Fotográfica Adicional">Evidencia Adicional</option> : project?.geometryType === "lineal" ? (
                      <>
                        <option value="">Selecciona rol...</option>
                        <option value="Nodo Inicial">Nodo Inicial</option>
                        <option value="Nodo Intermedio">Nodo Intermedio</option>
                        <option value="Corredor">Corredor (Nodo Intermedio legacy)</option>
                        <option value="Nodo Final">Nodo Final</option>
                        <option value="Otro">Otro</option>
                      </>
                    ) : project?.geometryType === "poligono" ? (
                      <>
                        <option value="">Selecciona rol...</option>
                        <option value="Perímetro">Perímetro</option>
                        <option value="Interior">Interior</option>
                        <option value="Otro">Otro</option>
                      </>
                    ) : (
                      <>
                        <option value="">Selecciona rol...</option>
                        <option value="Nodo Principal">Nodo Principal</option>
                        <option value="Atractor de Riesgo">Atractor de Riesgo</option>
                        <option value="Ruta de Acceso/Escape">Ruta de Acceso/Escape</option>
                        <option value="Lugar de Acecho">Lugar de Acecho</option>
                        <option value="Frontera/Límite">Frontera/Límite</option>
                        <option value="Otro">Otro</option>
                      </>
                    )}
                  </select>
                  </PhotoRolePresentation>

                  {/* NUEVA SECCIÓN: RELACIÓN ANALÍTICA (FASE 7.12.4) */}
                  <div className="mt-3 p-3 bg-slate-950/40 rounded-xl border border-slate-800/80 space-y-3">
                    <div className="flex items-center gap-2 border-b border-slate-850 pb-1.5">
                      <span className="text-xs">🕸️</span>
                      <h4 className="text-[10px] font-black text-slate-300 uppercase tracking-wider">Relación Analítica</h4>
                    </div>

                    {/* Evidencia & Territorio (FASE 7.12.1) */}
                    <div className="grid grid-cols-2 gap-2 text-[9px] text-slate-400">
                      <div className="bg-slate-900/60 p-2 rounded border border-slate-850">
                        <span className="text-slate-500 font-bold block text-[8px] uppercase tracking-wider">Evidencia</span>
                        <div className="flex items-center gap-1 mt-0.5">
                          <span className="text-xs">📷</span>
                          <span className="font-semibold text-slate-300 truncate">{(p as any).source || (p.tipo === "STREET_VIEW" ? "STREET_VIEW" : "FIELD_CAPTURE")}</span>
                        </div>
                      </div>
                      <div className="bg-slate-900/60 p-2 rounded border border-slate-850">
                        <span className="text-slate-500 font-bold block text-[8px] uppercase tracking-wider">Territorio (📍 Ubicación)</span>
                        <div className="flex items-center gap-1 mt-0.5">
                          <span className="text-xs">📍</span>
                          <span className="font-semibold text-slate-300 truncate">
                            {project?.geometryType === "poligono" ? "POLÍGONO" : project?.geometryType === "lineal" ? "LÍNEA / CORREDOR" : "PUNTO"}
                          </span>
                        </div>
                        {p.lat && p.lng && (
                          <p className="text-[7.5px] text-sky-400 font-semibold truncate leading-none mt-1">
                            Región: {project?.nombre || "Zona del Proyecto"}
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Factores Criminógenos (FASE 7.12.2) */}
                    <div className="space-y-1.5">
                      <span className="text-slate-500 font-bold block text-[8px] uppercase tracking-wider">Factores Criminógenos Asociados</span>
                      
                      {/* Factores Actuales */}
                      <div className="flex flex-wrap gap-1">
                        {(!p.evidenceRelationship?.criminogenicFactors || p.evidenceRelationship.criminogenicFactors.length === 0) ? (
                          <span className="text-[9px] text-slate-600 italic">Ningún factor asociado</span>
                        ) : (
                          p.evidenceRelationship.criminogenicFactors.map((f: string, idx: number) => (
                            <span key={idx} className="bg-slate-850 text-slate-300 text-[8.5px] px-1.5 py-0.5 rounded border border-slate-750 font-medium">
                              {f}
                            </span>
                          ))
                        )}
                      </div>

                      {/* IA Sugerencias de Factores (FASE 7.12.5 - Lenguaje Probabilístico) */}
                      <div className="bg-slate-900/40 p-2 rounded border border-slate-850/80 space-y-1">
                        <span className="text-[7.5px] text-sky-400 font-bold uppercase tracking-wider">Sugerencias IA (Probabilístico)</span>
                        <div className="flex flex-wrap gap-1">
                          {EvidenceRelationshipEngine.suggestCriminogenicFactors({
                            tipo: p.tipo || "",
                            comentario: p.comentario || ""
                          }).map((sug: any, sIdx: number) => {
                            const isAdded = p.evidenceRelationship?.criminogenicFactors?.includes(sug.description) || false;
                            return (
                              <button
                                key={sIdx}
                                type="button"
                                disabled={isReadOnly}
                                onClick={async () => {
                                  if (isReadOnly) return;
                                  const currentFactors = p.evidenceRelationship?.criminogenicFactors || [];
                                  const newFactors = isAdded 
                                    ? currentFactors.filter((f: string) => f !== sug.description)
                                    : [...currentFactors, sug.description];

                                  const updatedRel: EvidenceRelationship = {
                                    id: p.evidenceRelationship?.id || `rel-${p.id}-${Date.now()}`,
                                    evidenceId: p.id,
                                    projectId: projectId || "N/A",
                                    source: (p as any).source || (p.tipo === "STREET_VIEW" ? "STREET_VIEW" : "FIELD_CAPTURE"),
                                    geography: {
                                      type: project?.geometryType === "poligono" ? "POLYGON" : project?.geometryType === "lineal" ? "LINE" : "POINT",
                                      latitude: p.lat || undefined,
                                      longitude: p.lng || undefined,
                                      area: project?.nombre || "Área General"
                                    },
                                    criminogenicFactors: newFactors,
                                    hypothesisLinks: p.evidenceRelationship?.hypothesisLinks || [],
                                    confidence: p.evidenceRelationship?.confidence || "MEDIUM",
                                    createdAt: p.evidenceRelationship?.createdAt || new Date().toISOString()
                                  };

                                  if (updatePhotoRelationship) {
                                    await updatePhotoRelationship(p.id, updatedRel);
                                  }
                                }}
                                className={`text-[8.5px] px-1.5 py-0.5 rounded transition duration-150 flex items-center gap-1 ${
                                  isAdded 
                                    ? "bg-emerald-950/80 text-emerald-400 border border-emerald-850/50 hover:bg-emerald-900/40"
                                    : "bg-slate-900 text-slate-400 border border-slate-850 hover:bg-slate-800 hover:text-slate-300"
                                }`}
                              >
                                {isAdded ? "✓" : "+"} {sug.description}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>

                    {/* Hipótesis Relacionadas (FASE 7.12.3) */}
                    <div className="space-y-1.5">
                      <span className="text-slate-500 font-bold block text-[8px] uppercase tracking-wider">Hipótesis Relacionadas</span>
                      
                      {/* Vínculos Actuales */}
                      <div className="flex flex-wrap gap-1">
                        {(!p.evidenceRelationship?.hypothesisLinks || p.evidenceRelationship.hypothesisLinks.length === 0) ? (
                          <span className="text-[9px] text-slate-600 italic">Ninguna hipótesis vinculada</span>
                        ) : (
                          p.evidenceRelationship.hypothesisLinks.map((h: string, idx: number) => (
                            <span key={idx} className="bg-sky-950/40 text-sky-400 text-[8.5px] px-1.5 py-0.5 rounded border border-sky-900/40 font-medium">
                              {h}
                            </span>
                          ))
                        )}
                      </div>

                      {/* IA Sugerencias de Hipótesis (FASE 7.12.5 - Lenguaje Probabilístico) */}
                      <div className="bg-slate-900/40 p-2 rounded border border-slate-850/80 space-y-1">
                        <span className="text-[7.5px] text-sky-400 font-bold uppercase tracking-wider">Vincular Hipótesis IA (Sugerido)</span>
                        <div className="flex flex-col gap-1">
                          {EvidenceRelationshipEngine.suggestHypothesisLinks({
                            tipo: p.tipo || "",
                            comentario: p.comentario || ""
                          }).map((sugHyp: any, hIdx: number) => {
                            const isAdded = p.evidenceRelationship?.hypothesisLinks?.includes(sugHyp.description) || false;
                            return (
                              <button
                                key={hIdx}
                                type="button"
                                disabled={isReadOnly}
                                onClick={async () => {
                                  if (isReadOnly) return;
                                  const currentLinks = p.evidenceRelationship?.hypothesisLinks || [];
                                  const newLinks = isAdded 
                                    ? currentLinks.filter((l: string) => l !== sugHyp.description)
                                    : [...currentLinks, sugHyp.description];

                                  const updatedRel: EvidenceRelationship = {
                                    id: p.evidenceRelationship?.id || `rel-${p.id}-${Date.now()}`,
                                    evidenceId: p.id,
                                    projectId: projectId || "N/A",
                                    source: (p as any).source || (p.tipo === "STREET_VIEW" ? "STREET_VIEW" : "FIELD_CAPTURE"),
                                    geography: {
                                      type: project?.geometryType === "poligono" ? "POLYGON" : project?.geometryType === "lineal" ? "LINE" : "POINT",
                                      latitude: p.lat || undefined,
                                      longitude: p.lng || undefined,
                                      area: project?.nombre || "Área General"
                                    },
                                    criminogenicFactors: p.evidenceRelationship?.criminogenicFactors || [],
                                    hypothesisLinks: newLinks,
                                    confidence: p.evidenceRelationship?.confidence || "MEDIUM",
                                    createdAt: p.evidenceRelationship?.createdAt || new Date().toISOString()
                                  };

                                  if (updatePhotoRelationship) {
                                    await updatePhotoRelationship(p.id, updatedRel);
                                  }
                                }}
                                className={`text-[8.5px] p-1.5 rounded transition duration-150 text-left flex items-start gap-1.5 leading-normal ${
                                  isAdded 
                                    ? "bg-sky-950/80 text-sky-400 border border-sky-850/50 hover:bg-sky-900/40"
                                    : "bg-slate-900 text-slate-400 border border-slate-850 hover:bg-slate-800 hover:text-slate-300"
                                }`}
                              >
                                <span className="mt-0.5">{isAdded ? "✓" : "+"}</span>
                                <span>{sugHyp.hypothesisId}: {sugHyp.description}</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  </div>
                
</>}/> }
</div>
              </div>
          </div>
          </div>
        ))}
            </div>
          </div>
        ));
      })()}</PerfiladorFlowSection>

      <CollapsibleWorkspaceModule title="Evidencia adicional"><div className="scroll-mt-52"><div className="pt-6 mt-4 border-t border-slate-800 space-y-4">
          {docFiles.length>0&&<details open className="rounded border border-slate-600 p-3"><summary>Cargas anteriores pendientes de completar</summary>
          <header className="space-y-1">
            <h4 className="text-base font-semibold text-slate-200 font-bold">Evidencias Adicionales</h4>
            <p className="text-xs text-slate-400">
              Adjunte archivos de evidencia adicionales (documentos, imágenes, audios, de video) y contextualícelos.
            </p>
          </header>
          <div className="flex flex-col gap-4 items-start w-full">
            <div className="w-full space-y-3 p-5 bg-slate-800/40 rounded-lg border border-slate-700">
              {docFiles.length > 0 && (
                <div className="flex justify-between items-center bg-sky-900/20 border border-sky-800 p-2 rounded">
                  <span className="text-xs text-sky-400 font-semibold">✓ {docFiles.length} archivo(s) preparado(s)</span>
                  <button type="button" disabled={isUploadingDoc} onClick={() => void attachmentDraft.clear()} className="text-red-400 hover:text-red-300 text-[10px] font-bold disabled:opacity-50">Cancelar</button>
                </div>
              )}
              <div className="w-full relative">
                {!isReadOnly && (
                  <button
                    type="button"
                    onClick={() => toggleDictation('docContext', (text) => {
                      setDocContext(prev => (prev ? `${prev.trim()} ${text}` : text));
                      setIsDocContextAudited(false);
                    })}
                    className={`absolute right-2 top-2 z-10 inline-flex items-center gap-1 rounded px-2 py-1 text-[9px] font-semibold border ${listeningField === 'docContext' ? "border-red-500 text-red-300 bg-red-900/60 animate-pulse" : "border-slate-600 text-slate-300 bg-slate-800/80 hover:bg-slate-700"}`}
                  >
                    <span>🎙️</span> {listeningField === 'docContext' ? "Grabando..." : "Dictar"}
                  </button>
                )}
                <textarea
                  spellCheck={true}
                  value={docContext}
                  disabled={isReadOnly || isUploadingDoc}
                  onChange={(e) => {
                    setDocContext(e.target.value);
                    setIsDocContextAudited(false);
                  }}
                  placeholder="Contexto, justificación o descripción del documento (Obligatorio)..."
                  className="w-full bg-slate-900 text-slate-200 border border-slate-600 rounded-md p-3 text-xs outline-none focus:border-sky-500 min-h-[100px] disabled:opacity-50"
                />
              </div>
              {!isReadOnly && (
                <div className="mt-1.5">
{docFiles.map((file,index)=>(
                  <PowerUpsModule key={file.name+index}
                    file={file} insumoName={file.name}
                    onApplyPowerUp={(text) => {setDocContext(previous=>[previous,text].filter(Boolean).join("\n"));setIsDocContextAudited(false);}}
                    isReadOnly={isReadOnly}
                    insumoText={docContext || ""}
                    insumoType="document_upload"
                    insumoId={"new_document_"+index}
                    isContextualized={isDocContextAudited}
                    onApplyDetailedAnalysis={async (results) => {
                      for (const res of results) {
                        res.insumoId = "new_document";
                        await saveCustomDocument(
                          `Resultados Puente Contextual: ${res.powerUpTitle}`,
                          "powerup_execution",
                          JSON.stringify(res)
                        );
                      }
                    }}
                  />
))}
                </div>
              )}

              {documents && documents
                .filter((doc: any) => doc.type === "powerup_execution")
                .map((doc: any) => {
                  try {
                    const parsed = JSON.parse(doc.context);
                    if (parsed.insumoId === "new_document") {
                      return (
                        <div key={doc.id} className="mt-2 text-left">
                          <VentanaResultadosPuente
                            data={parsed}
                            onRemove={isReadOnly ? undefined : () => removeDocument(doc.id)}
                          />
                        </div>
                      );
                    }
                  } catch (err) {
                    console.error("Error parsing powerup_execution doc.context", err);
                  }
                  return null;
                })
              }
              
              <div className="mt-1 mb-2">
                <div className="flex justify-between items-center text-[10px] mb-1">
                  <span className="text-slate-400">Aptitud de contenido (Longitud mínima):</span>
                  <span className={`font-bold ${docContext.length < 60 ? "text-red-400" : docContext.length < 180 ? "text-amber-400" : "text-emerald-400"}`}>
                    {docContext.length === 0 ? "Sin contexto" : docContext.length < 60 ? "Básico" : docContext.length < 180 ? "Aceptable" : "Óptimo"}
                  </span>
                </div>
                <div className="w-full bg-slate-800 rounded-full h-1.5">
                  <div 
                    className={`h-1.5 rounded-full transition-all duration-300 ${docContext.length < 60 ? "bg-red-500" : docContext.length < 180 ? "bg-amber-500" : "bg-emerald-500"}`}
                    style={{ width: `${Math.min((docContext.length / 250) * 100, 100)}%` }}
                  ></div>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    setIsRefiningDoc(true);
                    setDocSuggestions("");
                    setDocAuditScore(null);
                    try {
                      const selected = album.filter((p) => selectedIds.includes(p.id));
                      const photosToUse = selected.length > 0 ? selected : album.filter(p => p.lat != null && p.lng != null);
                      const minimalPhotos = photosToUse.map((p) => ({
                        id: p.id,
                        evidenceId: p.evidenceId || p.id,
                        lat: p.lat,
                        lng: p.lng,
                        tipo: p.tipo || "",
                        comentario: p.comentario || ""
                      }));
                      const res = await fetch("/api/refine-context", {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({
                          context: docContext + `\n\n(INSTRUCCIÓN DEL SISTEMA: Eres un Arquitecto de Datos e IA. Evalúa la idoneidad técnica del documento. Endurece tu criterio: exige que el usuario guíe a las APIs. Si es claro, score >= 80; si es vago, score < 80. OBLIGATORIO: Sin importar el score, SIEMPRE genera 3 sugerencias de refinamiento técnico usando estos Power-Ups según el tipo de archivo: 1. AUDIO/VIDEO: "Aplica Análisis de Diarización y Sentimiento". 2. IMAGEN/PDF: "Ejecuta OCR Avanzado y Extracción de Atributos Visuales". 3. GEOESPACIAL: "Consulta de Proximidad ST_DWithin y Grounding Dinámico". 4. TEXTO: "Activa Extracción de Entidades Salientes". 5. HISTÓRICO: "Búsqueda Semántica en Discovery Engine". Explica por qué esto mejora el análisis. DEVUELVE ÚNICA Y EXCLUSIVAMENTE UN OBJETO JSON VÁLIDO con las claves 'score' (número) y 'suggestions' (string). NO agregues markdown.)`,
                          originalHumanText: docContext,
                          photos: minimalPhotos,
                          mode: "suggest",
                          projectId,
                          geographyId: project?.geographyId || project?.canonicalGeography?.geographyId || null,
                          geometryType: project?.geometryType || "individual",
                          projectDescription: project?.descripcion || "",
                        }),
                      });
                      const textRes = await res.text();
                      let data;
                      try {
                        data = JSON.parse(textRes);
                      } catch (e) {
                        throw new Error(`La ruta /api/refine-context no existe o devolvió HTML (Status: ${res.status}).`);
                      }
                      if (res.ok) {
                        let scoreVal = data.score ?? 0;
                        let suggestionsVal = data.suggestions ?? "";
                        
                        if (suggestionsVal.includes("La respuesta de la IA") || suggestionsVal.includes("```")) {
                          try {
                            const match = suggestionsVal.match(/```(?:json)?\s*([\s\S]*?)\s*```/);
                            if (match && match[1]) {
                                const parsed = JSON.parse(match[1]) as Record<string, any>;
                                if (parsed && typeof parsed === 'object') {
                                  if (typeof parsed.score === 'number') scoreVal = parsed.score;
                                  if (typeof parsed.suggestions === 'string') suggestionsVal = parsed.suggestions;
                                }
                            } else {
                              const jsonMatch = suggestionsVal.match(/\{[\s\S]*\}/);
                              if (jsonMatch) {
                                  const parsed = JSON.parse(jsonMatch[0]) as Record<string, any>;
                                  if (parsed && typeof parsed === 'object') {
                                    if (typeof parsed.score === 'number') scoreVal = parsed.score;
                                    if (typeof parsed.suggestions === 'string') suggestionsVal = parsed.suggestions;
                                  }
                              }
                            }
                          } catch (e) {}
                        }

                        setDocSuggestions(suggestionsVal);
                        setDocAuditScore(scoreVal);
                        if (scoreVal >= 80) {
                          setIsDocContextAudited(true);
                        }
                      } else {
                        setError(data.error || "No se pudieron obtener sugerencias de IA.");
                      }
                    } catch (err) {
                      setError("Error de comunicación con IA.");
                    } finally {
                      setIsRefiningDoc(false);
                    }
                  }}
                  disabled={isRefiningDoc || !docContext.trim() || isReadOnly}
                  className="rounded-md bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-500 disabled:opacity-60"
                >
                  {isRefiningDoc ? <span className="flex items-center justify-center">Consultando IA... <ElapsedTime running={isRefiningDoc} /></span> : "Auditar Evidencia"}
                </button>
              </div>

              {docSuggestions && (
                <div className="mt-2 rounded-md border border-yellow-700 bg-yellow-900/30 px-3 py-2 text-xs text-yellow-200 space-y-2 w-full">
                  <div className="flex items-center justify-between mb-1">
                    <p className="font-semibold">Sugerencias de IA (Editable):</p>
                    {docAuditScore !== null && (
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${docAuditScore >= 80 ? 'bg-emerald-600 text-white' : 'bg-red-600 text-white'}`}>
                        Lógica: {docAuditScore}%
                      </span>
                    )}
                  </div>
                  <div className="relative w-full">
                    <button
                      type="button"
                      onClick={() => toggleDictation('docSuggestions', (text) => setDocSuggestions(prev => (prev ? `${prev.trim()} ${text}` : text)))}
                      className={`absolute right-2 top-2 z-10 inline-flex items-center gap-1 rounded px-2 py-1 text-[9px] font-semibold border ${listeningField === 'docSuggestions' ? "border-red-500 text-red-300 bg-red-900/60 animate-pulse" : "border-yellow-700 text-yellow-300 bg-yellow-900/80 hover:bg-yellow-805"}`}
                    >
                      <span>🎙️</span>
                    </button>
                    <textarea
                      spellCheck={true}
                      value={docSuggestions}
                      onChange={(e) => setDocSuggestions(e.target.value)}
                      className="w-full bg-yellow-950/50 border border-yellow-700/50 rounded-md p-3 pr-10 text-xs text-yellow-100 min-h-[80px] focus:outline-none focus:ring-1 focus:ring-yellow-500 resize-y"
                    />
                  </div>
                  <div className="flex flex-wrap gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => {
                        setDocSuggestions("");
                        setDocAuditScore(null);
                        setIsDocContextAudited(false);
                      }}
                      className="rounded-md border border-red-800 bg-red-900/50 px-2 py-1 text-xs font-medium text-red-200 hover:bg-red-800/50"
                    >
                      Descartar (Usar Original)
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        setIsAuditingDoc(true);
                        setError(null);
                        try {
                          const selected = album.filter((p) => selectedIds.includes(p.id));
                          const photosToUse = selected.length > 0 ? selected : album.filter(p => p.lat != null && p.lng != null);
                          const minimalPhotos = photosToUse.map((p) => ({
                            id: p.id,
                            evidenceId: p.evidenceId || p.id,
                            lat: p.lat,
                            lng: p.lng,
                            tipo: p.tipo || "",
                            comentario: p.comentario || ""
                          }));
                          const res = await fetch("/api/refine-context", {
                            method: "POST",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({ 
                              context: docSuggestions + `\n\n(INSTRUCCIÓN DEL SISTEMA: Evalúa la pertinencia técnica. Endurece el criterio. Score >= 80 si tiene sentido técnico. OBLIGATORIO: Asegura incluir 3 sugerencias usando Power-Ups como 'OCR Avanzado', 'Diarización', 'Extracción de Entidades' o 'Búsqueda Semántica'. DEVUELVE ÚNICA Y EXCLUSIVAMENTE UN OBJETO JSON VÁLIDO con 'score' y 'suggestions'. NO agregues markdown.)`, 
                              originalHumanText: docSuggestions,
                              photos: minimalPhotos,
                              mode: "audit",
                              projectId,
                              geographyId: project?.geographyId || project?.canonicalGeography?.geographyId || null,
                              geometryType: project?.geometryType || "individual",
                              projectDescription: project?.descripcion || "",
                            }),
                          });
                          const textRes = await res.text();
                          let data;
                          try {
                            data = JSON.parse(textRes);
                          } catch (e) {
                            throw new Error(`La ruta /api/refine-context no existe o devolvió HTML (Status: ${res.status}).`);
                          }
                          if (res.ok) {
                            let scoreVal = data.score ?? 0;
                            let suggestionsVal = data.suggestions ?? "";
                            if (suggestionsVal.includes("La respuesta de la IA") || suggestionsVal.includes("```")) {
                              try {
                                const match = suggestionsVal.match(/```(?:json)?\s*([\s\S]*?)\s*```/);
                                if (match && match[1]) {
                                  const parsed = JSON.parse(match[1]) as Record<string, any>;
                                  if (parsed && typeof parsed === 'object') {
                                    if (typeof parsed.score === 'number') scoreVal = parsed.score;
                                    if (typeof parsed.suggestions === 'string') suggestionsVal = parsed.suggestions;
                                  }
                                } else {
                                  const jsonMatch = suggestionsVal.match(/\{[\s\S]*\}/);
                                  if (jsonMatch) {
                                    const parsed = JSON.parse(jsonMatch[0]) as Record<string, any>;
                                    if (parsed && typeof parsed === 'object') {
                                      if (typeof parsed.score === 'number') scoreVal = parsed.score;
                                      if (typeof parsed.suggestions === 'string') suggestionsVal = parsed.suggestions;
                                    }
                                  }
                                }
                              } catch(e) {}
                            }
                            setDocSuggestions(suggestionsVal);
                            setDocAuditScore(scoreVal);
                            if (scoreVal >= 80) setIsDocContextAudited(true);
                          }
                          else setError(data.error || "Error al auditar sugerencia.");
                        } catch (err) { setError("Error de comunicación al auditar."); }
                        finally { setIsAuditingDoc(false); }
                      }}
                      disabled={isAuditingDoc || !docSuggestions.trim()}
                      className="rounded-md bg-indigo-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-600 disabled:opacity-50 transition-colors"
                    >
                      {isAuditingDoc ? <span className="flex items-center justify-center">Auditando... <ElapsedTime running={isAuditingDoc} /></span> : "Auditar y Mejorar Redacción"}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setDocContext((prev) => (prev ? `${prev}\n\n${docSuggestions}` : docSuggestions));
                        setDocSuggestions("");
                        setIsDocContextAudited(true);
                      }}
                      disabled={isAuditingDoc || (docAuditScore !== null && docAuditScore < 80)}
                      className="rounded-md bg-emerald-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-600 disabled:opacity-50 transition-colors"
                    >
                      Aplicar Power-Up Sugerido {(docAuditScore !== null && docAuditScore < 80) ? '(Requiere 80%)' : ''}
                    </button>
                  </div>
                </div>
              )}

              {docUploadError && (
                <p role="alert" className="rounded-md border border-red-800 bg-red-950/40 px-3 py-2 text-xs text-red-200">
                  {docUploadError}
                </p>
              )}

              <button
                type="button"
                onClick={handlePersistAdditionalEvidence}
                disabled={isReadOnly || isUploadingDoc || docFiles.length === 0 || !docContext.trim()}
                className="w-full rounded-md bg-sky-700 px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-sky-600 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {isUploadingDoc ? "Guardando y procesando evidencia..." : "Guardar y procesar evidencia adicional"}
              </button>
            </div>

          </div></details>}
          <PerfiladorFlowSection step="album">
            <div id="report-readiness-attachments" className="scroll-mt-52">
            {documents?.some((doc: any) => doc.type !== "powerup_execution" && Boolean(doc.url) && !album.some((photo:any)=>photo.sourceDocumentId===doc.id)) && (
              <div className="w-full space-y-3">
                <h5 className="text-xs font-semibold text-slate-300">Archivos incorporados al expediente</h5>
                {documents
                  .filter((doc: any) => doc.type !== "powerup_execution" && Boolean(doc.url) && !album.some((photo:any)=>photo.sourceDocumentId===doc.id))
                  .map((doc: any) => (
                    <PendingEvidenceEditor
                      key={doc.id}
                      d={doc}
                      projectId={projectId}
                      album={album}
                      selectedIds={selectedIds}
                      project={project}
                      isReadOnly={isReadOnly}
                    />
                  ))}
              </div>
            )}
          </div>
          </PerfiladorFlowSection>
        </div></div></CollapsibleWorkspaceModule>

      {/* Formulario de Hipótesis y Precisiones de Barridos en la página principal */}
      <CollapsibleWorkspaceModule title="Objetivo del Análisis"><AnalysisObjectivePanel /></CollapsibleWorkspaceModule>

      {/* 4. AUDITORÍA SOFT IA */}
      <PerfiladorFlowSection step="report"><CEIPOLCard
        variant="glass"
        className="max-w-4xl mx-auto w-full mt-6 space-y-4 font-sans"
      >
        <header className="flex items-center justify-between border-b border-slate-800/80 pb-3">
          <div className="flex items-center gap-2">
            <span className="text-lg">🛡️</span>
            <h4 className="text-xs font-black text-slate-100 uppercase tracking-wider">
              Auditoría Soft IA
            </h4>
          </div>
          <span className={`px-2.5 py-1 text-[9px] font-bold rounded-full tracking-wider uppercase ${isHypothesisValidatedInWorkspace ? "bg-emerald-950 text-emerald-400 border border-emerald-800" : "bg-amber-950 text-amber-400 border border-amber-800"}`}>
            {isHypothesisValidatedInWorkspace ? project?.analysisObjective ? "OBJETIVO REGISTRADO" : "PROPÓSITO HISTÓRICO REGISTRADO" : "OBJETIVO PENDIENTE"}
          </span>
        </header>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <CEIPOLCard
            variant="default"
            className="p-4 flex flex-col gap-1.5"
          >
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Imágenes disponibles</span>
            <div className="flex items-center gap-2 mt-1">
              <span className={album.length > 0 ? "text-emerald-400 text-xs font-black" : "text-amber-400 text-xs font-black"}>
                {album.length > 0 ? "✓ Disponibles" : "⚠ Pendiente"}
              </span>
            </div>
            <p className="text-[10px] text-slate-500 leading-normal">La disponibilidad de archivos no sustituye su contextualización ni confirmación en el álbum.</p>
          </CEIPOLCard>

          <CEIPOLCard
            variant="default"
            className="p-4 flex flex-col gap-1.5"
          >
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Correspondencia Territorial</span>
            <div className="flex items-center gap-2 mt-1">
              <span className={project?.latitude || album.some(p => p.lat != null) ? "text-emerald-400 text-xs font-black" : "text-amber-400 text-xs font-black"}>
                {project?.latitude || album.some(p => p.lat != null) ? "✓ Compatible" : "⚠ Sin georreferencia"}
              </span>
            </div>
            <p className="text-[10px] text-slate-500 leading-normal">Cruce geoespacial de polígonos, corredores e hitos urbanos.</p>
          </CEIPOLCard>

          <CEIPOLCard
            variant="default"
            className="p-4 flex flex-col gap-1.5"
          >
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Propósito del análisis</span>
            <div className="flex items-center gap-2 mt-1">
              <span className={isHypothesisValidatedInWorkspace ? "text-emerald-400 text-xs font-black" : "text-amber-400 text-xs font-black"}>
                {isHypothesisValidatedInWorkspace ? "✓ Registro humano disponible" : "⚠ Pendiente de registro"}
              </span>
            </div>
            <p className="text-[10px] text-slate-500 leading-normal">El registro del propósito no sustituye la revisión de evidencias y hallazgos.</p>
          </CEIPOLCard>
        </div>
      </CEIPOLCard></PerfiladorFlowSection>

      {beforeSweepWorkspace}

      <div className="flex flex-col gap-6 pt-6 mt-6 border-t border-slate-800 w-full print:hidden">

      {/* PASO 2: MAPA INTERACTIVO */}
      <PerfiladorFlowSection step="map"><div className="flex flex-col space-y-4 bg-slate-900/40 p-5 rounded-xl border border-slate-700/50">
        <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800/80 pb-3">
          <div className="space-y-1">
            <h4 className="text-base font-semibold text-slate-200 flex items-center gap-2">
              <span>📍</span> Mapa Interactivo de Evidencias
            </h4>
            <p className="text-xs text-slate-400">
              Visualización en tiempo real del polígono de interés y la geolocalización de las evidencias de campo.
            </p>
          </div>
        </header>
        <div className="w-full overflow-hidden rounded-lg border border-slate-700 bg-slate-950/20">
          {!perfiladorAnalysisArea(project) && album.filter(p => p.lat != null && p.lng != null && Number.isFinite(Number(p.lat)) && Number.isFinite(Number(p.lng))).length === 0 ? (
            <CEIPOLEmptyState
              icon="📍"
              title="Sin ubicación disponible"
              description="Seleccione fotografías con coordenadas GPS o agregue vértices al mapa."
            />
          ) : (
            project && (
              <CollapsibleWorkspaceModule title="Mapa del expediente"><ProjectMap
                readOnly={isReadOnly}
                project={project}
                album={album}
                geometryType={project.geometryType || "individual"}
                canonicalGeography={project.canonicalGeography}
                interestRadiusMeters={analysisRadius}
                coordinates={album.filter(p => p.lat != null && p.lng != null && Number.isFinite(Number(p.lat)) && Number.isFinite(Number(p.lng)) && geographicEvidenceRole(p) !== "NONE" && !p.isIndependentPoi && p.tipo !== "POI").map((photo) => ({
                  lat: Number(photo.lat),
                  lng: Number(photo.lng),
                }))}
                onPoiSelect={handleStartStreetViewFlow}
                onAddPoint={handleAddMapPoint}
                onMoveMarker={updatePhotoCoordinates}
                onCandidateCapture={handleCandidateCapture}
                onUpdateCoordinates={(newCoords) => {
                  newCoords.forEach((coord, idx) => {
                    const photo = album.filter(p => p.lat != null && p.lng != null && Number.isFinite(Number(p.lat)) && Number.isFinite(Number(p.lng)) && geographicEvidenceRole(p) !== "NONE" && !p.isIndependentPoi && p.tipo !== "POI")[idx];
                    if (photo && (photo.lat !== coord.lat || photo.lng !== coord.lng)) {
                      void updatePhotoCoordinates(photo.id, coord.lat, coord.lng);
                    }
                  });
                }}
              /></CollapsibleWorkspaceModule>
            )
          )}
        </div>

        {/* CINTILLA TEMPORAL DE MAPA (MAP EVIDENCE CAPTURE LAYER) */}
        {mapTemporaryCintilla.length > 0 && (
          <div className="mt-4 bg-slate-950/80 border border-slate-800 rounded-xl p-4 space-y-4 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-800 pb-2">
              <div className="flex items-center gap-2">
                <span className="text-base">🎞️</span>
                <h4 className="text-xs font-black text-slate-200 uppercase tracking-wider">
                  Cintilla Temporal de Evidencias de Mapa ({mapTemporaryCintilla.length})
                </h4>
              </div>
              <button
                type="button"
                onClick={() => {
                  if (confirm("¿Desea limpiar todas las capturas de mapa temporales?")) {
                    setMapTemporaryCintilla([]);
                  }
                }}
                className="text-[10px] text-red-400 hover:text-red-300 font-bold uppercase tracking-wider"
              >
                Limpiar todo
              </button>
            </div>

            <div className="flex gap-4 overflow-x-auto pb-3 scrollbar-thin scrollbar-thumb-slate-800 scrollbar-track-transparent">
              {mapTemporaryCintilla.map((item, idx) => (
                <div 
                  key={item.id} 
                  className="flex-shrink-0 w-72 bg-slate-900 border border-slate-800 rounded-lg p-3 space-y-3 relative group animate-fade-in"
                >
                  <div className="w-full h-36 relative rounded overflow-hidden bg-black border border-slate-800">
                    <img 
                      src={item.url} 
                      alt={`Captura de Mapa ${idx + 1}`}
                      className="w-full h-full object-cover"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        setMapTemporaryCintilla(prev => prev.filter(c => c.id !== item.id));
                      }}
                      className="absolute top-1.5 right-1.5 p-1 bg-red-600/90 text-white hover:bg-red-500 rounded-full shadow-lg border border-red-500/20"
                      title="Eliminar de la cintilla"
                    >
                      <svg xmlns="http://www.w3.org/2000/svg" width="12" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                        <line x1="18" y1="6" x2="6" y2="18"></line>
                        <line x1="6" y1="6" x2="18" y2="18"></line>
                      </svg>
                    </button>
                  </div>

                  <div className="space-y-2 text-[10px]">
                    <div className="grid grid-cols-2 gap-1 text-[9px] text-slate-400 border-b border-slate-800 pb-1.5">
                      <div><span className="text-slate-500 font-bold">Origen:</span> MAP_CAPTURE</div>
                      <div><span className="text-slate-500 font-bold">Tipo:</span> STATIC_MAP_CONTEXT</div>
                      <div><span className="text-slate-500 font-bold">Geometría:</span> {item.geometryType}</div>
                      <div><span className="text-slate-500 font-bold">Contexto:</span> {item.captureContext}</div>
                      <div className="col-span-2"><span className="text-slate-500 font-bold">Coords:</span> {item.lat.toFixed(5)}, {item.lng.toFixed(5)}</div>
                    </div>

                    <div>
                      <label className="block text-[9px] font-bold text-slate-400 uppercase tracking-wider mb-1">
                        Categoría Táctica *
                      </label>
                      <select
                        value={item.streetViewCategory}
                        onChange={(e) => {
                          const val = e.target.value as any;
                          setMapTemporaryCintilla(prev => prev.map(c => c.id === item.id ? { ...c, streetViewCategory: val } : c));
                        }}
                        className="w-full bg-slate-950/60 border border-slate-800 rounded-lg p-1.5 text-[10px] text-slate-200 focus:outline-none focus:border-sky-500/50"
                      >
                        <option value="hideout">Lugar de acecho o escondite</option>
                        <option value="graffiti">Grafiti de pandilla</option>
                        <option value="denue_interest">Punto de interés DENUE</option>
                        <option value="other">Otros / Sin clasificar</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-[9px] font-bold text-slate-400 uppercase tracking-wider mb-1">
                        Comentario / Observación *
                      </label>
                      <textarea
                        value={item.comentario}
                        onChange={(e) => {
                          const val = e.target.value;
                          setMapTemporaryCintilla(prev => prev.map(c => c.id === item.id ? { ...c, comentario: val } : c));
                        }}
                        placeholder="Describa el contexto o la actualización de trazado observada..."
                        rows={2}
                        className="w-full bg-slate-950/60 border border-slate-800 rounded-lg p-1.5 text-[10px] text-slate-200 placeholder:text-slate-600 focus:outline-none focus:border-sky-500/50 resize-none"
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div className="flex justify-end pt-2 border-t border-slate-800/60">
              <CEIPOLButton
                variant="primary"
                size="sm"
                disabled={isCapturingMap || mapTemporaryCintilla.some(c => !c.comentario.trim())}
                onClick={() => setMapConfirmModal({ isOpen: true })}
              >
                {isCapturingMap ? "Incorporando..." : "📥 Incorporar Capturas de Mapa al Expediente (ADR-011)"}
              </CEIPOLButton>
            </div>
            {mapTemporaryCintilla.some(c => !c.comentario.trim()) && (
              <p className="text-[9px] text-amber-400 text-right leading-none mt-1">
                ⚠️ Complete el comentario / observación de todas las capturas de mapa para poder incorporarlas.
              </p>
            )}
          </div>
        )}
      </div></PerfiladorFlowSection>





      {/* MÓDULO DE DEMOGRAFÍA TERRITORIAL OFICIAL INEGI (Paso 5) */}
      <div id="perfilador-scince" className="scroll-mt-52"><CollapsibleWorkspaceModule title="Contexto territorial INEGI"><ScinceHumanContextPanel
        key={project?.id || "scince-no-project"}
        coverageRadiusMeters={analysisRadius}
        onCoverageSaved={async()=>{if(project?.id)await loadProject(project.id);}}
        projectId={project?.id || ""}
        canonicalGeography={project?.canonicalGeography}
        analysis={analysisResult as any}
        isReadOnly={isReadOnly}
        updateProjectDetails={updateProjectDetails as any}
        setAnalysisResult={setAnalysisResult as any}
      /></CollapsibleWorkspaceModule></div>

      {/* MÓDULO DE GIROS COMERCIALES Y NEGOCIOS (INEGI DENUE) (Paso 6) */}
      <CollapsibleWorkspaceModule title="Establecimientos INEGI DENUE"><div className="flex flex-col space-y-4 bg-slate-900/40 p-5 rounded-xl border border-slate-700/50">
        <CEIPOLSectionHeader
          icon="🏬"
          title="Revisión de establecimientos — INEGI DENUE"
          subtitle={`Consulte establecimientos en el área de interés de la geografía seleccionada. Radio: ${analysisRadius} m.`}
          className="mb-2"
          actions={
            <>
              {isCheckingDenue ? <CEIPOLBadge status="processing">Consultando INEGI…</CEIPOLBadge> : <>
                {statusDenue === "unverified" && <CEIPOLBadge status="pending">Sin comprobar</CEIPOLBadge>}
                {statusDenue === "online" && <CEIPOLBadge status="validated">Datos recibidos</CEIPOLBadge>}
                {statusDenue === "empty" && <CEIPOLBadge status="pending">Consulta sin resultados</CEIPOLBadge>}
                {statusDenue === "offline" && <CEIPOLBadge status="error">Consulta no disponible</CEIPOLBadge>}
              </>}
            </>
          }
        />
        {isCheckingDenue ? (
          <CEIPOLLoader message="Consultando información comercial INEGI DENUE" />
        ) : (
          <div className="flex flex-col md:flex-row gap-3 w-full p-4 bg-slate-800/40 rounded-lg border border-slate-700 items-start md:items-center">
            <p className="text-xs text-slate-300 flex-1">
              {perfiladorAnalysisArea(project) ? `Establecimientos por coordenadas dentro de ${analysisRadius} m del centro de análisis. IA los contrasta con el objetivo y el contexto previo para proponer hasta diez comercios de interés. La cobertura censal por unidades completas se consulta en SCINCE.` : "Confirme primero la geografía del expediente."}
            </p>
            <CEIPOLButton
              variant="primary"
              loading={isCheckingDenue}
              disabled={!perfiladorAnalysisArea(project) || isReadOnly}
              onClick={async (e: React.MouseEvent<HTMLButtonElement>) => {
                const requestSequence=++denueRequestSequence.current,requestedProjectId=project?.id;
                setClickCoords({ x: e.clientX, y: e.clientY });
                setIsCheckingDenue(true);
                setDenueQueryError(null);
                setError(null);
                try {
                  const area = perfiladorAnalysisArea(project);
                  if (!area) throw new Error("Confirme la geografía del expediente antes de consultar DENUE.");
                  const centerLat = area.center.lat, centerLng = area.center.lng;

                  const response=await fetch('/api/perfilador/denue',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({projectId:project?.id,lat:centerLat,lng:centerLng,radiusMeters:analysisRadius}),signal:AbortSignal.timeout(55000)});
                  const data=await response.json();
                  if(requestSequence!==denueRequestSequence.current||requestedProjectId!==denueProjectScope.current)return;
                  if(!response.ok)throw new Error((data.error||'No fue posible consultar DENUE.')+(data.reference?' Referencia: '+data.reference:''));
                  if(data.projectId!==requestedProjectId)throw new Error('El expediente cambió durante la consulta. Consulta DENUE nuevamente.');
                  const denueStatus = data.denueStatus || (data.exito ? "SUCCESS" : "PROVIDER_ERROR");
                  setStatusDenue(denueStatus === "SUCCESS" ? "online" : denueStatus === "EMPTY" ? "empty" : "offline");
                  if (denueStatus === "SUCCESS") {
                    const newContext = `[CONTEXTO COMERCIAL - INEGI DENUE] La consulta en el área de interés con radio de ${analysisRadius} metros devolvió ${data.total} establecimientos registrados. ${data.resumen}. El catálogo describe giros económicos; no acredita incidentes, delitos ni riesgos por sí solo.`;
                    const sourceItem = adaptDenueScinceSource({
                      expedienteId: project?.id,
                      integrity: data.previewObservation?.epistemicIntegrity,
                      observationReference: data.previewObservation?.sourceEvidenceId,
                    });
                    if (!canAdmitSourceToInstitutionalContext(sourceItem)) {
                      setError("DENUE no cuenta con elegibilidad institucional para incorporarse al expediente.");
                      return;
                    }
                    setDenueDataConfirm({ content: newContext, integrity: data.epistemicIntegrity, sourceItem, payload: data });
                  } else if (denueStatus === "EMPTY") {
                    setError("SIN ESTABLECIMIENTOS DENUE EN LA GEOMETRÍA CONSULTADA");
                  } else if (denueStatus === "NOT_CONFIGURED") {
                    setError("DENUE no está configurado en este entorno.");
                  } else if (denueStatus === "AUTH_ERROR") {
                    setError("Credencial DENUE inválida o no autorizada.");
                  } else {
                    setError(data.error || "Error al consultar INEGI DENUE.");
                  }
                } catch (err: any) { if(requestSequence!==denueRequestSequence.current||requestedProjectId!==denueProjectScope.current)return;const message=err?.name==='TimeoutError'?'DENUE tardó más de lo previsto. Vuelve a consultar; no se incorporaron datos parciales.':err.message||'Error de red al conectar con DENUE.';setStatusDenue("offline");setError(message);setDenueQueryError(message); }
                finally { if(requestSequence===denueRequestSequence.current)setIsCheckingDenue(false); }
              }}
            >
              🏪 Barrer establecimientos DENUE
            </CEIPOLButton>
            {denueQueryError&&<p role="alert" className="text-sm text-red-300">{denueQueryError}</p>}
          </div>
        )}
      {project&&<OrderedFlowAnalysisPanel projectId={project.id} stage="denue" actorId={String(user?.id||"")} readOnly={isReadOnly} revision={JSON.stringify(project)}/>}</div></CollapsibleWorkspaceModule>




      <PerfiladorFlowSection step="incidence"><PerfiladorInstitutionalIncidencePanel key={project?.id} projectId={project?.id||""} radiusMeters={analysisRadius} readOnly={isReadOnly} autoQuery={false}/></PerfiladorFlowSection>
      {/* PASO 10: RESTO DEL ANÁLISIS GEOINT */}
      <PerfiladorFlowSection step="multimodal"><div className="flex flex-col space-y-6 pt-6 mt-6 border-t border-slate-800 w-full">
        <header className="space-y-1 border-b border-slate-800 pb-2">
          <h3 className="text-sm font-bold text-slate-300 tracking-wider uppercase">Consultas y barridos de información</h3>
        </header>

        <div className="space-y-2 rounded-xl border border-slate-700 p-4">
          <button type="button" disabled className="text-sm text-slate-400">Consulta vehicular REPUVE</button>
          <p className="text-xs text-slate-400">Consulta pendiente de rehabilitación.</p>
        </div>

        {/* 10.2: CIFA-CEIPOL v3.0 */}
        <CollapsibleWorkspaceModule title="Fuentes abiertas CIFA"><CifaCeipolPanel
          project={project}
          onConfirmObservedRecords={async (sources) => {
            if (isReadOnly || !project) throw new Error("EXPEDIENT_READ_ONLY");
            const findings = prepareCifaFindingsForProject(sources);
            if (!findings.length) throw new Error("CIFA_NO_STRUCTURED_OBSERVED_RECORDS");
            const rssMetadata=sources.find(source=>source.sourceKey==='rss_regional')?.providerMetadata as {locationName?:unknown}|undefined;
            const rssLocation=typeof rssMetadata?.locationName==='string'?rssMetadata.locationName.trim():'';
            await updateProjectDetails({
              ...(rssLocation?{osintRssLocationName:rssLocation}:{}),
              osintFindings: mergeStructuredRecords(
                (project as any).osintFindings,
                findings,
                (item) => item.id,
                mergeCifaFindingObservations
              ),
            } as any);
          }}
        /></CollapsibleWorkspaceModule>

        <div className="space-y-2 rounded-xl border border-slate-700 p-4">
          <button type="button" disabled className="text-sm text-slate-400">Registro de personas desaparecidas RNPDNO</button>
          <p className="text-xs text-slate-400">Consulta pendiente de rehabilitación.</p>
        </div>

        <CollapsibleWorkspaceModule title="Barrido StreetView"><PerfiladorStreetViewSweep onBusy={setIsCheckingStreetViewSweep} /></CollapsibleWorkspaceModule>

        {/* 10.4: Multimodal Search */}
        {project&&<PerfiladorMultimodalPanel projectId={project.id} actorId={String(user?.id||"")} photos={normalizedAlbum} readOnly={isReadOnly} onBusyChange={setIsCheckingGeo} revision={JSON.stringify(project)}/>}

        {/* 10.5: Additional Evidence */}
        
      </div></PerfiladorFlowSection>
    
      {/* PASO 11: GRAFO DE CONEXIONES Y REDES DELICTIVAS (BigQuery) */}
      <div aria-hidden="true" style={{position:"absolute",left:-99999,top:0,width:1200,pointerEvents:"none"}} {...({inert:""} as any)}><CollapsibleWorkspaceModule title="Relaciones del expediente"><div aria-hidden="true" style={{position:"absolute",left:-99999,top:0,width:1200,pointerEvents:"none"}} {...({inert:""} as any)}><div id="network-graph-container" className="flex flex-col space-y-4 bg-slate-900/40 p-5 rounded-xl border border-slate-700/50">
        <header className="space-y-1">
          <h4 className="text-base font-semibold text-slate-200 font-bold">👥 Grafo de Relaciones y Redes Delictivas</h4>
          <p className="text-xs text-slate-400">Vínculos de apoyo y contraste registrados en la hipótesis del expediente.</p>
        </header>
        <div className="w-full">
          <DynamicErrorBoundary moduleName="Hypothesis Intelligence Graph (HIG 2.0)">
            <CollapsibleWorkspaceModule title="Red de vínculos"><NetworkDashboard project={project} album={album} /></CollapsibleWorkspaceModule>
          </DynamicErrorBoundary>
        </div>
      </div></div></CollapsibleWorkspaceModule></div>
    


            {/* 3. RESUMEN Y AJUSTES DE BARRIDOS DE INTELIGENCIA (REPLAZADO POR TODO EL CONTENIDO DE RESUMEN Y CIERRE) */}
            <PerfiladorFlowSection step="report"><div className="space-y-6">
              {/* Overview Dashboard Cards */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                {/* Progress Gauge */}
                <div className="bg-slate-900/60 border border-slate-800 rounded-2xl p-6 flex flex-col items-center text-center justify-between min-h-[190px] relative overflow-hidden shadow-xl">
                  <div className="absolute top-0 right-0 w-32 h-32 bg-indigo-500/5 rounded-full blur-[40px] pointer-events-none"></div>
                  <h4 className="text-xs font-black text-slate-400 uppercase tracking-widest mb-2">Estado de los barridos registrados</h4>
                  
                  {(() => {
                    const sweeps = project?.sweeps || [];
                    const {registered:totalSweeps,resolved:completedSweeps,percent:completenessPercentage}=registeredSweepProgress(sweeps);
                    return (
                      <>
                        <div className="relative flex items-center justify-center h-24 w-24">
                          <svg className="w-full h-full transform -rotate-90">
                            <circle cx="48" cy="48" r="40" className="stroke-slate-850 fill-none" strokeWidth="8" />
                            <circle
                              cx="48"
                              cy="48"
                              r="40"
                              className="stroke-sky-500 fill-none transition-all duration-700 ease-out"
                              strokeWidth="8"
                              strokeDasharray="251.2"
                              strokeDashoffset={251.2 - (251.2 * completenessPercentage) / 100}
                              strokeLinecap="round"
                            />
                          </svg>
                          <div className="absolute flex flex-col items-center">
                            <span className="text-xl font-black text-white">{completenessPercentage}%</span>
                            <span className="text-[8px] text-slate-500 font-bold uppercase">{totalSweeps?'Resuelto':'Sin barridos'}</span>
                          </div>
                        </div>

                        <p className="text-[10px] text-slate-400 font-medium mt-2">
                          {totalSweeps === 0 
                            ? "No se han ejecutado barridos de información." 
                            : `${completedSweeps} de ${totalSweeps} barridos completados.`}
                        </p>
                      </>
                    );
                  })()}
                </div>

                {/* Pending Summary */}
                <div className="bg-slate-900/60 border border-slate-800 rounded-2xl p-6 flex flex-col justify-between min-h-[190px] relative overflow-hidden shadow-xl">
                  <div className="absolute top-0 right-0 w-32 h-32 bg-cyan-500/5 rounded-full blur-[40px] pointer-events-none"></div>
                  {(() => {
                    const sweeps = project?.sweeps || [];
                    const pendingSweeps = sweeps.filter((s: any) => s.status === "Pendiente"&&!isPerfiladorVialSweep(s)).length;
                    return (
                      <>
                        <div>
                          <h4 className="text-xs font-black text-slate-400 uppercase tracking-widest mb-1.5">Elementos Pendientes</h4>
                          {pendingSweeps > 0 ? (
                            <div className="space-y-1">
                              <span className="text-3xl font-black text-amber-400 font-mono leading-none">{pendingSweeps}</span>
                              <p className="text-xs text-slate-300 font-semibold leading-relaxed">
                                Barridos de información requieren ser integrados o descartados.
                              </p>
                            </div>
                          ) : (
                            <div className="space-y-1">
                              <span className="text-3xl font-black text-emerald-400 font-mono leading-none">0</span>
                              <p className="text-xs text-slate-300 font-semibold leading-relaxed">
                                Todos los barridos tácticos han sido integrados o descartados correctamente.
                              </p>
                            </div>
                          )}
                        </div>
                        
                        <div className="border-t border-slate-800/80 pt-2.5">
                          {pendingSweeps > 0 ? (
                            <div className="flex items-center gap-1.5 text-[9px] font-black text-amber-500 uppercase tracking-wide">
                              <span className="animate-ping w-1.5 h-1.5 bg-amber-500 rounded-full"></span>
                              <span>Bloqueo Activo - Resuelva para salir</span>
                            </div>
                          ) : (
                            <div className="flex items-center gap-1.5 text-[9px] font-black text-emerald-400 uppercase tracking-wide">
                              <span className="w-1.5 h-1.5 bg-emerald-500 rounded-full"></span>
                              <span>Expediente Listo para Cerrar</span>
                            </div>
                          )}
                        </div>
                      </>
                    );
                  })()}
                </div>

                {/* Integration Rules Check */}
                <div className="bg-slate-900/60 border border-slate-800 rounded-2xl p-6 flex flex-col justify-between min-h-[190px] relative overflow-hidden shadow-xl">
                  <div className="absolute top-0 right-0 w-32 h-32 bg-indigo-500/5 rounded-full blur-[40px] pointer-events-none"></div>
                  <div>
                    <h4 className="text-xs font-black text-slate-400 uppercase tracking-widest mb-1.5">Gobernanza Criminológica</h4>
                    <div className="space-y-1.5 text-xs text-slate-300 font-medium">
                      <div className="flex items-start gap-2">
                        <span className="text-emerald-400">✓</span>
                        <p className="leading-snug">Trazabilidad completa por timestamp</p>
                      </div>
                      <div className="flex items-start gap-2">
                        <span className="text-emerald-400">✓</span>
                        <p className="leading-snug">Identificador único por bloque inyectado</p>
                      </div>
                      <div className="flex items-start gap-2">
                        <span className="text-emerald-400">✓</span>
                        <p className="leading-snug">Registro obligatorio de justificación de descarte</p>
                      </div>
                    </div>
                  </div>
                  <div className="text-[9px] text-slate-500 font-bold uppercase tracking-wider">
                    Normativa Operativa CEIPOL v3.0
                  </div>
                </div>
              </div>

              {/* Sweeps List History Table */}
              <div className="bg-slate-900/40 border border-slate-800 rounded-2xl p-6 space-y-4 shadow-xl">
                {(() => {
                  const sweeps = project?.sweeps || [];
                  const totalSweeps = sweeps.length;

                  const getStatusBadgeLocal = (status: string) => {
                    switch (status) {
                      case "Integrado":
                        return <span className="bg-emerald-950/80 border border-emerald-800 text-emerald-400 px-2 py-0.5 rounded text-[10px] font-black uppercase flex items-center gap-1 w-fit">✔ Integrado</span>;
                      case "Rechazado":
                        return <span className="bg-red-950/80 border border-red-900/50 text-red-400 px-2 py-0.5 rounded text-[10px] font-black uppercase flex items-center gap-1 w-fit">❌ Descartado</span>;
                      default:
                        return <span className="bg-amber-950/80 border border-amber-900 text-amber-400 px-2 py-0.5 rounded text-[10px] font-black uppercase flex items-center gap-1 w-fit animate-pulse">⚠ Pendiente</span>;
                    }
                  };

                  const getRelevanceBadgeLocal = (lvl: string) => {
                    switch (lvl) {
                      case "Alto":
                        return <span className="bg-red-950/40 border border-red-900/40 text-red-400 px-2 py-0.5 rounded text-[9px] font-bold uppercase w-fit">Alta</span>;
                      case "Medio":
                        return <span className="bg-amber-950/40 border border-amber-900/40 text-amber-400 px-2 py-0.5 rounded text-[9px] font-bold uppercase w-fit">Media</span>;
                      default:
                        return <span className="bg-sky-950/40 border border-sky-900/40 text-sky-400 px-2 py-0.5 rounded text-[9px] font-bold uppercase w-fit">Baja</span>;
                    }
                  };

                  return (
                    <>
                      <div id="report-readiness-sweeps" className="scroll-mt-52">
                        {reportReadinessGuidanceActive && reportReadyAssessment.blockingReasons.some((reason: any) => reason.domain === "SWEEP_LIFECYCLE") && (
                          <div className="mb-4 rounded-xl border border-red-500/60 bg-red-950/40 px-4 py-3 text-left shadow-lg">
                            <p className="text-[10px] font-black uppercase tracking-wider text-red-300">
                              SOPORTE DE BARRIDO PENDIENTE
                            </p>
                            <p className="mt-1 text-xs font-semibold text-red-100">
                              Existe un barrido utilizado como soporte del informe que no cumple el estado institucional requerido.
                            </p>
                            <p className="mt-1 text-[11px] text-red-200/80">
                              Acción requerida: revise el barrido señalado antes de volver a generar el informe.
                            </p>
                          </div>
                        )}
                      </div>
                      <h3 
                        onClick={() => setIsSweepsListExpanded(!isSweepsListExpanded)}
                        className="text-sm font-black text-slate-200 uppercase tracking-wider border-b border-slate-800 pb-3 flex items-center justify-between cursor-pointer select-none"
                      >
                        <span>Historial de Barridos Realizados ({totalSweeps})</span>
                        <span className="text-slate-400 text-sm hover:text-white transition-all transform duration-250">
                          {isSweepsListExpanded ? "▲" : "▼"}
                        </span>
                      </h3>

                      {isSweepsListExpanded && (
                        totalSweeps === 0 ? (
                          <div className="p-8 text-center text-xs text-slate-500 italic">
                            No se han registrado barridos en este expediente. Utilice las herramientas del álbum, mapas o el panel de pandillas para realizar barridos.
                          </div>
                        ) : (
                          <div className="overflow-x-auto">
                            <table className="w-full text-left border-collapse text-xs">
                              <thead>
                                <tr className="bg-slate-950 text-slate-400 font-black uppercase tracking-wider border-b border-slate-800 text-[9px]">
                                  <th className="p-3">Motor / Tipo</th>
                                  <th className="p-3">Fuente</th>
                                  <th className="p-3">Tipo de Int.</th>
                                  <th className="p-3">Relevancia</th>
                                  <th className="p-3">Fecha</th>
                                  <th className="p-3">Estado / Detalle</th>
                                  {!isReadOnly && <th className="p-3 text-right">Acciones</th>}
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-850 text-slate-200">
                                {sweeps.map((s: any) => (
                                  <tr key={s.id} className="hover:bg-slate-950/40 transition-colors">
                                    <td className="p-3">
                                      <div className="font-extrabold">{s.engine}</div>
                                      <div className="text-[9px] text-slate-500 font-mono mt-0.5">ID: {s.id}</div>
                                    </td>
                                    <td className="p-3">
                                      <span className="font-mono text-cyan-400 bg-cyan-950/30 border border-cyan-900/50 px-2 py-0.5 rounded text-[10px]">{s.source}</span>
                                    </td>
                                    <td className="p-3 font-semibold text-slate-400">{s.type}</td>
                                    <td className="p-3">{getRelevanceBadgeLocal(s.relevance)}</td>
                                    <td className="p-3 font-mono text-[10px] text-slate-400">
                                      {new Date(s.timestamp).toLocaleString("es-MX", {
                                        day: "2-digit",
                                        month: "2-digit",
                                        year: "numeric",
                                        hour: "2-digit",
                                        minute: "2-digit"
                                      })}
                                    </td>
                                    <td className="p-3 space-y-1">
                                      {getStatusBadgeLocal(s.status)}
                                      {s.status === "Rechazado" && s.justification && (
                                        <div className="text-[10px] text-red-300 bg-red-950/30 border border-red-900/30 p-2 rounded-lg mt-1 max-w-xs whitespace-pre-wrap leading-relaxed">
                                          <span className="font-black">Justificación:</span> {s.justification}
                                        </div>
                                      )}
                                      {s.status === "Integrado" && s.context && (
                                        <div className="text-[10px] text-slate-300 bg-slate-950 border border-slate-850 p-2 rounded-lg mt-1 max-w-xs whitespace-pre-wrap leading-relaxed">
                                          <span className="font-bold text-slate-400">Contexto:</span> {s.context}
                                        </div>
                                      )}
                                    </td>
                                    {!isReadOnly && (
                                      <td className="p-3 text-right">
                                        <button
                                          type="button"
                                          onClick={() => setActiveSweepForModal(s)}
                                          className="px-3 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 text-[10px] font-bold transition-all border border-slate-750"
                                        >
                                          ✏️ Modificar
                                        </button>
                                      </td>
                                    )}
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        )
                      )}
                    </>
                  );
                })()}
              </div>
            </div></PerfiladorFlowSection>

            <PerfiladorFlowSection step="report"><div id="report-readiness-institutional" className="scroll-mt-52 flex flex-col items-stretch gap-3 pt-4 border-t border-slate-800">
              {!institutionalProducts.readyForInstitutionalReport && (
                <div className="rounded-xl border border-red-500/60 bg-red-950/40 px-4 py-3 text-left shadow-lg">
                  <p className="text-[10px] font-black uppercase tracking-wider text-red-300">
                    INFORMACIÓN OBLIGATORIA PENDIENTE
                  </p>
                  <p className="mt-1 text-xs font-semibold text-red-100">
                    El expediente todavía contiene requisitos institucionales pendientes.
                  </p>
                  <ul className="mt-2 space-y-1 text-[11px] text-red-100/90">
                    {institutionalProducts.pendingMessages.map((message) => (
                      <li key={message}>• {message}</li>
                    ))}
                  </ul>
                  <div className="mt-3 flex flex-wrap gap-3 text-sm">
                    {!reportReadyAssessment.findingsReady&&<a className="underline" href="#perfilador-step-album">Revisar y confirmar contextos en el álbum</a>}
                    {!reportReadyAssessment.evidenceReady&&<a className="underline" href="#report-readiness-evidence">Revisar imágenes y archivos</a>}
                    {!reportReadyAssessment.geographyReady&&<a className="underline" href="#report-readiness-geography">Confirmar la geografía</a>}
                    {!reportReadyAssessment.hypothesisReady&&<a className="underline" href="#report-readiness-hypothesis">Completar el objetivo del análisis</a>}
                  </div>
                </div>
              )}
              <ReportReadinessIssues reasons={[...reportReadyAssessment.blockingReasons,...reportReadyAssessment.unresolvedItems]}/>
              {reportExportError&&<div role="alert" aria-label="Error al generar el informe" className="rounded-lg border border-red-500 bg-red-950/60 p-4 text-sm text-red-100"><p className="font-bold">No se pudo completar el informe.</p><p className="break-words">{reportExportError}</p>{reportFailureTarget&&<button type="button" className="mt-2 mr-3 underline" onClick={()=>focusValidationTarget(reportFailureTarget)}>Revisar el requisito o módulo señalado</button>}<p>El expediente conserva sus datos. Este aviso permanecerá visible hasta que lo cierres o vuelvas a generar.</p><button type="button" className="mt-2 underline" onClick={()=>setReportExportError(null)}>Cerrar aviso del informe</button></div>}
              {activeReportProcesses.length>0&&<p role="status" className="rounded border border-amber-500 p-3 text-sm">Procesos en curso antes de emitir el informe: {activeReportProcesses.join(', ')}.</p>}
              {ingestionPending&&<div role="status" className="rounded-lg border border-amber-600/50 p-3 text-sm text-amber-200">
                {pendingEvidenceState.status==='ERROR'?"No se pudo comprobar la cola local de archivos. Permite el almacenamiento del navegador y pulsa Reintentar.":pendingEvidenceCount===undefined?"Comprobando las imágenes del expediente…":`${pendingEvidenceCount} archivos o capturas pendientes de integrar${docFiles.length?`; ${docFiles.length} anexos seleccionados sin guardar`:''}. Completa la carga o retira los pendientes en Capturar y agregar fotografías o Anexos.`}
                {pendingEvidenceState.status==='ERROR'&&<button type="button" onClick={pendingEvidenceState.retry} className="ml-2 underline">Reintentar comprobación</button>}
              </div>}

      {project&&<PerfiladorIntelligenceCyclePanel key={project.id} projectId={project.id} readOnly={reportGenerationBusy} planningPending={localPlanningPending} onBusyChange={setIsPreparingGeoint}/>}
      <PerfiladorReportActions><InstitutionalReportDownloads busy={reportGenerationBusy} analysisBusy={isPreparingGeoint} format={requestedReportFormat} onGenerate={format=>void handleInstitutionalProductExport(institutionalProducts.actions.executiveReport.reportKind,format)} /></PerfiladorReportActions>
      <button type="button" className="rounded border border-cyan-600 px-4 py-2" onClick={()=>focusValidationTarget('institutional-report-downloads')}>Ir a los botones PDF y Word</button>
              <PerfiladorFlowSection step="album"><div id="report-readiness-analysis">{!institutionalProducts.readyForInstitutionalReport && (
                ((reportAnalysisCandidates.length > 0 && pendingReportAnalysisCount > 0 && !isReadOnly) || showInstitutionalAnalysisCreationTrigger) && (
                  <div className="space-y-3">
                    {reportAnalysisCandidates.length > 0 && pendingReportAnalysisCount > 0 && !isReadOnly && (
                      <button
                        type="button"
                        onClick={() => void handleApproveReportAnalysis()}
                        disabled={isApprovingReportAnalysis}
                        className="w-full bg-emerald-900/50 hover:bg-emerald-800/60 text-emerald-100 border border-emerald-500/40 font-black px-4 py-2.5 rounded-lg uppercase tracking-wider text-[10px] transition disabled:opacity-50"
                      >
                        {isApprovingReportAnalysis ? "Confirmando revisión..." : "Validar el análisis para el informe"}
                      </button>
                    )}
                    {showInstitutionalAnalysisCreationTrigger && (
                      <button
                        type="button"
                        onClick={() => void handleCreateInstitutionalAnalysis()}
                        disabled={isApprovingReportAnalysis}
                        className="w-full bg-emerald-900/50 hover:bg-emerald-800/60 text-emerald-100 border border-emerald-500/40 font-black px-4 py-2.5 rounded-lg uppercase tracking-wider text-[10px] transition disabled:opacity-50"
                      >
                        {isApprovingReportAnalysis ? "Guardando vínculos..." : "Confirmar las evidencias y observaciones del análisis"}
                      </button>
                    )}
                  </div>
                )
              )}
              </div></PerfiladorFlowSection>
              {user && (
              <div className="pt-3 border-t border-slate-800 space-y-3">
                <button
                  type="button"
                  onClick={() => showInstitutionalReportHistory
                    ? setShowInstitutionalReportHistory(false)
                    : void handleConsultarHistorialInstitucional()}
                  disabled={isLoadingInstitutionalReportHistory}
                  className="text-[10px] text-cyan-200 hover:text-cyan-100 font-black uppercase tracking-wider disabled:opacity-50"
                >
                  {showInstitutionalReportHistory ? "Ocultar historial de informes" : "Consultar historial de informes"}
                </button>
                {showInstitutionalReportHistory && (
                  <div className="space-y-2" aria-label="Historial de informes institucionales">
                    {isLoadingInstitutionalReportHistory ? (
                      <p className="text-[11px] text-slate-400">Cargando historial institucional...</p>
                    ) : institutionalReportPackages.length === 0 ? (
                      <p className="text-[11px] text-slate-500">No existen paquetes institucionales versionados.</p>
                    ) : institutionalReportPackages.map((item) => (
                      <div key={item.packageId} className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 border-b border-slate-800 pb-2 text-[11px]">
                        <div className="text-slate-300">
                          <span className="font-black text-cyan-300">v{item.version}</span>
                          <span className="mx-2 text-slate-600">|</span>
                          <span>{new Date(item.generatedAt).toLocaleString("es-MX")}</span>
                          <span className="mx-2 text-slate-600">|</span>
                          <span className={isCompleteInstitutionalReportPackage(item) ? "text-emerald-300" : "text-amber-300"}>{item.formatContract !== "DOCX_PDF" ? "LEGACY · 2 DOCX" : item.state === "GENERATED" && !isCompleteInstitutionalReportPackage(item) ? "INCOMPLETO" : item.state}</span>
                        </div>
                        {isCompleteInstitutionalReportPackage(item) && (
                          <div className="flex flex-wrap gap-3">{(['PDF','WORD'] as const).map(format=><a key={format} href={storedInstitutionalReportDownloadUrl(item.projectId,item.packageId,format)} className="font-bold text-cyan-200">{format==='PDF'?'Descargar PDF':'Descargar Word'}</a>)}{item.deliveryContract==='DUAL_DOCUMENT_V1'&&(['PDF','WORD'] as const).map(format=><a key={'technical-'+format} href={storedInstitutionalReportDownloadUrl(item.projectId,item.packageId,format,'TECHNICAL')} className="font-bold text-cyan-200">{format==='PDF'?'Anexo técnico PDF':'Anexo técnico Word'}</a>)}{item.artifacts.technicalData?.state==='STORED'&&<a href={storedInstitutionalReportDownloadUrl(item.projectId,item.packageId,'ZIP','TECHNICAL')} className="font-bold text-cyan-200">Datos completos ZIP</a>}</div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
              )}
            </div></PerfiladorFlowSection>
          </div>
    </section>
      
      {/* MODAL DE EDICIÓN DE VENTANA */}
      <DynamicPopup
        open={!!editingPhoto}
        anchorPosition={clickCoords}
        onClose={() => setEditingPhoto(null)}
        className="max-w-2xl w-full max-h-[85vh] overflow-y-auto"
      >
        <h3 className="text-sm font-black text-cyan-400 uppercase tracking-wider mb-1">VENTANA DE EDICIÓN DE CONTEXTO</h3>
        <p className="text-[11px] text-slate-400 font-medium mb-4">Edite la contextualización de la evidencia de manera cómoda y cumpla con la bitácora operativa.</p>
        <textarea
          spellCheck={true}
          value={editingPhoto ? (editingPhoto.comentario || "") : ""}
          onChange={(e) => {
            if (editingPhoto) {
              updatePhotoMeta(editingPhoto.id, { tipo: editingPhoto.tipo, comentario: e.target.value });
              setEditingPhoto({ ...editingPhoto, comentario: e.target.value });
            }
          }}
          className="w-full min-h-[150px] bg-slate-950/60 border border-slate-800 rounded-xl p-4 text-sm text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-cyan-500/50 focus:ring-1 focus:ring-cyan-500/30 hover:border-slate-700 transition-all duration-200 font-sans resize-y mb-4 shadow-inner"
          placeholder="Escribe el comentario detallado aquí..."
        />
        <div className="flex justify-end pt-2 border-t border-slate-800">
          <CEIPOLButton 
            variant="confirm" 
            size="sm" 
            onClick={() => setEditingPhoto(null)}
          >
            Aceptar y Cerrar
          </CEIPOLButton>
        </div>
      </DynamicPopup>

      {showReportPreflightModal && (
        <div
          className="fixed inset-0 z-[160] bg-slate-950/80 backdrop-blur-md p-4 flex items-center justify-center print:hidden"
          onClick={() => setShowReportPreflightModal(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="report-preflight-title"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-slate-950/95 border border-red-500/40 p-6 rounded-2xl shadow-2xl space-y-5 text-left animate-fadeIn"
          >
            <header className="border-b border-slate-800/80 pb-4">
              <p className="text-[10px] font-black uppercase tracking-widest text-red-300">
                Emisión institucional
              </p>
              <h3
                id="report-preflight-title"
                className="mt-1 text-base font-black text-red-200 uppercase tracking-wider"
              >
                Informe no disponible
              </h3>
            </header>

            <div className="space-y-2 text-sm text-slate-200">
              <p>
                No es posible generar el Informe y el Anexo Técnico porque existe información obligatoria pendiente o incompleta.
              </p>
              <p className="text-xs text-slate-400">
                Completa estos pendientes y vuelve a generar el informe.
              </p>
            </div>

            <ul className="space-y-2 text-sm text-amber-100">{institutionalProducts.pendingMessages.map(message=><li key={message}>• {message}</li>)}</ul>
            <div className="flex justify-end pt-1">
              <button
                type="button"
                onClick={handleAcceptReportPreflight}
                className="rounded-lg bg-red-600 px-6 py-2.5 text-xs font-black uppercase tracking-wider text-white transition hover:bg-red-500"
              >
                Aceptar
              </button>
            </div>
          </div>
        </div>
      )}
      {/* MODAL DE DICTAMEN OFICIAL (PREVISUALIZACIÓN, ANEXOS Y DESCARGA) */}
      {showReportModal && editableProfile && (
        <div className="fixed inset-0 z-[150] bg-slate-950/80 backdrop-blur-md p-4 overflow-y-auto print:hidden" onClick={() => setShowReportModal(false)}>
          <div 
            role="dialog" 
            aria-modal="true" 
            onClick={(e) => e.stopPropagation()}
            style={getDynamicModalStyle(950, 700)}
            className="w-full max-w-5xl bg-slate-950/95 backdrop-blur-md border border-slate-800/80 p-6 rounded-2xl shadow-2xl space-y-6 text-left max-h-[90vh] overflow-y-auto animate-fadeIn"
          >
            <header className="flex justify-between items-center border-b border-slate-800/80 pb-3">
              <h3 className="text-sm font-black text-cyan-400 uppercase tracking-wider flex items-center gap-2">
                📄 Dictamen Criminológico Ambiental Generado
              </h3>
              <button 
                type="button" 
                onClick={() => setShowReportModal(false)}
                className="text-slate-400 hover:text-white transition duration-200"
              >
                ✕
              </button>
            </header>

            {/* TABS DE MODO */}
            <div className="flex border-b border-slate-800/80 gap-4 mb-4">
              <button
                type="button"
                onClick={() => setActiveReportTab("institutional")}
                className={`pb-2 text-xs font-black uppercase tracking-wider transition-all duration-200 ${activeReportTab === "institutional" ? "border-b-2 border-cyan-500 text-cyan-400" : "text-slate-400 hover:text-slate-200"}`}
              >
                Productos Institucionales
              </button>
              <button
                type="button"
                onClick={() => setActiveReportTab("edit")}
                className={`pb-2 text-xs font-black uppercase tracking-wider transition-all duration-200 ${activeReportTab === "edit" ? "border-b-2 border-cyan-500 text-cyan-400" : "text-slate-400 hover:text-slate-200"}`}
              >
                Editar Dictamen
              </button>
              <button
                type="button"
                onClick={() => setActiveReportTab("preview")}
                className={`pb-2 text-xs font-black uppercase tracking-wider transition-all duration-200 ${activeReportTab === "preview" ? "border-b-2 border-cyan-500 text-cyan-400" : "text-slate-400 hover:text-slate-200"}`}
              >
                Vista Previa Institucional
              </button>
            </div>

            {activeReportTab === "institutional" ? (
              <div className="space-y-5">
                <div className="bg-slate-950/70 p-5 rounded-xl border border-cyan-500/20 space-y-4">
                  <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-3">
                    <div>
                      <h4 className="text-xs font-black text-cyan-400 uppercase tracking-wider">
                        Productos Institucionales
                      </h4>
                      <p className="text-[11px] text-slate-400 font-medium mt-1">
                        Estado del expediente para emisión documental institucional.
                      </p>
                    </div>
                    <div className="text-left md:text-right text-[10px] text-slate-350 space-y-1">
                      <p>
                        <strong>{institutionalProducts.hasInstitutionalIdentity ? "Número de expediente:" : "Identidad institucional:"}</strong>{" "}
                        {institutionalProducts.numeroExpediente}
                      </p>
                      <p className="font-black text-slate-100 uppercase tracking-wider">{institutionalProducts.statusLabel}</p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-[11px]">
                    {institutionalProducts.readinessChecks.map((item) => (
                      <div key={item.label} className="flex items-center gap-2 bg-slate-950/60 border border-slate-850 rounded-lg px-3 py-2 text-slate-300">
                        <span className={item.complete ? "text-emerald-400" : "text-amber-400"}>{item.complete ? "✓" : "!"}</span>
                        <span>{item.label}</span>
                      </div>
                    ))}
                  </div>

                  {institutionalProducts.pendingMessages.length > 0 && (
                    <div className="bg-amber-950/25 border border-amber-500/20 rounded-xl p-3.5 space-y-2">
                      <p className="text-[10px] font-black text-amber-300 uppercase tracking-wider">Motivos pendientes</p>
                      <ul className="list-disc list-inside space-y-1 text-[11px] text-amber-100/90">
                        {institutionalProducts.pendingMessages.map((message) => (
                          <li key={message}>{message}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                </div>

                <div className="bg-slate-950/60 p-5 rounded-xl border border-slate-800/80 space-y-3">
                  <h4 className="text-xs font-black text-slate-200 uppercase tracking-wider">
                    Producto Histórico / Dictamen Legacy DRAFT
                  </h4>
                  <p className="text-[11px] text-slate-400 font-medium">
                    El dictamen tradicional permanece disponible para consulta histórica; no corresponde al Informe Ejecutivo GEOINT vigente.
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <CEIPOLButton variant="secondary" size="sm" onClick={() => setActiveReportTab("edit")}>
                      Editar Dictamen
                    </CEIPOLButton>
                    <CEIPOLButton variant="secondary" size="sm" onClick={() => setActiveReportTab("preview")}>
                      Ver Dictamen Actual
                    </CEIPOLButton>
                  </div>
                </div>
              </div>
            ) : activeReportTab === "edit" ? (
              <>
                {/* 1. EDICIÓN DEL CUERPO DEL DICTAMEN */}
                <div className="space-y-2">
                  <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                    📝 Editar Cuerpo del Dictamen
                  </label>
                  <textarea
                    spellCheck={true}
                    value={editableProfile}
                    onChange={(e) => {
                      setEditableProfile(e.target.value);
                      setHasSavedAnalysis(false);
                    }}
                    className="w-full min-h-[250px] rounded-xl border border-slate-850 bg-slate-950/60 text-slate-200 p-4 text-xs font-mono leading-relaxed resize-y focus:outline-none focus:border-cyan-500/50 focus:ring-1 focus:ring-cyan-500/30 hover:border-slate-800 transition-all duration-200"
                    placeholder="Escribe el cuerpo del dictamen aquí..."
                  />
                </div>

                {/* 2. SELECCIÓN DE ANEXOS */}
                <div className="bg-slate-950/60 p-5 rounded-xl border border-slate-800/80 space-y-4">
                  <h4 className="text-xs font-black text-slate-200 uppercase tracking-wider flex items-center gap-2">
                    📋 Configuración del Dictamen y Selección de Anexos
                  </h4>
                  <p className="text-[11px] text-slate-400 font-medium">
                    Seleccione qué componentes y barridos de información desea adjuntar al documento oficial.
                  </p>
                  
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-[11px] text-slate-350">
                    {/* Mapas */}
                    <div className="bg-slate-950/80 p-3.5 rounded-xl border border-slate-850 space-y-2.5 shadow-inner">
                      <p className="font-extrabold text-cyan-400 uppercase tracking-wider text-[9px] border-b border-slate-850 pb-1 flex items-center gap-1">
                        🗺️ Atlas Cartográfico
                      </p>
                      <label className="flex items-center gap-2 hover:text-slate-200 cursor-pointer select-none text-[11px] text-slate-400 font-medium transition duration-150">
                        <input
                          type="checkbox"
                          checked={selectedAnnexes.mapInteractive}
                          onChange={(e) => setSelectedAnnexes(prev => ({ ...prev, mapInteractive: e.target.checked }))}
                          className="rounded border-slate-800 text-cyan-500 bg-slate-950 focus:ring-cyan-500/30 w-3.5 h-3.5"
                        />
                        <span>Mapa de Evidencias de Campo</span>
                      </label>
                      <label className="flex items-center gap-2 hover:text-slate-200 cursor-pointer select-none text-[11px] text-slate-400 font-medium transition duration-150">
                        <input
                          type="checkbox"
                          checked={selectedAnnexes.mapDensity}
                          onChange={(e) => setSelectedAnnexes(prev => ({ ...prev, mapDensity: e.target.checked }))}
                          className="rounded border-slate-800 text-cyan-500 bg-slate-950 focus:ring-cyan-500/30 w-3.5 h-3.5"
                        />
                        <span>Mapa 1: Densidad Criminológica</span>
                      </label>
                      <label className="flex items-center gap-2 hover:text-slate-200 cursor-pointer select-none text-[11px] text-slate-400 font-medium transition duration-150">
                        <input
                          type="checkbox"
                          checked={selectedAnnexes.mapMobility}
                          onChange={(e) => setSelectedAnnexes(prev => ({ ...prev, mapMobility: e.target.checked }))}
                          className="rounded border-slate-800 text-cyan-500 bg-slate-950 focus:ring-cyan-500/30 w-3.5 h-3.5"
                        />
                        <span>Mapa 2: Corredores y Movilidad</span>
                      </label>
                      <label className="flex items-center gap-2 hover:text-slate-200 cursor-pointer select-none text-[11px] text-slate-400 font-medium transition duration-150">
                        <input
                          type="checkbox"
                          checked={selectedAnnexes.mapAttractors}
                          onChange={(e) => setSelectedAnnexes(prev => ({ ...prev, mapAttractors: e.target.checked }))}
                          className="rounded border-slate-800 text-cyan-500 bg-slate-950 focus:ring-cyan-500/30 w-3.5 h-3.5"
                        />
                        <span>Mapa 3: Atracción y Factores</span>
                      </label>
                      <label className="flex items-center gap-2 hover:text-slate-200 cursor-pointer select-none text-[11px] text-slate-400 font-medium transition duration-150">
                        <input
                          type="checkbox"
                          checked={selectedAnnexes.mapPredictive}
                          onChange={(e) => setSelectedAnnexes(prev => ({ ...prev, mapPredictive: e.target.checked }))}
                          className="rounded border-slate-800 text-cyan-500 bg-slate-950 focus:ring-cyan-500/30 w-3.5 h-3.5"
                        />
                        <span>Mapa 4: Proyección Predictiva</span>
                      </label>
                    </div>

                    {/* Modelos Analíticos */}
                    <div className="bg-slate-950/80 p-3.5 rounded-xl border border-slate-850 space-y-2.5 shadow-inner">
                      <p className="font-extrabold text-indigo-400 uppercase tracking-wider text-[9px] border-b border-slate-850 pb-1 flex items-center gap-1">
                        📊 Modelos Analíticos
                      </p>
                      <label className="flex items-center gap-2 hover:text-slate-200 cursor-pointer select-none text-[11px] text-slate-400 font-medium transition duration-150">
                        <input
                          type="checkbox"
                          checked={selectedAnnexes.chartTemporal}
                          onChange={(e) => setSelectedAnnexes(prev => ({ ...prev, chartTemporal: e.target.checked }))}
                          className="rounded border-slate-800 text-cyan-500 bg-slate-950 focus:ring-cyan-500/30 w-3.5 h-3.5"
                        />
                        <span>Gráfica 1: Distribución por Turno</span>
                      </label>
                      <label className="flex items-center gap-2 hover:text-slate-200 cursor-pointer select-none text-[11px] text-slate-400 font-medium transition duration-150">
                        <input
                          type="checkbox"
                          checked={selectedAnnexes.chartTopology}
                          onChange={(e) => setSelectedAnnexes(prev => ({ ...prev, chartTopology: e.target.checked }))}
                          className="rounded border-slate-800 text-cyan-500 bg-slate-950 focus:ring-cyan-500/30 w-3.5 h-3.5"
                        />
                        <span>Gráfica 2: Topología y Frecuencia</span>
                      </label>
                      <label className="flex items-center gap-2 hover:text-slate-200 cursor-pointer select-none text-[11px] text-slate-400 font-medium transition duration-150">
                        <input
                          type="checkbox"
                          checked={selectedAnnexes.chartEnvironmental}
                          onChange={(e) => setSelectedAnnexes(prev => ({ ...prev, chartEnvironmental: e.target.checked }))}
                          className="rounded border-slate-800 text-cyan-500 bg-slate-950 focus:ring-cyan-500/30 w-3.5 h-3.5"
                        />
                        <span>Gráfica 3: Facilitadores Ambientales</span>
                      </label>
                      <label className="flex items-center gap-2 hover:text-slate-200 cursor-pointer select-none text-[11px] text-slate-400 font-medium transition duration-150">
                        <input
                          type="checkbox"
                          checked={selectedAnnexes.chartPrediction}
                          onChange={(e) => setSelectedAnnexes(prev => ({ ...prev, chartPrediction: e.target.checked }))}
                          className="rounded border-slate-800 text-cyan-500 bg-slate-950 focus:ring-cyan-500/30 w-3.5 h-3.5"
                        />
                        <span>Gráfica 4: Predicción a 6 Meses</span>
                      </label>
                      <label className="flex items-center gap-2 hover:text-slate-200 cursor-pointer select-none text-[11px] text-slate-400 font-medium transition duration-150">
                        <input
                          type="checkbox"
                          checked={selectedAnnexes.graphConnections}
                          onChange={(e) => setSelectedAnnexes(prev => ({ ...prev, graphConnections: e.target.checked }))}
                          className="rounded border-slate-800 text-cyan-500 bg-slate-950 focus:ring-cyan-500/30 w-3.5 h-3.5"
                        />
                        <span>Grafo 1: Relaciones y Redes</span>
                      </label>
                    </div>

                    {/* Barridos */}
                    <div className="bg-slate-950/80 p-3.5 rounded-xl border border-slate-850 space-y-2.5 shadow-inner">
                      <p className="font-extrabold text-emerald-400 uppercase tracking-wider text-[9px] border-b border-slate-850 pb-1 flex items-center gap-1">
                        📡 Barridos e Inteligencia
                      </p>
                      <label className="flex items-center gap-2 hover:text-slate-200 cursor-pointer select-none text-[11px] text-slate-400 font-medium transition duration-150">
                        <input
                          type="checkbox"
                          checked={selectedAnnexes.sweepDenue}
                          onChange={(e) => setSelectedAnnexes(prev => ({ ...prev, sweepDenue: e.target.checked }))}
                          className="rounded border-slate-800 text-cyan-500 bg-slate-950 focus:ring-cyan-500/30 w-3.5 h-3.5"
                        />
                        <span>Barrido DENUE (INEGI)</span>
                      </label>
                      <label className="flex items-center gap-2 hover:text-slate-200 cursor-pointer select-none text-[11px] text-slate-400 font-medium transition duration-150">
                        <input
                          type="checkbox"
                          checked={selectedAnnexes.sweepIncidencia}
                          onChange={(e) => setSelectedAnnexes(prev => ({ ...prev, sweepIncidencia: e.target.checked }))}
                          className="rounded border-slate-800 text-cyan-500 bg-slate-950 focus:ring-cyan-500/30 w-3.5 h-3.5"
                        />
                        <span>Minería y Análisis de la Información</span>
                      </label>
                      <label className="flex items-center gap-2 hover:text-slate-200 cursor-pointer select-none text-[11px] text-slate-400 font-medium transition duration-150">
                        <input
                          type="checkbox"
                          checked={selectedAnnexes.sweepRepuve}
                          onChange={(e) => setSelectedAnnexes(prev => ({ ...prev, sweepRepuve: e.target.checked }))}
                          className="rounded border-slate-800 text-cyan-500 bg-slate-950 focus:ring-cyan-500/30 w-3.5 h-3.5"
                        />
                        <span>Consulta Vehicular (REPUVE)</span>
                      </label>
                      <label className="flex items-center gap-2 hover:text-slate-200 cursor-pointer select-none text-[11px] text-slate-400 font-medium transition duration-150">
                        <input
                          type="checkbox"
                          checked={selectedAnnexes.sweepRnpdno}
                          onChange={(e) => setSelectedAnnexes(prev => ({ ...prev, sweepRnpdno: e.target.checked }))}
                          className="rounded border-slate-800 text-cyan-500 bg-slate-950 focus:ring-cyan-500/30 w-3.5 h-3.5"
                        />
                        <span>Registro Desaparecidos (RNPDNO)</span>
                      </label>
                      <label className="flex items-center gap-2 hover:text-slate-200 cursor-pointer select-none text-[11px] text-slate-400 font-medium transition duration-150">
                        <input
                          type="checkbox"
                          checked={selectedAnnexes.sweepMultimodal}
                          onChange={(e) => setSelectedAnnexes(prev => ({ ...prev, sweepMultimodal: e.target.checked }))}
                          className="rounded border-slate-800 text-cyan-500 bg-slate-950 focus:ring-cyan-500/30 w-3.5 h-3.5"
                        />
                        <span>Búsqueda Multimodal Geo-Espacial</span>
                      </label>
                      <label className="flex items-center gap-2 hover:text-slate-200 cursor-pointer select-none text-[11px] text-slate-400 font-medium transition duration-150">
                        <input
                          type="checkbox"
                          checked={selectedAnnexes.sweepCifa}
                          onChange={(e) => setSelectedAnnexes(prev => ({ ...prev, sweepCifa: e.target.checked }))}
                          className="rounded border-slate-800 text-cyan-500 bg-slate-950 focus:ring-cyan-500/30 w-3.5 h-3.5"
                        />
                        <span>Fusión CIFA-CEIPOL</span>
                      </label>
                      <label className="flex items-center gap-2 hover:text-slate-200 cursor-pointer select-none text-[11px] text-slate-400 font-medium transition duration-150">
                        <input
                          type="checkbox"
                          checked={selectedAnnexes.includeOsintAppendix}
                          onChange={(e) => setSelectedAnnexes(prev => ({ ...prev, includeOsintAppendix: e.target.checked }))}
                          className="rounded border-slate-800 text-cyan-500 bg-slate-950 focus:ring-cyan-500/30 w-3.5 h-3.5"
                        />
                        <span>Anexo Técnico B (Detalle OSINT Crudo)</span>
                      </label>
                    </div>
                  </div>
                </div>

                {/* 3. METADATOS DE EMISIÓN */}
                {reportGenerationMeta && (
                  <div className="bg-slate-950/60 border border-slate-850 rounded-xl p-4 space-y-1.5 text-xs text-slate-400 shadow-inner">
                    <p className="font-extrabold text-slate-400 uppercase tracking-widest text-[9px] mb-1">
                      ⚙️ DETALLES DE GENERACIÓN
                    </p>
                    <p><strong>Fecha de Emisión:</strong> {reportGenerationMeta.date}</p>
                    <p><strong>Hora de Emisión:</strong> {reportGenerationMeta.time}</p>
                    <p><strong>Analista a Cargo:</strong> <span className="text-slate-300 font-bold">{reportGenerationMeta.user}</span></p>
                  </div>
                )}
              </>
            ) : (
              <div className="space-y-4 animate-fadeIn">
                <div className="flex justify-between items-center bg-slate-950/60 p-3 rounded-xl border border-slate-800/80">
                  <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                    Paginación Rígida de Geointeligencia (Pág. {previewPageIdx + 1} de 12)
                  </span>
                  <div className="flex gap-2">
                    <CEIPOLButton
                      variant="secondary"
                      size="sm"
                      disabled={previewPageIdx === 0}
                      onClick={() => setPreviewPageIdx(p => Math.max(0, p - 1))}
                    >
                      ◀ Anterior
                    </CEIPOLButton>
                    <CEIPOLButton
                      variant="secondary"
                      size="sm"
                      disabled={previewPageIdx === 11}
                      onClick={() => setPreviewPageIdx(p => Math.min(11, p + 1))}
                    >
                      Siguiente ▶
                    </CEIPOLButton>
                  </div>
                </div>

                {/* Hoja de papel simulada */}
                <div className="w-full aspect-[297/210] bg-slate-950 border border-slate-850 rounded-2xl overflow-hidden shadow-2xl p-6 relative flex flex-col justify-between text-slate-200">
                  {/* Encabezado Institucional */}
                  <div className="flex justify-between items-center border-b border-slate-800/80 pb-2 text-[10px] uppercase font-bold tracking-widest text-slate-400">
                    <span>CEIPOL - SSPE</span>
                    <span>Dictamen Técnico de Inteligencia Territorial</span>
                    <span className="text-red-500 font-extrabold tracking-wider">CONFIDENCIAL</span>
                  </div>

                  {/* Cuerpo de la Página */}
                  <div className="flex-1 py-4 flex flex-col justify-center text-xs overflow-y-auto">
                    {previewPageIdx === 0 && (
                      <div className="space-y-4 text-center">
                        <h4 className="text-sm font-black text-slate-100 uppercase tracking-wide">DICTAMEN TÉCNICO DE INTELIGENCIA TERRITORIAL</h4>
                        <p className="text-[10px] font-semibold text-slate-400">SECRETARÍA DE SEGURIDAD PÚBLICA / CEIPOL</p>
                        <div className="grid grid-cols-2 gap-3 bg-slate-950/60 p-3 rounded-xl border border-slate-800 text-left text-[10px] text-slate-350">
                          <p><strong>Expediente:</strong> {project?.nombre || "Polígono"}</p>
                          <p><strong>Número de expediente:</strong> {visibleNumeroExpediente}</p>
                          <p><strong>Analista:</strong> {user?.username || "Analista"}</p>
                          <p><strong>Fecha:</strong> {new Date().toLocaleDateString("es-MX")}</p>
                          <p><strong>Geometría:</strong> {project?.geometryType?.toUpperCase() || "POLÍGONO"}</p>
                          <p><strong>Clasificación:</strong> <span className="text-red-500 font-bold">CONFIDENCIAL</span></p>
                        </div>
                        <div className="bg-slate-950/30 p-3 rounded-xl border border-slate-850 text-left leading-relaxed max-h-[100px] overflow-y-auto">
                          <p className="font-semibold text-slate-300 text-[10px] uppercase mb-1">Resumen del Dictamen:</p>
                          <p className="text-[10px] text-slate-450">{reportSummary || "Dictamen estratégico de geointeligencia operativa perimetral."}</p>
                        </div>
                      </div>
                    )}

                    {previewPageIdx === 1 && (
                      <div className="space-y-3">
                        <h4 className="text-xs font-black text-cyan-400 uppercase tracking-wider">BLOQUE I: ANÁLISIS EJECUTIVO - CONTEXTO TERRITORIAL</h4>
                        <div className="bg-slate-950/40 p-4 rounded-xl border border-slate-800 leading-relaxed text-[11px] max-h-[220px] overflow-y-auto text-slate-300 select-all">
                          {editableProfile.slice(0, 1000)}
                        </div>
                      </div>
                    )}

                    {previewPageIdx === 2 && (
                      <div className="space-y-3">
                        <h4 className="text-xs font-black text-cyan-400 uppercase tracking-wider">BLOQUE I: ANÁLISIS EJECUTIVO - HIPÓTESIS PRINCIPAL</h4>
                        <div className="grid grid-cols-1 gap-2 text-[10px] text-slate-300 bg-slate-950/40 p-3 rounded-xl border border-slate-800">
                          <p><strong>¿Qué ocurre?:</strong> Fenómenos de oportunidad delictiva y faltas administrativas nocturnas.</p>
                          <p><strong>¿Dónde ocurre?:</strong> En las intersecciones principales y puntos ciegos de la zona perimetral.</p>
                          <p><strong>¿Quién podría participar?:</strong> Grupos locales de riesgo y personas en tránsito.</p>
                          <p><strong>¿Por qué ocurre?:</strong> Facilitado por deficiencia en el alumbrado y presencia de áreas baldías sin bardeado.</p>
                          <p><strong>¿Qué evidencia sustenta?:</strong> Registro fotográfico, testimonios de campo y barrido cartográfico de calor.</p>
                          <p><strong>Nivel de confianza:</strong> <span className="text-red-400 font-bold">Alto (0.88)</span></p>
                        </div>
                      </div>
                    )}

                    {previewPageIdx === 3 && (
                      <div className="space-y-3">
                        <h4 className="text-xs font-black text-cyan-400 uppercase tracking-wider">BLOQUE I: ANÁLISIS EJECUTIVO - VALORACIÓN OPERACIONAL</h4>
                        <div className="grid grid-cols-1 gap-2 text-[10px] text-slate-300 bg-slate-950/40 p-3 rounded-xl border border-slate-800">
                          <p><strong>Amenaza:</strong> Aumento progresivo de asaltos a transeúntes durante el horario de cierre comercial.</p>
                          <p><strong>Oportunidad criminal:</strong> Facilidad de acecho en predios sin cerramientos y callejones sin iluminación.</p>
                          <p><strong>Vulnerabilidades:</strong> Falta de iluminación pública formal en el 60% del área y cerramientos vulnerables.</p>
                          <p><strong>Capacidad requerida:</strong> Patrullaje dinámico en turnos críticos y gestión municipal de desbroce y bardeado.</p>
                        </div>
                      </div>
                    )}

                    {previewPageIdx === 4 && (
                      <div className="space-y-3">
                        <h4 className="text-xs font-black text-indigo-400 uppercase tracking-wider">BLOQUE II: MATRIZ DE TRAZABILIDAD ANALÍTICA (GEOINT)</h4>
                        <div className="bg-slate-950/40 p-2 rounded-xl border border-slate-800 overflow-x-auto">
                          <table className="w-full text-left text-[9px] border-collapse">
                            <thead>
                              <tr className="border-b border-slate-800 bg-slate-950 text-slate-400">
                                <th className="p-1.5 font-bold uppercase">Componente</th>
                                <th className="p-1.5 font-bold uppercase">Fuente</th>
                                <th className="p-1.5 font-bold uppercase">Método</th>
                                <th className="p-1.5 font-bold uppercase">Hallazgo</th>
                                <th className="p-1.5 font-bold uppercase">Impacto</th>
                              </tr>
                            </thead>
                            <tbody>
                              <tr className="border-b border-slate-900 bg-slate-950/20 text-slate-300">
                                <td className="p-1.5">Street View</td>
                                <td className="p-1.5">Google Maps</td>
                                <td className="p-1.5">Análisis visual</td>
                                <td className="p-1.5">Predios ciegos</td>
                                <td className="p-1.5">Vulnerabilidad</td>
                              </tr>
                              <tr className="border-b border-slate-900 text-slate-300">
                                <td className="p-1.5">Cartografía</td>
                                <td className="p-1.5">CEIPOL GIS</td>
                                <td className="p-1.5">Mapeo de calor</td>
                                <td className="p-1.5">Concentración</td>
                                <td className="p-1.5">Focalización</td>
                              </tr>
                            </tbody>
                          </table>
                        </div>
                      </div>
                    )}

                    {previewPageIdx === 5 && (
                      <div className="space-y-2 text-center">
                        <h4 className="text-xs font-black text-cyan-400 uppercase tracking-wider">BLOQUE III: ATLAS CARTOGRÁFICO OPERATIVO</h4>
                        <div className="w-[280px] h-[130px] bg-slate-950/80 border border-slate-800 rounded-xl mx-auto flex items-center justify-center text-slate-500 text-[9px] relative shadow-inner select-none font-medium">
                          [Cartografía de Densidades y Corredores de Calor delictivo]
                          <span className="absolute bottom-2 right-2 text-[7px] text-slate-600">SSPE-CEIPOL</span>
                        </div>
                        <p className="text-[10px] text-slate-500 italic">Cada mapa seleccionado se inserta en página independiente del cuerpo analítico.</p>
                      </div>
                    )}

                    {previewPageIdx === 6 && (
                      <div className="space-y-2 text-center">
                        <h4 className="text-xs font-black text-cyan-400 uppercase tracking-wider">BLOQUE IV: EVALUACIÓN VISUAL DE ENTORNO (STREET VIEW)</h4>
                        <div className="w-[280px] h-[130px] bg-slate-950/80 border border-slate-800 rounded-xl mx-auto flex items-center justify-center text-slate-500 text-[9px] relative shadow-inner select-none font-medium">
                          [Capturas Automáticas de Acecho y Puntos de Ocultamiento]
                          <span className="absolute bottom-2 right-2 text-[7px] text-slate-600">SSPE-CEIPOL</span>
                        </div>
                        <p className="text-[10px] text-slate-500 italic">Identificación visual georreferenciada con clasificación criminológica de factores urbanos.</p>
                      </div>
                    )}

                    {previewPageIdx === 7 && (
                      <div className="space-y-2 text-center">
                        <h4 className="text-xs font-black text-cyan-400 uppercase tracking-wider">BLOQUE V: MODELOS ANALÍTICOS Y GRÁFICAS</h4>
                        <div className="w-[280px] h-[130px] bg-slate-950/80 border border-slate-800 rounded-xl mx-auto flex items-center justify-center text-slate-500 text-[9px] relative shadow-inner select-none font-medium">
                          [Gráficas de Distribución Temporal y Facilitadores]
                          <span className="absolute bottom-2 right-2 text-[7px] text-slate-600">SSPE-CEIPOL</span>
                        </div>
                        <p className="text-[10px] text-slate-500 italic">Modelos estadísticos integrados para sustentar la oportunidad ambiental.</p>
                      </div>
                    )}

                    {previewPageIdx === 8 && (
                      <div className="space-y-3">
                        <h4 className="text-xs font-black text-cyan-400 uppercase tracking-wider">BLOQUE VI: BARRIDOS DE INTELIGENCIA DE FUENTES</h4>
                        <div className="bg-slate-950/40 p-3 rounded-xl border border-slate-800 leading-relaxed text-[10px] text-slate-350 space-y-1">
                          <p><strong>DENUE:</strong> Giros comerciales de tipo atractor identificados en el radio táctico.</p>
                          <p><strong>Incidencia:</strong> Histórico de delitos y denuncias de BigQuery en el perímetro.</p>
                          <p><strong>REPUVE:</strong> Flujos de vehículos con alertas de seguridad en los accesos.</p>
                        </div>
                      </div>
                    )}

                    {previewPageIdx === 9 && (
                      <div className="space-y-3">
                        <h4 className="text-xs font-black text-cyan-400 uppercase tracking-wider">BLOQUE VII: EVIDENCIA FOTOGRÁFICA DE CAMPO (Corte 45%)</h4>
                        <div className="grid grid-cols-2 gap-3">
                          <div className="bg-slate-950/40 p-2 rounded-xl border border-slate-800 space-y-1 relative">
                            <div className="h-[90px] bg-slate-950 flex items-center justify-center text-[8px] text-slate-550 relative shadow-inner rounded-lg">
                              [Imagen Táctica - 45%]
                              <span className="absolute top-2 right-2 text-[6px] text-slate-700">SSPE-CEIPOL</span>
                            </div>
                            <p className="text-[8px] text-slate-400"><strong>Ubicación:</strong> Zona de Ocultamiento norte</p>
                            <p className="text-[8px] text-slate-400"><strong>Factor:</strong> Luminaria inactiva</p>
                          </div>
                          <div className="bg-slate-950/40 p-2 rounded-xl border border-slate-800 space-y-1 relative">
                            <div className="h-[90px] bg-slate-950 flex items-center justify-center text-[8px] text-slate-550 relative shadow-inner rounded-lg">
                              [Imagen Táctica - 45%]
                              <span className="absolute top-2 right-2 text-[6px] text-slate-700">SSPE-CEIPOL</span>
                            </div>
                            <p className="text-[8px] text-slate-400"><strong>Ubicación:</strong> Callejón sin salida</p>
                            <p className="text-[8px] text-slate-400"><strong>Factor:</strong> Cerramiento deficiente</p>
                          </div>
                        </div>
                      </div>
                    )}

                    {previewPageIdx === 10 && (
                      <div className="space-y-2 text-center">
                        <h4 className="text-xs font-black text-cyan-400 uppercase tracking-wider">BLOQUE VIII: HYPOTHESIS INTELLIGENCE GRAPH (HIG 2.0)</h4>
                        <div className="w-[280px] h-[130px] bg-slate-950/80 border border-slate-800 rounded-xl mx-auto flex items-center justify-center text-slate-500 text-[9px] relative shadow-inner select-none font-medium">
                          [Visualizador de Grafo Relacional HIG 2.0]
                          <span className="absolute bottom-2 right-2 text-[7px] text-slate-600">SSPE-CEIPOL</span>
                        </div>
                        <p className="text-[9px] text-slate-500 italic">Mapeo de relaciones, actores, lugares, evidencias y pesos.</p>
                      </div>
                    )}

                    {previewPageIdx === 11 && (
                      <div className="space-y-3">
                        <h4 className="text-xs font-black text-cyan-400 uppercase tracking-wider">BLOQUE IX: CONCLUSIONES OPERATIVAS Y RECOMENDACIONES</h4>
                        <ul className="list-disc list-inside space-y-1 text-[10px] text-slate-350">
                          <li><strong>Hallazgo Crítico:</strong> Alumbrado ausente en más de un 60% perimetral.</li>
                          <li><strong>Riesgo Inmediato:</strong> Oportunidad de acecho sobre vías peatonales tácticas.</li>
                          <li><strong>Recomendación Táctica:</strong> Recorridos dinámicos coordinados en el tercer turno.</li>
                          <li><strong>Recomendación Estratégica:</strong> Luminarias LED y bardeado de baldíos.</li>
                        </ul>
                      </div>
                    )}
                  </div>

                  {/* Pie de Página */}
                  <div className="flex justify-between items-center border-t border-slate-800/80 pt-2 text-[9px] text-slate-450 font-medium">
                    <span>Página {previewPageIdx + 1} de 12</span>
                    <span>SSPE-CEIPOL - Perímetro de Vigilancia</span>
                  </div>
                </div>
              </div>
            )}

            {/* 4. ESTADO DE GENERACIÓN Y BOTONES DE CONTROL (v9.0) */}
            <div className="bg-slate-950/80 border border-emerald-500/20 rounded-xl p-5 space-y-3 shadow-inner">
              <div className="flex items-center justify-between">
                <span className="text-xs font-black text-emerald-400 flex items-center gap-1.5 animate-pulse uppercase tracking-wider">
                  ✅ DICTAMEN HISTÓRICO LEGACY GENERADO CORRECTAMENTE
                </span>
                <span className="text-[10px] text-slate-500 font-medium tracking-wider">Versión: v9.0 | Gobernanza Algorítmica</span>
              </div>
              
              <div className="flex flex-wrap gap-2 justify-between items-center pt-1 border-t border-slate-800/60">
                <div className="flex flex-col gap-3">
                  <button
                    type="button"
                    onClick={() => setShowLegacyReportTools((prev) => !prev)}
                    className="text-left text-[10px] text-amber-300 font-black uppercase tracking-wider"
                  >
                    {showLegacyReportTools ? "Ocultar herramientas históricas" : "Mostrar herramientas históricas"}
                  </button>
                  {showLegacyReportTools && (
                    <div className="flex flex-wrap gap-2">
                      <CEIPOLButton
                        variant="confirm"
                        size="sm"
                        disabled={isSavingAnalysis}
                        onClick={() => handleFinalizeAndExport("PDF")}
                      >
                        📄 Descargar PDF histórico
                      </CEIPOLButton>
                      <CEIPOLButton
                        variant="primary"
                        size="sm"
                        disabled={isSavingAnalysis}
                        onClick={() => handleFinalizeAndExport("WORD")}
                      >
                        📝 Descargar Word histórico
                      </CEIPOLButton>
                      <CEIPOLButton
                        variant="warning"
                        size="sm"
                        disabled={isSavingExpediente}
                        onClick={() => handleSaveExpediente()}
                      >
                        💾 Guardar Expediente
                      </CEIPOLButton>
                      <CEIPOLButton
                        variant="secondary"
                        size="sm"
                        onClick={(e) => { setClickCoords({ x: e.clientX, y: e.clientY }); handleConsultarHistorial(); }}
                      >
                        📂 Consultar Historial
                      </CEIPOLButton>
                    </div>
                  )}
                </div>
                
                <CEIPOLButton
                  variant="secondary"
                  size="sm"
                  onClick={() => setShowReportModal(false)}
                >
                  Cerrar Ventana
                </CEIPOLButton>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL DE CONFIRMACIÓN DE CAPTURA DE MAPA (MAP_CAPTURE) */}
      {mapConfirmModal?.isOpen && (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/85 backdrop-blur-sm p-4 font-sans animate-fade-in">
          <div className="bg-slate-900 border border-amber-500/40 rounded-2xl max-w-md w-full shadow-2xl overflow-hidden">
            <div className="p-6 space-y-4">
              <div className="flex items-center gap-3 text-amber-500">
                <span className="text-3xl">⚠️</span>
                <h3 className="text-base font-black uppercase tracking-wider">Confirmar Incorporación Cartográfica</h3>
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">
                La imagen será incorporada al expediente fotográfico asociada a la geometría seleccionada. Deberá cumplir las reglas de validación fotográfica institucional.
              </p>
              <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-3.5 space-y-2 text-[10px] text-slate-400">
                <div className="flex justify-between">
                  <span>Capturas a procesar:</span>
                  <span className="font-bold text-slate-200">{mapTemporaryCintilla.length}</span>
                </div>
                <div className="flex justify-between">
                  <span>Origen de Evidencia:</span>
                  <span className="font-bold text-cyan-400">MAP_CAPTURE</span>
                </div>
                <div className="flex justify-between">
                  <span>Tipo de Representación:</span>
                  <span className="font-bold text-emerald-400">STATIC_MAP_CONTEXT</span>
                </div>
              </div>
            </div>
            <div className="flex items-center justify-end gap-3 px-6 py-4 bg-slate-950/40 border-t border-slate-850">
              <button
                type="button"
                onClick={() => setMapConfirmModal(null)}
                className="px-4 py-2 text-xs font-black text-slate-400 hover:text-white uppercase tracking-wider bg-transparent border-0 cursor-pointer"
              >
                CANCELAR
              </button>
              <button
                type="button"
                disabled={isCapturingMap}
                onClick={async () => {
                  if (!uploadAndAddPhoto) return;
                  setIsCapturingMap(true);
                  setMapConfirmModal(null);
                  try {
                    for (let i = 0; i < mapTemporaryCintilla.length; i++) {
                      const item = mapTemporaryCintilla[i];
                      const proxyUrl = `/api/proxy-image?url=${encodeURIComponent(item.url)}`;
                      const res = await fetch(proxyUrl);
                      if (!res.ok) {
                        throw new Error(`Error al descargar la captura satelital de mapa #${i + 1}`);
                      }
                      const blob = await res.blob();
                      const file = new File([blob], `Map_Capture_${Date.now()}_${i}.jpg`, { type: "image/jpeg" });

                      await uploadAndAddPhoto(file, item.lat, item.lng, {
                        tipo: item.geometryType === "LINE" ? "Corredor" : "Polígono",
                        gpsSource: "VERTICE_MAPA",
                        source: "MAP_CAPTURE",
                        visualType: "STATIC_MAP_CONTEXT",
                        geometryType: item.geometryType,
                        captureMethod: item.captureContext === "vertex_edit" ? "VERTEX_EDIT" : "VERTEX_ADD",
                        captureContext: "map_geometry_change",
                        createdFrom: "ProjectMap",
                        streetViewCategory: item.streetViewCategory,
                        streetViewSource: "Google Maps Static API",
                        analysisType: "MAP_CAPTURE",
                        comentario: `EVIDENCIA CARTOGRÁFICA DE MAPA [Categoría: ${item.streetViewCategory}]: ${item.comentario}`,
                        validado: true,
                        // Trazabilidad de relación geométrica sin sobreescribir previas
                        ...(item.targetPhotoId ? {
                          relation: {
                            type: "GEOMETRY_UPDATE",
                            previousPhotoId: item.targetPhotoId
                          }
                        } : {})
                      } as any);
                    }
                    setMapTemporaryCintilla([]);
                    alert("Capturas de mapa incorporadas exitosamente al expediente bajo las reglas de gobernanza ADR-011.");
                  } catch (err: any) {
                    console.error("[PhotoAlbum] Error al incorporar cintilla de mapa:", err);
                    alert("Error al incorporar capturas de mapa: " + err.message);
                  } finally {
                    setIsCapturingMap(false);
                  }
                }}
                className="px-4 py-2 bg-emerald-600/90 text-white hover:bg-emerald-500 rounded-lg text-xs font-black uppercase tracking-wider shadow-lg border border-emerald-500/20 cursor-pointer"
              >
                {isCapturingMap ? "INCORPORANDO..." : "INCORPORAR"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL DE HISTORIAL DOSSIERS (v9.0) */}
      <DynamicPopup
        open={showHistoryModal}
        anchorPosition={clickCoords}
        onClose={() => setShowHistoryModal(false)}
        className="max-w-2xl w-full max-h-[85vh] overflow-y-auto"
      >
        <div className="flex items-center justify-between border-b border-slate-800 pb-3 mb-4">
          <h3 className="text-sm font-black text-cyan-400 flex items-center gap-2 uppercase tracking-wider">
            📂 Historial de Expedientes Guardados (v9.0)
          </h3>
          <button onClick={() => setShowHistoryModal(false)} className="text-slate-400 hover:text-white text-sm transition-colors">✖</button>
        </div>
        
        <div className="max-h-[300px] overflow-y-auto space-y-3 pr-1">
          {isLoadingHistory ? (
            <p className="text-xs text-slate-400">Cargando bitácora...</p>
          ) : historyDossiers.length === 0 ? (
            <CEIPOLEmptyState
              icon="📂"
              title="Historial de Expedientes Vacío"
              description="No existen expedientes registrados en la bitácora histórica de este proyecto."
              className="max-w-sm"
            />
          ) : (
            historyDossiers.map((h) => (
              <div key={h.id} className="bg-slate-950/60 border border-slate-800/80 rounded-xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-4 text-xs hover:border-slate-700 transition-all">
                <div className="space-y-1.5 text-left">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-slate-400">Fecha y Hora:</span>
                    <span className="text-cyan-400 font-mono font-bold">{new Date(h.fecha).toLocaleString("es-MX")}</span>
                  </div>
                  <div>
                    <span className="font-bold text-slate-400">Nombre del Autor:</span>
                    <span className="text-slate-200 font-medium ml-1.5">{h.analyst || "Desconocido"}</span>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <CEIPOLButton
                    variant="primary"
                    size="sm"
                    onClick={async () => {
                      try {
                        if (!h.editorialPayload) {
                          alert("Este expediente histórico no contiene el dictamen de Word para regenerar.");
                          return;
                        }
                        await exportToWord(
                          {...h.editorialPayload,projectId:project?.id},
                          h.poligono || 'Expediente',
                          resolveVisibleNumeroExpediente(h.editorialPayload || h),
                          user,
                          { exportMode: "DRAFT" }
                        );
                      } catch (err: any) {
                        alert("Error al generar Word: " + err.message);
                      }
                    }}
                  >
                    📝 WORD
                  </CEIPOLButton>
                  <CEIPOLButton
                    variant="confirm"
                    size="sm"
                    onClick={async () => {
                      try {
                        if (!h.briefing) {
                          alert("Este expediente histórico no contiene el dictamen de PDF para regenerar.");
                          return;
                        }
                        await generatePdfProgrammatic(h.briefing, { exportMode: "DRAFT",documentScopeId:project?.id });
                      } catch (err: any) {
                        alert("Error al generar PDF: " + err.message);
                      }
                    }}
                  >
                    📄 PDF
                  </CEIPOLButton>
                  <CEIPOLButton
                    variant="danger"
                    size="sm"
                    onClick={() => handleDeleteDossier(h.id)}
                  >
                    🗑️ BORRAR
                  </CEIPOLButton>
                </div>
              </div>
            ))
          )}
        </div>
        
        <div className="flex justify-end pt-4 mt-2 border-t border-slate-800">
          <CEIPOLButton 
            variant="secondary" 
            size="sm" 
            onClick={() => setShowHistoryModal(false)}
          >
            Cerrar Historial
          </CEIPOLButton>
        </div>
      </DynamicPopup>

      {/* MODAL DE ELIMINACIÓN CONTROLADA (JUSTIFICACIÓN OBLIGATORIA) */}
      <DynamicPopup
        open={!!deleteModal?.isOpen}
        anchorPosition={clickCoords}
        onClose={() => {
          setDeleteModal(null);
          setDeleteReason("");
        }}
        className="max-w-md w-full border-red-700/50"
      >
        <h3 className="text-sm font-black text-red-500 flex items-center gap-2 mb-2 uppercase tracking-wider">
          ⚠️ Confirmar Eliminación Controlada
        </h3>
        <p className="text-[11px] text-slate-400 font-medium leading-relaxed mb-4">
          Está a punto de enviar este elemento ({deleteModal?.type}) a la <span className="font-bold text-amber-500">Papelera de Reciclaje Institucional</span>. Permanecerá allí por 7 días naturales antes de su eliminación definitiva.
        </p>
        
        <div className="space-y-1 mb-4">
          <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">Motivo de Eliminación (Obligatorio) *</label>
          <select
            value={deleteReason}
            onChange={(e) => setDeleteReason(e.target.value)}
            className="w-full bg-slate-950/60 border border-slate-800 rounded-xl p-2.5 text-xs text-slate-200 placeholder:text-slate-600 focus:outline-none focus:border-red-500/50 focus:ring-1 focus:ring-red-500/30 hover:border-slate-700 transition-all duration-200 font-sans"
          >
            <option value="">-- Seleccione un motivo --</option>
            <option value="Registro duplicado">Registro duplicado</option>
            <option value="Captura incorrecta">Captura incorrecta</option>
            <option value="Evidencia errónea">Evidencia errónea</option>
            <option value="Expediente cancelado">Expediente cancelado</option>
            <option value="Corrección administrativa">Corrección administrativa</option>
            <option value="Otro">Otro</option>
          </select>
        </div>

        <div className="flex justify-end gap-3 pt-2 border-t border-slate-800">
          <CEIPOLButton
            variant="secondary"
            size="sm"
            onClick={() => {
              setDeleteModal(null);
              setDeleteReason("");
            }}
          >
            Cancelar
          </CEIPOLButton>
          <CEIPOLButton
            variant="danger"
            size="sm"
            disabled={!deleteReason.trim()}
            onClick={async () => {
              if (!deleteReason || !deleteModal) return;
              try {
                await softDeleteDoc({
                  type: deleteModal.type,
                  id: deleteModal.id,
                  projectId: deleteModal.projectId,
                  reason: deleteReason
                });
                setDeleteModal(null);
                setDeleteReason("");
                alert(`El elemento (${deleteModal.type}) ha sido enviado a la Papelera de Reciclaje.`);
              } catch (err: any) {
                alert("Error al eliminar: " + err.message);
              }
            }}
          >
            Confirmar Eliminación
          </CEIPOLButton>
        </div>
      </DynamicPopup>

      {/* FASE 7.11-A: DOBLE CONFIRMACIÓN DE ELIMINACIÓN DE EVIDENCIA FOTOGRÁFICA */}
      {imageDeleteFlow?.isOpen && imageDeleteFlow.photo && (
        <DynamicPopup
          open={imageDeleteFlow.isOpen}
          anchorPosition={clickCoords}
          onClose={() => setImageDeleteFlow(null)}
          className="max-w-md w-full border-red-500/50 bg-slate-950/95"
        >
          {imageDeleteFlow.step === 1 ? (
            <div className="space-y-4">
              <h3 className="text-sm font-black text-red-500 flex items-center gap-2 uppercase tracking-wider">
                🗑️ Enviar imagen a papelera
              </h3>
              
              <blockquote className="border-l-4 border-red-500 bg-red-950/20 p-3 rounded-r-xl">
                <p className="text-[11px] text-slate-300 font-medium leading-relaxed">
                  La imagen y su contexto se enviarán a la papelera. {imageDeleteFlow.photo.territorialRef && !imageDeleteFlow.photo.replacedByInitialPhotoId && <strong className="block mt-2 text-amber-300">También se retirará su vértice o nodo del mapa y cambiará la geometría del expediente. Para cambiar solo la fotografía, cancela y utiliza la sustitución de captura.</strong>}
                </p>
              </blockquote>

              <div className="bg-slate-900/60 rounded-xl p-3 border border-slate-800 space-y-2">
                <h4 className="text-[10px] font-bold text-slate-400 uppercase tracking-wider pb-1.5 border-b border-slate-800">
                  Detalles de la Evidencia Digital:
                </h4>
                <div className="grid grid-cols-2 gap-2 text-[10px] font-sans">
                  <div>
                    <span className="text-slate-500 block uppercase font-bold tracking-wide">Origen de imagen:</span>
                    <span className="text-slate-200 font-medium">
                      {imageDeleteFlow.photo.tipo?.toLowerCase().includes("street") || imageDeleteFlow.photo.url?.toLowerCase().includes("street") || imageDeleteFlow.photo.evidenceType === "VIRTUAL_STREET_VIEW" || imageDeleteFlow.photo.fuente === "Google Street View"
                        ? "Street View / Virtual"
                        : "Captura de Campo"}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block uppercase font-bold tracking-wide">Fecha de registro:</span>
                    <span className="text-slate-200 font-medium">
                      {imageDeleteFlow.photo.fecha ? new Date(imageDeleteFlow.photo.fecha).toLocaleDateString("es-MX") : "N/D"}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block uppercase font-bold tracking-wide">Clasificación actual:</span>
                    <span className="text-slate-200 font-medium">
                      {imageDeleteFlow.photo.tipo || imageDeleteFlow.photo.classification || "PRIMARY"}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block uppercase font-bold tracking-wide">Relación Geográfica:</span>
                    <span className="text-slate-200 font-medium truncate" title={imageDeleteFlow.photo.lat ? `${imageDeleteFlow.photo.lat}, ${imageDeleteFlow.photo.lng}` : "Sin coordenadas"}>
                      {imageDeleteFlow.photo.lat != null ? `Georreferenciada (${Number(imageDeleteFlow.photo.lat).toFixed(4)}, ${Number(imageDeleteFlow.photo.lng).toFixed(4)})` : "Sin coordenadas"}
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex justify-end gap-3 pt-2 border-t border-slate-800">
                <CEIPOLButton
                  variant="secondary"
                  size="sm"
                  onClick={() => setImageDeleteFlow(null)}
                >
                  CANCELAR
                </CEIPOLButton>
                <CEIPOLButton
                  variant="danger"
                  size="sm"
                  onClick={() => setImageDeleteFlow(prev => prev ? { ...prev, step: 2 } : null)}
                >
                  CONTINUAR
                </CEIPOLButton>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <h3 className="text-sm font-black text-amber-500 flex items-center gap-2 uppercase tracking-wider">
                ⚠️ Confirmar envío a papelera
              </h3>

              <blockquote className="border-l-4 border-amber-500 bg-amber-950/20 p-3 rounded-r-xl">
                <p className="text-[11px] text-slate-300 font-medium leading-relaxed">
                  La imagen se conservará temporalmente en la papelera. {imageDeleteFlow.photo.territorialRef && !imageDeleteFlow.photo.replacedByInitialPhotoId && <strong>Se eliminará también su nodo del mapa; recuperar ese nodo requiere reconciliar la geografía.</strong>}
                </p>
              </blockquote>

              <div className="flex justify-end gap-3 pt-2 border-t border-slate-800">
                <CEIPOLButton
                  variant="secondary"
                  size="sm"
                  onClick={() => setImageDeleteFlow(prev => prev ? { ...prev, step: 1 } : null)}
                >
                  REGRESAR
                </CEIPOLButton>
                <CEIPOLButton
                  variant="danger"
                  size="sm"
                  onClick={async () => {
                    try {
                      await removePhotoFromAlbum(imageDeleteFlow.photo.id);
                      setImageDeleteFlow(null);
                      alert("Imagen enviada a la papelera. La geografía se actualizó cuando correspondía a un nodo territorial.");
                    } catch (err: any) {
                      alert("Error al eliminar la evidencia visual: " + err.message);
                    }
                  }}
                >
                  ELIMINAR DEFINITIVAMENTE
                </CEIPOLButton>
              </div>
            </div>
          )}
        </DynamicPopup>
      )}

      {/* CONFIRMACIÓN DE HIPÓTESIS COMERCIAL (DENUE) */}
      <DynamicPopup
        open={!!denueDataConfirm}
        anchorPosition={clickCoords}
        onClose={() => setDenueDataConfirm(null)}
        className="max-w-md w-full"
      >
        <h3 className="text-sm font-black text-cyan-400 flex items-center gap-2 mb-2 uppercase tracking-wider">
          🏪 Contexto comercial INEGI DENUE
        </h3>
        <p className="text-[11px] text-slate-400 font-medium leading-relaxed mb-3">
          Revisa los datos recibidos. Al guardarlos, los establecimientos compatibles con la geografía quedarán disponibles para cruzarlos con las demás evidencias y usarlos como contexto del informe.
        </p>
        <div className="bg-slate-950 border border-slate-850 p-3 rounded-xl text-xs text-slate-300 leading-relaxed font-mono max-h-[160px] overflow-y-auto mb-4 select-all shadow-inner">
          {denueDataConfirm?.content}
        </div>
        {!canAdmitSourceToInstitutionalContext(denueDataConfirm?.sourceItem) && (
          <p className="mb-4 text-[11px] font-semibold leading-relaxed text-amber-300">
            La fuente DENUE no tiene elegibilidad institucional y no puede incorporarse como dato factual.
          </p>
        )}
        {denueQueryError&&<p role="alert" className="mb-3 text-sm text-red-300">{denueQueryError}</p>}
        <div className="flex justify-end gap-2 pt-2 border-t border-slate-800">
          <CEIPOLButton
            variant="secondary"
            size="sm"
            onClick={() => setDenueDataConfirm(null)}
          >
            Cancelar
          </CEIPOLButton>
          <CEIPOLButton
            variant="confirm"
            size="sm"
            disabled={isIncorporatingDenue||!canAdmitSourceToInstitutionalContext(denueDataConfirm?.sourceItem)}
            loading={isIncorporatingDenue}
            onClick={async () => {
              if (!denueDataConfirm||isIncorporatingDenue) return;
              const scope=project?.id;let committed=false;
              if (!canAdmitSourceToInstitutionalContext(denueDataConfirm.sourceItem)) {
                alert("DENUE no cuenta con elegibilidad institucional para incorporarse al expediente.");
                return;
              }
              try {
                if (isReadOnly || !project?.id) throw new Error("EXPEDIENT_READ_ONLY");
                setIsIncorporatingDenue(true);setDenueQueryError(null);
                const response=await fetch('/api/perfilador/denue',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'incorporate',projectId:project.id,reference:denueDataConfirm.payload.reference}),signal:AbortSignal.timeout(55000)});
                const saved=await response.json();if(!response.ok)throw Error(saved.error||'No se pudo guardar el contexto DENUE.');
                committed=true;if(scope!==denueProjectScope.current)return;
                await reloadDenueAnalyticalWorkflow();
                window.dispatchEvent(new CustomEvent("perfilador:ordered-source-ready",{detail:{projectId:scope,stage:"denue"}}));
                await registerSweep({
                  engine: "Giros Comerciales (DENUE)",
                  source: "INEGI DENUE",
                  type: "Directa",
                  relevance: "Medio",
                  data: saved.summary,
                  createVisualEvidence: false
                } as any);
                setDenueDataConfirm(null);
                setToast({ type: "success", message: "Contexto DENUE guardado: "+saved.count+" establecimientos disponibles para el análisis y el informe." });
              } catch (err: any) {
                if(scope!==denueProjectScope.current)return;
                if(committed)setDenueDataConfirm(null);
                setDenueQueryError(committed?'El contexto DENUE se guardó. Reabre el expediente para recuperar todos sus datos.':err.message||'No se pudo completar la incorporación de DENUE. Revisa el contexto guardado antes de reintentar.');
              }
              finally{if(scope===denueProjectScope.current)setIsIncorporatingDenue(false);}
            }}
          >
            {isIncorporatingDenue?'Guardando contexto…':'Guardar contexto DENUE'}
          </CEIPOLButton>
        </div>
      </DynamicPopup>

      {/* VENTANA DE PROCESAMIENTO DE DICTAMEN IA (CONSOLA DE CAPÍTULOS) */}
      {isGeneratingAI && (
        <div className="fixed inset-0 z-[300] flex items-center justify-center bg-black/90 backdrop-blur-md p-4 print:hidden">
          <div role="dialog" aria-modal="true" className="w-full max-w-2xl bg-slate-950 border border-sky-900/50 rounded-xl p-6 shadow-2xl space-y-4 text-left">
            
            {/* Header */}
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h3 className="text-sm font-black text-sky-400 uppercase tracking-widest flex items-center gap-2">
                ⚙️ PROCESAMIENTO LEGACY DE DICTAMEN HISTÓRICO - GEOINT v8.0
              </h3>
              <div className="flex items-center gap-1">
                <span className="w-2.5 h-2.5 bg-sky-500 rounded-full animate-ping"></span>
                <span className="text-[10px] text-sky-400 font-bold uppercase">PROCESANDO</span>
              </div>
            </div>

            {/* Medidor / Progress Bar */}
            <div className="space-y-1">
              <div className="flex justify-between text-[11px] text-slate-400 font-semibold">
                <span>Avance de Capítulos: {generationChapter} / 11</span>
                <span>{Math.round((generationChapter / 11) * 100)}%</span>
              </div>
              <div className="w-full bg-slate-900 rounded-full h-3 overflow-hidden border border-slate-800">
                <div 
                  className="bg-gradient-to-r from-sky-600 to-indigo-600 h-full transition-all duration-500"
                  style={{ width: `${Math.round((generationChapter / 11) * 100)}%` }}
                ></div>
              </div>
              <p className="text-[11px] text-sky-400/90 font-bold italic animate-pulse mt-1">
                {generationChapter > 0 ? `Generando: ${getChapterLabel(generationChapter)}` : "Inicializando consulta cartográfica..."}
              </p>
            </div>

            {/* Consola Terminal */}
            <div className="space-y-1.5">
              <label className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Bitácora en Tiempo Real (Consola)</label>
              <div className="w-full h-64 bg-slate-900 border border-slate-800 rounded-lg p-3 overflow-y-auto font-mono text-[10px] text-emerald-400 space-y-1 leading-relaxed">
                {generationLogs.map((log, index) => (
                  <div key={index} className="whitespace-pre-wrap">
                    {log}
                  </div>
                ))}
                {/* Auto Scroll Anchor */}
                <div ref={(el) => el?.scrollIntoView({ behavior: 'smooth' })}></div>
              </div>
            </div>

            {/* Footer / Botones */}
            <div className="flex justify-end pt-2 border-t border-slate-850">
              <p className="text-[9px] text-slate-500 mr-auto flex items-center">
                * Por favor, no cierre esta ventana hasta finalizar.
              </p>
              {error && (
                <button
                  type="button"
                  onClick={() => { setIsGeneratingAI(false); setError(null); }}
                  className="px-4 py-2 bg-red-950/40 border border-red-900 text-red-300 text-xs font-bold rounded-lg hover:bg-red-900/40 transition active:scale-95"
                >
                  Cerrar por Error
                </button>
              )}
            </div>

          </div>
        </div>
      )}

      {/* Offscreen rendering for autoCaptureSnapshots */}
      <div 
        style={{ 
          position: "absolute", 
          top: "-9999px", 
          left: "-9999px", 
          width: "1200px", 
          pointerEvents: "none" 
        }}
      >
        <CollapsibleWorkspaceModule title="Mapas de análisis"><TacticalMaps
          album={album}
          analysisResult={analysisResult}
          analysisRadius={analysisRadius}
          analysisPolygon={analysisPolygon}
          manualPois={manualPois}
          geometryType={project?.geometryType || "individual"}
        /></CollapsibleWorkspaceModule>
        <section className="rounded-lg border border-slate-700 p-4" aria-label="Estadísticas territoriales">
          <h3 className="font-semibold text-slate-200">Estadísticas territoriales</h3>
          <p className="text-sm text-slate-400">Consulte las cifras y gráficas disponibles en el panel de incidencia del expediente, con su fuente y periodo. La ausencia de datos no acredita cero incidentes ni una tendencia futura.</p>
        </section>
      </div>

      {/* TOAST DE GOBERNANZA CEIPOL */}
      {toast && (
        <CEIPOLToast
          type={toast.type}
          message={toast.message}
          onClose={() => setToast(null)}
        />
      )}

      {/* MÓDULO DE FLUJOS Y VISOR STREET VIEW EVIDENCE GOVERNANCE v2.1 */}
      {svFlowTarget && (
        <>
          <StreetViewConfirmationModal
            isOpen={isSvModal1Open}
            lat={svFlowTarget.lat}
            lng={svFlowTarget.lng}
            onCancel={() => {
              setIsSvModal1Open(false);
              setSvFlowTarget(null);
            }}
            onConfirm={handleConfirmSvModal1}
          />

          <StreetViewDisclaimerModal
            isOpen={isSvModal2Open}
            onCancel={() => {
              setIsSvModal2Open(false);
              setSvFlowTarget(null);
            }}
            onAccept={handleAcceptSvModal2}
            analystName={user?.displayName || user?.username || "UNAVAILABLE"}
          />

          <StreetViewPanoramaPicker
            key={svFlowTarget ? `${svFlowTarget.lat}-${svFlowTarget.lng}` : "idle"}
            isOpen={isSvPickerOpen}
            lat={svFlowTarget ? svFlowTarget.lat : 0}
            lng={svFlowTarget ? svFlowTarget.lng : 0}
            onClose={() => {
              setIsSvPickerOpen(false);
              setSvFlowTarget(null);
            }}
            onCapture={handleCompleteStreetViewCapture}
            onCaptureMultiple={handleCompleteMultipleStreetViewCaptures}
            analystName={user?.displayName || user?.username || "UNAVAILABLE"}
          />
        </>
      )}
    </>
  );
}
