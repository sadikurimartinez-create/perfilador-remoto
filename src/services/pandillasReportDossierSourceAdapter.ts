import 'server-only';
import {createPandillasReportDossierInventoryService} from './pandillasReportDossierInventoryService';
import type {ReportSourceAdapter} from './pandillasReportTextSourceAdapters';
type Reader=ReturnType<typeof createPandillasReportDossierInventoryService>['inspect'];
/** Session and selection supplied only by the internal coordinator, never by a
 * source request/HTTP body. No name matching, AI extraction or spatial inference. */
export function createReportDossierSourceAdapter(scope:{token:unknown;projectId:string;actorId:string;version:number;gangIds:string[]},read:Reader=createPandillasReportDossierInventoryService().inspect):ReportSourceAdapter{
 const gangIds=[...scope.gangIds],{token,projectId,actorId,version}=scope;
 return async(request,_name,checkpoint,area)=>{
  if(request.source!=='dossier'||request.binding!=='DOSSIER_FIELD_INVENTORY_V1'||request.criteria.periodMeaning!=='UNDATED_LEGACY_FIELDS_NOT_EVENT_FILTER')throw Error('REPORT_SOURCE_BINDING_INVALID');
  const selected=area?.dossierGangIds;
  if(area?.projectId!==projectId||!selected?.length||new Set(selected).size!==selected.length||selected.some(id=>!gangIds.includes(id)))throw Error('REPORT_DOSSIER_SCOPE_INVALID');
  const ids=[...selected];await checkpoint();
  const inventory=structuredClone(await read(token,projectId,version,{actorId,gangIds}));await checkpoint();
  if(!inventory||inventory.projectId!==projectId||inventory.draftVersion!==version||inventory.status!=='INVENTORY_ONLY'||inventory.personalDataIncluded!==false||inventory.sourceTextIncluded!==false||inventory.canIncludeInFinalReport!==false||inventory.gangs.length!==gangIds.length||new Set(inventory.gangs.map(g=>g.gangId)).size!==gangIds.length||inventory.gangs.some(g=>!gangIds.includes(g.gangId)))throw Error('REPORT_DOSSIER_SCOPE_INVALID');
  if(!/^[a-f0-9]{64}$/.test(inventory.snapshotFingerprint)||inventory.gangs.some(g=>![g.masterVersion,g.memberEntries,g.withRecordedAntecedents,g.withRecordedDetentions].every(n=>typeof n==='number'&&Number.isSafeInteger(n)&&n>=0)||g.withRecordedAntecedents>g.memberEntries||g.withRecordedDetentions>g.memberEntries||typeof g.modusOperandiRecorded!=='boolean'))throw Error('REPORT_DOSSIER_SCOPE_INVALID');
  return {status:'PARTIAL',payload:{schemaVersion:inventory.schemaVersion,projectId,draftVersion:version,status:'INVENTORY_ONLY',reviewStatus:'PENDING_REVIEW',
   personalDataIncluded:false,sourceTextIncluded:false,canIncludeInFinalReport:false,snapshotFingerprint:inventory.snapshotFingerprint,
   gangs:inventory.gangs.filter(g=>ids.includes(g.gangId)).map(g=>({gangId:g.gangId,masterVersion:g.masterVersion,...(g.informationReservation?{informationReservation:g.informationReservation,reservationNotice:g.reservationNotice,reservationNotesRequireSeparateReview:true}:{}),memberEntries:g.memberEntries,withRecordedAntecedents:g.withRecordedAntecedents,withRecordedDetentions:g.withRecordedDetentions,modusOperandiRecorded:g.modusOperandiRecorded})),
   limitations:['Inventario de campos registrados sin corroboración documental ni filtro por fecha del hecho.','No equivale a personas únicas, detenciones corroboradas o eventos independientes.'],
   source:'INSTITUTIONAL_DOSSIER',selectionScope:'SELECTED_GANGS_ASSIGNED_TO_TERRITORY_NOT_SPATIAL_PROOF',
   crossTerritoryAggregation:'DO_NOT_SUM_REPEATED_GANG_INVENTORIES',evidenceExtraction:'NOT_PERFORMED',
   relationshipsInferred:false,independentEvents:null}};
 };
}
