import 'server-only';
import {getInstitutionalAdminDb} from '@/lib/firebaseAdmin';
import {authorizeInstitutionalProjectAccess} from './institutionalProjectAccessService';
import {createPandillasReportDraftService} from './pandillasReportDraftService';
import {reportContextId,reportDraftFieldsKey} from '@/modules/pandillas/pandillasReportDraftContract';
import {parseReviewedInputRefs} from '@/modules/pandillas/pandillasReportReviewedInputContract';
import {reviewedMetadataHash} from './institutionalEvidenceReviewSeal';
type Dependencies={database:typeof getInstitutionalAdminDb;authorize:typeof authorizeInstitutionalProjectAccess;drafts:Pick<ReturnType<typeof createPandillasReportDraftService>,'read'>};
export function createPandillasReportReviewedInputListService(overrides:Partial<Dependencies>={}){
 const deps={database:getInstitutionalAdminDb,authorize:authorizeInstitutionalProjectAccess,drafts:createPandillasReportDraftService(),...overrides};
 return {async list(token:unknown,p:string,v:number){try{
  if(!reportContextId(p)||!Number.isSafeInteger(v)||v<1)throw Error();let actor:string|undefined;
  const access=async()=>{const g=await deps.authorize({sessionToken:token,projectId:p,action:'GENERATE_REPORT'});if(!g.allowed||g.projectId!==p||!reportContextId(g.actor.institutionalUserId)||actor!==undefined&&actor!==g.actor.institutionalUserId)throw Error();actor=g.actor.institutionalUserId;const d=await deps.drafts.read(token,p,actor);if(!d||d.projectId!==p||d.version!==v)throw Error();return reportDraftFieldsKey(d.plan,d.selectedGangIds);};
  const key=await access(),query=()=>deps.database().collection(`projects/${p}/institutionalEvidenceReviewSeals`).where('action','==','APPROVE').limit(11).get(),rows=await query();
  const original=rows.docs.map(d=>[d.id,d.data()]);
  const items=rows.docs.slice(0,10).map(row=>{const s=row.data(),reference=parseReviewedInputRefs([{source:s.source,id:s.entityId}])[0];if(s.schemaVersion!=='INSTITUTIONAL_EVIDENCE_REVIEW_SEAL_V1'||s.projectId!==p||s.sealId!==row.id||!/^[a-f0-9]{64}$/.test(s.sealId)||!/^[a-f0-9]{64}$/.test(s.metadataHash)||s.action!=='APPROVE'||s.publicationAllowed!==false||typeof s.reviewedAt!=='string'||!Number.isFinite(Date.parse(s.reviewedAt)))throw Error();return {reference,sealId:s.sealId,reviewedAt:s.reviewedAt,currentMetadataVerification:'NOT_PERFORMED' as const};});
  if(await access()!==key||reviewedMetadataHash(original)!==reviewedMetadataHash((await query()).docs.map(d=>[d.id,d.data()]))||await access()!==key)throw Error();
  return {schemaVersion:'PANDILLAS_REVIEWED_INPUT_LIST_V1' as const,projectId:p,draftVersion:v,items,moreAvailable:rows.docs.length>10,complete:false as const,publicationAllowed:false as const};
 }catch{throw Error('REPORT_REVIEWED_INPUT_LIST_UNAVAILABLE');}}};
}
