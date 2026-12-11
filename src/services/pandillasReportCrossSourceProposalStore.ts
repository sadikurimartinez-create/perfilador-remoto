import 'server-only';
import {createHash} from 'crypto';
import {getInstitutionalAdminDb} from '@/lib/firebaseAdmin';
import {reportContextId} from '@/modules/pandillas/pandillasReportDraftContract';
import {evidenceRunId} from '@/modules/pandillas/pandillasReportEvidenceContract';
import {serializePrivateReportEvidence} from './pandillasReportEvidenceStore';
import type {analyzeReportCrossSources} from './pandillasReportCrossSourceAnalysis';
import {analyticalReportChapter} from '@/modules/pandillas/pandillasReportOutline';
export interface CrossSourceProposalBinding {projectId:string;actorId:string;draftVersion:number;runId:string;taskIndices:number[];snapshotKey:string;chapterId?:string}
type Analysis=Awaited<ReturnType<typeof analyzeReportCrossSources>>;
const canonical=(v:any):string=>Array.isArray(v)?'['+v.map(canonical).join(',')+']':v&&typeof v==='object'?'{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+canonical(v[k])).join(',')+'}':JSON.stringify(v);
const hash=(v:unknown)=>createHash('sha256').update(canonical(v)).digest('hex');
const digest=(v:unknown)=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const fail=():never=>{throw Error('REPORT_CROSS_SOURCE_PROPOSAL_STORE_UNAVAILABLE');};
/** Private internal store, not an authorization boundary. Every call requires a
 * trusted server checkpoint repeating current actor/draft/custody/source checks.
 * Never accept a binding or checkpoint from an HTTP request. */
export function createPandillasReportCrossSourceProposalStore(overrides:Partial<{database:typeof getInstitutionalAdminDb;now:()=>string}>={}){
 const deps={database:getInstitutionalAdminDb,now:()=>new Date().toISOString(),...overrides};
 function valid(b:CrossSourceProposalBinding){if(!reportContextId(b?.projectId)||!reportContextId(b.actorId)||!Number.isSafeInteger(b.draftVersion)||b.draftVersion<1||!evidenceRunId(b.runId)||!digest(b.snapshotKey)||!Array.isArray(b.taskIndices)||b.taskIndices.length<2||b.taskIndices.length>5||new Set(b.taskIndices).size!==b.taskIndices.length||b.taskIndices.some(i=>!Number.isSafeInteger(i)||i<0||i>99))fail();}
 function validateAnalysis(a:Analysis,b:CrossSourceProposalBinding){
  if(Object.hasOwn(b,'chapterId')&&!analyticalReportChapter(b.chapterId)||Object.hasOwn(a??{},'chapterId')!==Object.hasOwn(b,'chapterId')||a?.chapterId!==b.chapterId)fail();
  if(!a||a.schemaVersion!=='PANDILLAS_CROSS_SOURCE_PROPOSALS_V1'||a.projectId!==b.projectId||a.draftVersion!==b.draftVersion||a.status!=='PROPOSALS_REQUIRE_REVIEW'||a.reviewStatus!=='PENDING_REVIEW'||a.claimVerification!=='NOT_PERFORMED'||a.canIncludeInFinalReport!==false||a.publicationAllowed!==false||a.independentEvents!==null||a.confidence!==null||!digest(a.inputFingerprint)||!digest(a.promptSha256)||typeof a.renderedText!=='string'||a.renderedText.length>100000||serializePrivateReportEvidence(a).length>250*1024)fail();
 }
 const idFor=(b:CrossSourceProposalBinding,analysisHash:string)=>hash([b,analysisHash]);
 const path=(b:CrossSourceProposalBinding,id:string)=>`projects/${b.projectId}/pandillasReportCrossSourceProposals/${id}`;
 function inspect(record:any,b:CrossSourceProposalBinding,id:string){
  if(!record||record.schemaVersion!=='PANDILLAS_PRIVATE_CROSS_SOURCE_PROPOSAL_V1'||canonical(record.binding)!==canonical(b)||record.reviewStatus!=='PENDING_REVIEW'||record.publicationAllowed!==false||typeof record.createdAt!=='string'||!Number.isFinite(Date.parse(record.createdAt)))fail();
  validateAnalysis(record.analysis,b);if(record.analysisHash!==hash(record.analysis)||idFor(b,record.analysisHash)!==id)fail();return record;
 }
 return {
  async put(binding:CrossSourceProposalBinding,analysis:Analysis,checkpoint:()=>Promise<void>){try{
   valid(binding);const b=JSON.parse(serializePrivateReportEvidence(binding).toString('utf8')) as CrossSourceProposalBinding;b.taskIndices.sort((a,b)=>a-b);
   const a=JSON.parse(serializePrivateReportEvidence(analysis).toString('utf8')) as Analysis;validateAnalysis(a,b);const analysisHash=hash(a),proposalId=idFor(b,analysisHash),createdAt=deps.now();if(!Number.isFinite(Date.parse(createdAt)))fail();
   await checkpoint();const db=deps.database(),ref=db.doc(path(b,proposalId));await db.runTransaction(async tx=>{const saved=await tx.get(ref);if(saved.exists)inspect(saved.data(),b,proposalId);else tx.create(ref,{schemaVersion:'PANDILLAS_PRIVATE_CROSS_SOURCE_PROPOSAL_V1',binding:b,analysisHash,analysis:a,createdAt,reviewStatus:'PENDING_REVIEW',publicationAllowed:false});});
   await checkpoint();inspect((await ref.get()).data(),b,proposalId);await checkpoint();
   return {schemaVersion:'PANDILLAS_CROSS_SOURCE_PROPOSAL_RECEIPT_V1' as const,projectId:b.projectId,draftVersion:b.draftVersion,runId:b.runId,taskIndices:b.taskIndices,...(b.chapterId===undefined?{}:{chapterId:b.chapterId}),proposalId,analysisHash,status:'SAVED_PRIVATE_PENDING_REVIEW' as const,publicationAllowed:false as const};
  }catch{return fail();}},
  async read(binding:CrossSourceProposalBinding,id:string,checkpoint:()=>Promise<void>){try{valid(binding);if(!digest(id))fail();const b=structuredClone(binding);b.taskIndices.sort((a,b)=>a-b);await checkpoint();const ref=deps.database().doc(path(b,id)),raw=(await ref.get()).data();const record=inspect(raw,b,id);await checkpoint();const current=(await ref.get()).data();if(canonical(current)!==canonical(raw))fail();await checkpoint();return structuredClone(record.analysis) as Analysis;}catch{return fail();}},
 };
}
