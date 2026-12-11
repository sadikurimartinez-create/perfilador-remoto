import 'server-only';
import {getInstitutionalAdminDb} from '@/lib/firebaseAdmin';
import {authorizeInstitutionalProjectAccess} from './institutionalProjectAccessService';
import {createPandillasReportDraftService,readStoredReportDraft} from './pandillasReportDraftService';
import {reportContextId,reportDraftFieldsKey} from '@/modules/pandillas/pandillasReportDraftContract';
import {evidenceRunId} from '@/modules/pandillas/pandillasReportEvidenceContract';
import {parseReviewedInputRefs,type ReviewedInputRef} from '@/modules/pandillas/pandillasReportReviewedInputContract';
import {createPandillasReportReviewedInputService} from './pandillasReportReviewedInputService';
import {createPandillasReportOriginalFileVerificationService} from './pandillasReportOriginalFileVerificationService';
import {assessSelectedReportLineage} from './pandillasReportSelectedLineageAssessment';
import {reviewedMetadataHash} from './institutionalEvidenceReviewSeal';
export type FindingClaimField='descripcion'|'description'|'observaciones_visual';
export type SupportReviewDecision='SUPPORTS_ASSERTION'|'DOES_NOT_SUPPORT_ASSERTION'|'INSUFFICIENT_SUPPORT';
type Dependencies={database:typeof getInstitutionalAdminDb;authorize:typeof authorizeInstitutionalProjectAccess;drafts:Pick<ReturnType<typeof createPandillasReportDraftService>,'read'>;inputs:Pick<ReturnType<typeof createPandillasReportReviewedInputService>,'prepare'>;files:Pick<ReturnType<typeof createPandillasReportOriginalFileVerificationService>,'verify'>;now:()=>string};
const fail=():never=>{throw Error('REPORT_FINDING_SUPPORT_REVIEW_UNAVAILABLE');};
const hash=reviewedMetadataHash,digest=(x:unknown)=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
/** A human statement about one exact claim and selected originals. This is not
 * institutional factual approval, certification, territorial admission or publication. */
export function createPandillasReportFindingSupportReviewService(overrides:Partial<Dependencies>={}){
 const inputs=overrides.inputs??createPandillasReportReviewedInputService(),deps={database:getInstitutionalAdminDb,authorize:authorizeInstitutionalProjectAccess,drafts:createPandillasReportDraftService(),inputs,files:createPandillasReportOriginalFileVerificationService({inputs}),now:()=>new Date().toISOString(),...overrides};
 async function build(token:unknown,p:string,v:number,references:ReviewedInputRef[],findingId:string,claimField:FindingClaimField,write:boolean,expectedActor?:string){
  const refs=parseReviewedInputRefs(references);if(!reportContextId(p)||!Number.isSafeInteger(v)||v<1||!reportContextId(findingId)||!['descripcion','description','observaciones_visual'].includes(claimField)||!refs.some(r=>r.source==='STREETVIEW_FINDING'&&r.id===findingId))fail();
  let actor=expectedActor;
  const access=async()=>{for(const action of (write?['GENERATE_REPORT','WRITE']:['GENERATE_REPORT']) as Array<'GENERATE_REPORT'|'WRITE'>){const g=await deps.authorize({sessionToken:token,projectId:p,action});if(!g.allowed)return fail();if(g.projectId!==p||!reportContextId(g.actor.institutionalUserId)||actor!==undefined&&actor!==g.actor.institutionalUserId)return fail();actor=g.actor.institutionalUserId;}
   const d=await deps.drafts.read(token,p,actor);if(!d||d.projectId!==p||d.version!==v)return fail();return hash(reportDraftFieldsKey(d.plan,d.selectedGangIds));};
  const draftSnapshotHash=await access(),source=await deps.inputs.prepare(token,p,v,refs,actor),proof=await deps.files.verify(token,p,v,refs,actor);
  if(source.projectId!==p||source.draftVersion!==v||source.metadataReviewVerified!==true||source.publicationAllowed!==false||proof.sourceFingerprint!==hash(source))fail();
  const finding=source.items.find(i=>i.reference.source==='STREETVIEW_FINDING'&&i.reference.id===findingId),claim=finding?.record[claimField];
  if(typeof claim!=='string'||!claim.trim()||claim.length>6000||/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(claim))fail();
  const support=assessSelectedReportLineage(source.items,proof.checks).findingSupportChecks.find(c=>c.reference.id===findingId);
  if(!support||support.status!=='MATCHED_SELECTED_ORIGINALS'||!support.links.length)return fail();
  const context={schemaVersion:'PANDILLAS_FINDING_SUPPORT_CONTEXT_V1' as const,projectId:p,draftVersion:v,actorId:actor!,draftSnapshotHash,references:refs,findingId,claimField,claim,
   sourceFingerprint:hash(source),supports:support.links,distinctVerifiedByteHashes:support.distinctVerifiedByteHashes,independentEvents:null,publicationAllowed:false as const};
  const fingerprint=hash(context);
  const revalidate=async()=>{if(await access()!==draftSnapshotHash||hash(await deps.inputs.prepare(token,p,v,refs,actor))!==context.sourceFingerprint)fail();await proof.revalidate();if(await access()!==draftSnapshotHash)fail();};
  await revalidate();return {context,fingerprint,revalidate};
 }
 function inspect(record:any,id:string,context:Awaited<ReturnType<typeof build>>['context'],fingerprint:string){
  if(!record||record.schemaVersion!=='PANDILLAS_FINDING_SUPPORT_REVIEW_V1'||!evidenceRunId(record.operationId)||id!==hash([context.actorId,record.operationId])||record.contextFingerprint!==fingerprint||hash(record.context)!==hash(context)||!['SUPPORTS_ASSERTION','DOES_NOT_SUPPORT_ASSERTION','INSUFFICIENT_SUPPORT'].includes(record.decision)||typeof record.note!=='string'||!record.note.trim()||record.note.length>2000||record.originalsConsulted!==true||record.institutionalApprovalGranted!==false||record.publicationAllowed!==false||typeof record.createdAt!=='string'||!Number.isFinite(Date.parse(record.createdAt))||record.contentHash!==hash([context,record.decision,record.note,true]))fail();return record;
 }
 return {
  async prepare(token:unknown,p:string,v:number,refs:ReviewedInputRef[],findingId:string,field:FindingClaimField){try{const result=await build(token,p,v,refs,findingId,field,false);return {...result.context,fingerprint:result.fingerprint};}catch{return fail();}},
  async save(token:unknown,p:string,v:number,refs:ReviewedInputRef[],findingId:string,field:FindingClaimField,expectedFingerprint:string,operationId:string,decision:SupportReviewDecision,note:string,originalsConsulted:boolean){try{
   if(!digest(expectedFingerprint)||!evidenceRunId(operationId)||!['SUPPORTS_ASSERTION','DOES_NOT_SUPPORT_ASSERTION','INSUFFICIENT_SUPPORT'].includes(decision)||typeof note!=='string'||!note.trim()||note.length>2000||/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(note)||originalsConsulted!==true)fail();
   const current=await build(token,p,v,refs,findingId,field,true);if(current.fingerprint!==expectedFingerprint)fail();
   const {context,fingerprint}=current,id=hash([context.actorId,operationId]),createdAt=deps.now();if(!Number.isFinite(Date.parse(createdAt)))fail();
   const db=deps.database(),parent=db.doc(`projects/${p}/pandillasReportDrafts/${context.actorId}`),ref=db.doc(`${parent.path}/findingSupportReviews/${id}`),contentHash=hash([context,decision,note,true]);
   await current.revalidate();await db.runTransaction(async tx=>{const d=readStoredReportDraft((await tx.get(parent)).data(),p,context.actorId),old=await tx.get(ref);if(d.version!==v||hash(reportDraftFieldsKey(d.plan,d.selectedGangIds))!==context.draftSnapshotHash)fail();await current.revalidate();
    if(old.exists){if(inspect(old.data(),id,context,fingerprint).contentHash!==contentHash)fail();}else tx.create(ref,{schemaVersion:'PANDILLAS_FINDING_SUPPORT_REVIEW_V1',operationId,context,contextFingerprint:fingerprint,decision,note,originalsConsulted:true,contentHash,createdAt,institutionalApprovalGranted:false,publicationAllowed:false});});
   await current.revalidate();const saved=inspect((await ref.get()).data(),id,context,fingerprint);await current.revalidate();
   return {schemaVersion:'PANDILLAS_FINDING_SUPPORT_REVIEW_RECEIPT_V1' as const,projectId:p,draftVersion:v,reviewId:id,contextFingerprint:fingerprint,decision:saved.decision as SupportReviewDecision,createdAt:saved.createdAt as string,institutionalApprovalGranted:false as const,publicationAllowed:false as const};
  }catch{return fail();}},
  async read(token:unknown,p:string,v:number,refs:ReviewedInputRef[],findingId:string,field:FindingClaimField,reviewId:string,expectedActor?:string){try{
   if(!digest(reviewId))fail();const current=await build(token,p,v,refs,findingId,field,false,expectedActor),ref=deps.database().doc(`projects/${p}/pandillasReportDrafts/${current.context.actorId}/findingSupportReviews/${reviewId}`),record=inspect((await ref.get()).data(),reviewId,current.context,current.fingerprint);await current.revalidate();
   if(hash((await ref.get()).data())!==hash(record))fail();await current.revalidate();return {schemaVersion:'PANDILLAS_FINDING_SUPPORT_REVIEW_VIEW_V1' as const,projectId:p,draftVersion:v,context:current.context,reviewId,decision:record.decision as SupportReviewDecision,note:record.note as string,createdAt:record.createdAt as string,contextFingerprint:current.fingerprint,institutionalApprovalGranted:false as const,publicationAllowed:false as const};
  }catch{return fail();}},
 };
}
