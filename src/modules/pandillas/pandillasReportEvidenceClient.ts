import {reportContextId} from './pandillasReportDraftContract';
import {evidenceRunId,parseReportEvidenceView} from './pandillasReportEvidenceContract';
const messages:Record<string,string>={REPORT_EVIDENCE_INVALID:'Revise la versión, el recibo y el número de tarea.',REPORT_EVIDENCE_UNAUTHENTICATED:'La sesión dejó de ser válida.',
 REPORT_EVIDENCE_DENIED:'No tiene acceso a esta evidencia o a sus custodias.',REPORT_EVIDENCE_CONFLICT:'Cambió el contexto guardado. Actualice el borrador y los recibos.',
 REPORT_EVIDENCE_NOT_FOUND:'La tarea no tiene una evidencia vinculada y disponible para esta consulta.',REPORT_EVIDENCE_UNAVAILABLE:'No fue posible verificar y consultar la evidencia.'};
export async function requestReportEvidence(projectId:string,version:number,runId:string,index:number,signal:AbortSignal,historical=false){
 if(!reportContextId(projectId)||!Number.isSafeInteger(version)||version<1||!evidenceRunId(runId)||!Number.isSafeInteger(index)||index<0||index>99)throw Error(messages.REPORT_EVIDENCE_INVALID);
 const response=await fetch(historical?'/api/pandillas/report-evidence-history':'/api/pandillas/report-evidence',{method:'POST',credentials:'same-origin',cache:'no-store',signal,headers:{'Content-Type':'application/json'},
  body:JSON.stringify({projectId,expectedVersion:version,runId,taskIndex:index})});
 let body;try{body=await response.json();}catch{throw Error(messages.REPORT_EVIDENCE_UNAVAILABLE);}
 if(!response.ok)throw Error(messages[body?.error]??messages.REPORT_EVIDENCE_UNAVAILABLE);
 if(!body||typeof body!=='object'||Object.keys(body).length!==1||!Object.hasOwn(body,'evidence'))throw Error(messages.REPORT_EVIDENCE_UNAVAILABLE);
 try{return parseReportEvidenceView(body.evidence,projectId,version,runId,index);}catch{throw Error(messages.REPORT_EVIDENCE_UNAVAILABLE);}
}
export async function requestReportDocumentDraft(projectId:string,version:number,runId:string,index:number,signal:AbortSignal):Promise<string>{
 return requestReportDocumentDraftSelection(projectId,version,runId,[index],signal);
}
export async function requestReportDocumentDraftSelection(projectId:string,version:number,runId:string,indices:number[],signal:AbortSignal):Promise<string>{
 if(!reportContextId(projectId)||!Number.isSafeInteger(version)||version<1||!evidenceRunId(runId)||!Array.isArray(indices)||!indices.length||indices.length>5
  ||new Set(indices).size!==indices.length||indices.some(index=>!Number.isSafeInteger(index)||index<0||index>99))throw Error('Revise la selección del borrador.');
 const selected=[...indices].sort((a,b)=>a-b);
 const response=await fetch('/api/pandillas/report-document-draft',{method:'POST',credentials:'same-origin',cache:'no-store',signal,
  headers:{'Content-Type':'application/json'},body:JSON.stringify({projectId,expectedVersion:version,runId,taskIndices:selected})});
 let body;try{body=await response.json();}catch{throw Error('No fue posible preparar el anexo del borrador.');}const draft=body?.draft;
 if(!response.ok)throw Error(body?.error==='REPORT_DOCUMENT_DENIED'?'Se requiere el permiso independiente GENERATE_REPORT y lectura de las fuentes.':'No fue posible preparar el anexo del borrador.');
 if(draft?.schemaVersion!=='PANDILLAS_REPORT_DOCUMENT_DRAFT_V1'||draft.status!=='DRAFT_FOR_REVIEW'||draft.projectId!==projectId||draft.draftVersion!==version||draft.runId!==runId
  ||draft.certified!==false||draft.published!==false||draft.publicationAllowed!==false||draft.context?.publicationAllowed!==false
  ||draft.context?.schemaVersion!=='PANDILLAS_DOCUMENT_SOURCE_CONTEXT_V1'||draft.context.projectId!==projectId||draft.context.draftVersion!==version
  ||draft.context.reviewStatus!=='PENDING_REVIEW'||!Array.isArray(draft.context.sources)||draft.context.sources.length!==selected.length
  ||draft.context.sources.some((source:any)=>source?.runId!==runId||!selected.includes(source?.taskIndex))
  ||new Set(draft.context.sources.map((source:any)=>source.taskIndex)).size!==selected.length
  ||draft.documentPackage?.certification!==null||typeof draft.context?.renderedText!=='string'
  ||draft.documentPackage?.canonicalChapters?.CAP_09_ANEXOS_TECNICOS?.contentText!==draft.context.renderedText)throw Error('No fue posible verificar el anexo del borrador.');
 return draft.context.renderedText;
}
