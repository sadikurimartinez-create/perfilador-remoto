import {reportContextId} from './pandillasReportDraftContract';
import {parseReportReceiptsView} from './pandillasReportReceiptsContract';
const messages:Record<string,string>={REPORT_RECEIPTS_INVALID:'Revise el proyecto y la versión guardada.',REPORT_RECEIPTS_UNAUTHENTICATED:'La sesión dejó de ser válida.',
  REPORT_RECEIPTS_DENIED:'No tiene acceso a estos recibos o a sus fuentes.',REPORT_RECEIPTS_CONFLICT:'El borrador cambió. Consulte la versión guardada.',
  REPORT_RECEIPTS_UNAVAILABLE:'No fue posible consultar los recibos.'};
export async function requestReportReceipts(projectId:string,version:number,signal:AbortSignal,historical=false){
  if(!reportContextId(projectId)||!Number.isSafeInteger(version)||version<1)throw Error(messages.REPORT_RECEIPTS_INVALID);
  const response=await fetch(historical?'/api/pandillas/report-receipts-history':'/api/pandillas/report-receipts',{method:'POST',credentials:'same-origin',cache:'no-store',signal,
    headers:{'Content-Type':'application/json'},body:JSON.stringify({projectId,expectedVersion:version})});
  let body;try{body=await response.json();}catch{throw Error(messages.REPORT_RECEIPTS_UNAVAILABLE);}
  if(!response.ok)throw Error(messages[body?.error]??messages.REPORT_RECEIPTS_UNAVAILABLE);
  if(!body||typeof body!=='object'||Object.keys(body).length!==1||!Object.hasOwn(body,'receipts'))throw Error(messages.REPORT_RECEIPTS_UNAVAILABLE);
  try{return parseReportReceiptsView(body.receipts,projectId,version);}catch{throw Error(messages.REPORT_RECEIPTS_UNAVAILABLE);}
}
