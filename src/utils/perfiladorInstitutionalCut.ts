import type {FeedbackEvaluation,DeliveryControl} from '@/types/perfiladorIntelligenceCycle';
import {feedbackIndicators} from './perfiladorCycleControls';
export const CUT_ZONE='America/Mexico_City';
export class InstitutionalCutError extends Error{constructor(readonly field:string,message:string,readonly status=400){super(message);}}
const isoDay=(v:string)=>/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v+'T12:00:00Z').toISOString().slice(0,10)===v;
const dayAfter=(s:string)=>new Date(Date.parse(s+'T12:00:00Z')+86400000).toISOString().slice(0,10);
function midnight(day:string){
 const target=Date.parse(day+'T00:00:00Z');let value=target;
 const fmt=new Intl.DateTimeFormat('en-CA',{timeZone:CUT_ZONE,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'});
 for(let i=0;i<3;i++){const p=Object.fromEntries(fmt.formatToParts(new Date(value)).map(p=>[p.type,p.value]));const local=Date.UTC(+p.year,+p.month-1,+p.day,+p.hour,+p.minute,+p.second);value+=target-local;}
 return new Date(value).toISOString();
}
export function calendarCut(period:'MONTH'|'QUARTER',year:number,index:number){
 if(!Number.isInteger(year)||year<2000||year>2100||!Number.isInteger(index)||index<1||index>(period==='MONTH'?12:4))throw new InstitutionalCutError('period','Selecciona un año y periodo válidos.');
 const month=period==='MONTH'?index-1:(index-1)*3;
 return {from:new Date(Date.UTC(year,month,1)).toISOString().slice(0,10),to:new Date(Date.UTC(year,month+(period==='MONTH'?1:3),0)).toISOString().slice(0,10)};
}
export function institutionalCut(from:string,to:string,at=new Date().toISOString()){
 if(!isoDay(from))throw new InstitutionalCutError('from','Indica una fecha inicial válida (AAAA-MM-DD).');
 if(!isoDay(to)||to<from)throw new InstitutionalCutError('to','La fecha final debe ser válida y posterior o igual a la inicial.');
 if(Date.parse(to)-Date.parse(from)>366*86400000)throw new InstitutionalCutError('to','El corte admite hasta un año; consulta periodos mensuales o trimestrales.');
 const start=midnight(from),end=midnight(dayAfter(to));if(start>at)throw new InstitutionalCutError('from','El periodo seleccionado todavía no inicia.');
 return {from,to,timeZone:CUT_ZONE,fromInclusive:start,toExclusive:end,asOf:at,until:at<end?at:end,openPeriod:at<end};
}
export type InstitutionalCut=ReturnType<typeof institutionalCut>;
export interface CycleRelease{id?:string;schema:string;deliveryId:string;cycleId:string;packageId:string;mode:string;at:string;artifactHash:string}
export interface CutProject{projectId:string;folio:string;feedback:FeedbackEvaluation[];deliveries:DeliveryControl[];downloads:CycleRelease[]}
const instant=(v:any)=>typeof v==='string'&&/^\d{4}-\d\d-\d\dT/.test(v)&&Number.isFinite(Date.parse(v));
const inCut=(at:string,c:InstitutionalCut)=>Date.parse(at)>=Date.parse(c.fromInclusive)&&Date.parse(at)<Date.parse(c.toExclusive)&&Date.parse(at)<=Date.parse(c.asOf);
const key=(projectId:string,cycleId:string)=>JSON.stringify([projectId,cycleId]);
function latest(rows:FeedbackEvaluation[]){return [...new Map([...rows].sort((a,b)=>a.at.localeCompare(b.at)||a.id.localeCompare(b.id)).map(r=>[r.cycleId,r])).values()];}
export function verifiedCycleRelease(d:DeliveryControl,r:CycleRelease,asOf:string){
 return d.schema==='DISSEMINATION_CONTROL_V1'&&r.schema==='DISSEMINATION_DOWNLOAD_V1'&&r.deliveryId===d.id&&r.cycleId===d.cycleId&&r.packageId===d.packageId&&r.mode===d.mode&&instant(r.at)&&instant(d.authorizedAt)&&instant(d.expiresAt)&&/^sha256:[a-f0-9]{64}$/.test(r.artifactHash)&&Date.parse(r.at)>=Date.parse(d.authorizedAt)&&Date.parse(r.at)<Date.parse(d.expiresAt)&&Date.parse(r.at)<=Date.parse(asOf);
}
/** Read-only projection. A release is an audited link issuance, never proof of
 * receipt or reading by a recipient. Unknown evaluations remain unknown. */
export function buildInstitutionalCut(projects:CutProject[],cut:InstitutionalCut){
 const rows=projects.map(p=>{
  const deliveries=new Map(p.deliveries.filter(d=>d.schema==='DISSEMINATION_CONTROL_V1'&&d.projectId===p.projectId&&instant(d.authorizedAt)).map(d=>[d.id,d]));
  const releases=p.downloads.filter(r=>{const d=deliveries.get(r.deliveryId);return !!d&&verifiedCycleRelease(d,r,cut.asOf)&&r.at<cut.toExclusive;});
  const releaseBefore=(f:FeedbackEvaluation)=>releases.some(r=>r.deliveryId===f.deliveryId&&r.cycleId===f.cycleId&&Date.parse(r.at)<=Date.parse(f.at)&&(!f.releaseBasis||(f.releaseBasis.downloadId===r.id&&f.releaseBasis.at===r.at&&f.releaseBasis.artifactHash===r.artifactHash)));
  let unverifiedFeedback=0;
  const valid=p.feedback.filter(f=>{
   if(!instant(f.at)||f.at>cut.asOf||f.at>=cut.toExclusive)return false;
   const d=deliveries.get(f.deliveryId);
   const ok=f.schema==='FEEDBACK_EVALUATION_V1'&&f.projectId===p.projectId&&d?.cycleId===f.cycleId&&['YES','PARTIAL','NO'].includes(f.answersObjective)&&['ON_TIME','LATE'].includes(f.timeliness)&&[1,2,3,4,5].includes(f.clarity)&&Array.isArray(f.actions)&&f.actions.every(a=>['EXECUTED','IN_PROGRESS','MODIFIED','NOT_ADOPTED'].includes(a.status))&&Array.isArray(f.gaps)&&f.gaps.every(g=>['CONFIRMED','REFUTED','OPEN'].includes(g.result))&&releaseBefore(f);
   if(!ok&&inCut(f.at,cut))unverifiedFeedback++;return ok;
  });
  const periodFeedback=valid.filter(f=>inCut(f.at,cut)),selected=latest(periodFeedback),releasedCycles=new Set(releases.filter(r=>inCut(r.at,cut)).map(r=>r.cycleId));
  const pending=[...releasedCycles].filter(id=>!valid.some(f=>f.cycleId===id));
  const lessons=selected.filter(f=>deliveries.get(f.deliveryId)!.handlingCode!==5).map(f=>({projectId:p.projectId,folio:p.folio,cycleId:f.cycleId,feedbackId:f.id,at:f.at,text:f.lessons}));
  return {projectId:p.projectId,folio:p.folio,...feedbackIndicators(periodFeedback),feedbackRecords:periodFeedback.length,
   authorizedDeliveries:p.deliveries.filter(d=>instant(d.authorizedAt)&&inCut(d.authorizedAt,cut)).length,
   releases:releases.filter(r=>inCut(r.at,cut)).length,releasedCycles:releasedCycles.size,pendingFeedbackCycles:pending.length,
   unverifiedFeedback,restrictedLessons:selected.length-lessons.length,lessons,selected,
   impactCuts:periodFeedback.filter(f=>f.impactResult?.comparable&&f.impact).map(f=>JSON.stringify([p.projectId,f.cycleId,f.impact!.days])),
  };
 });
 const selected=rows.flatMap(p=>p.selected.map(f=>({...f,cycleId:key(p.projectId,f.cycleId)})));
 const indicators=feedbackIndicators(selected),sum=(field:'authorizedDeliveries'|'releases'|'releasedCycles'|'pendingFeedbackCycles'|'unverifiedFeedback'|'restrictedLessons')=>rows.reduce((n,r)=>n+r[field],0);
 const actions=selected.flatMap(f=>f.actions),gaps=selected.flatMap(f=>f.gaps),actionable=selected.filter(f=>f.actions.some(a=>a.status!=='NOT_ADOPTED')).length,closed=gaps.filter(g=>g.result!=='OPEN').length;
 const comparableCuts=new Set(rows.flatMap(r=>r.impactCuts));
 return {schema:'PERFILADOR_INSTITUTIONAL_CUT_V1',scope:'AUTHORIZED_PROJECTS_ONLY',...cut,partial:false,causalEffectEstablished:false,
  basis:'LATEST_VERIFIED_FEEDBACK_PER_PROJECT_AND_CYCLE_RECORDED_IN_PERIOD',
  totals:{...indicators,evaluations:rows.reduce((n,r)=>n+r.feedbackRecords,0),comparableImpactCuts:comparableCuts.size,
   authorizedProjects:projects.length,projectsWithActivity:rows.filter(r=>r.feedbackRecords||r.releases||r.authorizedDeliveries||r.unverifiedFeedback).length,
   authorizedDeliveries:sum('authorizedDeliveries'),releases:sum('releases'),releasedCycles:sum('releasedCycles'),pendingFeedbackCycles:sum('pendingFeedbackCycles'),unverifiedFeedback:sum('unverifiedFeedback'),restrictedLessons:sum('restrictedLessons'),
   actionabilityBasis:{numerator:actionable,denominator:selected.length},gapClosureBasis:{numerator:closed,denominator:gaps.length},
   clarityBasis:{sum:selected.reduce((n,f)=>n+f.clarity,0),count:selected.length},
   objectiveAnswers:{yes:selected.filter(f=>f.answersObjective==='YES').length,partial:selected.filter(f=>f.answersObjective==='PARTIAL').length,no:selected.filter(f=>f.answersObjective==='NO').length},
   actions:{executed:actions.filter(a=>a.status==='EXECUTED').length,inProgress:actions.filter(a=>a.status==='IN_PROGRESS').length,modified:actions.filter(a=>a.status==='MODIFIED').length,notAdopted:actions.filter(a=>a.status==='NOT_ADOPTED').length},
  },rows:rows.filter(r=>r.feedbackRecords||r.releases||r.authorizedDeliveries||r.unverifiedFeedback).map(({selected,impactCuts,...r})=>r),
  lessons:rows.flatMap(r=>r.lessons).sort((a,b)=>b.at.localeCompare(a.at)||a.projectId.localeCompare(b.projectId)),
  notes:['La autorización y la liberación de un enlace son actos distintos; ninguna acredita recepción o lectura del destinatario.','Las tasas usan productos evaluados, no expedientes sin respuesta. Se muestra por separado la retroalimentación pendiente de los ciclos liberados en el periodo.','Las fichas sin liberación comprobable se conservan y se excluyen de los indicadores verificados.','Las lecciones de manejo condicionado se consultan en su expediente; este corte no difunde su texto.','Las comparaciones declaradas no acreditan causalidad ni eficacia de una intervención.'],
 };
}
