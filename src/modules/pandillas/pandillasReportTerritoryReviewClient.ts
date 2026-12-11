import {reportContextId} from './pandillasReportDraftContract';
import {calculateTerritorySweepEnvelope,type ReportTerritoryGeometry,type TerritorySweepEnvelope} from './pandillasTerritoryGeometry';
export interface TerritoryReviewStoredReference{cvegeo:string;municipalityCode:string;snapshotName:string|null;datasetVersionId:string|null;categoryCode:string;reviewStatus:'PENDING'|'VALIDATED'}
export interface TerritoryReviewItem{referenceId:string;kind:string;status:string;storedReference?:TerritoryReviewStoredReference;storedDatasetVersionBound?:boolean;proposedDatasetVersionId?:string;value?:{
 cvegeo:string;municipalityCode:string;datasetVersionId:string;name:string;geometry:ReportTerritoryGeometry;envelope:TerritorySweepEnvelope;
 productionEligible:false;visualizationEligibility:'BLOCKED'|'BASE_CARTOGRAPHY_ONLY';analysisEligibility:'BLOCKED';officialSourceCorrespondence:'MATCHED';institutionalReviewStatus:'PENDING';
 baseCartographyAuthorization?:{decisionReference:string;scope:'BASE_CARTOGRAPHY_ONLY'};
 gangAssociationsAuthorized?:false;sweepRadiiAuthorized?:false;finalReportIncorporationAuthorized?:false;
}}
export interface TerritoryReviewView{schemaVersion:'PANDILLAS_TERRITORY_REVIEW_V1';projectId:string;draftVersion:number;status:'TECHNICAL_REVIEW_ONLY';
 productionEligible:false;canExecute:false;masterWrites:0;gangs:Array<{gangId:string;gangName:string;status:'REVIEW_PROPOSALS_ONLY'|'INVALID_MASTER_REFERENCES';items?:TerritoryReviewItem[]}>}
const invalid=():never=>{throw Error('No fue posible verificar la revisión territorial.');};
export function parseTerritoryReview(value:unknown,projectId:string,version:number):TerritoryReviewView{
 const v=value as TerritoryReviewView;
 if(!v||v.schemaVersion!=='PANDILLAS_TERRITORY_REVIEW_V1'||v.projectId!==projectId||v.draftVersion!==version||v.status!=='TECHNICAL_REVIEW_ONLY'
  ||v.productionEligible!==false||v.canExecute!==false||v.masterWrites!==0||!Array.isArray(v.gangs)||v.gangs.length>100
  ||new Set(v.gangs.map(g=>g.gangId)).size!==v.gangs.length)return invalid();
 validateTerritoryReviewGangs(v.gangs);return v;
}
export function validateTerritoryReviewGangs(gangs:unknown):TerritoryReviewView['gangs']{
 const v={gangs:gangs as TerritoryReviewView['gangs']};
 if(!Array.isArray(v.gangs)||v.gangs.length>100||new Set(v.gangs.map(g=>g?.gangId)).size!==v.gangs.length)return invalid();
 let items=0;
 for(const gang of v.gangs){
  if(!reportContextId(gang.gangId)||typeof gang.gangName!=='string'||gang.gangName.length>160||!['REVIEW_PROPOSALS_ONLY','INVALID_MASTER_REFERENCES'].includes(gang.status))return invalid();
  if(gang.status==='INVALID_MASTER_REFERENCES'){if(gang.items!==undefined)return invalid();continue;}
  if(!Array.isArray(gang.items))return invalid();items+=gang.items.length;if(items>20)return invalid();
  for(const item of gang.items){
   if(typeof item.referenceId!=='string'||item.referenceId.length>300||!['NOMINAL_MIGRATION_PROPOSAL','DOCUMENTED_REFERENCE_REVIEW','BASE_MAP_CONFIRMED_REFERENCE'].includes(item.kind)
    ||!['CANDIDATE_RESOLVED','INVALID_REFERENCE','VERSION_CONFLICT','GEOMETRY_QUARANTINED','READ_CAPABILITY_REQUIRED','NOT_FOUND','AMBIGUOUS','INTEGRITY_FAILURE','TECHNICAL_FAILURE','BASE_CARTOGRAPHY_NOT_AUTHORIZED'].includes(item.status))return invalid();
   if(item.storedDatasetVersionBound!==undefined&&typeof item.storedDatasetVersionBound!=='boolean')return invalid();
   if(item.proposedDatasetVersionId!==undefined&&(item.storedDatasetVersionBound!==false||item.proposedDatasetVersionId!=='dcah-2025-01-f97573fe50a0-eb0a67b6ece0'))return invalid();
   if(item.storedDatasetVersionBound===true&&item.proposedDatasetVersionId!==undefined)return invalid();
   const s=item.storedReference;
   if(s!==undefined){
    if(!s||typeof s!=='object'||Object.keys(s).length!==6||!['cvegeo','municipalityCode','snapshotName','datasetVersionId','categoryCode','reviewStatus'].every(k=>Object.hasOwn(s,k))
     ||!/^01[0-9]{11}$/.test(s.cvegeo)||s.cvegeo.slice(2,5)!==s.municipalityCode
     ||s.snapshotName!==null&&(typeof s.snapshotName!=='string'||!s.snapshotName.trim()||s.snapshotName.length>1000)
     ||s.datasetVersionId!==null&&(typeof s.datasetVersionId!=='string'||!s.datasetVersionId.trim()||s.datasetVersionId.length>300)
     ||!['ORIGEN','RINA_CONFLICTO_DOCUMENTADO','DIVERSION_CONVIVENCIA','REUNION','OTRA_APROBADA'].includes(s.categoryCode)
     ||!['PENDING','VALIDATED'].includes(s.reviewStatus)||item.storedDatasetVersionBound!==(s.datasetVersionId!==null))return invalid();
   }
   if(item.status!=='CANDIDATE_RESOLVED'){if(item.value!==undefined)return invalid();continue;}
   const t=item.value;if(!t||!/^01[0-9]{11}$/.test(t.cvegeo)||t.cvegeo.slice(2,5)!==t.municipalityCode||t.datasetVersionId!=='dcah-2025-01-f97573fe50a0-eb0a67b6ece0'
    ||typeof t.name!=='string'||t.name.length>300||t.productionEligible!==false||!['BLOCKED','BASE_CARTOGRAPHY_ONLY'].includes(t.visualizationEligibility)||t.analysisEligibility!=='BLOCKED'
    ||t.officialSourceCorrespondence!=='MATCHED'||t.institutionalReviewStatus!=='PENDING')return invalid();
   if(t.visualizationEligibility==='BASE_CARTOGRAPHY_ONLY'){
    const a=t.baseCartographyAuthorization;
    if(!a||Object.keys(a).sort().join()!=='decisionReference,scope'||a.decisionReference!=='dcah-base-cartography-20261018-01'||a.scope!=='BASE_CARTOGRAPHY_ONLY'
     ||t.gangAssociationsAuthorized!==false||t.sweepRadiiAuthorized!==false||t.finalReportIncorporationAuthorized!==false)return invalid();
   }else if(t.baseCartographyAuthorization!==undefined)return invalid();
   if([t.gangAssociationsAuthorized,t.sweepRadiiAuthorized,t.finalReportIncorporationAuthorized].some(v=>v!==undefined&&v!==false))return invalid();
   if(s&&(s.cvegeo!==t.cvegeo||s.municipalityCode!==t.municipalityCode||s.datasetVersionId!==null&&s.datasetVersionId!==t.datasetVersionId))return invalid();
   const e=calculateTerritorySweepEnvelope(t.geometry,{interiorReference:t.envelope?.center});
   if(e.radiusMeters!==t.envelope.radiusMeters||e.center.lat!==t.envelope.center.lat||e.center.lng!==t.envelope.center.lng
    ||e.holeCount!==t.envelope.holeCount||e.partCount!==t.envelope.partCount
    ||e.centroid.lat!==t.envelope.centroid?.lat||e.centroid.lng!==t.envelope.centroid?.lng
    ||e.centerMethod!==t.envelope.centerMethod||e.centroidMethod!==t.envelope.centroidMethod
    ||e.radiusMethod!==t.envelope.radiusMethod||e.distanceModel!==t.envelope.distanceModel
    ||(['south','north','west','east'] as const).some(k=>e.bounds[k]!==t.envelope.bounds?.[k])
    ||JSON.stringify(e.limitations)!==JSON.stringify(t.envelope.limitations))return invalid();
  }
 }
 return v.gangs;
}
export async function requestTerritoryReview(projectId:string,version:number,signal:AbortSignal){
 if(!reportContextId(projectId)||!Number.isSafeInteger(version)||version<1)return invalid();
 const response=await fetch('/api/pandillas/report-territory-review',{method:'POST',credentials:'same-origin',cache:'no-store',signal,
  headers:{'Content-Type':'application/json'},body:JSON.stringify({projectId,expectedVersion:version})});
 const body=await response.json();if(!response.ok)throw Error(body?.error==='REPORT_TERRITORY_DENIED'?'Se requiere escritura del proyecto y lectura de todas las custodias.':body?.error==='REPORT_TERRITORY_CONFLICT'?'Cambió el borrador o la selección. Actualice antes de revisar.':'No fue posible consultar la revisión territorial.');
 if(!body||Object.keys(body).length!==1)return invalid();return parseTerritoryReview(body.review,projectId,version);
}
