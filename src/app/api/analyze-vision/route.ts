import {perfiladorAiFailure} from '@/utils/perfiladorAiFailure';
import {readPerfiladorTaskContext,assertPerfiladorTaskContextCurrent} from '@/services/perfiladorTaskContext';
import {recordPerfiladorAiAssistance} from '@/services/perfiladorAiAssistanceJournal';
import { NextResponse } from "next/server";
import { analyzeBrokenWindowsWithVision } from "@/lib/googleVision";
import type { CanonicalLineageNode } from "@/utils/evidenceLineage";
import type { GoogleCoordinates } from "@/utils/googleIntelligenceContract";
import { compareStreetViewImages } from '@/lib/streetViewTemporalAnalysis';
import { cookies } from 'next/headers';
import { authorizeInstitutionalProjectAccess } from '@/services/institutionalProjectAccessService';
import { executeInstitutionalTemporal } from '@/services/geoint/institutionalTemporalBoundary';
import type { TemporalComparisonRecord } from '@/types/geointTemporalComparison';
export const maxDuration=180;

type VisionRequestBody = {
  imageBase64?: string;
  imageUrl?: string;
  expedienteId?: string;
  sourceEvidenceId?: string;
  traceabilityId?: string;
  geographyId?: string;
  imageReference?: string;
  lineage?: CanonicalLineageNode[];
  acquiredAt?: string;
  observedAt?: string | null;
  coordinates?: GoogleCoordinates | null;
  imageSourceType?: "IN_SITU" | "STREET_VIEW" | "UPLOADED_EVIDENCE" | "DRIVE_GOVERNED";
  captureDate?: string | null;
  mode?: "SINGLE" | "TEMPORAL_COMPARISON";
  primaryUrl?: string;
  contextualUrl?: string;
  primaryDate?: string;
  contextualDate?: string;
  primaryBase64?: string;
  analysisContext?: { hypothesis?: string; imageContext?: string };
  contextualBase64?: string;
  archiveRecord?: TemporalComparisonRecord;
};

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as VisionRequestBody;
    const { imageBase64, imageUrl, expedienteId, mode, primaryUrl, contextualUrl, primaryDate, contextualDate } = body;

    if(body.archiveRecord && (req.headers.get('sec-fetch-site')==='cross-site' ||
      (req.headers.get('origin') && req.headers.get('origin')!==new URL(req.url).origin))) return NextResponse.json({error:'TEMPORAL_ORIGIN_DENIED',isAiSuccess:false},{status:403});
    // A date difference is not a visual comparison. Never manufacture observed changes.
    if (mode === "TEMPORAL_COMPARISON") {
      if (!body.primaryBase64 || !body.contextualBase64) return NextResponse.json({mode,isAiSuccess:false,error:'TEMPORAL_IMAGES_REQUIRED',observedChanges:[],structuralModifications:[],riskDiscrepancies:[]},{status:400});
      const access=await authorizeInstitutionalProjectAccess({sessionToken:(await cookies()).get('ceipol_session')?.value,projectId:expedienteId,action:'READ'});
      if(!access.allowed)return NextResponse.json({error:'TEMPORAL_ACCESS_DENIED',isAiSuccess:false},{status:403});
      try {
        const checkpoint=async()=>{const fresh=await authorizeInstitutionalProjectAccess({sessionToken:(await cookies()).get('ceipol_session')?.value,projectId:expedienteId,action:'READ'});if(!fresh.allowed||fresh.actor.institutionalUserId!==access.actor.institutionalUserId)throw Error('TEMPORAL_ACCESS_CHANGED');};
        const basis=await readPerfiladorTaskContext(access.projectId,'clock');
        const result=await compareStreetViewImages({base64:body.primaryBase64,captureDate:primaryDate},{base64:body.contextualBase64,captureDate:contextualDate},fetch,{...body.analysisContext,projectId:access.projectId,inputIds:basis.inputIds,precedingContext:basis.part.text},{checkpoint,signal:req.signal});
        await assertPerfiladorTaskContextCurrent(basis);await checkpoint();
        const assistanceId=await recordPerfiladorAiAssistance({projectId:access.projectId,actorId:access.actor.institutionalUserId,mode:'clock',originalHumanText:body.analysisContext?.imageContext||'',result,generated:result,basis,inputFile:{origin:'TWO_SUBMITTED_ANALYSIS_IMAGES',images:result.sourceImages}});
        await assertPerfiladorTaskContextCurrent(basis);
        let historyRecord: unknown;
        let historyError: string | undefined;
        if (body.archiveRecord) {
          try {
            const record=body.archiveRecord;
            if(record.expedienteId!==expedienteId || record.evidenceA?.imageReference!==primaryUrl || record.evidenceB?.imageReference!==contextualUrl ||
              (record.evidenceA?.captureDate||'FECHA_NO_DISPONIBLE')!==(primaryDate||'FECHA_NO_DISPONIBLE') ||
              (record.evidenceB?.captureDate||'FECHA_NO_DISPONIBLE')!==(contextualDate||'FECHA_NO_DISPONIBLE')) throw Error('TEMPORAL_ARCHIVE_SCOPE_INVALID');
            historyRecord=await executeInstitutionalTemporal({session:(await cookies()).get('ceipol_session')?.value,projectId:access.projectId,operation:'SAVE',record},
              {trustedAnalysisSnapshot:{version:'TEMPORAL_VISUAL_ANALYSIS_V1',origin:'SERVER_CONNECTED_VISUAL_AI',acquiredAt:new Date().toISOString(),result:{...result,isAiSuccess:true}}});
          } catch { historyError='TEMPORAL_HISTORY_NOT_CONFIRMED'; }
        }
        return NextResponse.json({mode,...result,assistanceId,contextBasis:{inputFingerprint:basis.inputFingerprint,totalRecords:basis.totalRecords,coverage:basis.coverage},...(historyRecord?{historyRecord}:{}),...(historyError?{historyError}:{})},{headers:{'Cache-Control':'no-store'}});
      }catch(error){const denied=error instanceof Error&&error.message==='TEMPORAL_ACCESS_CHANGED',changed=error instanceof Error&&error.message==='PERFILADOR_TASK_CONTEXT_CHANGED',aiFailure=perfiladorAiFailure(error);return NextResponse.json({mode,isAiSuccess:false,error:denied?'Cambió el permiso de acceso al expediente.':changed?'Cambió el contexto del expediente. Vuelve a ejecutar la comparación.':aiFailure?.error??'No se completó el análisis visual del reloj. Las imágenes se conservan; puedes reintentar.',code:denied?'TEMPORAL_ACCESS_DENIED':changed?'TEMPORAL_CONTEXT_CHANGED':aiFailure?.code??'TEMPORAL_VISUAL_ANALYSIS_UNAVAILABLE',observedChanges:[],structuralModifications:[],riskDiscrepancies:[]},{status:denied?403:changed?409:503,headers:{'Cache-Control':'no-store'}});}
    }
    if (!imageBase64 && !imageUrl) {
      return NextResponse.json(
        { error: "Se requiere imageBase64 o imageUrl para analizar la imagen." },
        { status: 400 }
      );
    }

    const backendUrl = process.env.NEXT_PUBLIC_BACKEND_URL?.trim();

    // Intentar delegar el análisis de visión al backend gobernado FastAPI v2.5.0 (ADR-009)
    try {
      if(backendUrl) {
      const fastApiRes = await fetch(`${backendUrl}/api/analyze-vision`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ imageBase64, imageUrl, expedienteId }),
        cache: "no-store",
        signal: AbortSignal.timeout(4000),
      });

      if (fastApiRes.ok) {
        const data = await fastApiRes.json();
        return NextResponse.json(data, { status: 200 });
      }
      }
    } catch (fastApiErr) {
      console.warn("[api/analyze-vision] FastAPI backend no disponible, procesando visión local neutra:", fastApiErr);
    }

    // Fallback local neutro en caso de desconexión (únicamente características físicas)
    const hasGovernedContext =
      body.sourceEvidenceId &&
      body.traceabilityId &&
      body.expedienteId &&
      body.geographyId &&
      (body.imageReference || imageUrl) &&
      Array.isArray(body.lineage) &&
      body.lineage.length > 0 &&
      body.acquiredAt;

    const visionResult = await analyzeBrokenWindowsWithVision({
      imageBase64,
      imageGcsUri: imageUrl,
      sourceContext: hasGovernedContext
        ? {
            sourceEvidenceId: body.sourceEvidenceId!,
            traceabilityId: body.traceabilityId!,
            expedienteId: body.expedienteId!,
            geographyId: body.geographyId!,
            imageReference: body.imageReference || imageUrl!,
            lineage: body.lineage!,
            acquiredAt: body.acquiredAt!,
            observedAt: body.observedAt ?? null,
            coordinates: body.coordinates ?? null,
            imageSourceType: body.imageSourceType,
            captureDate: body.captureDate ?? null,
          }
        : undefined,
    });

    if (!visionResult) {
      return NextResponse.json(
        { status: "UNAVAILABLE", error: "VISION_ANALYSIS_UNAVAILABLE", observacion_visual: "No fue posible analizar la imagen." },
        { status: 503 }
      );
    }

    const extractedText = visionResult.textoDetectado?.join(" ").replace(/\s+/g, " ").trim() ?? "";

    return NextResponse.json(
      {
        observacion_visual: `Estructuras físicas detectadas: ${visionResult.etiquetasRelevantes?.join(", ") || "Terreno/Edificación sin marcar"}`,
        etiquetas: visionResult.etiquetasRelevantes || [],
        extractedText,
        indicadores: visionResult.indicadoresVentanasRotas,
        featureAudit: visionResult.featureAudit,
        labels: visionResult.labels,
        localizedObjects: visionResult.localizedObjects,
        ocrObservations: visionResult.ocrObservations,
        googleVisionIntelligence: visionResult.googleVisionIntelligence,
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("[api/analyze-vision] Error inesperado:", error);
    return NextResponse.json(
      { error: "Error interno al analizar imagen con Vision API." },
      { status: 500 }
    );
  }
}
