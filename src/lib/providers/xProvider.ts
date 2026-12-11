import {IProvider,ProviderResponse,HealthCheckResult} from './baseProvider';
import {GeoDataNormalizerEngine} from './geoNormalizer';
import {acquireXRecent,getXBearer} from '@/lib/xRecentSearch';
import {classifyExternalFailure} from '@/utils/externalProviderError';
export class XProvider implements IProvider {
 getId(){return 'x';}getName(){return 'X / Twitter API';}isEnabled(){return process.env.ENABLE_X!=='false';}
 getCatalogDetails(){return {name:this.getName(),version:'2.2.0',status:this.isEnabled()?'Active':'Disabled',featureFlag:'ENABLE_X',authType:'Server-side X API v2 Bearer Token',geographicCoverage:'Textual search; point only when supplied by X',outputFormat:'JSON with source-linked recent posts and acquisition status'};}
 async fetchData(params:any):Promise<ProviderResponse>{
  const started=Date.now(),base=()=>({provider:'x',timestamp:new Date().toISOString(),latency:Date.now()-started});
  if(!this.isEnabled()||!getXBearer())return {...base(),status:'disabled',confidence:0,payload:null,metadata:{sourceFamily:'X',operationalMode:'NOT_CONFIGURED',acquisitionStatus:this.isEnabled()?'NOT_CONFIGURED':'DISABLED',authoritative:false,recordsCount:0},errors:[this.isEnabled()?'X API Bearer Token no configurado.':'X deshabilitado.']};
  if(typeof params?.query!=='string'||!params.query.trim())return {...base(),status:'error',confidence:0,payload:null,errors:['X_QUERY_REQUIRED']};
  try{
   const data=await acquireXRecent(params.query),normalized=GeoDataNormalizerEngine.normalize('x',params.action||'search',data,params.lat,params.lng);
   const provenance=GeoDataNormalizerEngine.getProvenance('x',params.action||'search',data,normalized);
   return {...base(),status:'ok',confidence:normalized.confidence.score,payload:normalized,metadata:{version:'2.2.0',recordsCount:data.length,acquisitionStatus:data.acquisition.status,acquisition:data.acquisition},...(data.acquisition.status==='PARTIAL'?{errors:['X_PARTIAL_ACQUISITION']}:{}),...provenance};
  }catch(error){const failure=classifyExternalFailure(error).failure;return {...base(),status:'error',confidence:0,payload:null,metadata:{acquisitionStatus:'FAILED',failure},errors:[failure.technicalCode??failure.reason]};}
 }
 async healthCheck():Promise<HealthCheckResult>{
  const started=Date.now(),base=()=>({timestamp:new Date().toISOString(),latencyMs:Date.now()-started});
  if(!this.isEnabled()||!getXBearer())return {...base(),isHealthy:false,authenticationStatus:'unknown',availability:0,recordsCount:0,details:this.isEnabled()?'X_NOT_CONFIGURED':'X_DISABLED'};
  try{const data=await acquireXRecent('Aguascalientes');return {...base(),isHealthy:data.acquisition.status!=='PARTIAL',authenticationStatus:'valid',availability:data.acquisition.status==='PARTIAL'?0:100,recordsCount:data.length,details:`Authenticated recent search: ${data.acquisition.status}; ${data.length} valid posts. No exhaustive coverage claim.`};}
  catch(error){const failure=classifyExternalFailure(error).failure;return {...base(),isHealthy:false,authenticationStatus:failure.reason==='AUTH_FAILED'?'invalid':'unknown',availability:0,recordsCount:0,details:failure.technicalCode??failure.reason};}
 }
}
