import {reportContextId} from './pandillasReportDraftContract';
import {parseReportPreparationView} from './pandillasReportPreparationContract';
export const ACQUISITION_UNCERTAIN='No se pudo confirmar el resultado. Consulte los recibos antes de intentar otra ejecución.';
export const CONTEXT_ACQUISITION_MESSAGES:Record<string,string>={REPORT_CONTEXT_REQUIRED:'Genere primero el contexto socioeconómico del informe.',
 REPORT_SCINCE_CONTEXT_DUPLICATE:'Esa información ya se generó en el contexto y se utilizará en los análisis del informe final. Solicite únicamente indicadores adicionales.',
 REPORT_SCINCE_INDICATOR_INVALID:'Indique códigos de indicadores SCINCE reconocidos que no estén incluidos en el contexto.'};
/** A lost response never establishes that providers were not called. No retries. */
export async function requestReportAcquisition(projectId:string,expectedVersion:number,signal:AbortSignal){
 if(!reportContextId(projectId)||!Number.isSafeInteger(expectedVersion)||expectedVersion<1)throw Error('Revise el borrador guardado.');
 try{
  const response=await fetch('/api/pandillas/report-acquisition',{method:'POST',credentials:'same-origin',cache:'no-store',signal,
   headers:{'Content-Type':'application/json'},body:JSON.stringify({projectId,expectedVersion})});
  const body=await response.json();
  if(response.status===409&&body?.providerCalls===0&&body.retryAutomatically===false&&CONTEXT_ACQUISITION_MESSAGES[body.error])throw Error(CONTEXT_ACQUISITION_MESSAGES[body.error]);
  if(!response.ok||!body||Object.keys(body).join()!=='acquisition')throw Error();
  const a=body.acquisition;
  if(a?.status==='BLOCKED'){
   if(Object.keys(a).sort().join()!=='preparation,sourceInvocations,status'||a.sourceInvocations!==0)throw Error();
   return {status:'BLOCKED' as const,preparation:parseReportPreparationView(a.preparation,projectId,expectedVersion)};
  }
  if(!a||Object.keys(a).sort().join()!=='draftVersion,evidencePersistence,finishedAt,projectId,publicationAllowed,receiptPersistence,reviewStatus,runId,sourceInvocations,startedAt,status,taskCount'
   ||!['ACQUIRED','PARTIAL','UNAVAILABLE'].includes(a.status)||a.projectId!==projectId||a.draftVersion!==expectedVersion
   ||typeof a.runId!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(a.runId)
   ||!Number.isSafeInteger(a.taskCount)||a.taskCount<1||a.taskCount>100||!Number.isSafeInteger(a.sourceInvocations)||a.sourceInvocations<0||a.sourceInvocations>a.taskCount
   ||typeof a.startedAt!=='string'||typeof a.finishedAt!=='string'||!Number.isFinite(Date.parse(a.startedAt))||!Number.isFinite(Date.parse(a.finishedAt))||Date.parse(a.finishedAt)<Date.parse(a.startedAt)
   ||a.receiptPersistence!=='METADATA_PERSISTED'||!['PRIVATE_OBJECTS_PERSISTED','NO_PAYLOADS_TO_STORE'].includes(a.evidencePersistence)
   ||a.reviewStatus!=='PENDING_REVIEW'||a.publicationAllowed!==false)throw Error();
  return {status:'RECORDED' as const,runId:a.runId as string};
 }catch(error){if(error instanceof Error&&Object.values(CONTEXT_ACQUISITION_MESSAGES).includes(error.message))throw error;throw Error(ACQUISITION_UNCERTAIN);}
}
