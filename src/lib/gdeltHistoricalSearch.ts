import 'server-only';
import {createHash} from 'node:crypto';
import {GoogleAuth} from 'google-auth-library';
import {compileGdeltNativeQuery} from './gdeltNativeQuery';
import {gdeltHistoricalSql,type GdeltHistoricalKind} from './gdeltHistoricalQuery';
import {gdeltLocalMidnight,type GdeltStudyWindow} from './gdeltStudyWindow';
import type {CifaObservedRecord} from '@/utils/cifaExpandedProviders';
import {withGdeltMonthlyBudget,GDELT_BILLING_PROJECT,GDELT_MAX_QUERY_BYTES} from './gdeltMonthlyBudget';

const digest=(v:unknown)=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
/** Firestore strings must not split an astral character into invalid surrogates. */
export function gdeltHistoricalRawChunks(text:string){
  const chunks:string[]=[];
  for(let offset=0;offset<text.length;){
    let end=Math.min(text.length,offset+60000);
    if(end<text.length&&text.charCodeAt(end-1)>=0xD800&&text.charCodeAt(end-1)<=0xDBFF)end--;
    chunks.push(text.slice(offset,end));offset=end;
  }
  return chunks;
}
export type HistorySpec={runId:string;sourceIndex:number;kind:GdeltHistoricalKind;query:string;location:string;window:Pick<GdeltStudyWindow,'from'|'to'|'endExclusive'>};
export type HistoryState={schema:'GDELT_HISTORY_CURSOR_V1';binding:string;revision:number;
  stage:'DICTIONARY'|'QUERY'|'COMPLETE';jobId:string|null;pageToken:string|null;
  segmentMode:'WHOLE_WINDOW'|'UTC_DAY';segmentFrom:string;completedThrough:string;completedSegments:number;retryEpoch:number;notBefore:string|null;pauseCode:string|null;
  grams:string[];pages:number;pageSize:number;rowsReceived:number;expectedRows:string|null;count:number;invalidRecords:number;reservedBytes:number;billedBytes:number;
  jobs:Array<{stage:string;jobId:string;sqlSha256:string;table:string;estimatedBytes:number;billedBytes:number|null;reused?:boolean;error?:string}>;
};
export type HistoryClient={project:string;request:(method:'GET'|'POST',path:string,body?:unknown)=>Promise<any>};
export type HistoryStep={state:HistoryState;records:CifaObservedRecord[];nativeRows:Record<string,string>[];quarantinedRecords:Array<{exclusionCode:string;record:Record<string,string>;sha256:string;admissible:false}>;budgetDelta:number;waitMs:number;
  blocked:string|null;diagnostic?:{httpStatus:number|null;reason:string;service:string};receipt:Record<string,unknown>};

/** Disabled until an operator explicitly configures a per-query byte budget.
 * No request body/browser flag can turn on paid queries. */
export function gdeltHistoryQueryBudget(){
  const value=process.env.GDELT_HISTORY_MAX_BYTES_PER_QUERY;
  if(!value)return 0;
  if(!/^\d+$/.test(value)||!Number.isSafeInteger(Number(value))||Number(value)<0)throw Error('GDELT_HISTORY_BUDGET_INVALID');
  return Math.min(Number(value),GDELT_MAX_QUERY_BYTES);
}
export function createGdeltHistoryClient():HistoryClient {
  const project=(process.env.GDELT_BQ_PROJECT_ID??process.env.GCP_PROJECT_ID)?.trim(),email=process.env.GCP_CLIENT_EMAIL?.trim(),key=process.env.GCP_PRIVATE_KEY?.replace(/\\n/g,'\n');
  if(project!==GDELT_BILLING_PROJECT||!!email!==!!key)throw Error('GDELT_HISTORY_AUTH_CONFIGURATION_REQUIRED');
  const auth=new GoogleAuth({projectId:project,scopes:['https://www.googleapis.com/auth/cloud-platform'],
    ...(email&&key?{credentials:{client_email:email,private_key:key}}:{})});
  return withGdeltMonthlyBudget({project,request:async(method,path,body)=>{
    if(!/^\/(?:jobs(?:\/[A-Za-z0-9_-]+)?|queries\/[A-Za-z0-9_-]+)(?:\?[^#]*)?$/.test(path))throw Error('GDELT_HISTORY_ENDPOINT_INVALID');
    const client=await auth.getClient();
    const response=await client.request({url:'https://bigquery.googleapis.com/bigquery/v2/projects/'+project+path,
      method,data:body,timeout:25000,retry:false});
    return response.data;
  }});
}
export function initialGdeltHistoryState(spec:HistorySpec):HistoryState {
  compileGdeltNativeQuery(spec.query,spec.location);
  if(!spec.window.endExclusive||!Number.isFinite(Date.parse(spec.window.from))||!Number.isFinite(Date.parse(spec.window.to))||Date.parse(spec.window.from)>=Date.parse(spec.window.to))throw Error('GDELT_HISTORY_WINDOW_INVALID');
  return {schema:'GDELT_HISTORY_CURSOR_V1',binding:digest(spec),revision:0,stage:spec.kind==='NGRAMS'?'DICTIONARY':'QUERY',
    jobId:null,pageToken:null,segmentMode:spec.kind==='GKG'?'WHOLE_WINDOW':'UTC_DAY',segmentFrom:spec.window.from,completedThrough:spec.window.from,completedSegments:0,retryEpoch:0,notBefore:null,pauseCode:null,
    grams:[],pages:0,pageSize:250,rowsReceived:0,expectedRows:null,count:0,invalidRecords:0,reservedBytes:0,billedBytes:0,jobs:[]};
}
/** UTC partition boundaries avoid paying to scan a UTC day twice. The first
 * and last segments retain the exact local-study boundaries, never round them. */
export function gdeltHistoricalSegment(spec:HistorySpec,state:HistoryState|null){
  const from=state?.segmentFrom??spec.window.from,n=Date.parse(from);
  const whole=state?state.segmentMode==='WHOLE_WINDOW':spec.kind==='GKG';
  return {from,to:whole?spec.window.to:new Date(Math.min(Date.parse(spec.window.to),(Math.floor(n/86400000)+1)*86400000)).toISOString(),endExclusive:true as const};
}
export function gdeltHistoricalDictionaryBinding(spec:HistorySpec,state:HistoryState|null){
  return digest(gdeltHistoricalSql('NGRAMS',spec.query,spec.location,gdeltHistoricalSegment(spec,state)));
}
function nextQuotaDay(iso:string){
  const p=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:'America/Los_Angeles',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date(iso)).map(v=>[v.type,v.value]));
  const next=new Date(Date.UTC(+p.year,+p.month-1,+p.day+1)).toISOString().slice(0,10);
  return gdeltLocalMidnight(next,'America/Los_Angeles');
}
function nextBudgetMonth(iso:string){
  const p=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:'America/Los_Angeles',year:'numeric',month:'2-digit'}).formatToParts(new Date(iso)).map(v=>[v.type,v.value]));
  return gdeltLocalMidnight(new Date(Date.UTC(+p.year,+p.month,1)).toISOString().slice(0,10),'America/Los_Angeles');
}
const decode=(page:any):Record<string,string>[]=>{
  if(!Array.isArray(page.schema?.fields)||page.rows&&!Array.isArray(page.rows))throw Error('GDELT_HISTORY_PAGE_INVALID');
  return (page.rows??[]).map((row:any)=>{
    if(!Array.isArray(row.f)||row.f.length!==page.schema.fields.length)throw Error('GDELT_HISTORY_ROW_INVALID');
    return Object.fromEntries(page.schema.fields.map((f:any,i:number)=>[f.name,row.f[i].v]));
  });
};
function historyRecord(spec:HistorySpec,raw:Record<string,string>,jobId:string,acquiredAt:string):CifaObservedRecord|null {
  let url:URL;try{url=new URL(raw.url);}catch{return null;}
  if(!/^https?:$/.test(url.protocol)||url.username||url.password||Array.from(url.searchParams.keys()).some(k=>/^(key|api_key|token|password|secret|signature)$/i.test(k)))return null;
  const at=Date.parse(raw.indexedAt);
  if(!Number.isFinite(at)||at<Date.parse(spec.window.from)||at>=Date.parse(spec.window.to)||at>Date.parse(acquiredAt))return null;
  const terms:unknown=JSON.parse(raw.matchingTerms),compiled=compileGdeltNativeQuery(spec.query,spec.location);
  if(!Array.isArray(terms)||terms.some(t=>typeof t!=='string')||!compiled.match(new Set(terms)))throw Error('GDELT_HISTORY_SCOPE_MISMATCH');
  const native=spec.kind==='GKG'?JSON.parse(raw.nativeJson):null;
  if(native&&(typeof native.GKGRECORDID!=='string'||!/^\d{14}-T?\d+$/.test(native.GKGRECORDID)))return null;
  const sourceReference='bigquery:gdelt-bq.gdeltv2.'+(spec.kind==='NGRAMS'?'webngrams':'gkg_partitioned')+':'+jobId;
  const id='gdelt-history:'+digest({kind:spec.kind,url:url.toString(),indexedAt:raw.indexedAt,nativeId:native?.GKGRECORDID??null});
  const locations=[];let invalidLocations=0;
  for(const block of String(native?.V2Locations??'').split(';').filter(Boolean)){
    const v=block.split('#'),lat=Number(v[5]),lng=Number(v[6]);
    if(v.length!==9||!v[1]||!v[5]||!v[6]||!Number.isFinite(lat)||!Number.isFinite(lng)||Math.abs(lat)>90||Math.abs(lng)>180){invalidLocations++;continue;}
    locations.push({name:v[1],locationType:v[0],countryCode:v[2],adm1Code:v[3],adm2Code:v[4],lat,lng,featureId:v[7],nativeOffset:v[8],coordinateMeaning:'GAZETTEER_CENTROID_NOT_EVENT_POINT',role:'MENTIONED_LOCATION_NOT_EVENT_LOCATION'});
  }
  return {id,title:null,text:null,description:null,author:null,sourceName:url.hostname,sourceUrl:url.toString(),
    query:spec.query,providerQuery:spec.query,publishedAt:null,publicationDateVerified:false,
    observedAt:new Date(at).toISOString(),acquiredAt,timeBasis:'NATIVE_INDEX_TIME_NOT_VERIFIED_PUBLICATION_TIME',
    discoveryProvider:spec.kind==='NGRAMS'?'GDELT_WEB_NGRAMS_30_HISTORY':'GDELT_GKG_21_HISTORY',
    sourceReference,nativeSourceReference:sourceReference+':'+id,duplicateGroupId:'gdelt-url:'+digest(url.toString()),
    nativeObservationKey:id,reviewStatus:'PENDING_REVIEW',eventLocation:null,
    geographicRole:'MENTIONED_LOCATION_NOT_VERIFIED_EVENT_LOCATION',matchingTerms:terms,
    ...(native?{nativeRecord:native,nativeRecordSha256:digest(native),locations,invalidLocations,metadataSearchOnly:true}:
      {contextCount:Number(raw.contextCount),articleText:null,contextSearchOnly:true}),
  };
}
export function gdeltHistoryCoverage(spec:HistorySpec,state:HistoryState){
  const complete=state.stage==='COMPLETE'&&state.completedThrough===spec.window.to;
  return {policy:'GDELT_HISTORICAL_WINDOW_QUERY_V1',requestedWindow:spec.window,
    from:spec.window.from,to:spec.window.to,endExclusive:true,queryComplete:complete,
    queriedWindows:state.completedSegments?[{from:spec.window.from,to:state.completedThrough,endExclusive:true}]:[],
    pendingWindows:complete?[]:[{from:state.completedThrough,to:spec.window.to,endExclusive:true}],
    completedSegments:state.completedSegments,totalSegments:state.segmentMode==='WHOLE_WINDOW'?1:Math.ceil(Date.parse(spec.window.to)/86400000)-Math.floor(Date.parse(spec.window.from)/86400000),
    timeBasis:'NATIVE_INDEX_TIME_NOT_VERIFIED_PUBLICATION_TIME',publicationDatesVerified:false,inventoryComplete:false,
    lexicalScope:spec.kind==='NGRAMS'?'DOCUMENT_COOCCURRENCE_OF_NATIVE_CONTEXTS_NOT_WHOLE_ARTICLES':'GKG_NATIVE_METADATA_NOT_WHOLE_ARTICLES',
    returnedCount:state.count,invalidRecords:state.invalidRecords,jobs:state.jobs,
  };
}
/** One durable step: submit a deterministic job, poll, or drain one result page.
 * Caller checkpoints the returned cursor and data atomically, then resumes.
 * Every result page is drained; no LIMIT or fixed first-page result truncation. */
export async function advanceGdeltHistory(spec:HistorySpec,previous:HistoryState|null,availableBytes:number,
  dependencies:{client?:HistoryClient;now?:()=>number;paidQueriesEnabled?:boolean;dictionary?:{grams:string[];job:HistoryState['jobs'][number];location:string;segment:{from:string;to:string;endExclusive:true}}}={}):Promise<HistoryStep>{
  const state:HistoryState=previous?JSON.parse(JSON.stringify(previous)):initialGdeltHistoryState(spec);
  // Preserve already-created daily cursors from the preparation, rather than
  // relabelling their first day as a whole-period query.
  if(!state.segmentMode)state.segmentMode='UTC_DAY';
  if(!state.pageSize)state.pageSize=250;
  if(state.schema!=='GDELT_HISTORY_CURSOR_V1'||state.binding!==digest(spec))throw Error('GDELT_HISTORY_SCOPE_CHANGED');
  if(!Number.isSafeInteger(state.completedSegments)||state.completedSegments<0||
    !Number.isFinite(Date.parse(state.segmentFrom))||Date.parse(state.segmentFrom)<Date.parse(spec.window.from)||Date.parse(state.segmentFrom)>=Date.parse(spec.window.to)||
    (state.stage==='COMPLETE'?state.completedThrough!==spec.window.to:state.completedThrough!==state.segmentFrom))throw Error('GDELT_HISTORY_CURSOR_INVALID');
  if(state.stage==='DICTIONARY'&&!state.jobId&&!state.grams.length&&spec.kind==='NGRAMS'&&dependencies.dictionary){
    const dictionary=dependencies.dictionary;
    if(dictionary.location!==spec.location||digest(dictionary.segment)!==digest(gdeltHistoricalSegment(spec,state)))throw Error('GDELT_HISTORY_DICTIONARY_SCOPE_CHANGED');
    if(dictionary.job.sqlSha256!==gdeltHistoricalDictionaryBinding(spec,state))throw Error('GDELT_HISTORY_DICTIONARY_SCOPE_CHANGED');
    if(dictionary.job.stage!=='DICTIONARY'||dictionary.job.error||dictionary.job.billedBytes===null||!dictionary.grams.length||dictionary.grams.length>5000)throw Error('GDELT_HISTORY_DICTIONARY_INVALID');
    state.grams=[...dictionary.grams];state.stage='QUERY';state.jobs=[{...dictionary.job,reused:true}];
  }
  if(!Number.isSafeInteger(availableBytes)||availableBytes<0)throw Error('GDELT_HISTORY_BUDGET_INVALID');
  const baseline:HistoryState=JSON.parse(JSON.stringify(state));
  const acquiredAt=new Date((dependencies.now??Date.now)()).toISOString();
  const result:HistoryStep={state,records:[],nativeRows:[],quarantinedRecords:[],budgetDelta:0,waitMs:0,blocked:null,receipt:{acquiredAt,revision:state.revision,stage:state.stage}};
  const block=(reason:string)=>{result.state=baseline;result.records=[];result.nativeRows=[];result.quarantinedRecords=[];result.budgetDelta=0;result.waitMs=0;result.blocked=reason;return result;};
  if(state.stage==='COMPLETE')return result;
  if(state.notBefore&&Date.parse(state.notBefore)>Date.parse(acquiredAt))return block(state.pauseCode??'GDELT_HISTORY_DAILY_QUOTA_PAUSED');
  if(Date.parse(spec.window.from)<Date.parse(spec.kind==='NGRAMS'?'2020-01-01T00:00:00Z':'2015-02-19T00:00:00Z'))return block('GDELT_HISTORY_WINDOW_PRECEDES_DATASET');
  if(Date.parse(spec.window.to)>Date.parse(acquiredAt))return block('GDELT_HISTORY_WINDOW_NOT_YET_OBSERVABLE');
  const enabled=dependencies.paidQueriesEnabled??gdeltHistoryQueryBudget()>0;
  // Disabled also prevents polling an older paid run; disabling the flag is an
  // operator stop, not permission to submit any historical query.
  if(!enabled)return block('GDELT_HISTORY_PAID_QUERIES_DISABLED');
  try{
    const client=dependencies.client??createGdeltHistoryClient();
    const segment=gdeltHistoricalSegment(spec,state);
    if(!state.jobId){
      const sql=gdeltHistoricalSql(spec.kind,spec.query,spec.location,segment,state.stage==='DICTIONARY'?undefined:state.grams.length?state.grams:undefined);
      const sha=digest(sql),jobId='perfilador_gdelt_'+digest({binding:state.binding,stage:state.stage,sqlSha256:sha,retryEpoch:state.retryEpoch});
      const query={query:sql.query,useLegacySql:false,parameterMode:'NAMED',queryParameters:sql.queryParameters};
      const dry=await client.request('POST','/jobs',{jobReference:{projectId:client.project,location:'US'},configuration:{dryRun:true,query}});
      if(dry.status?.errorResult)throw Object.assign(Error('GDELT_HISTORY_DRY_RUN_FAILED'),{response:{data:{error:{errors:[dry.status.errorResult]}}}});
      const bytes=Number(dry.statistics?.query?.totalBytesProcessed);
      if(!Number.isSafeInteger(bytes)||bytes<0)return block('GDELT_HISTORY_ESTIMATE_UNAVAILABLE');
      // BQ rounds billing by MiB, with a minimum charge. Reserve conservatively.
      const estimate=Math.max(10*1024*1024,Math.ceil(bytes/(1024*1024))*1024*1024);
      result.receipt={...result.receipt,table:sql.table,sqlSha256:sha,estimatedBytes:estimate,jobId};
      if(estimate>availableBytes){
        if(state.segmentMode==='WHOLE_WINDOW'&&Date.parse(segment.to)>(Math.floor(Date.parse(segment.from)/86400000)+1)*86400000){state.segmentMode='UTC_DAY';state.revision++;result.receipt={...result.receipt,windowReplanned:'DAILY_SEGMENTS_BEFORE_ANY_PAID_SUBMISSION'};return result;}
        return block('GDELT_HISTORY_BYTE_BUDGET_EXCEEDED');
      }
      try{await client.request('POST','/jobs',{jobReference:{projectId:client.project,location:'US',jobId},
        configuration:{jobTimeoutMs:'900000',query:{...query,maximumBytesBilled:String(estimate)}}});}
      catch(e:any){if(e?.response?.status!==409)throw e;/* Same immutable job after interrupted checkpoint. */}
      state.jobId=jobId;state.pageToken=null;state.notBefore=null;state.pauseCode=null;state.rowsReceived=0;state.expectedRows=null;state.reservedBytes=estimate;result.budgetDelta=estimate;
      state.jobs.push({stage:state.stage,jobId,sqlSha256:sha,table:sql.table,estimatedBytes:estimate,billedBytes:null});
      state.revision++;result.waitMs=1500;return result;
    }
    const job=await client.request('GET','/jobs/'+state.jobId+'?location=US');
    if(job.status?.errorResult){
      const reason=String(job.status.errorResult.reason??'QUERY_FAILED').replace(/[^A-Za-z0-9_]/g,'').slice(0,80);
      result.diagnostic={httpStatus:null,reason,service:'bigquery.googleapis.com'};
      if(/quotaExceeded|dailyLimitExceeded/i.test(reason)&&Number(job.statistics?.query?.totalBytesBilled??0)===0){
        state.jobs.at(-1)!.billedBytes=0;state.jobs.at(-1)!.error=reason;
        result.receipt={...result.receipt,failedJob:state.jobs.at(-1)!};
        result.budgetDelta=-state.reservedBytes;state.reservedBytes=0;state.jobId=null;state.pageToken=null;
        state.notBefore=nextQuotaDay(acquiredAt);state.pauseCode='GDELT_HISTORY_DAILY_QUOTA_PAUSED';state.retryEpoch++;state.revision++;
        result.blocked='GDELT_HISTORY_DAILY_QUOTA_PAUSED';return result;
      }
      return block('GDELT_HISTORY_'+reason);
    }
    if(job.status?.state!=='DONE'){result.waitMs=2000;return result;}
    const page=await client.request('GET','/queries/'+state.jobId+'?location=US&timeoutMs=0&maxResults='+state.pageSize+(state.pageToken?'&pageToken='+encodeURIComponent(state.pageToken):''));
    if(page.jobComplete!==true){result.waitMs=2000;return result;}
    const pageBytes=Buffer.byteLength(JSON.stringify(page));
    if(pageBytes>1_500_000){
      const rows=Array.isArray(page.rows)?page.rows.length:0;
      if(state.pageSize<=1||rows<=1)return block('GDELT_HISTORY_NATIVE_ROW_STORAGE_CAPACITY');
      state.pageSize=Math.max(1,Math.floor(Math.min(state.pageSize,rows)/2));state.revision++;
      result.receipt={...result.receipt,pageResizedBeforeIngestion:{responseBytes:pageBytes,nextPageSize:state.pageSize}};return result;
    }
    const rows=decode(page);
    if(typeof page.totalRows!=='string'||!/^\d+$/.test(page.totalRows)||state.expectedRows!==null&&state.expectedRows!==page.totalRows)throw Error('GDELT_HISTORY_TOTAL_ROWS_INVALID');
    if(page.pageToken&&page.pageToken===state.pageToken)throw Error('GDELT_HISTORY_PAGE_CURSOR_STUCK');
    state.expectedRows=page.totalRows;state.rowsReceived+=rows.length;
    if(BigInt(state.rowsReceived)>BigInt(page.totalRows)||!page.pageToken&&BigInt(state.rowsReceived)!==BigInt(page.totalRows))throw Error('GDELT_HISTORY_MISSING_RESULT_PAGES');
    result.nativeRows=rows;
    result.receipt={...result.receipt,jobId:state.jobId,sqlSha256:state.jobs.at(-1)?.sqlSha256??null,
      table:state.jobs.at(-1)?.table??null,page:state.pages,pageTokenSha256:state.pageToken?digest(state.pageToken):null,
      responseSha256:digest(page),returnedRows:rows.length,totalRows:page.totalRows,rowsReceived:state.rowsReceived};
    if(state.stage==='DICTIONARY'){
      state.grams=[...new Set([...state.grams,...rows.map(r=>r.ngram)])];
      if(state.grams.length>5000||state.grams.some(s=>typeof s!=='string'||s.length>1000)||Buffer.byteLength(JSON.stringify(state.grams))>180000)return block('GDELT_HISTORY_DICTIONARY_CAPACITY');
    }else{
      for(const raw of rows){const at=Date.parse(raw.indexedAt),record=at>=Date.parse(segment.from)&&at<Date.parse(segment.to)?historyRecord(spec,raw,state.jobId,acquiredAt):null;if(record)result.records.push(record);else {state.invalidRecords++;result.quarantinedRecords.push({exclusionCode:'INVALID_NATIVE_RECORD',record:raw,sha256:digest(raw),admissible:false});}}
      state.count+=result.records.length;
    }
    state.pages++;state.pageToken=page.pageToken??null;
    if(!state.pageToken){
      const billed=Number(job.statistics?.query?.totalBytesBilled);
      if(!Number.isSafeInteger(billed)||billed<0||billed>state.reservedBytes)throw Error('GDELT_HISTORY_BILLING_RECEIPT_INVALID');
      state.jobs.at(-1)!.billedBytes=billed;state.billedBytes+=billed;
      result.budgetDelta=billed-state.reservedBytes;state.reservedBytes=0;state.jobId=null;
      if(state.stage==='DICTIONARY'&&state.grams.length)state.stage='QUERY';
      else{
        result.receipt={...result.receipt,completedSegment:{...segment,jobs:state.jobs}};
        state.completedSegments++;state.completedThrough=segment.to;state.retryEpoch=0;
        if(segment.to===spec.window.to)state.stage='COMPLETE';
        else{state.segmentFrom=segment.to;state.stage=spec.kind==='NGRAMS'?'DICTIONARY':'QUERY';state.grams=[];state.jobs=[];state.pageSize=250;}
      }
    }
    state.revision++;return result;
  }catch(e:any){
    const error=e?.response?.data?.error,reason=String(error?.errors?.[0]?.reason??e?.code??e?.message??'UNAVAILABLE').replace(/[^A-Za-z0-9_]/g,'_').slice(0,100);
    result.diagnostic={httpStatus:Number(e?.response?.status)||null,reason,service:reason.startsWith('MONTHLY_BUDGET_')?'APPLICATION_MONTHLY_BUDGET':'bigquery.googleapis.com'};
    if(!baseline.jobId&&/^(quotaExceeded|dailyLimitExceeded)$/i.test(reason)){
      result.state=baseline;result.state.notBefore=nextQuotaDay(acquiredAt);result.state.pauseCode='GDELT_HISTORY_DAILY_QUOTA_PAUSED';result.state.revision++;
      result.records=[];result.nativeRows=[];result.quarantinedRecords=[];result.budgetDelta=0;
      result.blocked='GDELT_HISTORY_DAILY_QUOTA_PAUSED';return result;
    }
    if(!baseline.jobId&&reason==='MONTHLY_BUDGET_EXHAUSTED'){
      const segment=gdeltHistoricalSegment(spec,baseline);
      if(baseline.segmentMode==='WHOLE_WINDOW'&&Date.parse(segment.to)>(Math.floor(Date.parse(segment.from)/86400000)+1)*86400000){
        result.state=baseline;result.state.segmentMode='UTC_DAY';result.state.revision++;
        result.records=[];result.nativeRows=[];result.quarantinedRecords=[];result.budgetDelta=0;
        result.receipt={...result.receipt,windowReplanned:'DAILY_SEGMENTS_WITHIN_MONTHLY_BALANCE'};return result;
      }
      result.state=baseline;result.state.notBefore=nextBudgetMonth(acquiredAt);result.state.pauseCode='GDELT_HISTORY_MONTHLY_BUDGET_PAUSED';result.state.revision++;
      result.records=[];result.nativeRows=[];result.quarantinedRecords=[];result.budgetDelta=0;
      result.blocked='GDELT_HISTORY_MONTHLY_BUDGET_PAUSED';return result;
    }
    return block('GDELT_HISTORY_'+reason);
  }
}
