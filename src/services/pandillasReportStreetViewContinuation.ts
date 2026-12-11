import 'server-only';
import {createHash,randomUUID} from 'crypto';
import {getInstitutionalAdminDb,getInstitutionalAdminBucket} from '@/lib/firebaseAdmin';
import {reportContextId} from '@/modules/pandillas/pandillasReportDraftContract';
import {acquireStreetViewRoadPlan,inspectSweepPoint} from '@/lib/streetViewSweepProvider';
import {validateSweepCircle,type SweepCircle} from '@/lib/streetViewSweepPlan';
import {serializePrivateReportEvidence as bytes} from './pandillasReportEvidenceStore';
import type {AcquisitionLease} from './pandillasReportAcquisitionJournal';

export interface StreetViewJobBinding {lease:AcquisitionLease;taskIndex:number}
type Reference={path:string;generation:string;sha256:string;bytes:number};
const sha=(v:Buffer|string)=>createHash('sha256').update(v).digest('hex');
const hash=(v:unknown)=>sha(bytes(v));
const fail=(code='STREET_VIEW_JOB_CONFLICT'):never=>{throw Error(code);};
const projectJson=(v:unknown)=>JSON.parse(JSON.stringify(v,(_k,x)=>{
 if(typeof x==='number'&&!Number.isFinite(x))return fail('STREET_VIEW_JOB_INVALID_RESULT');return x===undefined?null:x;
}));
const zero=()=>({analyzed:0,noImagery:0,outsideArea:0,duplicates:0,failed:0});
function paths(binding:StreetViewJobBinding){
 const {lease:l,taskIndex:i}=binding;
 if(!reportContextId(l.projectId)||!reportContextId(l.actorId)||!/^[a-f0-9]{64}$/.test(l.key)
  ||!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(l.runId)||!Number.isSafeInteger(l.taskCount)||l.taskCount<1||l.taskCount>100
  ||!Number.isSafeInteger(i)||i<0||i>=l.taskCount)return fail('STREET_VIEW_JOB_INVALID');
 const run=`projects/${l.projectId}/pandillasReportAcquisitions/${l.key}`;
 return {run,item:`${run}/items/${i}`,job:`${run}/streetViewJobs/${i}`,objects:`projects/${l.projectId}/pandillas-report-evidence/${l.key}/streetview/${i}`};
}
/** Internal server API only. Caller must resolve the current saved draft, actor,
 * custodians and admitted territory on EVERY checkpoint. No client lease, cursor,
 * arbitrary object path, automatic retry or public download is accepted here.
 * CLAIMED is deliberately not expiring: ambiguous attempts require reconciliation.
 */
export function createPandillasReportStreetViewContinuation(overrides:Partial<{
 database:typeof getInstitutionalAdminDb;bucket:typeof getInstitutionalAdminBucket;
 plan:typeof acquireStreetViewRoadPlan;inspect:typeof inspectSweepPoint;now:()=>number;id:()=>string;
}>={}){
 const deps={database:getInstitutionalAdminDb,bucket:getInstitutionalAdminBucket,plan:acquireStreetViewRoadPlan,
  inspect:inspectSweepPoint,now:Date.now,id:randomUUID,...overrides};
 async function parent(tx:any,db:any,b:StreetViewJobBinding,readOnly=false){
  const p=paths(b),run=(await tx.get(db.doc(p.run))).data(),item=(await tx.get(db.doc(p.item))).data(),l=b.lease;
  if(run?.schemaVersion!=='PANDILLAS_ACQUISITION_JOURNAL_V1'||run.projectId!==l.projectId||run.ownerUserId!==l.actorId
   ||run.runId!==l.runId||run.taskCount!==l.taskCount||!(readOnly?['RUNNING','PARTIAL','ACQUIRED','STOPPED','UNAVAILABLE']:['RUNNING','PARTIAL','ACQUIRED']).includes(run.status)
   ||item?.source!=='streetview'||!(readOnly?['STARTED','PARTIAL','ACQUIRED','FAILED','UNVERIFIED']:['STARTED','PARTIAL','ACQUIRED']).includes(item.status)
   ||run.taskFingerprints?.[b.taskIndex]!==hash([item.source,item.territoryReferenceId,item.datasetVersionId,item.geometryFingerprint,[...(item.gangIds??[])].sort(),item.criteriaFingerprint]))return fail('STREET_VIEW_JOB_BINDING_INVALID');
  return {p,fingerprint:run.taskFingerprints[b.taskIndex],runStatus:run.status};
 }
 async function objectWrite(path:string,value:unknown):Promise<Reference>{
  const content=bytes(value),digest=sha(content),file=deps.bucket().file(path);
  await file.save(content,{resumable:false,validation:'crc32c',preconditionOpts:{ifGenerationMatch:0},
   metadata:{contentType:'application/json',cacheControl:'private, no-store',metadata:{sha256:digest}}});
  const [m]=await file.getMetadata();
  if(!/^[1-9][0-9]*$/.test(String(m.generation))||Number(m.size)!==content.length||m.metadata?.sha256!==digest)return fail('STREET_VIEW_JOB_STORAGE_INVALID');
  return {path,generation:String(m.generation),sha256:digest,bytes:content.length};
 }
 async function objectRead(ref:Reference,expectedPath:string){
  if(ref?.path!==expectedPath||!/^[1-9][0-9]*$/.test(ref.generation)||!/^[a-f0-9]{64}$/.test(ref.sha256)
   ||!Number.isSafeInteger(ref.bytes)||ref.bytes<1||ref.bytes>2*1024*1024)return fail('STREET_VIEW_JOB_STORAGE_INVALID');
  const file=deps.bucket().file(ref.path,{generation:ref.generation}),[metadata]=await file.getMetadata();
  if(String(metadata.generation)!==ref.generation||Number(metadata.size)!==ref.bytes)return fail('STREET_VIEW_JOB_STORAGE_INVALID');
  const [raw]=await file.download();if(raw.length!==ref.bytes||sha(raw)!==ref.sha256)return fail('STREET_VIEW_JOB_STORAGE_INVALID');
  return JSON.parse(raw.toString('utf8'));
 }
 async function state(b:StreetViewJobBinding){const db=deps.database();return db.runTransaction(async tx=>{
  const verified=await parent(tx,db,b,true),saved=(await tx.get(db.doc(verified.p.job))).data();return {...verified,saved};
 });}
 function validState(saved:any,bindingHash:string){
  if(saved?.schemaVersion!=='PANDILLAS_STREET_VIEW_JOB_V1'||saved.bindingHash!==bindingHash
   ||!['READY','CLAIMED','COMPLETED'].includes(saved.status)||!Number.isSafeInteger(saved.cursor)||saved.cursor<0
   ||!Number.isSafeInteger(saved.totalSamples)||saved.totalSamples<0||saved.totalSamples>6000||saved.cursor>saved.totalSamples
   ||!Number.isSafeInteger(saved.batchCount)||saved.batchCount<0||saved.batchCount>saved.cursor
   ||!Array.isArray(saved.seenPanoramas)||saved.seenPanoramas.length>6000||new Set(saved.seenPanoramas).size!==saved.seenPanoramas.length
   ||saved.seenPanoramas.some((s:any)=>typeof s!=='string'||!s.length||s.length>128)
   ||Object.keys(zero()).some(k=>!Number.isSafeInteger(saved.counts?.[k])||saved.counts[k]<0)
   ||Object.values(saved.counts).reduce((n:any,v:any)=>n+v,0)!==saved.cursor
   ||(saved.status==='COMPLETED')!==(saved.cursor===saved.totalSamples))return fail();
 }
 return {
  async advance(b:StreetViewJobBinding,circle:SweepCircle,checkpoint:()=>Promise<void>){
   paths(b);validateSweepCircle(circle);await checkpoint();let current=await state(b);await checkpoint();
   const bindingHash=hash([b.lease.runId,current.fingerprint,circle]);
   if(!['RUNNING','PARTIAL','ACQUIRED'].includes(current.runStatus))return fail();
   if(current.runStatus==='ACQUIRED'&&current.saved?.status!=='COMPLETED')return fail();
   if(!current.saved){
    const plan=projectJson(await deps.plan(circle));await checkpoint();
    if(!Array.isArray(plan.points)||plan.points.length>6000||typeof plan.planId!=='string'||!/^[a-f0-9]{64}$/.test(plan.planId))return fail('STREET_VIEW_JOB_PLAN_INVALID');
    // A saved plan fixes sample ordering across deployments/dataset changes.
    const reference=await objectWrite(`${current.p.objects}/plan.json`,{bindingHash,plan});await checkpoint();
    const db=deps.database();await db.runTransaction(async tx=>{
     const verified=await parent(tx,db,b),ref=db.doc(verified.p.job),prior=await tx.get(ref);if(prior.exists||verified.runStatus==='ACQUIRED')return fail();
     const {points,...planSummary}=plan;
     tx.create(ref,{schemaVersion:'PANDILLAS_STREET_VIEW_JOB_V1',bindingHash,planReference:reference,planId:plan.planId,planSummary:{...planSummary,circle,totalSamples:points.length},
      totalSamples:plan.points.length,cursor:0,batchCount:0,seenPanoramas:[],counts:zero(),status:plan.points.length?'READY':'COMPLETED',claim:null,createdAt:deps.now()});
    });current=await state(b);
   }
   const job=current.saved??fail();
   validState(job,bindingHash);await checkpoint();
   if(job.status==='CLAIMED')return fail('STREET_VIEW_JOB_RECONCILIATION_REQUIRED');
   if(job.status==='COMPLETED')return {status:'COMPLETED' as const,plan:job.planSummary,processed:job.cursor,remainingSamples:0,batchCount:job.batchCount,counts:job.counts,batch:null};
   const stored=await objectRead(job.planReference,`${current.p.objects}/plan.json`);await checkpoint();
   if(stored.bindingHash!==bindingHash||stored.plan?.planId!==job.planId||stored.plan.points?.length!==job.totalSamples)return fail('STREET_VIEW_JOB_PLAN_INVALID');
   const from=job.cursor,claimId=deps.id(),db=deps.database();
   await db.runTransaction(async tx=>{
    const verified=await parent(tx,db,b),ref=db.doc(verified.p.job),saved=(await tx.get(ref)).data()??fail();validState(saved,bindingHash);
    if(verified.runStatus==='ACQUIRED'||saved.status!=='READY'||saved.cursor!==from)return fail('STREET_VIEW_JOB_RECONCILIATION_REQUIRED');
    tx.update(ref,{status:'CLAIMED',claim:{id:claimId,from,at:deps.now()}});
   });
   await checkpoint();const seen=new Set<string>(job.seenPanoramas),counts=zero(),observations:any[]=[],gaps:any[]=[],deadline=deps.now()+45000;let processed=0;
   for(const point of stored.plan.points.slice(from,from+4)){
    if(processed&&deps.now()>=deadline)break;await checkpoint();let result:any;
    try{result=projectJson(await deps.inspect(circle,point,seen));}catch{result={sampleId:point.id,sampleCoordinates:{lat:point.lat,lng:point.lng},status:'FAILED',error:'STREET_VIEW_POINT_ACQUISITION_FAILED'};}
    await checkpoint();processed++;
    if(result.status==='ANALYZED'&&typeof result.panoId==='string'&&result.panoId.length>0&&result.panoId.length<=128){
     counts.analyzed++;seen.add(result.panoId);observations.push(result);
    }else if(result.status==='DUPLICATE')counts.duplicates++;
    else{const key=result.status==='NO_IMAGERY'?'noImagery':result.status==='OUTSIDE_AREA'?'outsideArea':'failed';counts[key]++;gaps.push(key==='failed'?{sampleId:point.id,sampleCoordinates:{lat:point.lat,lng:point.lng},status:'FAILED',error:'STREET_VIEW_POINT_ACQUISITION_FAILED'}:result);}
   }
   const end=from+processed,remaining=job.totalSamples-end;
   const batch={schemaVersion:'PANDILLAS_STREET_VIEW_BATCH_V1',bindingHash,planId:job.planId,from,end,counts,observations,unobservedSamples:gaps,
    reviewStatus:'PENDING_REVIEW',coverageClaim:'SAMPLED_ROADS_ONLY_NOT_CONTINUOUS_VISUAL_COVERAGE'};
   await checkpoint();const reference=await objectWrite(`${current.p.objects}/batch-${from}.json`,batch);await checkpoint();
   const totals={...job.counts};for(const key of Object.keys(counts) as Array<keyof typeof counts>)totals[key]+=counts[key];
   const next={cursor:end,batchCount:job.batchCount+1,seenPanoramas:[...seen],counts:totals,status:remaining?'READY':'COMPLETED',claim:null};
   if(Buffer.byteLength(JSON.stringify({...job,...next}),'utf8')>800000)return fail('STREET_VIEW_JOB_METADATA_LIMIT');
   await db.runTransaction(async tx=>{
    const verified=await parent(tx,db,b),ref=db.doc(verified.p.job),saved=(await tx.get(ref)).data()??fail();validState(saved,bindingHash);
    const batchRef=db.doc(`${verified.p.job}/batches/${from}`),prior=await tx.get(batchRef);
    if(saved.status!=='CLAIMED'||saved.claim?.id!==claimId||saved.cursor!==from||prior.exists)return fail();
    tx.create(batchRef,{from,end,bindingHash,reference,recordedAt:deps.now()});tx.update(ref,next);
   });await checkpoint();
   return {status:remaining?'READY' as const:'COMPLETED' as const,plan:job.planSummary,processed:end,remainingSamples:remaining,batchCount:next.batchCount,counts:totals,batch};
  },
  async readProgress(b:StreetViewJobBinding,checkpoint:()=>Promise<void>){
   await checkpoint();const current=await state(b),job=current.saved;if(!job)return fail('STREET_VIEW_JOB_NOT_FOUND');
   const bindingHash=hash(projectJson([b.lease.runId,current.fingerprint,job.planSummary?.circle]));validState(job,bindingHash);
   const db=deps.database(),receipts=await db.collection(`${current.p.job}/batches`).orderBy('from','asc').limit(25).get();
   const batches=receipts.docs.map(doc=>{const r=doc.data();if(r.bindingHash!==bindingHash||!Number.isSafeInteger(r.from)||r.from<0
    ||!Number.isSafeInteger(r.end)||r.end<=r.from||r.end>job.cursor||r.end-r.from>4)return fail();return {from:r.from,end:r.end};});
   await checkpoint();const fresh=await state(b);if(hash(projectJson(fresh.saved))!==hash(projectJson(job)))return fail();await checkpoint();
   return {schemaVersion:'PANDILLAS_STREET_VIEW_PROGRESS_V1',status:job.status==='CLAIMED'?'RECONCILIATION_REQUIRED':job.status,
    parentStatus:current.runStatus,processed:job.cursor,totalSamples:job.totalSamples,remainingSamples:job.totalSamples-job.cursor,
    counts:job.counts,batchCount:job.batchCount,batches,omittedBatches:Math.max(0,job.batchCount-batches.length),batchListLimit:25,
    canContinue:false,executionGate:'ADMITTED_TERRITORY_AND_FRESH_WRITE_REQUIRED',reviewStatus:'PENDING_REVIEW',
    coverageClaim:'SAMPLED_ROADS_ONLY_NOT_CONTINUOUS_VISUAL_COVERAGE'};
  },
  async readBatch(b:StreetViewJobBinding,from:number,checkpoint:()=>Promise<void>){
   if(!Number.isSafeInteger(from)||from<0||from>=6000)return fail('STREET_VIEW_JOB_INVALID');
   await checkpoint();const current=await state(b),db=deps.database();
   const receipt=(await db.doc(`${current.p.job}/batches/${from}`).get()).data();
   if(!current.saved||!receipt||receipt.bindingHash!==current.saved.bindingHash||receipt.from!==from||receipt.end>current.saved.cursor)return fail();
   await checkpoint();const batch=await objectRead(receipt.reference,`${current.p.objects}/batch-${from}.json`);await checkpoint();
   if(batch.bindingHash!==current.saved.bindingHash||batch.from!==from||batch.end!==receipt.end||batch.planId!==current.saved.planId)return fail('STREET_VIEW_JOB_STORAGE_INVALID');
   // Re-read parent authority and receipt after storage I/O; never return a late result.
   const final=await state(b);if(final.saved?.bindingHash!==current.saved.bindingHash)return fail();await checkpoint();return batch;
  },
 };
}
