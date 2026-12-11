import type {TerritoryReviewItem} from './pandillasReportTerritoryReviewClient';
const normalized=(s:string)=>s.normalize('NFC').trim().replace(/\s+/g,' ').toLocaleLowerCase('es-MX');
/** Name comparison is a review hint only; never selects or approves a territory. */
export function compareTerritoryReference(item:TerritoryReviewItem){
 const stored=item.storedReference;
 if(!stored)return {status:'STORED_REFERENCE_UNAVAILABLE' as const,canConfirm:false as const};
 const nameComparison=stored.snapshotName===null?'NO_SNAPSHOT':!item.value?'CATALOG_UNAVAILABLE':normalized(stored.snapshotName)===normalized(item.value.name)?'MATCH':'DIFFERENT';
 return {status:'COMPARISON_ONLY' as const,stored,nameComparison,
  catalog:item.status==='CANDIDATE_RESOLVED'&&item.value?{name:item.value.name,cvegeo:item.value.cvegeo,municipalityCode:item.value.municipalityCode,datasetVersionId:item.value.datasetVersionId}:null,
  versionBound:stored.datasetVersionId!==null,canConfirm:false as const};
}
