import 'server-only';
import {randomUUID} from 'node:crypto';
import {getInstitutionalAdminDb} from '@/lib/firebaseAdmin';
import {whatsappOperations} from './whatsappOperationsClient';
import {extractWaFindings,waDigest,waSourceKey} from './pandillasWhatsappExtraction';
import {waDailyDue,waLocalDay,type WaFinding,type WaReviewSource,type WaSweepRun} from '@/modules/pandillas/whatsappReview';
const CONTROL='pandillasWaControl/state';
const LEASE_MS=240000;
const uuid=(v:unknown):v is string=>typeof v==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(v);
const clean=(value:unknown)=>JSON.parse(JSON.stringify(value));
const terminal=(status:string)=>['SUCCEEDED','FAILED'].includes(status);
type Dependencies={database:typeof getInstitutionalAdminDb;operations:typeof whatsappOperations;extract:typeof extractWaFindings;now:()=>Date;uuid:()=>string};
export function createPandillasWhatsappWorker(overrides:Partial<Dependencies>={}){
 const d:Dependencies={database:getInstitutionalAdminDb,operations:whatsappOperations,extract:extractWaFindings,now:()=>new Date(),uuid:randomUUID,...overrides};
 const newRun=(id:string,trigger:'DAILY'|'MANUAL',actor:string):WaSweepRun=>({id,trigger,requestedBy:actor,status:'QUEUED',createdAt:d.now().toISOString(),updatedAt:d.now().toISOString(),messages:0,findings:0,attempts:0});
 async function enqueue(actorId:string,requestId:string){
  if(!uuid(requestId)||!actorId)throw Error('WA_REVIEW_INPUT_INVALID');
  const db=d.database(),control=db.doc(CONTROL),request=db.doc('pandillasWaRequests/'+requestId);
  return db.runTransaction(async tx=>{
   const [state,prior]=await Promise.all([tx.get(control),tx.get(request)]);
   if(prior.exists){if(prior.data()!.actorId!==actorId)throw Error('WA_REVIEW_CONFLICT');return {runId:prior.data()!.runId,coalesced:true};}
   const queue:string[]=state.data()?.queue??[];
   if(queue.length>20)throw Error('WA_REVIEW_QUEUE_FULL');
   const runId=queue[0]??'manual-'+requestId;
   const queued=queue.length?await tx.get(db.doc('pandillasWaRuns/'+runId)):null;
   if(!queue.length){queue.push(runId);tx.create(db.doc('pandillasWaRuns/'+runId),newRun(runId,'MANUAL',actorId));}
   if(queued?.data()?.status==='RETRY')tx.update(db.doc('pandillasWaRuns/'+runId),{availableAt:0});
   tx.set(control,{...state.data(),queue});
   tx.create(request,{actorId,runId,createdAt:d.now().toISOString()});
   return {runId,coalesced:queue.length>0&&runId!=='manual-'+requestId};
  });
 }
 async function claim(requestNonce:string){
  if(!uuid(requestNonce))throw Error('WA_REVIEW_INPUT_INVALID');
  const db=d.database(),control=db.doc(CONTROL),now=d.now(),day=waLocalDay(now),leaseOwner=d.uuid();
  return db.runTransaction(async tx=>{
   const state=await tx.get(control),data=state.data()??{},queue:string[]=[...(data.queue??[])];
   const nonces:Array<{id:string;at:number}>=(data.nonces??[]).filter((n:any)=>n.at>now.getTime()-300000);
   if(nonces.some(n=>n.id===requestNonce))throw Error('WA_REVIEW_REPLAY');
   nonces.push({id:requestNonce,at:now.getTime()});if(nonces.length>120)throw Error('WA_REVIEW_RATE_LIMIT');
   let daily:WaSweepRun|undefined;
   if(waDailyDue(now)&&data.dailyRequestedDay!==day){
    const id='daily-'+day,existing=await tx.get(db.doc('pandillasWaRuns/'+id));
    if(!existing.exists){daily=newRun(id,'DAILY','SYSTEM_DAILY_05_MEXICO_CITY');queue.push(id);}
    data.dailyRequestedDay=day;
   }
   let selected:any=null;
   while(queue.length){
    const id=queue[0],ref=db.doc('pandillasWaRuns/'+id),saved=id===daily?.id?daily:(await tx.get(ref)).data();
    if(!saved||terminal(saved.status)){queue.shift();continue;}
    if((saved.leaseUntil??0)>now.getTime()||(saved.availableAt??0)>now.getTime())break;
    selected={...saved,status:'RUNNING',leaseOwner,leaseUntil:now.getTime()+LEASE_MS,attempts:(saved.attempts??0)+1,updatedAt:now.toISOString()};break;
   }
   if(daily)tx.create(db.doc('pandillasWaRuns/'+daily.id),selected?.id===daily.id?selected:daily);
   if(selected&&selected.id!==daily?.id)tx.set(db.doc('pandillasWaRuns/'+selected.id),selected);
   tx.set(control,{...data,queue,nonces});return selected as (WaSweepRun&{leaseOwner:string;failures?:number})|null;
  });
 }
 async function tick(requestNonce:string){
  const run=await claim(requestNonce);if(!run)return {status:'IDLE' as const};
  const db=d.database(),ref=db.doc('pandillasWaRuns/'+run.id);
  const checkpoint=async()=>db.runTransaction(async tx=>{
   const current=(await tx.get(ref)).data();if(current?.status!=='RUNNING'||current.leaseOwner!==run.leaseOwner||current.leaseUntil<=d.now().getTime())throw Error('WA_REVIEW_LEASE_LOST');
   tx.update(ref,{leaseUntil:d.now().getTime()+LEASE_MS,updatedAt:d.now().toISOString()});
  });
  async function finish(update:Record<string,unknown>,release=false){
   await db.runTransaction(async tx=>{
    const [current,state]=await Promise.all([tx.get(ref),tx.get(db.doc(CONTROL))]);
    if(current.data()?.leaseOwner!==run!.leaseOwner||current.data()?.status!=='RUNNING')throw Error('WA_REVIEW_LEASE_LOST');
    tx.update(ref,{...update,leaseUntil:0,leaseOwner:null,updatedAt:d.now().toISOString()});
    if(release)tx.set(db.doc(CONTROL),{...state.data(),queue:(state.data()?.queue??[]).filter((id:string)=>id!==run!.id),...(update.status==='SUCCEEDED'?{lastSuccessAt:d.now().toISOString()}: {})});
   });
  }
  try{
   const health=await d.operations({action:'list',actorId:'PANDILLAS_REVIEW_WORKER'});
   if(!health.session?.connected)throw Error(health.session?.errorCode==='WHATSAPP_PAIRING_REQUIRED'?'WHATSAPP_PAIRING_REQUIRED':'WHATSAPP_CAPTURE_NOT_CONNECTED');
   // One original per extraction keeps identities, quotes and image transcripts
   // scoped together, and bounds output size for long operational reports.
   const feed=await d.operations({action:'pandillas-feed',actorId:'PANDILLAS_REVIEW_WORKER',through:run.createdAt,limit:1});
   if(!Array.isArray(feed.records)||feed.records.length>6||!Number.isSafeInteger(feed.pending)||feed.pending<feed.records.length)throw Error('WA_REVIEW_FEED_INVALID');
   const sources=feed.records as WaReviewSource[];
   for(const source of sources)if(!uuid(source.id)||!uuid(source.groupId)||typeof source.providerMessageId!=='string'||source.providerMessageId.length>512||!/^[a-f0-9]{64}$/.test(source.rawSha256)||typeof source.text!=='string'||source.text.length>100000||![source.receivedAt,source.sourceSentAt,source.ingestedAt].every(v=>typeof v==='string'&&Number.isFinite(Date.parse(v)))||!Array.isArray(source.media))throw Error('WA_REVIEW_FEED_INVALID');
   const coverage={from:feed.from,through:feed.through,pending:feed.pending};
   if(!sources.length){
    if(feed.pending)throw Error('WA_REVIEW_MEDIA_WAITING');
    await finish({status:'SUCCEEDED',coverage,finishedAt:d.now().toISOString(),errorCode:null,failures:0},true);return {status:'SUCCEEDED' as const,runId:run.id,messages:run.messages,findings:run.findings,pending:0};
   }
   const receiptRefs=sources.map(source=>db.doc('pandillasWaSources/'+source.id));
   const prior=await db.getAll(...receiptRefs);
   for(let i=0;i<prior.length;i++)if(prior[i].exists&&prior[i].data()!.rawSha256!==sources[i].rawSha256)throw Error('WA_REVIEW_SOURCE_CHANGED');
   const fresh=sources.filter((_,i)=>!prior[i].exists);
   for(const source of fresh.filter(s=>s.eventKind!=='MESSAGE')){
    await db.runTransaction(async tx=>{
     const change=db.doc('pandillasWaSourceChanges/'+waSourceKey(source)),old=await tx.get(change);
     if(!old.exists||Date.parse(old.data()!.ingestedAt)<Date.parse(source.ingestedAt))tx.set(change,{sourceId:source.id,eventKind:source.eventKind,ingestedAt:source.ingestedAt});
    });
   }
   const analyzable=fresh.filter(s=>s.eventKind!=='REVOKE');
   const catalog=analyzable.length?await db.collection('pandillas').select('nombre','aliasConocidos','deleted').limit(1001).get():null;
   if(catalog&&catalog.docs.length>1000)throw Error('WA_REVIEW_CATALOG_CAPACITY');
   const names=catalog?.docs.filter(row=>!row.data().deleted).flatMap(row=>[row.data().nombre,row.data().aliasConocidos].filter(v=>typeof v==='string'))??[];
   const extracted=analyzable.length?await d.extract(analyzable,names,checkpoint):{findings:[],model:'NO_CONTENT_TO_EXTRACT'};
   await checkpoint();
   const candidates:WaFinding[]=extracted.findings.map(finding=>{
    const fingerprint=waDigest(finding),id=waDigest(['PANDILLAS_WA_FINDING_V1',fingerprint]);
    return {...finding,id,fingerprint,version:1,status:'PENDING',model:extracted.model,runId:run.id,createdAt:d.now().toISOString(),updatedAt:d.now().toISOString()};
   });
   const findings=[...new Map(candidates.map(finding=>[finding.id,finding])).values()];
   await db.runTransaction(async tx=>{
    const current=(await tx.get(ref)).data();if(current?.leaseOwner!==run.leaseOwner||current.leaseUntil<=d.now().getTime())throw Error('WA_REVIEW_LEASE_LOST');
    const old=await Promise.all(receiptRefs.map(item=>tx.get(item))),existing=await Promise.all(findings.map(item=>tx.get(db.doc('pandillasWaFindings/'+item.id))));
    for(let i=0;i<findings.length;i++)if(!existing[i].exists)tx.create(db.doc('pandillasWaFindings/'+findings[i].id),clean({...findings[i],sourceKeys:findings[i].sources.map(waSourceKey)}));
    let count=0;
    sources.forEach((source,i)=>{
     // Archive every original, including photo-only messages that generated no finding.
     // This shares the receipt transaction: a retry neither loses nor duplicates context.
     tx.set(db.doc('pandillasWaMessageContext/'+source.groupId+'/messages/'+source.id),clean({...source,sourceSentAt:new Date(source.sourceSentAt).toISOString()}));
     if(!old[i].exists){count++;tx.create(receiptRefs[i],{sourceId:source.id,rawSha256:source.rawSha256,receiptId:waDigest(['PANDILLAS_WA_SOURCE_V1',source.id,source.rawSha256]),findingIds:findings.filter(f=>f.sources.some(s=>s.id===source.id)).map(f=>f.id),runId:run.id,model:extracted.model,analyzedAt:d.now().toISOString()});}
    });
    tx.update(ref,{messages:(current.messages??0)+count,findings:(current.findings??0)+findings.filter((_,i)=>!existing[i].exists).length,coverage,leaseUntil:d.now().getTime()+LEASE_MS});
   });
   const receipts=await db.getAll(...receiptRefs);
   await checkpoint();
   await d.operations({action:'pandillas-feed-ack',actorId:'PANDILLAS_REVIEW_WORKER',receipts:receipts.map(row=>({messageId:row.id,rawSha256:row.data()!.rawSha256,receiptId:row.data()!.receiptId}))});
   const pending=Math.max(0,feed.pending-sources.length),complete=pending===0;
   await finish({status:complete?'SUCCEEDED':'QUEUED',coverage:{...coverage,pending},errorCode:null,failures:0,...(complete?{finishedAt:d.now().toISOString()}:{})},complete);
   const totals=(await ref.get()).data()!;
   return {status:complete?'SUCCEEDED' as const:'CONTINUE' as const,runId:run.id,messages:totals.messages as number,findings:totals.findings as number,pending};
  }catch(error){
   const raw=error instanceof Error?error.message:'',code=/^(?:WA_REVIEW_|WA_EXTRACTION_|WHATSAPP_|WA_OPERATIONS_|GOOGLE_AI_|POLYGON_NARRATIVE_)[A-Z0-9_]{1,100}$/.test(raw)?raw:'WA_REVIEW_DEPENDENCY_UNAVAILABLE';
   if(raw==='WA_REVIEW_LEASE_LOST')return {status:'BUSY' as const,runId:run.id};
   const failures=(run.failures??0)+1,waiting=/^(WHATSAPP_|WA_OPERATIONS_|WA_REVIEW_MEDIA_WAITING)/.test(code),failed=failures>=4&&!waiting;
   await finish({status:failed?'FAILED':'RETRY',errorCode:code,failures,availableAt:d.now().getTime()+Math.min(900000,30000*2**failures),...(failed?{finishedAt:d.now().toISOString()}:{})},failed);
   return {status:failed?'FAILED' as const:'RETRY' as const,runId:run.id,errorCode:code};
  }
 }
 return {enqueue,tick};
}
