import {parseReportGangIds} from './pandillasReportDraftContract';
import {validateTerritoryReviewGangs,type TerritoryReviewView} from './pandillasReportTerritoryReviewClient';
export interface SelectedBaseMapView{
 schemaVersion:'PANDILLAS_SELECTED_BASE_MAP_V1';gangIds:string[];gangs:TerritoryReviewView['gangs'];
 canExecute:false;associationsApproved:false;radiiApproved:false;
}
export function parseSelectedBaseMap(value:unknown,ids:string[]):SelectedBaseMapView{
 const v=value as SelectedBaseMapView,fail=():never=>{throw Error('BASE_MAP_RESPONSE_INVALID');};
 if(!v||Object.keys(v).sort().join()!=='associationsApproved,canExecute,gangIds,gangs,radiiApproved,schemaVersion'
  ||v.schemaVersion!=='PANDILLAS_SELECTED_BASE_MAP_V1'||v.canExecute!==false||v.associationsApproved!==false||v.radiiApproved!==false
  ||JSON.stringify(parseReportGangIds(v.gangIds))!==JSON.stringify(ids))return fail();
 validateTerritoryReviewGangs(v.gangs);
 if(JSON.stringify(v.gangs.map(g=>g.gangId))!==JSON.stringify(ids)
  ||v.gangs.some(g=>g.items?.some(i=>i.value&&i.value.visualizationEligibility!=='BASE_CARTOGRAPHY_ONLY')))return fail();
 return v;
}
