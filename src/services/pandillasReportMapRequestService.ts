import 'server-only';
import {createHash} from 'crypto';
import {createPandillasReportDraftService} from './pandillasReportDraftService';
import {authorizeInstitutionalProjectAccess} from './institutionalProjectAccessService';
import {getInstitutionalAdminDb} from '@/lib/firebaseAdmin';
import {analyzeReportInput} from '@/lib/reportInputAnalysis';
import {REPORT_MAP_CATALOG,type ReportMapId} from '@/modules/pandillas/pandillasReportPlan';
export const REPORT_MAP_CAPABILITIES:Record<ReportMapId,string[]>={territory:['COLONY_BOUNDARY','REFERENCE_CENTER','COVERAGE_RADIUS','GANG_COLOR','LEGEND'],events:['DOCUMENTED_EVENT_HEATMAP','TIME_FILTER','LEGEND'],incidence:['OFFENCE_FILTER','TIME_FILTER','DOCUMENTED_INCIDENT_POINTS','LEGEND'],graffiti:['GEOLOCATED_GRAFFITI','OBSERVATION_DATE','LEGEND'],osint:['GEOLOCATED_SOURCE_POINTS','SOURCE_REFERENCES','LEGEND'],context:['CENSUS_CONTEXT','BUSINESS_POINTS','REFERENCE_YEAR','LEGEND'],coverage:['OBSERVED_COVERAGE','UNOBSERVED_AREAS','LEGEND'],members:['AUTHORIZED_RECORDED_ADDRESS','RECORDED_ROLE_SYMBOL','GANG_COLOR','RESTRICTED_ANNEX','LEGEND']};
export function createPandillasReportMapRequestService(overrides:Partial<{drafts:Pick<ReturnType<typeof createPandillasReportDraftService>,'read'>;authorize:typeof authorizeInstitutionalProjectAccess;database:typeof getInstitutionalAdminDb;analyze:typeof analyzeReportInput}>={}){
 const d={drafts:createPandillasReportDraftService(),authorize:authorizeInstitutionalProjectAccess,database:getInstitutionalAdminDb,analyze:analyzeReportInput,...overrides};
 return {async validate(token:unknown,projectId:string,version:number,mapId:ReportMapId){
  if(!REPORT_MAP_CATALOG.some(m=>m.id===mapId))throw Error('REPORT_MAP_REQUEST_INVALID');
  const draft=await d.drafts.read(token,projectId),instruction=draft?.plan.mapInstructions?.[mapId];
  if(!draft?.reportIdentity||draft.version!==version||!draft.plan.selectedMaps.includes(mapId)||!instruction||instruction.trim().length<3)throw Error('REPORT_MAP_REQUEST_INVALID');
  const grant=await d.authorize({sessionToken:token,projectId,action:'WRITE'});if(!grant.allowed||grant.projectId!==projectId)throw Error('REPORT_MAP_REQUEST_DENIED');const actor=grant.actor.institutionalUserId;
  const key=createHash('sha256').update(JSON.stringify([actor,draft.reportIdentity.id,mapId,instruction,REPORT_MAP_CAPABILITIES[mapId]])).digest('hex'),ref=d.database().doc(`projects/${projectId}/pandillasReportMapRequests/${key}`);
  const claimed=await d.database().runTransaction(async tx=>{const prior=await tx.get(ref);if(prior.exists){if(prior.data()?.ownerUserId!==actor)throw Error('REPORT_MAP_REQUEST_DENIED');return prior.data();}
   tx.create(ref,{status:'RUNNING',ownerUserId:actor,reportId:draft.reportIdentity!.id,mapId,instruction});return null;});
  if(claimed){if(claimed.status!=='READY')throw Error('REPORT_MAP_REQUEST_PREVIOUS_ATTEMPT_UNCONFIRMED');return claimed.result;}
  const parts=[{text:JSON.stringify({map:mapId,programmedCapabilities:REPORT_MAP_CAPABILITIES[mapId],scope:'Capacidades de diseño. La disponibilidad de datos y materialización se comprueba por separado. No autoriza operaciones nuevas.'})}];
  const result=await d.analyze(parts,'Valida TODA la solicitud contra las capacidades del mapa adjunto. Si TODA encaja, summary debe comenzar WITHIN_SCOPE:. En otro caso debe comenzar OUT_OF_SCOPE: y matches estar vacío. En matches, excerpt debe ser exactamente un código compatible. No inventes capacidades ni apruebes solo una parte de una solicitud incompatible. Solicitud: '+instruction);
  const codes=result.matches.map((m:any)=>m.excerpt),within=result.summary.startsWith('WITHIN_SCOPE:')&&codes.length>0&&codes.every((code:string)=>REPORT_MAP_CAPABILITIES[mapId].includes(code));
  const view={mapId,status:within?'WITHIN_PROGRAMMED_SCOPE':'OUTSIDE_PROGRAMMED_SCOPE',summary:result.summary.replace(/^(WITHIN_SCOPE|OUT_OF_SCOPE):\s*/,''),capabilityCodes:within?[...new Set(codes)]:[],limitations:result.limitations,executionAuthorized:false,rendered:false};
  const fresh=await d.drafts.read(token,projectId),freshGrant=await d.authorize({sessionToken:token,projectId,action:'WRITE'});
  if(fresh?.version!==version||fresh.reportIdentity?.id!==draft.reportIdentity.id||fresh.plan.mapInstructions?.[mapId]!==instruction||!freshGrant.allowed||freshGrant.actor.institutionalUserId!==actor)throw Error('REPORT_MAP_REQUEST_CONFLICT');
  await ref.set({status:'READY',ownerUserId:actor,reportId:draft.reportIdentity.id,mapId,instruction,result:view});return view;
 }};
}
