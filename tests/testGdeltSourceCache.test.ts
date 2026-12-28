jest.mock('server-only',()=>({}),{virtual:true});
jest.mock('../src/lib/firebaseAdmin',()=>({getInstitutionalAdminDb:jest.fn()}));
import {createHash} from 'node:crypto';
import {advanceCachedGdeltSource,gdeltCacheEntryId,drainFundedGdeltJobs} from '../src/lib/gdeltSourceCache';
import {compileGdeltNativeQuery} from '../src/lib/gdeltNativeQuery';
import {coveredBySourceCache,missingCacheIntervals,groupGdeltCollectionQueries,GDELT_CACHE_PROTOCOL} from '../src/lib/gdeltCacheScope';
import {initialGdeltHistoryState,gdeltHistoricalSegment} from '../src/lib/gdeltHistoricalSearch';
import {resolveGdeltStudyWindow} from '../src/lib/gdeltStudyWindow';

const projectId='00000000-0000-4000-8000-000000000001',location='Aguascalientes';
const window=resolveGdeltStudyWindow({status:'CURRENT',current:{id:'v1',version:1,content_sha256:'confirmed',payload:{observation_period:{date_from:'2025-01-01',date_to:'2025-01-02'},timezone:'UTC'}}} as any)!;
const request={projectId,kind:'GKG' as const,query:'movilidad',collectionQueries:['movilidad'],location,window,mode:'LOCAL_ONLY' as const};
const clone=(v:any)=>v===undefined?undefined:JSON.parse(JSON.stringify(v));
const sha=(s:string)=>createHash('sha256').update(s).digest('hex');
let store:Map<string,any>;
function document(path:string):any{return {path,id:path.split('/').at(-1),get:async()=>({id:path.split('/').at(-1),exists:store.has(path),data:()=>clone(store.get(path)),ref:document(path)}),
 create:async(v:any)=>{if(store.has(path))throw {code:6};store.set(path,clone(v));},set:async(v:any,o?:any)=>store.set(path,o?.merge?{...store.get(path),...clone(v)}:clone(v)),collection:(name:string)=>collection(path+'/'+name)};}
function collection(path:string,filters:any[]=[],after='',max=Infinity):any{return {doc:(id:string)=>document(path+'/'+id),
 where:(key:string,_op:string,value:any)=>collection(path,[...filters,[key,value]],after,max),orderBy:()=>collection(path,filters,after,max),startAfter:(id:string)=>collection(path,filters,id,max),limit:(n:number)=>collection(path,filters,after,n),
 get:async()=>({docs:[...store.entries()].filter(([p,v])=>p.startsWith(path+'/')&&!p.slice(path.length+1).includes('/')&&p.split('/').at(-1)!>after&&filters.every(([k,x])=>v[k]===x)).sort(([a],[b])=>a.localeCompare(b)).slice(0,max).map(([p,v])=>({id:p.split('/').at(-1),data:()=>clone(v),ref:document(p)}))})};}
const db={doc:document,collection,runTransaction:async(fn:any)=>{const writes:any[]=[];const value=await fn({get:(r:any)=>r.get(),create:(r:any,v:any)=>{if(store.has(r.path))throw Error('EXISTS');writes.push([r.path,clone(v)]);},set:(r:any,v:any)=>writes.push([r.path,clone(v)])});writes.forEach(([p,v])=>store.set(p,v));return value;}};
beforeEach(()=>{store=new Map([['projects/'+projectId,{analystDraft:'retain',photographs:['photo']}]]);});
function seed(options:{query?:string;through?:string;count?:number;records?:any[];kind?:'GKG'|'NGRAMS'}={}){
 const query=options.query??request.query,kind=options.kind??'GKG',spec={runId:'cache-fixture',sourceIndex:0,kind,query,location,window};
 const id=gdeltCacheEntryId(projectId,kind,query,location,window),path='projects/'+projectId+'/gdelt_acquisitions/'+id,state=initialGdeltHistoryState(spec);
 state.stage=options.through?'QUERY':'COMPLETE';state.completedThrough=options.through??window.to;state.segmentFrom=options.through??window.from;state.count=options.count??options.records?.length??0;state.revision=1;state.completedSegments=1;
 store.set(path,{schema:'GDELT_SOURCE_ACQUISITION_V1',id,projectId,kind,protocol:GDELT_CACHE_PROTOCOL[kind],spec,state,revision:1,canonicalQuery:compileGdeltNativeQuery(query,location).canonical,sourceFetchedAt:'2026-12-27T10:00:00.000Z'});
 if(options.records){const text=JSON.stringify(options.records);store.set(path+'/record_pages/00000001',{revision:1,sha256:sha(text),chunkIds:['page-0'],minObservedAt:'2025-01-01T10:00:00.000Z',maxObservedAt:'2025-01-01T10:00:00.000Z'});store.set(path+'/record_pages_chunks/page-0',{content:text,index:0,total:1,chunkSha256:sha(text)});}
 return {id,path,spec,state};
}
const record={id:'native-1',observedAt:'2025-01-01T10:00:00.000Z',sourceUrl:'https://news.example/nota',matchingTerms:['movilidad','aguascalientes'],nativeRecord:{Themes:'movilidad',V2Locations:'Aguascalientes'},reviewStatus:'PENDING_REVIEW'};

test('an ordinary query with no cache completes with an explicit gap and zero external calls',async()=>{
 const advance=jest.fn(),client={project:'perfil-remoto',request:jest.fn()};
 const result=await advanceCachedGdeltSource(request,null,{db,advance,client});
 expect(result.complete).toBe(true);expect(result.coverage).toMatchObject({queryComplete:false,pendingWindows:[{from:window.from,to:window.to}]});expect(advance).not.toHaveBeenCalled();expect(client.request).not.toHaveBeenCalled();expect(store.size).toBe(1);
});
test('a completed zero-result search is reused, including by explicit update, without paying again',async()=>{
 seed();const advance=jest.fn(),before=clone([...store]);
 for(const mode of ['LOCAL_ONLY','UPDATE_MISSING'] as const){const result=await advanceCachedGdeltSource({...request,mode},null,{db,advance});expect(result.complete).toBe(true);expect(result.cacheHit).toBe(true);expect(result.coverage.queryComplete).toBe(true);expect(result.acquiredAt).toBe('2026-12-27T10:00:00.000Z');expect(result.cacheReadAt).not.toBe(result.acquiredAt);}
 expect(advance).not.toHaveBeenCalled();expect([...store]).toEqual(before);
});
test('a positive cache is filtered locally without exposing the full native dump or approving evidence',async()=>{
 const origin=seed({query:'movilidad OR iluminación',records:[record]});const advance=jest.fn();
 const first=await advanceCachedGdeltSource(request,null,{db,advance});expect(first.records).toHaveLength(1);expect(first.records[0]).toMatchObject({eventLocation:null,reviewStatus:'PENDING_REVIEW',sourceCacheReference:origin.path+'/record_pages/00000001'});expect(first.records[0]).not.toHaveProperty('nativeRecord');expect(first.coverage.queryComplete).toBe(true);
 const last=await advanceCachedGdeltSource(request,first.cursor,{db,advance});expect(last.complete).toBe(true);expect(advance).not.toHaveBeenCalled();expect(store.get('projects/'+projectId).analystDraft).toBe('retain');
});
test('the cache rejects corrupted source chunks rather than silently omitting photographs or evidence',async()=>{
 const origin=seed({records:[record]});store.get(origin.path+'/record_pages_chunks/page-0').content='corrupt';await expect(advanceCachedGdeltSource(request,null,{db})).rejects.toThrow('GDELT_CACHE_INTEGRITY_FAILED');
});
test('an explicit update selects only the missing suffix, not the whole study',async()=>{
 const through='2025-01-02T00:00:00.000Z';seed({through});
 const advance=jest.fn(async(spec:any)=>({state:initialGdeltHistoryState(spec),records:[],nativeRows:[],quarantinedRecords:[],blocked:'PAUSED',waitMs:0,budgetDelta:0,receipt:{}}));
 await advanceCachedGdeltSource({...request,mode:'UPDATE_MISSING'},null,{db,advance:advance as any});
 expect(advance).toHaveBeenCalledTimes(1);expect(gdeltHistoricalSegment(advance.mock.calls[0][0],(advance.mock.calls as any)[0][1])).toEqual({from:through,to:window.to,endExclusive:true});
});
test('query spelling, accents and order do not change the source cache identity',()=>{
 expect(gdeltCacheEntryId(projectId,'GKG','MOVILIDAD OR iluminación',location,window)).toBe(gdeltCacheEntryId(projectId,'GKG','iluminacion OR movilidad',location,window));
});
test('separate cached intervals preserve internal gaps',()=>{
 const middle='2025-01-01T12:00:00.000Z',late='2025-01-02T00:00:00.000Z';expect(missingCacheIntervals(window,[{from:window.from,to:middle},{from:late,to:window.to}])).toEqual([{from:middle,to:late}]);
});
test('coverage can combine captured alternatives but never broaden a narrow search',()=>{
 const capture=(query:string)=>{const q=compileGdeltNativeQuery(query,location);return{expression:q.expression,terms:q.terms,interval:window,recordCount:1};};
 expect(coveredBySourceCache('movilidad OR iluminación',location,window,[capture('movilidad'),capture('iluminación')],'GKG')).toEqual([{from:window.from,to:window.to}]);
 expect(coveredBySourceCache('movilidad',location,window,[capture('movilidad iluminación')],'GKG')).toEqual([]);
 expect(coveredBySourceCache('movilidad prevención',location,window,[capture('movilidad')],'NGRAMS')).toEqual([]);
});
test('an oversized grouped query falls back to the current scope without an endless acquisition loop',async()=>{
 seed();const long='"'+['larguísima','larguísima','larguísima','larguísima'].join(' ')+'"';const queries=[request.query,...Array.from({length:9},(_,n)=>long+' término'+n)];
 expect(groupGdeltCollectionQueries(queries,request.query,location)).toBe(request.query);
 const advance=jest.fn();const result=await advanceCachedGdeltSource({...request,collectionQueries:queries,mode:'UPDATE_MISSING'},null,{db,advance});expect(result.complete).toBe(true);expect(advance).not.toHaveBeenCalled();
});
test('the background drain does not construct credentials or submit queries when no paid jobs are pending',async()=>{
 const client={project:'perfil-remoto',request:jest.fn()};expect(await drainFundedGdeltJobs({db,client})).toEqual({drained:0,failed:0,paidQueriesSubmitted:0});expect(client.request).not.toHaveBeenCalled();
});
test('closing the browser still allows paid results to be archived without starting the next query',async()=>{
 const entry=seed({through:window.from}),jobId='perfilador_gdelt_fixture';
 const row=store.get(entry.path);row.state.jobId=jobId;row.state.jobs=[{stage:'QUERY',jobId,sqlSha256:'fixture',table:'gdelt-bq.gdeltv2.gkg_partitioned',estimatedBytes:100,billedBytes:null}];
 store.set('gdelt_acquisition_queue/'+jobId,{projectId,workPath:entry.path,pendingDrain:true});
 const request=jest.fn(async(method:string,path:string)=>{if(method!=='GET')throw Error('PAID_SUBMISSION_FORBIDDEN');return path.startsWith('/jobs/')?{status:{state:'DONE'},statistics:{query:{totalBytesBilled:'0'}}}:{jobComplete:true,totalRows:'0',schema:{fields:[]},rows:[]};});
 const outcome=await drainFundedGdeltJobs({db,client:{project:'perfil-remoto',request}});
 expect(outcome).toEqual({drained:1,failed:0,paidQueriesSubmitted:0});expect(request.mock.calls.every(([method])=>method==='GET')).toBe(true);expect(store.get(entry.path).state.stage).toBe('COMPLETE');expect(store.get('gdelt_acquisition_queue/'+jobId).pendingDrain).toBe(false);
});
