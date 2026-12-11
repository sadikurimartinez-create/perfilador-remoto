import {reportContextId} from './pandillasReportDraftContract';
import {parseReportPreparationView} from './pandillasReportPreparationContract';
const messages:Record<string,string>={REPORT_PREPARATION_INVALID:'Revise el proyecto y la versión guardada.',
  REPORT_PREPARATION_UNAUTHENTICATED:'La sesión dejó de ser válida.',REPORT_PREPARATION_DENIED:'No tiene los accesos requeridos para preparar este plan.',
  REPORT_PREPARATION_CONFLICT:'El borrador cambió. Consulte la versión guardada antes de comprobar de nuevo.',
  REPORT_PREPARATION_NOT_FOUND:'No hay un borrador guardado para su usuario en este proyecto.',
  REPORT_PREPARATION_UNAVAILABLE:'La comprobación del plan no está disponible.'};
export async function requestReportPreparation(projectId:string,expectedVersion:number,signal:AbortSignal){
  if(!reportContextId(projectId)||!Number.isSafeInteger(expectedVersion)||expectedVersion<1)throw Error(messages.REPORT_PREPARATION_INVALID);
  const response=await fetch('/api/pandillas/report-preparation',{method:'POST',credentials:'same-origin',cache:'no-store',signal,
    headers:{'Content-Type':'application/json'},body:JSON.stringify({projectId,expectedVersion})});
  let body;try{body=await response.json();}catch{throw Error(messages.REPORT_PREPARATION_UNAVAILABLE);}
  if(!response.ok)throw Error(messages[body?.error]??messages.REPORT_PREPARATION_UNAVAILABLE);
  if(!body||typeof body!=='object'||Object.keys(body).length!==1||!Object.hasOwn(body,'preparation'))throw Error(messages.REPORT_PREPARATION_UNAVAILABLE);
  try{return parseReportPreparationView(body.preparation,projectId,expectedVersion);}
  catch{throw Error(messages.REPORT_PREPARATION_UNAVAILABLE);}
}
