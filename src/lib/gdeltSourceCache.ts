import 'server-only';
import {createHash} from 'node:crypto';
import {getInstitutionalAdminDb} from './firebaseAdmin';
import {compileGdeltNativeQuery} from './gdeltNativeQuery';
import {coveredBySourceCache,mergeCacheIntervals,missingCacheIntervals,groupGdeltCollectionQueries,GDELT_CACHE_PROTOCOL,type CacheInterval} from './gdeltCacheScope';
import {advanceGdeltHistory,createGdeltHistoryClient,gdeltHistoricalRawChunks,initialGdeltHistoryState,gdeltHistoryQueryBudget,type HistorySpec,type HistoryState,type HistoryStep,type HistoryClient} from './gdeltHistoricalSearch';
import type {GdeltStudyWindow} from './gdeltStudyWindow';
import type {CifaObservedRecord} from '@/utils/cifaExpandedProviders';

export type GdeltSourceMode='LOCAL_ONLY'|'UPDATE_MISSING';
const sha=(text:string)=>createHash('sha256').update(text,'utf8').digest('hex');
const hash=(value:unknown)=>sha(JSON.stringify(value));
const time=(v:string)=>Date.parse(v);
const usableProject=(p:any)=>Boolean(p&&!p.deleted&&!p.lifecycleDeletionPending);
const serializable=<T,>(value:T):T=>JSON.parse(JSON.stringify(value));
export function gdeltCacheEntryId(projectId:string,kind:HistorySpec['kind'],query:string,location:string,window:CacheInterval){
  const scope=compileGdeltNativeQuery(query,location);
  return hash({projectId,kind,protocol:GDELT_CACHE_PROTOCOL[kind],query:scope.canonical,from:new Date(time(window.from)).toISOString(),to:new Date(time(window.to)).toISOString()});
}
type Origin={id:string;from:string;to:string;throughRevision:number;sourceFetchedAt:string|null};
export type GdeltCacheCursor={schema:'GDELT_SOURCE_VIEW_V1';binding:string;revision:number;mode:GdeltSourceMode;
  phase:'COLLECTING'|'READING_CACHE'|'COMPLETE';snapshotTo:string;origins:Origin[];originIndex:number;pageAfter:string|null;
  count:number;pages:number;coverage:any|null;sourceFetchedAt:string|null;cacheVersion:number};
export type CachedGdeltFrame={cursor:GdeltCacheCursor;records:CifaObservedRecord[];complete:boolean;coverage:any;
  blocked:string|null;diagnostic:HistoryStep['diagnostic']|null;waitMs:number;budgetDelta:number;
  acquiredAt:string|null;cacheReadAt:string;cacheHit:boolean;rawPageReference:string|null;receipt:Record<string,unknown>;
  progress:{revision:number;stage:string;pages:number;count:number;completedSegments:number;totalSegments:number;retryAt:string|null}};
type Request={projectId:string;kind:HistorySpec['kind'];query:string;collectionQueries:string[];location:string;window:GdeltStudyWindow;mode:GdeltSourceMode};
type Dependencies={db?:any;now?:()=>number;checkpoint?:()=>Promise<void>;afterProvider?:()=>Promise<void>;advance?:typeof advanceGdeltHistory;client?:HistoryClient};
export async function readGdeltCacheVersion(projectId:string,db:any=getInstitutionalAdminDb()){
  return Number((await db.doc('projects/'+projectId+'/gdelt_cache_state/current').get()).data()?.version??0);
}
function checkedEntry(id:string,value:any,projectId:string,kind:HistorySpec['kind']){
  if(value?.schema!=='GDELT_SOURCE_ACQUISITION_V1'||value.protocol!==GDELT_CACHE_PROTOCOL[kind])return null;
  if(value.projectId!==projectId||value.kind!==kind||!value.spec||value.spec.kind!==kind)throw Error('GDELT_CACHE_ENTRY_INVALID');
  const scope=compileGdeltNativeQuery(value.spec.query,value.spec.location),from=value.spec.window.from,to=value.spec.window.to;
  if(!Number.isFinite(time(from))||!Number.isFinite(time(to))||time(from)>=time(to)||scope.canonical!==value.canonicalQuery||
    value.state&&value.state.binding!==initialGdeltHistoryState(value.spec).binding)throw Error('GDELT_CACHE_ENTRY_INVALID');
  return {...value,id,scope,from,to,coveredTo:value.state?.completedThrough??from};
}
async function entries(root:any,request:Request):Promise<any[]>{
  const result=await root.collection('gdelt_acquisitions').where('kind','==',request.kind).get();
  return result.docs.map((d:any)=>checkedEntry(d.id,d.data(),request.projectId,request.kind)).filter(Boolean);
}
function capturedScopes(values:any[]){return values.filter(v=>time(v.coveredTo)>time(v.from)).map(v=>({expression:v.scope.expression,terms:v.scope.terms,
  interval:{from:v.from,to:v.coveredTo},recordCount:v.state?.count??0}));}
function sourceCoverage(request:Request,values:any[],snapshotTo:string){
  const covered=coveredBySourceCache(request.query,request.location,request.window,capturedScopes(values),request.kind);
  const pending=missingCacheIntervals(request.window,covered),sources=values.filter(v=>time(v.coveredTo)>time(request.window.from)&&time(v.from)<time(request.window.to));
  return {policy:'GDELT_HISTORICAL_WINDOW_QUERY_V1',requestedWindow:request.window,from:request.window.from,to:request.window.to,endExclusive:true,
    queryComplete:pending.length===0,queriedWindows:covered,pendingWindows:pending,
    queryOrigin:'PERSISTED_SOURCE_CACHE',snapshotTo,publicationDatesVerified:false,inventoryComplete:false,
    timeBasis:'NATIVE_INDEX_TIME_NOT_VERIFIED_PUBLICATION_TIME',
    originalAcquisitions:sources.map(v=>({id:v.id,from:v.from,to:v.coveredTo,sourceFetchedAt:v.sourceFetchedAt??null,
      reference:'projects/'+request.projectId+'/gdelt_acquisitions/'+v.id})),
    lexicalScope:request.kind==='GKG'?'GKG_NATIVE_METADATA_NOT_WHOLE_ARTICLES':'DOCUMENT_COOCCURRENCE_OF_NATIVE_CONTEXTS_NOT_WHOLE_ARTICLES',
    completedSegments:covered.length,totalSegments:covered.length+pending.length};
}
async function savePayload(tx:any,work:any,collection:string,id:string,value:unknown,metadata:any={}){
  const text=JSON.stringify(value),chunks=gdeltHistoricalRawChunks(text);
  chunks.forEach((content,n)=>tx.create(work.collection(collection+'_chunks').doc(id+'-'+String(n).padStart(5,'0')),
    {content,chunkSha256:sha(content),index:n,total:chunks.length}));
  tx.create(work.collection(collection).doc(id),{...metadata,sha256:sha(text),chunkIds:chunks.map((_,n)=>id+'-'+String(n).padStart(5,'0'))});
}
async function readPayload(work:any,collection:string,manifest:any){
  const parts=await Promise.all(manifest.chunkIds.map((id:string)=>work.collection(collection+'_chunks').doc(id).get()));
  const text=parts.map((d:any,n:number)=>{const p=d.data();if(!p||p.index!==n||sha(p.content)!==p.chunkSha256)throw Error('GDELT_CACHE_INTEGRITY_FAILED');return p.content;}).join('');
  if(sha(text)!==manifest.sha256)throw Error('GDELT_CACHE_INTEGRITY_FAILED');return JSON.parse(text);
}
/** Persist public source facts independently of the analytical run. A later
 * change of objective never deletes them or repeats a completed paid job. */
async function persistStep(db:any,root:any,work:any,before:any,step:HistoryStep){
  const oldRevision=before.state?.revision??0;
  if(step.state.revision===oldRevision)return before;
  return db.runTransaction(async(tx:any)=>{
    const current=(await tx.get(work)).data(),project=(await tx.get(root)).data(),headRef=root.collection('gdelt_cache_state').doc('current'),head=(await tx.get(headRef)).data();
    if(!usableProject(project))throw Error('GDELT_CACHE_PROJECT_UNAVAILABLE');
    if(!current||current.revision!==before.revision)return current;
    const revision=(current.revision??0)+1,id=String(revision).padStart(8,'0'),now=new Date().toISOString();
    const fetched=step.receipt.returnedRows!==undefined?String(step.receipt.acquiredAt):current.sourceFetchedAt??null;
    const next={...current,state:step.state,revision,sourceFetchedAt:fetched,updatedAt:now,lastBlocked:step.blocked??null};
    const dataBytes=Buffer.byteLength(JSON.stringify(step.records))+Buffer.byteLength(JSON.stringify(step.nativeRows));
    if(dataBytes>5_000_000)throw Error('GDELT_CACHE_STORAGE_CAPACITY');
    tx.set(work,next);tx.create(work.collection('receipts').doc(id),{...step.receipt,revision,blocked:step.blocked??null,diagnostic:step.diagnostic??null});
    if(step.records.length)await savePayload(tx,work,'record_pages',id,step.records,{revision,count:step.records.length,
      minObservedAt:step.records.map(r=>String(r.observedAt)).sort()[0],maxObservedAt:step.records.map(r=>String(r.observedAt)).sort().at(-1)});
    if(step.nativeRows.length||step.quarantinedRecords.length)await savePayload(tx,work,'native_pages',id,
      {rows:step.nativeRows,quarantinedRecords:step.quarantinedRecords},{revision});
    const oldJob=current.state?.jobId,newJob=step.state.jobId;
    if(oldJob&&oldJob!==newJob)tx.set(db.doc('gdelt_acquisition_queue/'+oldJob),{pendingDrain:false,projectId:current.projectId,workPath:work.path,updatedAt:now});
    if(newJob)tx.set(db.doc('gdelt_acquisition_queue/'+newJob),{pendingDrain:true,projectId:current.projectId,workPath:work.path,updatedAt:now});
    if(step.state.completedThrough!==(current.state?.completedThrough??current.spec.window.from))tx.set(headRef,{version:(head?.version??0)+1,updatedAt:now});
    return next;
  });
}
function projectRecord(record:any,query:string,location:string,interval:CacheInterval,reference:string):CifaObservedRecord|null {
  const at=time(record.observedAt);if(!Number.isFinite(at)||at<time(interval.from)||at>=time(interval.to))return null;
  const scope=compileGdeltNativeQuery(query,location),found=new Set<string>();
  if(record.nativeRecord){for(const value of[record.sourceUrl,record.nativeRecord.Themes,record.nativeRecord.Organizations,record.nativeRecord.AllNames,record.nativeRecord.V2Locations])scope.scan(String(value??'')).forEach(t=>found.add(t));}
  else for(const term of record.matchingTerms??[])scope.scan(String(term)).forEach(t=>found.add(t));
  if(!scope.match(found))return null;
  // Full metadata remains in the archive. The AI receives the concise factual
  // projection and a backing reference, not a repeated dump of native indexes.
  const {nativeRecord,...projected}=record;
  return {...projected,query,providerQuery:record.providerQuery??record.query,matchingTerms:[...found],
    reviewStatus:'PENDING_REVIEW',eventLocation:null,sourceCacheReference:reference,metadataAvailableInTechnicalBacking:Boolean(nativeRecord)};
}
export async function advanceCachedGdeltSource(request:Request,previous:GdeltCacheCursor|null,deps:Dependencies={}):Promise<CachedGdeltFrame>{
  if(!/^[a-f0-9-]{36}$/.test(request.projectId)||!['LOCAL_ONLY','UPDATE_MISSING'].includes(request.mode))throw Error('GDELT_CACHE_REQUEST_INVALID');
  const db=deps.db??getInstitutionalAdminDb(),now=(deps.now??Date.now)(),root=db.doc('projects/'+request.projectId),scope=compileGdeltNativeQuery(request.query,request.location);
  const binding=hash({projectId:request.projectId,kind:request.kind,protocol:GDELT_CACHE_PROTOCOL[request.kind],query:scope.canonical,
    from:request.window.from,to:request.window.to,mode:request.mode});
  const cursor:GdeltCacheCursor=previous?serializable(previous):{schema:'GDELT_SOURCE_VIEW_V1',binding,revision:0,mode:request.mode,
    phase:'COLLECTING',snapshotTo:new Date(Math.min(time(request.window.to),now-300000)).toISOString(),origins:[],originIndex:0,pageAfter:null,
    count:0,pages:0,coverage:null,sourceFetchedAt:null,cacheVersion:0};
  if(cursor.schema!=='GDELT_SOURCE_VIEW_V1'||cursor.binding!==binding)throw Error('GDELT_CACHE_SCOPE_CHANGED');
  await deps.checkpoint?.();let values=await entries(root,request);
  const result:CachedGdeltFrame={cursor,records:[],complete:false,coverage:null,blocked:null,diagnostic:null,waitMs:0,budgetDelta:0,
    acquiredAt:cursor.sourceFetchedAt,cacheReadAt:new Date(now).toISOString(),cacheHit:false,rawPageReference:null,receipt:{},
    progress:{revision:cursor.revision,stage:cursor.phase,pages:cursor.pages,count:cursor.count,completedSegments:0,totalSegments:0,retryAt:null}};
  if(cursor.phase==='COLLECTING'&&request.mode==='UPDATE_MISSING'&&time(cursor.snapshotTo)>time(request.window.from)){
    const collection=groupGdeltCollectionQueries(request.collectionQueries,request.query,request.location),collectScope=compileGdeltNativeQuery(collection,request.location);
    const targets=collection===request.query?[request.query]:request.collectionQueries,eligible={from:request.window.from,to:cursor.snapshotTo};
    const gaps=mergeCacheIntervals(targets.flatMap(q=>missingCacheIntervals(eligible,coveredBySourceCache(q,request.location,eligible,capturedScopes(values),request.kind))),eligible);
    if(gaps.length){
      const gap=gaps[0];
      let chosen=values.find(v=>v.canonicalQuery===collectScope.canonical&&v.state?.stage!=='COMPLETE'&&
        v.coveredTo===gap.from&&time(v.to)<=time(gap.to));
      if(!chosen){
        const id=gdeltCacheEntryId(request.projectId,request.kind,collection,request.location,gap),work=root.collection('gdelt_acquisitions').doc(id);
        const existing=(await work.get()).data();
        if(existing)chosen=checkedEntry(id,existing,request.projectId,request.kind);
        else{
          const spec:HistorySpec={runId:'acq-'+id,sourceIndex:0,kind:request.kind,query:collection,location:request.location,window:{...gap,endExclusive:true}};
          const entry={schema:'GDELT_SOURCE_ACQUISITION_V1',id,projectId:request.projectId,kind:request.kind,protocol:GDELT_CACHE_PROTOCOL[request.kind],
            canonicalQuery:collectScope.canonical,spec,state:null,revision:0,createdAt:new Date(now).toISOString(),sourceFetchedAt:null};
          try{await work.create(entry);}catch(e:any){if(e.code!==6&&e.code!=='already-exists')throw e;}
          chosen=checkedEntry(id,(await work.get()).data(),request.projectId,request.kind);
        }
      }
      if(!chosen)throw Error('GDELT_CACHE_ENTRY_INVALID');
      const step=await(deps.advance??advanceGdeltHistory)(chosen.spec,chosen.state,gdeltHistoryQueryBudget(),
        {paidQueriesEnabled:gdeltHistoryQueryBudget()>0,...(deps.client?{client:deps.client}:{})});
      await deps.afterProvider?.();await persistStep(db,root,root.collection('gdelt_acquisitions').doc(chosen.id),chosen,step);
      cursor.revision++;result.blocked=step.blocked;result.diagnostic=step.diagnostic??null;result.waitMs=step.waitMs;result.budgetDelta=step.budgetDelta;
      values=await entries(root,request);result.coverage=sourceCoverage(request,values,cursor.snapshotTo);
      result.progress={revision:cursor.revision,stage:'UPDATING_MISSING_COVERAGE',pages:step.state.pages,count:step.state.count,
        completedSegments:result.coverage.queriedWindows.length,totalSegments:result.coverage.queriedWindows.length+result.coverage.pendingWindows.length,retryAt:step.state.notBefore};
      result.receipt={cacheAcquisitionId:chosen.id,providerReceipt:step.receipt};return result;
    }
  }
  // Ordinary consultation never constructs a BigQuery client or submits a job.
  if(cursor.phase==='COLLECTING'){
    cursor.coverage=sourceCoverage(request,values,cursor.snapshotTo);
    cursor.origins=values.filter(v=>time(v.coveredTo)>time(request.window.from)&&time(v.from)<time(request.window.to))
      .sort((a,b)=>String(b.sourceFetchedAt??'').localeCompare(String(a.sourceFetchedAt??''))||a.id.localeCompare(b.id))
      .map(v=>({id:v.id,from:new Date(Math.max(time(v.from),time(request.window.from))).toISOString(),
        to:new Date(Math.min(time(v.coveredTo),time(request.window.to))).toISOString(),throughRevision:v.revision,sourceFetchedAt:v.sourceFetchedAt??null}));
    cursor.sourceFetchedAt=cursor.origins.map(o=>o.sourceFetchedAt).filter((v):v is string=>Boolean(v)).sort().at(-1)??null;
    cursor.cacheVersion=await readGdeltCacheVersion(request.projectId,db);cursor.phase='READING_CACHE';
  }
  let inspected=0;
  while(cursor.originIndex<cursor.origins.length&&inspected++<5){
    const origin=cursor.origins[cursor.originIndex],work=root.collection('gdelt_acquisitions').doc(origin.id);
    let query=work.collection('record_pages').orderBy('__name__');if(cursor.pageAfter)query=query.startAfter(cursor.pageAfter);
    const page=await query.limit(1).get(),doc=page.docs[0],manifest=doc?.data();
    if(!doc||manifest.revision>origin.throughRevision){cursor.originIndex++;cursor.pageAfter=null;continue;}
    cursor.pageAfter=doc.id;cursor.pages++;
    if(time(manifest.maxObservedAt)<time(origin.from)||time(manifest.minObservedAt)>=time(origin.to))continue;
    const data=await readPayload(work,'record_pages',manifest);if(!Array.isArray(data))throw Error('GDELT_CACHE_INTEGRITY_FAILED');
    result.rawPageReference=work.path+'/record_pages/'+doc.id;
    result.records=data.map(v=>projectRecord(v,request.query,request.location,origin,result.rawPageReference!)).filter(Boolean) as CifaObservedRecord[];
    if(result.records.length)break;
  }
  if(cursor.originIndex===cursor.origins.length)cursor.phase='COMPLETE';
  cursor.count+=result.records.length;cursor.revision++;
  result.coverage=cursor.coverage;result.complete=cursor.phase==='COMPLETE';result.cacheHit=cursor.origins.length>0;
  result.acquiredAt=cursor.sourceFetchedAt;result.receipt={queryOrigin:'LOCAL_SOURCE_CACHE',cacheReadAt:result.cacheReadAt,originIndex:cursor.originIndex,pages:cursor.pages};
  result.progress={revision:cursor.revision,stage:cursor.phase,pages:cursor.pages,count:cursor.count,
    completedSegments:cursor.coverage.queriedWindows.length,totalSegments:cursor.coverage.queriedWindows.length+cursor.coverage.pendingWindows.length,retryAt:null};
  return result;
}
/** Read-only recovery of jobs already paid for. This function cannot submit a
 * new query, even when called by a scheduler or after the browser is closed. */
export async function drainFundedGdeltJobs(options:{db?:any;client?:HistoryClient;deadlineMs?:number}={}){
  const db=options.db??getInstitutionalAdminDb(),deadline=Date.now()+(options.deadlineMs??45000),queue=await db.collection('gdelt_acquisition_queue').where('pendingDrain','==',true).limit(10).get();
  let drained=0,failed=0;if(!queue.docs.length)return {drained,failed,paidQueriesSubmitted:0};
  const original=options.client??createGdeltHistoryClient();
  const client:HistoryClient={project:original.project,request:async(method,path,body)=>{if(method!=='GET')throw Error('GDELT_DRAIN_PAID_SUBMISSION_FORBIDDEN');return original.request(method,path,body);}};
  for(const item of queue.docs){
    const q=item.data();if(!/^projects\/[a-f0-9-]{36}\/gdelt_acquisitions\/[a-f0-9]{64}$/.test(q.workPath)){failed++;continue;}
    const root=db.doc('projects/'+q.projectId),work=db.doc(q.workPath);
    try{while(Date.now()<deadline){const project=(await root.get()).data(),entry=(await work.get()).data();if(!usableProject(project)||!entry?.state?.jobId){await item.ref.set({pendingDrain:false},{merge:true});break;}
      if(entry.state.jobId!==item.id){await item.ref.set({pendingDrain:false},{merge:true});break;}
      const step=await advanceGdeltHistory(entry.spec,entry.state,0,{client,paidQueriesEnabled:true});
      await persistStep(db,root,work,entry,step);if(step.blocked){failed++;break;}if(!step.state.jobId){drained++;break;}
      if(step.waitMs)break;
    }}catch{failed++;}
    if(Date.now()>=deadline)break;
  }
  return {drained,failed,paidQueriesSubmitted:0};
}
