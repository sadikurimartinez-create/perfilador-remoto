import 'server-only';
import {authorizeInstitutionalProjectAccess} from './institutionalProjectAccessService';
import {deserializeCanonicalGeographyFromFirestore} from '@/utils/canonicalProjectGeography';
import {AnalysisError,parseAnalysisInput,emptyAnalysisInput} from '@/modules/incidence-analysis/model';
import {distribution} from '@/modules/incidence-analysis/mining';
import {analysisFingerprint} from '@/modules/incidence-analysis/fingerprint';
import {readSharedStatisticalCorpus,type StatisticalSpatialFilter} from './sharedStatisticalCorpusService';
import type {SharedStatisticalContextRequest,SharedStatisticalContextResult} from '@/types/sharedStatisticalContext';
export function parseSharedStatisticalContext(value:unknown):SharedStatisticalContextRequest{
  if(!value||typeof value!=='object'||Array.isArray(value))throw new AnalysisError('STATISTICAL_CONTEXT_INVALID');
  const v=value as SharedStatisticalContextRequest;
  if(Object.keys(v).some(k=>!['consumer','projectId','datasetIds','geographicReference','from','to','radiusMeters','center'].includes(k))
    ||!['PERFILADOR','PANDILLAS','INCIDENCIA','INUNDACIONES','GEOINT_8'].includes(v.consumer)
    ||!Number.isInteger(v.radiusMeters)||v.radiusMeters<1||v.radiusMeters>10000)throw new AnalysisError('STATISTICAL_CONTEXT_INVALID');
  const normalized=parseAnalysisInput({...emptyAnalysisInput(),from:v.from,to:v.to,datasetIds:v.datasetIds,geographicReference:v.geographicReference});
  if(!normalized.from||!normalized.to||!normalized.datasetIds?.length||!normalized.geographicReference)throw new AnalysisError('STATISTICAL_CONTEXT_INVALID');
  if(v.projectId!==undefined&&(typeof v.projectId!=='string'||!v.projectId.trim()||v.projectId.length>1500||/[\/\x00-\x1f]/.test(v.projectId)))throw new AnalysisError('STATISTICAL_CONTEXT_INVALID');
  if(v.consumer==='PERFILADOR'&&!v.projectId)throw new AnalysisError('STATISTICAL_PROJECT_REQUIRED');
  if(v.center!==undefined&&(!v.center||Object.keys(v.center).sort().join()!=='lat,lng'||typeof v.center.lat!=='number'||!Number.isFinite(v.center.lat)||Math.abs(v.center.lat)>80||typeof v.center.lng!=='number'||!Number.isFinite(v.center.lng)||Math.abs(v.center.lng)>180))throw new AnalysisError('STATISTICAL_CONTEXT_INVALID');
  if(v.projectId&&v.center)throw new AnalysisError('STATISTICAL_CANONICAL_GEOGRAPHY_REQUIRED');
  return {...v,datasetIds:normalized.datasetIds,from:normalized.from,to:normalized.to,geographicReference:normalized.geographicReference};
}
export function createSharedStatisticalContextService(overrides:Partial<{authorize:typeof authorizeInstitutionalProjectAccess;read:typeof readSharedStatisticalCorpus}>={}){
  const deps={authorize:authorizeInstitutionalProjectAccess,read:readSharedStatisticalCorpus,...overrides};
  return {async query(sessionToken:unknown,value:unknown):Promise<SharedStatisticalContextResult>{
    const request=parseSharedStatisticalContext(value);let spatial:StatisticalSpatialFilter|undefined,signature:string|undefined;
    const authorize=async()=>{
      const grant=await deps.authorize({sessionToken,projectId:request.projectId!,action:'READ'});
      if(!grant.allowed)throw new AnalysisError('STATISTICAL_CONTEXT_DENIED',403);
      const geo=deserializeCanonicalGeographyFromFirestore(grant.project.canonicalGeography as Parameters<typeof deserializeCanonicalGeographyFromFirestore>[0]);
      if(!geo||geo.validationStatus!=='VALID')throw new AnalysisError('STATISTICAL_CANONICAL_GEOGRAPHY_REQUIRED',409);
      const current=analysisFingerprint({actor:grant.actor,geography:geo});if(signature&&current!==signature)throw new AnalysisError('STATISTICAL_CONTEXT_CHANGED',409);signature=current;
      return geo;
    };
    if(request.projectId)spatial={geometry:(await authorize()).geometry,radiusMeters:request.radiusMeters};
    else if(request.center)spatial={geometry:{type:'Point',coordinates:[request.center.lng,request.center.lat]},radiusMeters:request.radiusMeters};
    const data=await deps.read(request.consumer,{datasetIds:request.datasetIds,from:request.from,to:request.to,geographicReference:request.geographicReference,...(spatial?{spatial}:{})});
    if(request.projectId)await authorize();
    return {schemaVersion:'SHARED_STATISTICAL_CONTEXT_V1',consumer:request.consumer,query:{from:request.from,to:request.to,geographicReference:request.geographicReference,spatialSubset:!!spatial},corpusIdentity:data.corpus,
      sources:data.sources.map(s=>{const all=distribution(s.rows,'offence').sort((a,b)=>b.count-a.count||a.label.localeCompare(b.label));return {id:s.id,name:s.name,version:s.version,records:s.rows.length,byMonth:distribution(s.rows,'month'),byOffence:all.slice(0,20),otherOffenceRecords:all.slice(20).reduce((n,b)=>n+b.count,0),sha256:s.sha256};}),
      reportIncorporationAllowed:false,evidenceAdmissionGranted:false,entityAttribution:'NOT_PERFORMED',floodRiskInference:'NOT_PERFORMED'};
  }};
}
