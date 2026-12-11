import 'server-only';
import {getDenueData} from '@/lib/osintActions';
import {perfiladorAnalysisArea} from '@/utils/perfiladorAnalysisArea';
import {planPerfiladorSweepCoverage} from '@/utils/perfiladorSweepCoverage';
import {scopeDenueCirclePois,DENUE_POINT_COVERAGE_NOTE} from '@/utils/denueCircleScope';
type SuccessfulDenue=Extract<Awaited<ReturnType<typeof getDenueData>>,{pois:unknown[]}>;
export type DenueQueryBudget={sectorCount:number;maximumRequests:number;requestsUsed:number;retryPolicy:'ONE_RETRY_PER_FAILED_SECTOR'};
export type PerfiladorDenueCircleResult=Awaited<ReturnType<typeof getDenueData>>&{queryBudget:DenueQueryBudget};
/** DENUE limits each native request to 5 km; large rector circles are queried in full sectors. */
export async function queryPerfiladorDenueCircle(area:NonNullable<ReturnType<typeof perfiladorAnalysisArea>>,query= getDenueData):Promise<PerfiladorDenueCircleResult> {
 const sectors=area.radiusMeters<=5000?[{center:area.center,radiusMeters:area.radiusMeters}]:planPerfiladorSweepCoverage(area.geography),results:Awaited<ReturnType<typeof getDenueData>>[]=[];let requestsUsed=0;
 const budget=()=>({sectorCount:sectors.length,maximumRequests:sectors.length*2,requestsUsed,retryPolicy:'ONE_RETRY_PER_FAILED_SECTOR' as const});
 for(let start=0;start<sectors.length;start+=6){
  const batch=await Promise.all(sectors.slice(start,start+6).map(async sector=>{
   requestsUsed++;let result=await query(sector.center.lat,sector.center.lng,sector.radiusMeters);
   if(!result.exito&&['PROVIDER_ERROR','INVALID_RESPONSE'].includes(result.denueStatus)){requestsUsed++;result=await query(sector.center.lat,sector.center.lng,sector.radiusMeters);}
   return result;
  }));
  // No silently incomplete inventory is admitted as a complete acquisition.
  const failure=batch.find(row=>!row.exito);if(failure)return {...failure,queryBudget:budget()};
  results.push(...batch);
 }
 const base=results.find((row):row is SuccessfulDenue=>row.exito&&Array.isArray(row.pois));
 if(!base)throw Error('DENUE_CONTEXT_INVALID_RESPONSE');
 const scoped=scopeDenueCirclePois(results.flatMap(row=>row.pois??[]),area),pois=scoped.pois;
 return {...base,exito:true,denueStatus:pois.length?'SUCCESS':'EMPTY',total:pois.length,pois,
 queryArea:{lat:area.center.lat,lng:area.center.lng,radiusMeters:area.radiusMeters,condition:'todos'},
 resumen:pois.length?`${pois.length} establecimientos observados dentro del círculo rector. ${DENUE_POINT_COVERAGE_NOTE}`:`Sin establecimientos devueltos dentro del círculo rector. ${DENUE_POINT_COVERAGE_NOTE}`,
 epistemicIntegrity:{...base.epistemicIntegrity,query:`${area.center.lat},${area.center.lng},${area.radiusMeters}`,resultCount:pois.length,acquisitionStatus:pois.length?'ACQUIRED':'NO_DATA'},
 queryBudget:budget(),coverage:results.reduce((a,row)=>({received:a.received+(row.coverage?.received??0),invalid:a.invalid+(row.coverage?.invalid??0),outsideRadius:a.outsideRadius+(row.coverage?.outsideRadius??0),duplicates:a.duplicates+(row.coverage?.duplicates??0)}),{received:0,invalid:scoped.invalid,outsideRadius:scoped.outsideRadius,duplicates:scoped.duplicates})} as SuccessfulDenue&{queryBudget:DenueQueryBudget};
}
