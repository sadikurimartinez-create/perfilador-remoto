import 'server-only';
import {buildCanonicalProjectGeography} from '@/utils/canonicalProjectGeography';
import {resolveInegiPrivateReportArchive} from './inegiMultiunitResolver';
export async function queryScincePrivateReportCircle(lat:number,lng:number,radiusMeters:number,projectId:string){
 if(!Number.isFinite(lat)||!Number.isFinite(lng)||Math.abs(lat)>80||Math.abs(lng)>180||!Number.isFinite(radiusMeters)||radiusMeters<=0||radiusMeters>100000||!projectId.trim())return {exito:false as const,status:'FAILED' as const};
 const geography=buildCanonicalProjectGeography({projectId,type:'INDIVIDUAL',points:[{lat,lng}],now:1});if(!geography)return {exito:false as const,status:'FAILED' as const};
 const result=await resolveInegiPrivateReportArchive(projectId,geography,undefined,{version:'SCINCE_RADIUS_CONFIG_V1',governanceReference:'EXPLICIT_COLONY_COVERAGE_V1',individualBaseRadiusMeters:radiusMeters,lineContextExpansionMeters:0,polygonContextExpansionMeters:0});
 if(!result.success)return {exito:false as const,status:'FAILED' as const,error:result.code};
 return {exito:true as const,status:'OBSERVED' as const,circle:result.archive.review,officialSnapshotArchive:result.archive,epistemicIntegrity:{isSimulated:false,source:'INEGI_CPV2020_LOCAL_POSTGIS',dataReferenceYear:2020}};
}
