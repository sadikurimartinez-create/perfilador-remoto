import {perfiladorAiFailure} from '@/utils/perfiladorAiFailure';
import {executeBoundedMultimodal} from '@/services/perfiladorBoundedMultimodalExecution';
import {DEFAULT_ANALYSIS_RADIUS_METERS} from '@/utils/analysisAreaPolicy';
import {readPerfiladorTaskContext,assertPerfiladorTaskContextCurrent} from '@/services/perfiladorTaskContext';
import {recordPerfiladorAiAssistance} from '@/services/perfiladorAiAssistanceJournal';
import {randomUUID} from 'crypto';
import {requirePreparedOrderedContext} from '@/services/perfiladorOrderedAnalysis';
import {readStoredSweepImage,assertStoredSweepImagesCurrent,type StoredSweepImageBinding} from '@/services/perfiladorStoredSweepImage';
import {orderedReportTextChunks} from '@/utils/perfiladorOrderedInputs';
import {flowHash} from '@/services/perfiladorOrderedContext';
import {suggestAnalysisObjective} from '@/services/analysisObjectiveAssistance';
import {perfiladorInterestRadius} from "@/utils/perfiladorAnalysisArea";
import {getInstitutionalAdminBucket,getInstitutionalAdminDb} from "@/lib/firebaseAdmin";
import {createHash} from "crypto";
import { issuePerfiladorSweepReceipt } from "@/services/perfiladorSweepReceipt";
import {validAuthorizationId} from "@/services/institutionalAuthorizationProjectionService";
import {preparePerfiladorMultimodalSweep,parsePerfiladorMultimodalResult,resolvePerfiladorSweepGeography} from "@/services/perfiladorMultimodalSweep";
import {cookies} from 'next/headers';
import {authorizeInstitutionalProjectAccess} from '@/services/institutionalProjectAccessService';
import {searchNewsOsint} from '@/lib/newsOsint';
import {analyzeRssNews} from '@/lib/rssNewsAnalysis';
import { NextResponse } from "next/server";
import { generatePerfiladorContext } from "@/services/perfiladorContextGeneration";
import { GCP_PROJECT_ID, GCP_LOCATION, GEMINI_MODEL, GCP_CLIENT_EMAIL, GCP_PRIVATE_KEY } from "@/lib/geminiEnv";
import {
  createContextualizationAiReview,
  createContextualizationReviewLedger,
} from "@/utils/contextualizationReviewLedger";

export const runtime = "nodejs";
export const maxDuration = 180;


function formatCoord(n: number | null | undefined): string {
  return typeof n === "number" ? n.toFixed(5) : "N/A";
}

function stableTextId(value: unknown): string | null {
  if (typeof value === "string" && value.trim()) return value.trim();
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  return null;
}

function collectIdsByKeys(value: unknown, keys: string[], limit = 60): string[] {
  const keySet = new Set(keys.map((key) => key.toLowerCase()));
  const ids: string[] = [];
  const seen = new Set<unknown>();
  const stack: unknown[] = [value];

  while (stack.length > 0 && ids.length < limit) {
    const current = stack.pop();
    if (!current || typeof current !== "object" || seen.has(current)) continue;
    seen.add(current);

    if (Array.isArray(current)) {
      for (const item of current) {
        const id = stableTextId(item);
        if (id && !ids.includes(id)) ids.push(id);
        if (item && typeof item === "object") stack.push(item);
      }
      continue;
    }

    for (const [key, raw] of Object.entries(current as Record<string, unknown>)) {
      if (keySet.has(key.toLowerCase())) {
        const id = stableTextId(raw);
        if (id && !ids.includes(id)) ids.push(id);
      }
      if (raw && typeof raw === "object") stack.push(raw);
    }
  }

  return ids;
}

function normalizeAiJsonText(text: string): string {
  const cleanText = text.replace(/```json/gi, '').replace(/```/g, '').trim();
  const firstBrace = cleanText.indexOf("{");
  const lastBrace = cleanText.lastIndexOf("}");
  if (firstBrace !== -1 && lastBrace !== -1 && lastBrace > firstBrace) {
    return cleanText.substring(firstBrace, lastBrace + 1);
  }
  return cleanText;
}

function suggestedTextFromResult(mode: string | undefined, result: any): string | null {
  if (mode === "rss-news") return result?.data?.conclusionOperativa || null;
  return typeof result?.suggestions === "string" ? result.suggestions : null;
}

function attachReviewLedger(result: any, input: {
  body: any;
  mode?: string;
  prompt: string;
  provider: string | null;
  observations: string;
  technicalStatus?: "COMPLETED" | "FAILED";
  failureReason?: string | null;
  model?: string;
}) {
  const aiReview = input.technicalStatus === "FAILED"
    ? null
    : createContextualizationAiReview({
        mode: input.mode,
        provider: input.provider,
        model: input.model || GEMINI_MODEL,
        prompt: input.prompt,
        promptId: `refine-context:${input.mode || "default"}`,
        inputIds: [
          stableTextId(input.body.projectId) ? `project:${input.body.projectId}` : null,
          stableTextId(input.body.traceabilityId),
          stableTextId(input.body.sourceEvidenceId),
        ],
        evidenceIds: [
          stableTextId(input.body.sourceEvidenceId),
          ...collectIdsByKeys(input.body.photos, ["evidenceId", "sourceEvidenceId", "canonicalEvidenceId", "id"]),
        ],
        geographyId: stableTextId(input.body.geographyId) || stableTextId(input.body.canonicalGeography?.geographyId),
        limitations: ["AI review is analytical support and cannot replace the original human contextualization."],
      });

  const reviewLedger = createContextualizationReviewLedger({
    expedienteId: stableTextId(input.body.projectId),
    geographyId: stableTextId(input.body.geographyId) || stableTextId(input.body.canonicalGeography?.geographyId),
    sourceEvidenceId: stableTextId(input.body.sourceEvidenceId),
    traceabilityId: stableTextId(input.body.traceabilityId),
    mode: input.mode,
    originalHumanText: input.body.originalHumanText ?? input.body.context,
    aiReview,
    observations: input.observations,
    suggestedText: input.technicalStatus === "FAILED" ? null : suggestedTextFromResult(input.mode, result),
    technicalStatus: input.technicalStatus,
    failureReason: input.failureReason,
  });

  return {
    ...result,
    reviewLedger,
  };
}

export async function POST(req: Request) {
  let requestMode: string | undefined;
  let requestBody: any = {};
  let requestPrompt = "";
  
  
  
  
  let taskBasis:Awaited<ReturnType<typeof readPerfiladorTaskContext>>|null=null,taskActorId:string|null=null;
  try {
    const body = await req.json();
    requestBody = body;
    let { context, photos, mode, geometryType, projectDescription, region, analysisRadius } = body;
    requestMode = mode;

    if(mode==='objective-suggestion'){
      if(req.headers.get('origin')!==new URL(req.url).origin||req.headers.get('sec-fetch-site')==='cross-site')return NextResponse.json({success:false,error:'OBJECTIVE_AI_ORIGIN_DENIED'},{status:403});
      const sessionToken=(await cookies()).get('ceipol_session')?.value;
      const checkpoint=async()=>{const access=await authorizeInstitutionalProjectAccess({projectId:body.projectId,sessionToken,action:'READ'});if(!access.allowed||taskActorId&&taskActorId!==access.actor.institutionalUserId)throw Error('PROJECT_ACCESS_CHANGED');taskActorId=access.actor.institutionalUserId;};
      try{await checkpoint();const basis=await readPerfiladorTaskContext(body.projectId,'objective'),proposal=await suggestAnalysisObjective(context,{checkpoint,signal:req.signal,basis});await assertPerfiladorTaskContextCurrent(basis);await checkpoint();const assistanceId=await recordPerfiladorAiAssistance({projectId:basis.projectId,actorId:taskActorId!,mode:'objective-suggestion',originalHumanText:context,result:{suggestion:proposal.suggestion,rationale:proposal.rationale,limitations:proposal.limitations},generated:proposal,basis,suggestedText:proposal.suggestion});await assertPerfiladorTaskContextCurrent(basis);return NextResponse.json({success:true,...proposal,assistanceId,basis:{inputFingerprint:basis.inputFingerprint,totalRecords:basis.totalRecords,coverage:basis.coverage}},{headers:{'Cache-Control':'no-store'}});}
      catch(error){const code=error instanceof Error?error.message:'';return NextResponse.json({success:false,error:code==='PROJECT_ACCESS_CHANGED'?'OBJECTIVE_AI_ACCESS_DENIED':'OBJECTIVE_AI_UNAVAILABLE'},{status:code==='PROJECT_ACCESS_CHANGED'?403:code==='OBJECTIVE_AI_INPUT_INVALID'?400:503});}
    }

    // ============================================================================
    // MÓDULO 1: FUSIÓN OSINT RSS (Bypass)
    // ============================================================================
    if (mode === "rss-news") {
      if(req.headers.get('origin')!==new URL(req.url).origin)return NextResponse.json({success:false,error:'RSS_ORIGIN_DENIED'},{status:403});
      const access=await authorizeInstitutionalProjectAccess({projectId:body.projectId,sessionToken:(await cookies()).get('ceipol_session')?.value,action:'READ'});
      if(!access.allowed)return NextResponse.json({success:false,error:'RSS_ACCESS_DENIED'},{status:403});
      if(typeof region!=='string'||!region.trim()||region.length>200)return NextResponse.json({success:false,error:'RSS_LOCATION_REQUIRED'},{status:400});
      const source=await searchNewsOsint(null,null,region.trim());
      const analysis=source.acquisition?await analyzeRssNews(source.acquisition):{status:'FAILED',findings:[]};
      const articles=source.acquisition?.articles??[];
      const findings=analysis.findings;
      const result={success:source.exito&&analysis.status==='ANALYZED',acquisition:source.acquisition,analysis,rawNews:articles,data:{totalNoticiasLeidas:articles.length,eventosCriticos:findings.map(f=>({titulo:f.summary,fuente:f.sourceReferences.join(' | '),resumenTactico:f.summary,articleIds:f.articleIds,sourceReferences:f.sourceReferences})),conclusionOperativa:findings.map(f=>f.summary).join('\n'),correlacionPlataforma:{conexionDenue:'No acreditada por la coincidencia textual.',conexionScince:'No acreditada por la coincidencia textual.',conexionHistorica:'Requiere contraste con registros institucionales.'}}};
      return NextResponse.json(attachReviewLedger(result,{body,mode,prompt:'RSS: artículos reales con enlaces y fechas; citas validadas; ubicación textual sin geocodificación.',provider:'RSS_GEMINI',observations:JSON.stringify(analysis),...(analysis.status==='FAILED'?{technicalStatus:'FAILED' as const,failureReason:'RSS_AI_FAILED'}:{})}),{headers:{'Cache-Control':'no-store'}});
    }
    if(mode==='multimodal-sweep'){
      const generated=await executeBoundedMultimodal(req,body);
      return NextResponse.json(generated.prompt===null?generated.output:attachReviewLedger(generated.output,{body,mode,prompt:generated.prompt,provider:generated.provider,model:generated.model,observations:JSON.stringify(generated.output.data)}),{headers:{'Cache-Control':'private, no-store'}});
    }
    if(req.headers.get('origin')!==new URL(req.url).origin||req.headers.get('sec-fetch-site')==='cross-site')return NextResponse.json({success:false,error:'CONTEXT_ORIGIN_DENIED'},{status:403});const access=await authorizeInstitutionalProjectAccess({projectId:body.projectId,sessionToken:(await cookies()).get('ceipol_session')?.value,action:'READ'});if(!access.allowed)return NextResponse.json({success:false,error:'CONTEXT_ACCESS_DENIED'},{status:403});taskActorId=access.actor.institutionalUserId;taskBasis=await readPerfiladorTaskContext(access.projectId,'album');const canonical=access.project.canonicalGeography as {type?:unknown;geographyId?:unknown}|null;geometryType=typeof canonical?.type==='string'?canonical.type:'UNKNOWN';projectDescription='Descripción y antecedentes autorizados en el contexto guardado.';const eligible=new Set(taskBasis.sourceEvidenceIds),selected=[...new Set((Array.isArray(photos)?photos:[]).map((photo:any)=>[photo.sourceDocumentId,photo.evidenceId,photo.id].find(id=>eligible.has(id))).filter(Boolean))];photos=selected.map(id=>({id,evidenceId:id}));body.photos=photos;body.sourceEvidenceId=eligible.has(body.sourceEvidenceId)?body.sourceEvidenceId:null;body.traceabilityId=null;body.geographyId=typeof canonical?.geographyId==='string'?canonical.geographyId:null;body.canonicalGeography=access.project.canonicalGeography??null;
    // ============================================================================
    // MÓDULO 2: AUDITORÍA Y SUGERENCIAS TÁCTICAS
    // ============================================================================
    const coordsText = taskBasis ? 'Las coordenadas autorizadas están en los antecedentes guardados. Referencias seleccionadas: '+(body.photos?.map((p:any)=>p.id).join(', ')||'ninguna selección específica') : photos && photos.length > 0
      ? photos.map((p: any, i: number) => `Foto ${i + 1}: [Lat: ${formatCoord(p.lat)}, Lng: ${formatCoord(p.lng)}] - Tipo: ${p.tipo} - Comentario: ${p.comentario}`).join("\n")
      : "Sin coordenadas/fotos enviadas.";

    let sysPrompt = "";
    if (mode === "hypothesis-qa") {
      sysPrompt = `Eres un sinodal y analista experto de la policía.
Formula preguntas breves, amables y neutrales sobre datos observables. No presupongas delitos, culpabilidad ni rutas de escape. Permite responder que no se dispone de un dato. Pide solo aclaraciones útiles y evita repetir el radio que ya está definido. Evalúa la siguiente hipótesis del investigador. Si es muy básica, otórgale una calificación menor a 80 y genera 5 preguntas clave (questions) que el investigador debería responder para mejorarla. Si la hipótesis y el contexto agregado tienen buena lógica táctica, otorga 80 o más.
IMPORTANTE: El investigador ha establecido un Radio de Búsqueda Geoespacial de ${analysisRadius || DEFAULT_ANALYSIS_RADIUS_METERS} metros. Valora la hipótesis considerando fuertemente este radio: la lógica táctica de la hipótesis debe concordar con la escala espacial de un área con cobertura de ${analysisRadius || DEFAULT_ANALYSIS_RADIUS_METERS} metros. Si la hipótesis no habla del entorno o de la distancia de influencia a esa escala de manera lógica, sugiérelo en las preguntas o evaluación.
Geometría: ${geometryType} | Radio de búsqueda: ${analysisRadius || DEFAULT_ANALYSIS_RADIUS_METERS} metros | Hipótesis actual:
"""
${context}
"""
Devuelve ÚNICA Y EXCLUSIVAMENTE un JSON con: {"score": <número 0-100>, "suggestions": "<evaluación>", "questions": ["pregunta 1", "pregunta 2", "pregunta 3", "pregunta 4", "pregunta 5"]}`;
    } else if (mode === "validate-photos") {
      sysPrompt = `Eres un auditor táctico. Verifica si la selección de fotos es coherente con el análisis.
Contexto: """${context}""" \nCoordenadas:\n${coordsText}
Devuelve un JSON con: {"score": <0-100>, "suggestions": "<crítica constructiva>"}`;
    } else {
      sysPrompt = `Eres un analista de inteligencia redactando informes tácticos.
Mejora la redacción del siguiente contexto de evidencia de campo, dándole un tono profesional, policial y analítico.
Texto original: """${context}""" \nCoordenadas:\n${coordsText}
Devuelve un JSON con: {"score": <0-100 evaluando lógica original>, "suggestions": "<texto mejorado>"}`;
    }
    requestPrompt = sysPrompt.trim();
    const contentParts:any[]=[{text:requestPrompt}];if(taskBasis)contentParts.push(taskBasis.part);
    

    const generated = await generatePerfiladorContext(contentParts,{resilient:true,signal:req.signal,checkpoint:async()=>{const fresh=await authorizeInstitutionalProjectAccess({projectId:body.projectId,sessionToken:(await cookies()).get('ceipol_session')?.value,action:'READ'});if(!fresh.allowed||fresh.actor.institutionalUserId!==taskActorId)throw Error('PROJECT_ACCESS_CHANGED');},governanceContext:{projectId:body.projectId,stage:'album',inputIds:taskBasis?.inputIds??[],outputType:mode==='hypothesis-qa'?'HYPOTHESIS_SUGGESTION':mode==='suggest'?'RECOMMENDATION':'ANALYSIS'},validateText:text=>{const parsed=JSON.parse(normalizeAiJsonText(text));if(!parsed||typeof parsed!=='object'||(mode==='hypothesis-qa'?!Array.isArray(parsed.questions)&&typeof parsed.suggestions!=='string':typeof parsed.suggestions!=='string'||!parsed.suggestions.trim()||parsed.suggestions.length>12000)||parsed.score!==undefined&&(!Number.isFinite(parsed.score)||parsed.score<0||parsed.score>100))throw Error('CONTEXT_AI_RESPONSE_INVALID');}});
    const cleanText = generated.text;
    const provider = generated.provider;
    const parsed = JSON.parse(normalizeAiJsonText(cleanText));
    let output=parsed;let assistanceId:string|undefined;if(taskBasis){await assertPerfiladorTaskContextCurrent(taskBasis);const fresh=await authorizeInstitutionalProjectAccess({projectId:body.projectId,sessionToken:(await cookies()).get('ceipol_session')?.value,action:'READ'});if(!fresh.allowed||fresh.actor.institutionalUserId!==taskActorId)throw Error('PROJECT_ACCESS_CHANGED');assistanceId=await recordPerfiladorAiAssistance({projectId:body.projectId,actorId:taskActorId!,mode:mode||'default',originalHumanText:typeof context==='string'?context:'',result:parsed,generated,basis:taskBasis,suggestedText:typeof parsed.suggestions==='string'?parsed.suggestions:undefined});await assertPerfiladorTaskContextCurrent(taskBasis);output={...parsed,assistanceId,governance:generated.governance,basis:{inputFingerprint:taskBasis.inputFingerprint,totalRecords:taskBasis.totalRecords,coverage:taskBasis.coverage}};}
    
    return NextResponse.json(attachReviewLedger(output, {
      body,
      mode,
      prompt: sysPrompt.trim(),
      provider,
      model: generated.model,
      observations: JSON.stringify(parsed),
    }));
  } catch (error: any) {
    const aiFailure=perfiladorAiFailure(error);if(aiFailure)return NextResponse.json({success:false,...aiFailure},{status:503,headers:{'Cache-Control':'no-store'}});
    const boundedErrors:Record<string,string>={FLOW_CONTEXT_CAPACITY:'El contexto supera el límite seguro de esta acción. No se iniciaron llamadas IA ni búsquedas externas; los datos guardados se conservan.',FLOW_OBJECTIVE_REQUIRED:'Guarda el objetivo del análisis antes de ejecutar el contraste.',FLOW_INPUTS_CHANGED:'Cambió la información previa. Vuelve a ejecutar con los datos actuales.',MULTIMODAL_ANALYSIS_RUNNING:'Este contraste ya está en proceso. Consulta el resultado antes de repetirlo.',MULTIMODAL_ORIGIN_DENIED:'La solicitud no procede de esta plataforma.'};
    if(boundedErrors[error?.message])return NextResponse.json({success:false,error:boundedErrors[error.message],code:error.message,...(error.message==='FLOW_CONTEXT_CAPACITY'?{modelRequestBudget:{maximum:2,newRequests:0,externalProviderQueries:0}}:{})},{status:error.message==='MULTIMODAL_ORIGIN_DENIED'?403:409,headers:{'Cache-Control':'no-store'}});
    console.error("[Context assistance]",{code:/^[A-Z_]+$/.test(error?.message||'')?error.message:'CONTEXT_SERVICE_UNAVAILABLE'});
    if(error?.message==='PERFILADOR_TASK_CONTEXT_CHANGED')return NextResponse.json({success:false,error:'La información previa cambió. Tu texto se conserva; solicita una nueva asistencia.'},{status:409,headers:{'Cache-Control':'no-store'}});
    if(error?.message==='PROJECT_ACCESS_CHANGED')return NextResponse.json({success:false,error:'La sesión o el permiso cambió. Tu texto se conserva.'},{status:403,headers:{'Cache-Control':'no-store'}});
    if(requestMode==="multimodal-sweep"){
      const known=error instanceof Error?error.message:'';
      if(['FLOW_INPUTS_CHANGED','MULTIMODAL_IMAGE_CHANGED','MULTIMODAL_STORED_IMAGE_UNAVAILABLE'].includes(known))return NextResponse.json({success:false,code:known,error:'Cambió la información previa o una imagen seleccionada. Revisa la selección y vuelve a ejecutar el barrido; los archivos guardados se conservan.'},{status:409,headers:{'Cache-Control':'no-store'}});
      if(known==='FLOW_PREPARATION_REQUIRED')return NextResponse.json({success:false,code:known,error:'Prepara el contexto desde el botón de búsqueda multimodal. Si la pantalla es de una versión anterior, actualiza la página.'},{status:409,headers:{'Cache-Control':'no-store'}});
      if(known==='PROJECT_ACCESS_CHANGED')return NextResponse.json({success:false,error:'La sesión o el permiso cambió. Vuelve a abrir el expediente.'},{status:403,headers:{'Cache-Control':'no-store'}});
      if (error?.message === "PERFILADOR_SWEEP_AREA_TOO_LARGE")
        return NextResponse.json({success:false,error:"La geografía supera los 36 sectores admitidos por barrido. Delimita una zona más pequeña para consultar."},{status:422,headers:{"Cache-Control":"no-store"}});
      const code=typeof error?.message==="string"&&/^MULTIMODAL_[A-Z_]+$/.test(error.message)?error.message:"MULTIMODAL_SERVICE_UNAVAILABLE";
      const invalid=/INVALID|REQUIRED|UNSUPPORTED|TOO_LARGE/.test(code);
      return NextResponse.json({success:false,code,error:invalid?"Revisa las consultas, sus imágenes y la geografía confirmada del expediente.":"No se pudo completar el barrido. Las consultas se conservan para que puedas reintentar."},{status:invalid?400:503,headers:{"Cache-Control":"no-store"}});
    }
    if (requestMode === "rss-news") {
      return NextResponse.json(attachReviewLedger(
        { success: false, error:'No se pudo completar la consulta de noticias. Puedes reintentar.' },
        {
          body: requestBody,
          mode: requestMode,
          prompt: requestPrompt,
          provider: null,
          observations: "",
          technicalStatus: "FAILED",
          failureReason: 'CONTEXT_SERVICE_UNAVAILABLE',
        }
      ), { status: 503 });
    }
    return NextResponse.json(attachReviewLedger(
      { success:false, error:'No se pudo completar la asistencia de IA. Tu información se conserva; puedes reintentar.' },
      {
        body: requestBody,
        mode: requestMode,
        prompt: requestPrompt,
        provider: null,
        observations: "",
        technicalStatus: "FAILED",
        failureReason: 'CONTEXT_SERVICE_UNAVAILABLE',
      }
    ), { status: 503 });
  }
}
