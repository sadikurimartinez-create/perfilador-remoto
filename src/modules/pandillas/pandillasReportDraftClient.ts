import {parseReportDraftView,parseReportGangIds,reportContextId,type ReportDraftView} from './pandillasReportDraftContract';
import {parsePandillasReportPlan} from './pandillasReportPlan';
const messages:Record<string,string>={REPORT_DRAFT_UNAUTHENTICATED:'La sesión dejó de ser válida.',REPORT_DRAFT_DENIED:'No tiene acceso a este borrador.',
  REPORT_DRAFT_CONFLICT:'Otra pestaña guardó una versión nueva. Consulte el borrador guardado antes de continuar.',
  REPORT_DRAFT_INVALID:'Revise los campos del borrador.',REPORT_DRAFT_UNAVAILABLE:'El guardado del borrador no está disponible.'};
export async function requestReportDraft(projectId:string,signal:AbortSignal,save?:{expectedVersion:number;plan:unknown;selectedGangIds:readonly string[]}):Promise<ReportDraftView|null> {
  if(!reportContextId(projectId))throw new Error(messages.REPORT_DRAFT_INVALID);
  const response=await fetch(save?'/api/pandillas/report-draft':`/api/pandillas/report-draft?projectId=${encodeURIComponent(projectId)}`,{
    method:save?'PUT':'GET',credentials:'same-origin',cache:'no-store',signal,
    ...(save?{headers:{'Content-Type':'application/json'},body:JSON.stringify({projectId,expectedVersion:save.expectedVersion,
      plan:parsePandillasReportPlan(save.plan,{allowIncomplete:true}),selectedGangIds:parseReportGangIds(save.selectedGangIds)})}:{})});
  let body;try{body=await response.json();}catch{throw new Error(messages.REPORT_DRAFT_UNAVAILABLE);}
  if(!response.ok)throw new Error(messages[body?.error]??messages.REPORT_DRAFT_UNAVAILABLE);
  if(!body||typeof body!=='object'||!Object.hasOwn(body,'draft')||save&&body.draft===null)throw new Error(messages.REPORT_DRAFT_UNAVAILABLE);
  return body.draft===null?null:parseReportDraftView(body.draft,projectId);
}
