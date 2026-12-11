import 'server-only';
import {getInstitutionalAdminDb} from '@/lib/firebaseAdmin';
import {authorizeInstitutionalProjectAccess} from './institutionalProjectAccessService';
import {createPandillasReportDraftService} from './pandillasReportDraftService';
import {reportContextId,reportDraftFieldsKey} from '@/modules/pandillas/pandillasReportDraftContract';
import {inspectEvidenceReviewSeal,reviewedMetadataHash} from './institutionalEvidenceReviewSeal';
import {evidenceReviewLocatorId} from '@/utils/institutionalEvidenceReview';
import {parseReviewedInputRefs,type ReviewedInputRef} from '@/modules/pandillas/pandillasReportReviewedInputContract';
import {isCertifiedR4FinalReview} from '@/utils/certifiedR4PhotoReview';
export type {ReviewedInputRef} from '@/modules/pandillas/pandillasReportReviewedInputContract';
type Dependencies={database:typeof getInstitutionalAdminDb;authorize:typeof authorizeInstitutionalProjectAccess;drafts:Pick<ReturnType<typeof createPandillasReportDraftService>,'read'>};
const fail=():never=>{throw Error('REPORT_REVIEWED_INPUTS_UNAVAILABLE');};
/** Internal selected-source reader. A metadata seal proves which content a human
 * reviewed, not file integrity, truth, complete lineage, territorial admission or
 * report eligibility. Existing readiness controls must still assess those. */
export function createPandillasReportReviewedInputService(overrides:Partial<Dependencies>={}){
 const deps={database:getInstitutionalAdminDb,authorize:authorizeInstitutionalProjectAccess,drafts:createPandillasReportDraftService(),...overrides};
 return {async prepare(token:unknown,p:string,v:number,references:ReviewedInputRef[],expectedActor?:string){try{
  if(!reportContextId(p)||!Number.isSafeInteger(v)||v<1||!Array.isArray(references)||!references.length||references.length>10)fail();
  const refs=parseReviewedInputRefs(references);
  let actor=expectedActor;
  async function access(){const g=await deps.authorize({sessionToken:token,projectId:p,action:'GENERATE_REPORT'});if(!g.allowed)return fail();if(g.projectId!==p||!reportContextId(g.actor.institutionalUserId)||actor!==undefined&&actor!==g.actor.institutionalUserId)return fail();actor=g.actor.institutionalUserId;const d=await deps.drafts.read(token,p,actor);if(!d||d.projectId!==p||d.version!==v)return fail();return reportDraftFieldsKey(d.plan,d.selectedGangIds);}
  const key=await access(),db=deps.database();
  async function gather(){const items=[];
   for(const ref of refs){
    let record:any;
    if(ref.source==='TACTICAL_STREET_VIEW'){const parent=(await db.doc(`projects/${p}`).get()).data();if(!parent||parent.deleted||parent.estado==='ARCHIVADO'||parent.status==='ARCHIVADO')return fail();const matches=(Array.isArray(parent.tacticalStreetViews)?parent.tacticalStreetViews:[]).filter((r:any)=>evidenceReviewLocatorId(r)===ref.id);if(matches.length!==1)fail();record=matches[0];}
    else{const collection=ref.source==='PHOTO'?'photos':ref.source==='DOCUMENT_PHOTO'?'documents':'streetview_findings';record=(await db.doc(`projects/${p}/${collection}/${ref.id}`).get()).data();}
    if(!record||record.deleted||record.lifecycleDeletionPending||record.estado==='ARCHIVADO'||record.status==='ARCHIVADO'||record.id!==undefined&&record.id!==ref.id)fail();
    if(ref.source==='DOCUMENT_PHOTO'&&!/^image\//i.test(record.type||record.mimeType||record.multimodalEvidence?.mimeType||''))fail();
    let review;
    if(record.institutionalReviewSealId!==undefined){
     if(typeof record.institutionalReviewSealId!=='string'||!/^[a-f0-9]{64}$/.test(record.institutionalReviewSealId))fail();
     const seal=inspectEvidenceReviewSeal((await db.doc(`projects/${p}/institutionalEvidenceReviewSeals/${record.institutionalReviewSealId}`).get()).data(),record,p,ref.source,ref.id);
     if(seal.action!=='APPROVE')fail();
     review={...seal,verificationMethod:'METADATA_SEAL' as const,reviewReference:seal.sealId};
    }else{
     if(ref.source!=='DOCUMENT_PHOTO'||record.projectId!==p||!isCertifiedR4FinalReview(record))fail();
     const identity=record.validatedBy??record.multimodalEvidence.validatedBy,
      reviewedAt=record.validatedAt??record.validationDate??record.multimodalEvidence.validatedAt;
     review={schemaVersion:'R4_FINAL_REVIEW_READ_PROJECTION_V1' as const,verificationMethod:'EXISTING_CERTIFIED_R4_FINAL_REVIEW' as const,
      reviewReference:ref.id,projectId:p,actorId:typeof identity?.id==='string'?identity.id:null,
      reviewerLabel:typeof identity?.username==='string'?identity.username:null,reviewedAt,metadataHash:reviewedMetadataHash(record),publicationAllowed:false as const};
    }
    // Keep native metadata intact; no fabricated lineage, approvals or file hashes.
    items.push({reference:ref,review,record});
   }
   if(Buffer.byteLength(JSON.stringify(items))>1024*1024)fail();return items;
  }
  const items=await gather();if(await access()!==key||reviewedMetadataHash(await gather())!==reviewedMetadataHash(items)||await access()!==key)fail();
  return {schemaVersion:'PANDILLAS_REVIEWED_INPUTS_V1' as const,projectId:p,draftVersion:v,items,metadataReviewVerified:true as const,fileIntegrityVerified:false as const,reportEligibilityAssessed:false as const,publicationAllowed:false as const};
 }catch{return fail();}}};
}
