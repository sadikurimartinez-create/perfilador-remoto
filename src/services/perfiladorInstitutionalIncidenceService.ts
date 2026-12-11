import {perfiladorAnalysisArea} from '@/utils/perfiladorAnalysisArea';
import {validSelectedIncidenceTemporal} from '@/utils/selectedIncidenceTemporal';
import {queryPerfiladorAllTimeCrimes} from './perfiladorAllTimeIncidenceRepository';
import {validPerfiladorCrimeSelection,PERFILADOR_ALL_TIME_CRIMES_POLICY,type PerfiladorCrimeCategory} from '@/utils/perfiladorCrimeSelection';
import 'server-only';
import {createHash} from 'node:crypto';
import {authorizeInstitutionalProjectAccess} from './institutionalProjectAccessService';
import {queryInstitutionalIncidenceCross} from './institutionalIncidenceRepository';
import {deserializeCanonicalGeographyFromFirestore} from '@/utils/canonicalProjectGeography';
import type {IncidenceCrossRequest,IncidenceCrossTarget} from '@/modules/pandillas/incidenceCross';
import {INSTITUTIONAL_INCIDENCE_CHANNELS,type InstitutionalIncidenceSummary,type PerfiladorInstitutionalIncidenceResult} from '@/types/perfiladorInstitutionalIncidence';
const canonical=(v:any):string=>Array.isArray(v)?'['+v.map(canonical).join(',')+']':v&&typeof v==='object'?'{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+canonical(v[k])).join(',')+'}':JSON.stringify(v);
const hash=(v:unknown)=>createHash('sha256').update(canonical(v)).digest('hex');
const day=(v:unknown):v is string=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v+'T00:00:00Z'))&&new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v;
export function parsePerfiladorIncidenceInput(input:unknown){
  const all=input as {projectId:string;radiusMeters:number;categories:PerfiladorCrimeCategory[];temporalScope:'ALL_AVAILABLE'};
  if(all&&typeof all==='object'&&!Array.isArray(all)&&Object.keys(all).sort().join()==='categories,projectId,radiusMeters,temporalScope'){
    if(all.temporalScope!=='ALL_AVAILABLE'||!validPerfiladorCrimeSelection(all.categories)||typeof all.projectId!=='string'||!all.projectId.trim()||all.projectId.length>1500||/[\/\x00-\x1f]/.test(all.projectId)||!Number.isInteger(all.radiusMeters)||all.radiusMeters<1||all.radiusMeters>100000)throw Error('SHARED_INCIDENCE_INVALID');
    return {...all,projectId:all.projectId.trim(),categories:[...all.categories].sort()};
  }
  const v=input as {projectId:string;from:string;to:string;radiusMeters:number};
  if(!v||typeof v!=='object'||Array.isArray(v)||Object.keys(v).sort().join()!=='from,projectId,radiusMeters,to'
    ||typeof v.projectId!=='string'||!v.projectId.trim()||v.projectId.length>1500||/[\/\x00-\x1f]/.test(v.projectId)
    ||!day(v.from)||!day(v.to)||v.from>v.to||!Number.isInteger(v.radiusMeters)||v.radiusMeters<1||v.radiusMeters>100000)throw Error('SHARED_INCIDENCE_INVALID');
  return {...v,projectId:v.projectId.trim()};
}
export function createPerfiladorInstitutionalIncidenceService(overrides:Partial<{
  authorize:typeof authorizeInstitutionalProjectAccess;query:typeof queryInstitutionalIncidenceCross;queryAllTime:typeof queryPerfiladorAllTimeCrimes;now:()=>Date;
}>={}){
  const d={authorize:authorizeInstitutionalProjectAccess,query:queryInstitutionalIncidenceCross,queryAllTime:queryPerfiladorAllTimeCrimes,now:()=>new Date(),...overrides};
  return {async query(token:unknown,input:unknown):Promise<PerfiladorInstitutionalIncidenceResult>{
    const request=parsePerfiladorIncidenceInput(input);
    const access=await d.authorize({sessionToken:token,projectId:request.projectId,action:'READ'});
    if(!access.allowed)throw Error('SHARED_INCIDENCE_DENIED');
    const g=deserializeCanonicalGeographyFromFirestore(access.project.canonicalGeography as Parameters<typeof deserializeCanonicalGeographyFromFirestore>[0]);
    if(!g||g.validationStatus!=='VALID')throw Error('SHARED_INCIDENCE_GEOGRAPHY_REQUIRED');
    const area=perfiladorAnalysisArea({canonicalGeography:g});if(!area)throw Error('SHARED_INCIDENCE_GEOGRAPHY_REQUIRED');
    if(request.radiusMeters!==area.radiusMeters)throw Error('SHARED_INCIDENCE_AREA_CHANGED');
    const analysisArea={policy:area.policy,center:area.center,radiusMeters:area.radiusMeters,sourceGeographyId:g.geographyId,sourceGeographyType:g.type};
    const target:IncidenceCrossTarget={key:'project:'+request.projectId,gangId:'',gangName:'',label:'Círculo de análisis del expediente',kind:'DECLARED_ZONE',mode:'RADIUS',geometry:{type:'Point',coordinates:[area.center.lng,area.center.lat]},radiusMeters:area.radiusMeters,precision:'DECLARED_GEOMETRY'};
    const allTime='temporalScope' in request;
    const queriedAt=d.now(),cutoffDate=queriedAt.toLocaleDateString('en-CA',{timeZone:'America/Mexico_City'});
    const query:IncidenceCrossRequest={gangIds:[],from:'from' in request?request.from:'0001-01-01',to:'to' in request?request.to:'9999-12-31',offences:[],memberRadiusMeters:area.radiusMeters};
    const channels:InstitutionalIncidenceSummary[]=[];
    let from=query.from,to=query.to;
    for(const channel of allTime?['INCIDENCE'] as const:INSTITUTIONAL_INCIDENCE_CHANNELS){
      try{
        const result=allTime?await d.queryAllTime(request.categories,[target],undefined,cutoffDate):await d.query(query,[target],undefined,channel==='INCIDENCE'?'INCIDENCE':'EMERGENCY_CONTEXT',channel==='INCIDENCE'?'ALL':channel);
        if(!Number.isSafeInteger(result.total)||result.total<0||!result.datasets?.length)throw Error('INVALID');
        const datasets=result.datasets.map(({id,name,version,start,end,coverageStatus,sourceOrganization})=>({id,name,version,start,end,sourceOrganization:sourceOrganization??null,...(coverageStatus?{coverageStatus}:{})}));
        if(allTime){if(datasets.some(r=>!day(r.start)||!day(r.end)||r.start>r.end))throw Error('INVALID');from=datasets.map(r=>r.start).sort()[0];to=datasets.map(r=>r.end).sort().at(-1)!;}
        if(result.selectedTemporal){if(!allTime||!validSelectedIncidenceTemporal(result.selectedTemporal,result.total)||result.selectedTemporal.cutoffDate!==cutoffDate)throw Error('INVALID');if(result.selectedTemporal.validDates){from=result.selectedTemporal.selectedRange.start!;to=result.selectedTemporal.selectedRange.end!;}}
        channels.push({channel,status:result.total?'SUCCESS':'EMPTY',total:result.total,byOffence:result.byOffence,byDate:result.byDate,datasets,sourceRevision:hash(datasets),...(result.selectedTemporal?{selectedTemporal:result.selectedTemporal}:{})});
      }catch{channels.push({channel,status:'UNAVAILABLE',total:null,byOffence:[],byDate:[],datasets:[],sourceRevision:null});}
    }
    const fresh=await d.authorize({sessionToken:token,projectId:request.projectId,action:'READ'});
    if(!fresh.allowed||fresh.actor.institutionalUserId!==access.actor.institutionalUserId||fresh.actor.role!==access.actor.role||fresh.actor.username!==access.actor.username
      ||hash(fresh.project.canonicalGeography)!==hash(access.project.canonicalGeography))throw Error('SHARED_INCIDENCE_CONTEXT_CHANGED');
    return {version:'SHARED_INSTITUTIONAL_INCIDENCE_V1',projectId:request.projectId,geographyId:g.geographyId,geographyFingerprint:hash({geographyId:g.geographyId,geometry:g.geometry}),
      from,to,radiusMeters:area.radiusMeters,analysisArea,queriedAt:queriedAt.toISOString(),channels,detail:'AGGREGATE_ONLY',attribution:'NOT_PERFORMED',...(allTime?{acquisitionPolicy:PERFILADOR_ALL_TIME_CRIMES_POLICY,temporalScope:'ALL_AVAILABLE' as const,selectedCategories:request.categories,temporalDistribution:channels[0]?.selectedTemporal?'SELECTED_TEMPORAL_AGGREGATES_V2' as const:'NOT_PROJECTED_ALL_TIME' as const}:{})};
  }};
}
