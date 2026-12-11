import 'server-only';
import {createHash} from 'crypto';
import {getInstitutionalAdminDb} from '@/lib/firebaseAdmin';
import {authorizeInstitutionalProjectAccess} from './institutionalProjectAccessService';
import {createPandillasReportCrossSourceProposalReadService} from './pandillasReportCrossSourceProposalReadService';
import {reportContextId} from '@/modules/pandillas/pandillasReportDraftContract';
import {evidenceRunId} from '@/modules/pandillas/pandillasReportEvidenceContract';
import {validRelationReview,type RelationReviewRequest,type BoundRelationReview} from '@/modules/pandillas/pandillasReportRelationReview';
export type ProposalReviewKind='COMMENT'|'REQUEST_CHANGES';
const canonical=(v:any):string=>Array.isArray(v)?'['+v.map(canonical).join(',')+']':v&&typeof v==='object'?'{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+canonical(v[k])).join(',')+'}':JSON.stringify(v);
const hash=(v:unknown)=>createHash('sha256').update(canonical(v)).digest('hex'),digest=(v:unknown)=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const fail=():never=>{throw Error('REPORT_PROPOSAL_REVIEW_UNAVAILABLE');};
type Dependencies={database:typeof getInstitutionalAdminDb;authorize:typeof authorizeInstitutionalProjectAccess;proposals:Pick<ReturnType<typeof createPandillasReportCrossSourceProposalReadService>,'read'>;now:()=>string};
/** Append-only human annotations, never factual approval or report admission. */
export function createPandillasReportProposalReviewService(overrides:Partial<Dependencies>={}){
 const deps={database:getInstitutionalAdminDb,authorize:authorizeInstitutionalProjectAccess,proposals:createPandillasReportCrossSourceProposalReadService(),now:()=>new Date().toISOString(),...overrides};
 async function access(token:unknown,p:string,v:number,id:string,write=false,expectedActor?:string){if(!reportContextId(p)||!Number.isSafeInteger(v)||v<1||!digest(id))fail();const r=await deps.authorize({sessionToken:token,projectId:p,action:'GENERATE_REPORT'});if(!r.allowed||r.projectId!==p||!reportContextId(r.actor.institutionalUserId)||expectedActor!==undefined&&r.actor.institutionalUserId!==expectedActor)return fail();const actor=r.actor.institutionalUserId;if(write){const w=await deps.authorize({sessionToken:token,projectId:p,action:'WRITE'});if(!w.allowed||w.projectId!==p||w.actor.institutionalUserId!==actor)fail();}return actor;}
 const base=(p:string,id:string)=>`projects/${p}/pandillasReportCrossSourceProposals/${id}`;
 function reviewTarget(analysis:any,value:RelationReviewRequest){if(!validRelationReview(value)||!Array.isArray(analysis?.relations)||!analysis.relations[value.relationIndex])return fail();return {...value,relationFingerprint:hash(analysis.relations[value.relationIndex])};}
 const reviewHash=(kind:unknown,note:unknown,fingerprint:string,target?:unknown)=>hash(target===undefined?[kind,note,fingerprint]:[kind,note,fingerprint,target]);
 function inspect(r:any,id:string,p:string,v:number,proposalId:string,actor:string,fingerprint:string,analysis:any){if(!r||r.schemaVersion!=='PANDILLAS_PROPOSAL_REVIEW_NOTE_V1'||r.projectId!==p||r.draftVersion!==v||r.proposalId!==proposalId||r.actorId!==actor||r.proposalFingerprint!==fingerprint||!evidenceRunId(r.operationId)||!['COMMENT','REQUEST_CHANGES'].includes(r.kind)||typeof r.note!=='string'||!r.note.trim()||r.note.length>2000||r.publicationAllowed!==false||r.approvalGranted!==false||typeof r.createdAt!=='string'||!Number.isFinite(Date.parse(r.createdAt))||id!==hash([actor,r.operationId,proposalId])||r.contentHash!==reviewHash(r.kind,r.note,fingerprint,r.relationReview))fail();if(Object.hasOwn(r,'relationReview')){if(!validRelationReview(r.relationReview,true))fail();const {relationFingerprint,...request}=r.relationReview;if(hash(reviewTarget(analysis,request))!==hash(r.relationReview))fail();}return r;}
 return {
  async save(token:unknown,p:string,v:number,proposalId:string,operationId:string,kind:ProposalReviewKind,note:string,relationReview?:RelationReviewRequest){try{
   if(!evidenceRunId(operationId)||!['COMMENT','REQUEST_CHANGES'].includes(kind)||typeof note!=='string'||!note.trim()||note.length>2000||/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(note))fail();
   const actor=await access(token,p,v,proposalId,true),proposal=await deps.proposals.read(token,p,v,proposalId),fingerprint=hash(proposal.analysis),id=hash([actor,operationId,proposalId]),target=relationReview===undefined?undefined:reviewTarget(proposal.analysis,relationReview),contentHash=reviewHash(kind,note,fingerprint,target),createdAt=deps.now();if(!Number.isFinite(Date.parse(createdAt)))fail();
   const fresh=async()=>{await access(token,p,v,proposalId,true,actor);if(hash((await deps.proposals.read(token,p,v,proposalId)).analysis)!==fingerprint)fail();};await fresh();
   const db=deps.database(),ref=db.doc(`${base(p,proposalId)}/reviews/${id}`);
   await db.runTransaction(async tx=>{const parent=(await tx.get(db.doc(base(p,proposalId)))).data(),old=await tx.get(ref);if(parent?.binding?.actorId!==actor||parent.binding.draftVersion!==v||parent.binding.projectId!==p||hash(parent.analysis)!==fingerprint||parent.analysisHash!==fingerprint)fail();
    if(old.exists){const r=inspect(old.data(),id,p,v,proposalId,actor,fingerprint,proposal.analysis);if(r.contentHash!==contentHash)fail();}else tx.create(ref,{schemaVersion:'PANDILLAS_PROPOSAL_REVIEW_NOTE_V1',projectId:p,draftVersion:v,proposalId,actorId:actor,operationId,kind,note,...(target===undefined?{}:{relationReview:target}),proposalFingerprint:fingerprint,contentHash,createdAt,approvalGranted:false,publicationAllowed:false});});
   await fresh();const saved=inspect((await ref.get()).data(),id,p,v,proposalId,actor,fingerprint,proposal.analysis);await fresh();return {schemaVersion:'PANDILLAS_PROPOSAL_REVIEW_RECEIPT_V1' as const,projectId:p,draftVersion:v,proposalId,reviewId:id,kind:saved.kind as ProposalReviewKind,...(saved.relationReview===undefined?{}:{relationReview:saved.relationReview as BoundRelationReview}),createdAt:saved.createdAt as string,approvalGranted:false as const,publicationAllowed:false as const};
  }catch{return fail();}},
  async list(token:unknown,p:string,v:number,proposalId:string){try{const actor=await access(token,p,v,proposalId),proposal=await deps.proposals.read(token,p,v,proposalId),fingerprint=hash(proposal.analysis),query=()=>deps.database().collection(`${base(p,proposalId)}/reviews`).where('actorId','==',actor).limit(6).get();const rows=await query(),items=rows.docs.slice(0,5).map(row=>{const r=inspect(row.data(),row.id,p,v,proposalId,actor,fingerprint,proposal.analysis);return {reviewId:row.id,kind:r.kind as ProposalReviewKind,note:r.note as string,...(r.relationReview===undefined?{}:{relationReview:r.relationReview as BoundRelationReview}),createdAt:r.createdAt as string};});
   await access(token,p,v,proposalId,false,actor);if(hash((await deps.proposals.read(token,p,v,proposalId)).analysis)!==fingerprint||hash((await query()).docs.map(d=>[d.id,d.data()]))!==hash(rows.docs.map(d=>[d.id,d.data()])))fail();await access(token,p,v,proposalId,false,actor);
   return {schemaVersion:'PANDILLAS_PROPOSAL_REVIEW_LIST_V1' as const,projectId:p,draftVersion:v,proposalId,items,moreAvailable:rows.docs.length>5,approvalGranted:false as const,publicationAllowed:false as const};
  }catch{return fail();}},
 };
}
