import { GeoEvidence } from "../../types/geointEvidence";
import {
  UniversalEvidenceComparison,
  ComparisonType,
  TemporalComparisonRecord,
  AnalystValidationStatus,
} from "../../types/geointTemporalComparison";
import { isSameLocation } from "../../utils/geoResolver";
import { evidenceComparisonCompatibility, type ComparisonScene } from '@/utils/evidenceComparisonPolicy';
import {
  GeointGovernanceStatus,
  buildGeointTraceabilityId,
  normalizeGeointGovernanceStatus,
} from "../../types/geointGovernance";

export interface TemporalComparisonParams {
  primaryUrl: string;
  contextualUrl: string;
  primaryDate?: string;
  contextualDate?: string;
  expedienteId?: string;
}

export interface TemporalComparisonResult {
  mode: "TEMPORAL_COMPARISON";
  temporalDeltaDays: number;
  temporalDeltaFormatted: string;
  calibratedObservation: string;
  observedChanges: string[];
  structuralModifications: string[];
  riskDiscrepancies: string[];
  isAiSuccess: boolean;
  error?: string;
}

export interface UniversalComparisonExecutionResult {
  isSuccess: boolean;
  isSpatialBlocked: boolean;
  comparison?: UniversalEvidenceComparison;
  error?: string;
}

/**
 * Almacén en memoria persistente local para entornos de ejecución / desarrollo y fallbacks
 */
const inMemoryComparisonStore = new Map<string, TemporalComparisonRecord>();
async function readTemporalImage(url:string, signal?: AbortSignal):Promise<string>{
  const timeout = AbortSignal.timeout(15000);
  const response=await fetch(url,{signal:signal ? AbortSignal.any([signal, timeout]) : timeout});
  if(!response.ok)throw new Error('TEMPORAL_IMAGE_UNAVAILABLE');
  const blob=await response.blob();if(!['image/jpeg','image/png'].includes(blob.type)||blob.size>8*1024*1024)throw new Error('TEMPORAL_IMAGE_INVALID');
  return new Promise<string>((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result).split(',')[1]);reader.onerror=()=>reject(new Error('TEMPORAL_IMAGE_UNAVAILABLE'));reader.readAsDataURL(blob);});
}

/**
 * Mapea una comparación unificada hacia la estructura oficial de registro de persistencia ADR-019.8
 */
export function buildTemporalComparisonRecord(
  comparison: UniversalEvidenceComparison
): TemporalComparisonRecord {
  const isDateValid =
    comparison.temporalValidation.isValid &&
    comparison.temporalValidation.dateA !== "FECHA_NO_DISPONIBLE" &&
    comparison.temporalValidation.dateB !== "FECHA_NO_DISPONIBLE";

  return {
    id: comparison.comparisonId,
    expedienteId: comparison.expedienteId,
    traceabilityId: comparison.traceabilityId,
    sourceEvidenceId: comparison.sourceEvidenceId,
    evidenceA: {
      id: comparison.evidenceA.id,
      traceabilityId: comparison.evidenceA.traceabilityId,
      sourceEvidenceId: comparison.evidenceA.sourceEvidenceId,
      source: comparison.evidenceA.source,
      coordinates: comparison.evidenceA.coordinates,
      captureDate: comparison.evidenceA.captureDate,
      imageReference: comparison.evidenceA.imageReference,
    },
    evidenceB: {
      id: comparison.evidenceB.id,
      traceabilityId: comparison.evidenceB.traceabilityId,
      sourceEvidenceId: comparison.evidenceB.sourceEvidenceId,
      source: comparison.evidenceB.source,
      coordinates: comparison.evidenceB.coordinates,
      captureDate: comparison.evidenceB.captureDate,
      imageReference: comparison.evidenceB.imageReference,
    },
    spatialValidation: {
      compatible: comparison.spatialValidation.isCompatible,
      distanceMeters: comparison.spatialValidation.distanceMeters,
      ...(comparison.spatialValidation.reason ? { reason: comparison.spatialValidation.reason } : {}),
    },
    temporalValidation: {
      valid: comparison.temporalValidation.isValid,
      deltaDays: comparison.temporalValidation.dateDifferenceDays,
      status: isDateValid ? "VALID" : "FECHA_NO_DISPONIBLE",
    },
    analystValidation: {
      status: normalizeGeointGovernanceStatus(comparison.analystValidationStatus),
      reviewerId: comparison.createdBy,
      reviewedAt: comparison.validatedAt || new Date().toISOString(),
      comments: comparison.validationComment || "",
    },
    createdAt: comparison.createdAt,
  };
}

/**
 * Persiste el registro de comparación temporal en Firestore / API y almacén local (ADR-019.8)
 */
export async function saveTemporalComparisonRecord(
  record: TemporalComparisonRecord,
  requireServer = false
): Promise<TemporalComparisonRecord> {
  // Guardar siempre en almacén local in-memory
  if (!requireServer) inMemoryComparisonStore.set(record.id, record);

  if (typeof window !== "undefined") {
    try {
      const res = await fetch(`/api/expedientes/${record.expedienteId}/geoint/temporal-comparisons`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(record),
      }).catch((err) => console.warn("[saveTemporalComparisonRecord] Muted POST error:", err));
      if (res && res.ok) {
        const data = await res.json();
        if (data?.comparison?.id === record.id && data.comparison.expedienteId === record.expedienteId) {
          inMemoryComparisonStore.set(data.comparison.id, data.comparison);
          if(typeof window.dispatchEvent==="function")window.dispatchEvent(new CustomEvent("perfilador:ordered-source-ready",{detail:{projectId:data.comparison.expedienteId,stage:"clock"}}));

          return data.comparison;
        }
      }
    } catch (err) {
      console.warn("[saveTemporalComparisonRecord] Error al enviar a backend:", err);
    }
  }

  if (requireServer) throw new Error('TEMPORAL_SAVE_NOT_CONFIRMED');
  return record;
}

/**
 * Actualiza la decisión de convalidación humana de una comparación (APPROVED_EVIDENCE / REJECTED_FINDING)
 */
export async function updateComparisonValidationStatus(
  comparisonId: string,
  expedienteId: string,
  newStatus: AnalystValidationStatus,
  comments: string,
  reviewerId: string,
  requireServer = false
): Promise<TemporalComparisonRecord | null> {
  const normalizedReviewerId = typeof reviewerId === "string" ? reviewerId.trim() : "";
  const syntheticReviewerIds = new Set([
    "ANALISTA",
    "ANALISTA CEIPOL",
    "US-CEIPOL-ANALISTA",
    "UNAVAILABLE",
  ]);
  if (!normalizedReviewerId || syntheticReviewerIds.has(normalizedReviewerId.toUpperCase())) {
    throw new Error("IDENTIDAD_REVISORA_NO_ACREDITADA");
  }

  const existing = inMemoryComparisonStore.get(comparisonId);

  const nowStr = new Date().toISOString();

  if (typeof window !== "undefined") {
    try {
      const res = await fetch(`/api/expedientes/${expedienteId}/geoint/temporal-comparisons/${comparisonId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status: normalizeGeointGovernanceStatus(newStatus),
          comments: comments.trim(),
          reviewerId: normalizedReviewerId,
          reviewedAt: nowStr,
        }),
      }).catch((err) => console.warn("[updateComparisonValidationStatus] Muted PATCH error:", err));
      if (res && res.ok) {
        const data = await res.json();
        if (data?.comparison?.id === comparisonId && data.comparison.expedienteId === expedienteId &&
            normalizeGeointGovernanceStatus(data.comparison.analystValidation?.status) === normalizeGeointGovernanceStatus(newStatus) &&
            data.comparison.analystValidation?.reviewerId && data.comparison.analystValidation?.reviewedAt) {
          inMemoryComparisonStore.set(data.comparison.id, data.comparison);
          if(typeof window.dispatchEvent==="function")window.dispatchEvent(new CustomEvent("perfilador:ordered-source-ready",{detail:{projectId:data.comparison.expedienteId,stage:"clock"}}));
          return data.comparison;
        }
      }
    } catch (err) {
      console.warn("[updateComparisonValidationStatus] Error al actualizar backend:", err);
    }
  }

  if (requireServer || !existing) {
    throw new Error("TEMPORAL_COMPARISON_NOT_AVAILABLE_FOR_VALIDATION");
  }

  const updated: TemporalComparisonRecord = {
    ...existing,
    analystValidation: {
      status: normalizeGeointGovernanceStatus(newStatus),
      reviewerId: normalizedReviewerId,
      reviewedAt: nowStr,
      comments: comments.trim(),
    },
    updatedAt: nowStr,
  };

  inMemoryComparisonStore.set(comparisonId, updated);
  return updated;
}

/**
 * Recupera únicamente las comparaciones aprobadas (APPROVED_EVIDENCE) para un expediente
 */
export async function getApprovedTemporalComparisons(
  expedienteId: string
): Promise<TemporalComparisonRecord[]> {
  const approvedList: TemporalComparisonRecord[] = [];

  for (const record of inMemoryComparisonStore.values()) {
    if (
      record.expedienteId === expedienteId &&
      normalizeGeointGovernanceStatus(record.analystValidation.status) === GeointGovernanceStatus.APPROVED_EVIDENCE
    ) {
      approvedList.push(record);
    }
  }

  if (typeof window !== "undefined") {
    try {
      const res = await fetch(`/api/expedientes/${expedienteId}/geoint/temporal-comparisons?status=${GeointGovernanceStatus.APPROVED_EVIDENCE}`);
      if (res.ok) {
        const remoteData = await res.json();
        const remoteList = Array.isArray(remoteData) ? remoteData : remoteData?.comparisons;
        if (Array.isArray(remoteList)) {
          return remoteList.filter(
            (r) => normalizeGeointGovernanceStatus(r.analystValidation?.status) === GeointGovernanceStatus.APPROVED_EVIDENCE
          );
        }
      }
    } catch (err) {
      console.warn("[getApprovedTemporalComparisons] Error consultando API remota:", err);
    }
  }

  return approvedList;
}

/**
 * Servicio Orquestador de Comparación Temporal Universal GeoEvidence A vs GeoEvidence B (ADR-019.13-F3/F4)
 */
export async function compareTemporalEvidence(
  evidenceA: GeoEvidence,
  evidenceB: GeoEvidence,
  toleranceMeters: number = 50,
  comparisonType: ComparisonType = "TEMPORAL_VISUAL_DELTA",
  analystId: string = "UNAVAILABLE",
  analysisContext?: { hypothesis?: string; imageContext?: string },
  previewSignal?: AbortSignal,
  scene?: ComparisonScene,
  options: { archive?: boolean } = {}
): Promise<UniversalComparisonExecutionResult> {
  if (!evidenceA || !evidenceB) {
    return {
      isSuccess: false,
      isSpatialBlocked: true,
      error: "EVIDENCIAS_INVALIDAS: Se requieren dos entidades GeoEvidence válidas para la comparación.",
    };
  }

  // 1. VALIDACIÓN ESPACIAL OBLIGATORIA (ADR-019.13)
  const spatialCheck = evidenceComparisonCompatibility(evidenceA, evidenceB, toleranceMeters, scene);

  if (!spatialCheck.isCompatible) {
    return {
      isSuccess: false,
      isSpatialBlocked: true,
      error: `BLOQUEO ESPACIAL: Comparación denegada. La distancia entre Evidencia A y Evidencia B (${
        spatialCheck.distanceMeters === Infinity ? "Sin GPS" : `${spatialCheck.distanceMeters.toFixed(2)}m`
      }) supera la tolerancia máxima permitida (${toleranceMeters}m). Prohibido comparar puntos diferentes.`,
    };
  }

  // 2. VALIDACIÓN TEMPORAL GOVERNADA (Cero Fechas Inventadas)
  const dateAStr = evidenceA.captureDate;
  const dateBStr = evidenceB.captureDate;

  let temporalDeltaDays: number | undefined = undefined;
  let temporalDeltaFormatted: string = "FECHA_NO_DISPONIBLE";
  let isTemporalValid = false;

  if (dateAStr && dateBStr && dateAStr !== "FECHA_NO_DISPONIBLE" && dateBStr !== "FECHA_NO_DISPONIBLE") {
    const timeA = new Date(dateAStr).getTime();
    const timeB = new Date(dateBStr).getTime();

    if (!isNaN(timeA) && !isNaN(timeB)) {
      const diffTime = Math.abs(timeA - timeB);
      temporalDeltaDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
      const yearsApprox = (temporalDeltaDays / 365).toFixed(1);
      temporalDeltaFormatted = `${temporalDeltaDays.toLocaleString()} días (~${yearsApprox} años)`;
      isTemporalValid = temporalDeltaDays > 0;
    }
  }

  if (!evidenceA.expedienteId || evidenceA.expedienteId !== evidenceB.expedienteId) {
    return {isSuccess:false,isSpatialBlocked:false,error:'TEMPORAL_PROJECT_SCOPE_INVALID'};
  }
  const comparisonId = `cmp-univ-${crypto.randomUUID()}`;
  const expedienteId = evidenceA.expedienteId || evidenceB.expedienteId || "EXP-2026";
  const traceabilityId = buildGeointTraceabilityId("trace-cmp", [
    expedienteId,
    evidenceA.traceabilityId,
    evidenceB.traceabilityId,
  ]);
  const sourceEvidenceId = evidenceA.sourceEvidenceId || evidenceA.id;

  // 3. CONSULTA AL MOTOR DE VISIÓN / ANALISIS COMPARATIVO
  let observedChanges: string[] = [];
  let structuralModifications: string[] = [];
  let riskDiscrepancies: string[] = [];
  let calibratedObservation = "";
  let historyRecord: TemporalComparisonRecord | undefined;
  let historyError: string | undefined;
  const archive = options.archive ?? !previewSignal;
  const sourceRef = (e: GeoEvidence) => ({id:e.id,traceabilityId:e.traceabilityId,sourceEvidenceId:e.sourceEvidenceId,
    source:e.source,coordinates:e.coordinates,...(e.captureDate?{captureDate:e.captureDate}:{}),imageReference:e.imageReference});
  const archiveRecord: TemporalComparisonRecord = {
    id:comparisonId,expedienteId,traceabilityId,sourceEvidenceId,evidenceA:sourceRef(evidenceA),evidenceB:sourceRef(evidenceB),
    spatialValidation:{compatible:true,distanceMeters:spatialCheck.distanceMeters,...(spatialCheck.reason?{reason:spatialCheck.reason}:{})},
    temporalValidation:{valid:isTemporalValid,...(temporalDeltaDays!==undefined?{deltaDays:temporalDeltaDays}:{}),status:isTemporalValid?'VALID':'FECHA_NO_DISPONIBLE'},
    analystValidation:{status:GeointGovernanceStatus.PENDING_REVIEW},createdAt:new Date().toISOString(),
  };

  if (typeof window !== "undefined") {
    try {
      const [primaryBase64,contextualBase64]=await Promise.all([readTemporalImage(evidenceA.imageReference, previewSignal),readTemporalImage(evidenceB.imageReference, previewSignal)]);
      const res = await fetch("/api/analyze-vision", {
        method: "POST",
        signal: previewSignal,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "TEMPORAL_COMPARISON",
          analysisContext,
          ...(archive ? {archiveRecord} : {}),
          primaryUrl: evidenceA.imageReference,
          contextualUrl: evidenceB.imageReference,
          primaryDate: dateAStr || "FECHA_NO_DISPONIBLE",
          contextualDate: dateBStr || "FECHA_NO_DISPONIBLE",
          expedienteId,
            primaryBase64,
            contextualBase64,
        }),
      });

      const data = await res.json();
      if(!res.ok)return {isSuccess:false,isSpatialBlocked:false,error:typeof data.error==='string'?data.error:'No se completó el análisis visual del reloj.'};
      if (res.ok) {
        if (data.isAiSuccess !== true) {
          return { isSuccess: false, isSpatialBlocked: false, error: 'TEMPORAL_VISUAL_ANALYSIS_UNAVAILABLE' };
        }
        if (data.historyRecord?.id===comparisonId && data.historyRecord.expedienteId===expedienteId && data.historyRecord.analysisSnapshot?.result?.isAiSuccess===true) historyRecord=data.historyRecord;
        if (archive && !historyRecord) historyError='TEMPORAL_HISTORY_NOT_CONFIRMED';
        calibratedObservation = data.calibratedObservation || "";
        observedChanges = Array.isArray(data.observedChanges) ? data.observedChanges : [];
        structuralModifications = Array.isArray(data.structuralModifications) ? data.structuralModifications : [];
        riskDiscrepancies = Array.isArray(data.riskDiscrepancies) ? data.riskDiscrepancies : [];
      }
    } catch (err) {
      console.warn("[compareTemporalEvidence] Petición API no disponible, ejecutando calibración estricta:", err);
    }
  }

  if (!calibratedObservation) {
    return { isSuccess: false, isSpatialBlocked: false, error: 'TEMPORAL_VISUAL_ANALYSIS_UNAVAILABLE' };
  }
  const comparison: UniversalEvidenceComparison = {
    comparisonId,
    expedienteId,
    traceabilityId,
    sourceEvidenceId,
    evidenceA,
    evidenceB,
    comparisonType,
    spatialValidation: {
      isCompatible: true,
      distanceMeters: spatialCheck.distanceMeters,
      reason: spatialCheck.reason,
    },
    temporalValidation: {
      isValid: isTemporalValid,
      dateA: dateAStr || "FECHA_NO_DISPONIBLE",
      dateB: dateBStr || "FECHA_NO_DISPONIBLE",
      dateDifferenceDays: temporalDeltaDays,
      dateDifferenceFormatted: temporalDeltaFormatted,
    },
    createdBy: analystId,
    createdAt: new Date().toISOString(),
    aiAnalysis: {
      temporalDeltaDays,
      temporalDeltaFormatted,
      observedChanges,
      structuralModifications,
      riskDiscrepancies,
      confidenceScore: 0,
      calibratedObservation,
    },
    analystValidationStatus: GeointGovernanceStatus.PENDING_REVIEW,
  };

  // Crear y guardar el registro inicial de persistencia ADR-019.8 en estado PENDING_REVIEW
  comparison.persistenceRecord = historyRecord || buildTemporalComparisonRecord(comparison);
  comparison.historySaved = Boolean(historyRecord);
  if(comparison.historySaved&&typeof window!=="undefined"&&typeof window.dispatchEvent==="function")window.dispatchEvent(new CustomEvent("perfilador:ordered-source-ready",{detail:{projectId:expedienteId,stage:"clock"}}));
  if (historyError) comparison.historyError=historyError;

  return {
    isSuccess: true,
    isSpatialBlocked: false,
    comparison,
  };
}

/**
 * SERVICIO LEGACY DE TRANSICIÓN PROGRESIVA
 */
export async function runTemporalComparison(
  params: TemporalComparisonParams
): Promise<TemporalComparisonResult> {
  const { primaryUrl, contextualUrl, primaryDate, contextualDate, expedienteId = "EXP-2026" } = params;

  const pDate = primaryDate || "FECHA_NO_DISPONIBLE";
  const cDate = contextualDate || "FECHA_NO_DISPONIBLE";

  let diffDays = 0;
  let formattedDeltaFallback = "FECHA_NO_DISPONIBLE";

  if (pDate !== "FECHA_NO_DISPONIBLE" && cDate !== "FECHA_NO_DISPONIBLE") {
    const pDateObj = new Date(pDate);
    const cDateObj = new Date(cDate);
    if (!isNaN(pDateObj.getTime()) && !isNaN(cDateObj.getTime())) {
      const diffTime = Math.abs(pDateObj.getTime() - cDateObj.getTime());
      diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
      const yearsApprox = (diffDays / 365).toFixed(1);
      formattedDeltaFallback = `${diffDays.toLocaleString()} días (~${yearsApprox} años)`;
    }
  }

  if (!primaryUrl && !contextualUrl) {
    return {
      mode: "TEMPORAL_COMPARISON",
      temporalDeltaDays: diffDays,
      temporalDeltaFormatted: formattedDeltaFallback,
      calibratedObservation: "[IA NO DISPONIBLE] No se proporcionaron URLs válidas para procesar el delta temporal.",
      observedChanges: ["Sin insumos visuales para análisis."],
      structuralModifications: [],
      riskDiscrepancies: [],
      isAiSuccess: false,
      error: "IMAGE_NOT_ACCESSIBLE: Insumos visuales faltantes.",
    };
  }

  if (typeof window !== "undefined") {
    try {
      const [primaryBase64,contextualBase64]=await Promise.all([readTemporalImage(primaryUrl),readTemporalImage(contextualUrl)]);
      const res = await fetch("/api/analyze-vision", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "TEMPORAL_COMPARISON",
          primaryUrl,
          contextualUrl,
          primaryBase64,
          contextualBase64,
          primaryDate: pDate,
          contextualDate: cDate,
          expedienteId,
        }),
      });

      if (res.ok) {
        const data = await res.json();
        return {
          mode: "TEMPORAL_COMPARISON",
          temporalDeltaDays: data.temporalDeltaDays ?? diffDays,
          temporalDeltaFormatted: data.temporalDeltaFormatted ?? formattedDeltaFallback,
          calibratedObservation: data.calibratedObservation || `Análisis comparativo procesado sobre delta temporal de ${formattedDeltaFallback}.`,
          observedChanges: Array.isArray(data.observedChanges) ? data.observedChanges : [],
          structuralModifications: Array.isArray(data.structuralModifications) ? data.structuralModifications : [],
          riskDiscrepancies: Array.isArray(data.riskDiscrepancies) ? data.riskDiscrepancies : [],
          isAiSuccess: data.isAiSuccess === true,
          error: data.isAiSuccess === true ? undefined : "AI_RESPONSE_NOT_VERIFIED",
        };
      }
    } catch (err: any) {
      console.error("[temporalComparisonService] Error al conectar con /api/analyze-vision:", err);
    }
  }

  return {
    mode: "TEMPORAL_COMPARISON",
    temporalDeltaDays: diffDays,
    temporalDeltaFormatted: formattedDeltaFallback,
    calibratedObservation:
      `[PROCESAMIENTO CALIBRADO LOCAL] Comparación basada en evidencia A (${pDate}) y evidencia B (${cDate}). ` +
      `Delta temporal estimado: ${formattedDeltaFallback}. Se requiere convalidación de gabinete.`,
    observedChanges: [],
    structuralModifications: [],
    riskDiscrepancies: [],
    isAiSuccess: false,
    error: "AI_NO_RESPONSE: Respuesta HTTP no disponible. Fallback calibrado aplicado.",
  };
}
