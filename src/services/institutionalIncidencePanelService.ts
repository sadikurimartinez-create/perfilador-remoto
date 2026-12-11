import 'server-only';
import {authorizeInstitutionalProjectAccess} from './institutionalProjectAccessService';
import {createReportIncidenceAdapter} from './pandillasReportIncidenceSourceAdapter';
import {buildReportSourceRequests} from '@/modules/pandillas/pandillasReportSourceRequests';
import {emptyPandillasReportPlan,parseReportIncidenceOffences} from '@/modules/pandillas/pandillasReportPlan';
import {reportContextId} from '@/modules/pandillas/pandillasReportDraftContract';
const day=(s:unknown):s is string=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s+'T00:00:00Z'))&&new Date(s+'T00:00:00Z').toISOString().slice(0,10)===s;
/** Independent, bounded aggregate query. Does not admit Pandillas territory,
 * persist results, or supply an institutional report input. */
export function createInstitutionalIncidencePanelService(overrides:Partial<{
 authorize:typeof authorizeInstitutionalProjectAccess;adapter:ReturnType<typeof createReportIncidenceAdapter>;
}>={}){
 const deps={authorize:authorizeInstitutionalProjectAccess,adapter:createReportIncidenceAdapter(),...overrides};
 return {async query(token:unknown,input:any,signal?:AbortSignal){
  if(!input||Object.keys(input).sort().join()!=='from,lat,lng,offences,projectId,radiusMeters,to'||!reportContextId(input.projectId)||typeof input.lat!=='number'||!Number.isFinite(input.lat)||Math.abs(input.lat)>80||typeof input.lng!=='number'||!Number.isFinite(input.lng)||Math.abs(input.lng)>180||!Number.isSafeInteger(input.radiusMeters)||input.radiusMeters<1||input.radiusMeters>10000||!day(input.from)||!day(input.to)||input.from>input.to||Date.parse(input.to)-Date.parse(input.from)>366*86400000||typeof input.offences!=='string')throw Error('INCIDENCE_PANEL_INVALID');
  let offences:string[];try{offences=parseReportIncidenceOffences(input.offences);}catch{throw Error('INCIDENCE_PANEL_INVALID');}
  let actor:string|undefined;
  const check=async()=>{if(signal?.aborted)throw Error('INCIDENCE_PANEL_CANCELLED');const grant=await deps.authorize({sessionToken:token,projectId:input.projectId,action:'READ'});if(!grant.allowed||grant.projectId!==input.projectId||!grant.actor.institutionalUserId||actor!==undefined&&actor!==grant.actor.institutionalUserId)throw Error('INCIDENCE_PANEL_DENIED');actor=grant.actor.institutionalUserId;};
  await check();
  const request=buildReportSourceRequests({...emptyPandillasReportPlan(),objective:'Consulta descriptiva independiente de incidencia.',initialHypothesis:'Contrastar los registros de la fuente, sin atribución de hechos.',startDate:input.from,endDate:input.to,selectedSources:['incidence'],incidenceOffences:offences.join(';')})[0];
  const result=await deps.adapter(request,'',check,{projectId:input.projectId,coverage:{center:{lat:input.lat,lng:input.lng},radiusMeters:input.radiusMeters}});
  await check();
  return {schemaVersion:'INSTITUTIONAL_INCIDENCE_PANEL_V1' as const,projectId:input.projectId,status:result.status,summary:result.payload,query:{from:input.from,to:input.to,radiusMeters:input.radiusMeters,offences},reportIncorporationAllowed:false as const,pandillasTerritoryAdmissionGranted:false as const};
 }};
}
