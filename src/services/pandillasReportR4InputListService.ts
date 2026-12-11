import 'server-only';
import {getInstitutionalAdminDb} from '@/lib/firebaseAdmin';
import {authorizeInstitutionalProjectAccess} from './institutionalProjectAccessService';
import {createPandillasReportDraftService} from './pandillasReportDraftService';
import {reportContextId,reportDraftFieldsKey} from '@/modules/pandillas/pandillasReportDraftContract';
import {isCertifiedR4FinalReview} from '@/utils/certifiedR4PhotoReview';
import {reviewedMetadataHash} from './institutionalEvidenceReviewSeal';
type Dependencies={database:typeof getInstitutionalAdminDb;authorize:typeof authorizeInstitutionalProjectAccess;drafts:Pick<ReturnType<typeof createPandillasReportDraftService>,'read'>};
/** Bounded metadata sample, no retrospective seal, file read or approval. */
export function createPandillasReportR4InputListService(overrides:Partial<Dependencies>={}){
 const deps={database:getInstitutionalAdminDb,authorize:authorizeInstitutionalProjectAccess,drafts:createPandillasReportDraftService(),...overrides};
 return {async list(token:unknown,p:string,v:number){try{
  if(!reportContextId(p)||!Number.isSafeInteger(v)||v<1)throw Error();let actor:string|undefined;
  const access=async()=>{const g=await deps.authorize({sessionToken:token,projectId:p,action:'GENERATE_REPORT'});if(!g.allowed||g.projectId!==p||!reportContextId(g.actor.institutionalUserId)||actor!==undefined&&actor!==g.actor.institutionalUserId)throw Error();actor=g.actor.institutionalUserId;const d=await deps.drafts.read(token,p,actor);if(!d||d.projectId!==p||d.version!==v)throw Error();return reportDraftFieldsKey(d.plan,d.selectedGangIds);};
  const key=await access(),query=()=>deps.database().collection(`projects/${p}/documents`).where('photoAsset.status','==','ACTIVE').limit(11).get(),rows=await query(),original=rows.docs.map(d=>({id:d.id,data:d.data()}));
  const items=original.slice(0,10).filter(({id,data})=>reportContextId(id)&&data.id===id&&data.projectId===p&&isCertifiedR4FinalReview(data)).map(({id,data})=>({reference:{source:'DOCUMENT_PHOTO' as const,id},r4ReviewFingerprint:reviewedMetadataHash(data),reviewedAt:data.validatedAt??data.validationDate??data.multimodalEvidence.validatedAt,currentMetadataVerification:'NOT_PERFORMED' as const}));
  if(await access()!==key||reviewedMetadataHash(original)!==reviewedMetadataHash((await query()).docs.map(d=>({id:d.id,data:d.data()})))||await access()!==key)throw Error();
  return {schemaVersion:'PANDILLAS_R4_INPUT_LIST_V1' as const,projectId:p,draftVersion:v,items,scannedRecords:Math.min(original.length,10),moreAvailable:rows.docs.length>10,complete:false as const,publicationAllowed:false as const};
 }catch{throw Error('REPORT_R4_INPUT_LIST_UNAVAILABLE');}}};
}
