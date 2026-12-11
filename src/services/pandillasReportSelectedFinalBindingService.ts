import 'server-only';
import {createPandillasReportFinalSourceService} from './pandillasReportFinalSourceService';
import {reviewedMetadataHash} from './institutionalEvidenceReviewSeal';
import {parseReviewedInputRefs} from '@/modules/pandillas/pandillasReportReviewedInputContract';
import type {SelectedFinalBindingStatus as Status} from '@/modules/pandillas/pandillasReportSelectedFinalBindingContract';
import type {assessSelectedInstitutionalContracts} from './pandillasReportSelectedInstitutionalContracts';
import {isCertifiedR4FinalReview} from '@/utils/certifiedR4PhotoReview';

type Assessment=ReturnType<typeof assessSelectedInstitutionalContracts>;
/** Links to existing institutional input only. Never creates/adopts evidence,
 * supplies missing native IDs or authenticates origin from metadata alone. */
export function createPandillasReportSelectedFinalBindingService(overrides:Partial<{
 finalSource:Pick<ReturnType<typeof createPandillasReportFinalSourceService>,'prepare'>;
}>={}){
 const finalSource=overrides.finalSource??createPandillasReportFinalSourceService();
 return {async inspect(token:unknown,projectId:string,version:number,actorId:string,assessment:Assessment){try{
  if(assessment?.schemaVersion!=='PANDILLAS_SELECTED_INSTITUTIONAL_CONTRACTS_V1'||assessment.publicationAllowed!==false||!Array.isArray(assessment.assessments)||!assessment.assessments.length)throw Error();
  const refs=parseReviewedInputRefs(assessment.assessments.map(a=>a.reference));
  const needsNative=refs.some(r=>r.source==='STREETVIEW_FINDING');
  const final=needsNative?await finalSource.prepare(token,projectId,version,actorId,{includeNativeReviewSources:true}):await finalSource.prepare(token,projectId,version,actorId);
  if(final.projectId!==projectId||final.draftVersion!==version||final.scope!=='AUTHORIZED_PROJECT_ALL_ADMITTED_INPUTS'||final.publicationAllowed!==false)throw Error();
  if(final.status==='BOUND_FOR_GOVERNED_GENERATION'&&(final.source.projectId!==projectId||final.source.actor.uid!==`user:${actorId}`||final.input.projectId!==projectId||final.input.certified!==false||final.input.published!==false))throw Error();
  const items=assessment.assessments.map(a=>{
   const result=(status:Status)=>({reference:{...a.reference},status});
   if(final.status==='BLOCKED')return result('FINAL_PROJECT_INPUT_NOT_READY');
   if(a.reference.source==='STREETVIEW_FINDING')return result('FINDING_SUPPORT_NOT_BOUND');
   // Each photo channel retains its own provenance contract and native store.
   if(!['PHOTO','DOCUMENT_PHOTO'].includes(a.reference.source))return result('CHANNEL_NOT_BOUND');
   if(a.itemType!=='EVIDENCE'||a.originalBytesVerified!==true||a.selectedLineageMatched!==true||a.nativeValidationStatus!=='APPROVED'
    ||!['ELIGIBLE','ELIGIBLE_WITH_DISCLOSURE'].includes(a.nativeEligibility)||a.nativeRole!=='INSTITUTIONAL_FACT'
    ||(a.reference.source==='PHOTO'?a.nativeSourceContract?.status!=='CONTRACT_ELIGIBLE':a.nativeDocumentReviewContract!=='EXISTING_CERTIFIED_R4_FINAL_REVIEW'))return result('SELECTED_CONTRACT_INCOMPLETE');
   if(!Array.isArray(a.nativeFieldNames)||!a.nativeFieldNames.length||a.nativeFieldNames.length>128||new Set(a.nativeFieldNames).size!==a.nativeFieldNames.length
    ||a.nativeFieldNames.some(k=>typeof k!=='string'||!k||k.length>200)||!/^[a-f0-9]{64}$/.test(a.nativeMetadataHash))throw Error();
   const matches=(record:any)=>record&&a.nativeFieldNames.every(k=>Object.hasOwn(record,k))&&reviewedMetadataHash(Object.fromEntries(a.nativeFieldNames.map(k=>[k,record[k]])))===a.nativeMetadataHash;
   const channel=final.source.project[a.reference.source==='PHOTO'?'album':'documents'];if(channel!==undefined&&!Array.isArray(channel))throw Error();
   const native=(channel??[]).filter((r:any)=>r?.id===a.reference.id&&!r.deleted&&!r.lifecycleDeletionPending&&r.estado!=='ARCHIVADO'&&r.status!=='ARCHIVADO');
   if(native.length!==1||!matches(native[0]))return result('PERSISTED_FIELDS_NOT_MATCHED');
   if(a.reference.source==='DOCUMENT_PHOTO'&&(native[0].projectId!==projectId||!isCertifiedR4FinalReview(native[0])))return result('SELECTED_CONTRACT_INCOMPLETE');
   const candidates=final.input.evidence.filter(r=>r?.id===a.reference.id);
   if(!candidates.length)return result('FINAL_EVIDENCE_NOT_FOUND');
   if(candidates.length!==1)return result('FINAL_EVIDENCE_AMBIGUOUS');
   const record=candidates[0];
   if(!matches(record)||record.deleted||record.lifecycleDeletionPending||(a.reference.source==='DOCUMENT_PHOTO'&&!isCertifiedR4FinalReview(record))||!['ELIGIBLE','ELIGIBLE_WITH_DISCLOSURE'].includes(record.publicationEligibility?.eligibility)
    ||record.publicationEligibility?.role!=='INSTITUTIONAL_FACT')return result('FINAL_EVIDENCE_CHANGED');
   return result('MATCHED_EXISTING_ELIGIBLE_EVIDENCE');
  });
  if(final.status==='BOUND_FOR_GOVERNED_GENERATION')for(let index=0;index<assessment.assessments.length;index++){
   const a=assessment.assessments[index];if(a.reference.source!=='STREETVIEW_FINDING')continue;
   const bind=():Status=>{
    if(a.itemType!=='FINDING'||a.originalBytesVerified!==true||a.selectedLineageMatched!==true||a.nativeValidationStatus!=='APPROVED'
     ||!['ELIGIBLE','ELIGIBLE_WITH_DISCLOSURE'].includes(a.nativeEligibility)||a.nativeRole!=='INSTITUTIONAL_FACT')return 'SELECTED_CONTRACT_INCOMPLETE';
    if(!Array.isArray(a.nativeFieldNames)||!a.nativeFieldNames.length||a.nativeFieldNames.length>128||new Set(a.nativeFieldNames).size!==a.nativeFieldNames.length
     ||a.nativeFieldNames.some(k=>typeof k!=='string'||!k||k.length>200)||!/^[a-f0-9]{64}$/.test(a.nativeMetadataHash))throw Error();
    const matches=(record:any)=>record&&a.nativeFieldNames.every(k=>Object.hasOwn(record,k))&&reviewedMetadataHash(Object.fromEntries(a.nativeFieldNames.map(k=>[k,record[k]])))===a.nativeMetadataHash;
    const rows=final.source.nativeReviewSources?.streetviewFindings;
    if(!Array.isArray(rows))return 'CHANNEL_NOT_BOUND';
    const native=rows.filter(row=>row.locatorId===a.reference.id&&row.record&&!row.record.deleted&&!row.record.lifecycleDeletionPending&&row.record.estado!=='ARCHIVADO'&&row.record.status!=='ARCHIVADO');
    if(native.length!==1||!matches(native[0].record))return 'PERSISTED_FIELDS_NOT_MATCHED';
    const record=native[0].record,id=record.findingId,declared=record.supportingEvidenceIds,links=a.selectedFindingSupportLinks;
    if(typeof id!=='string'||!id.trim()||id.trim()!==id||id.length>1500||!Array.isArray(declared)||!declared.length||declared.some((value:unknown)=>typeof value!=='string'||!value.trim()))return 'SELECTED_CONTRACT_INCOMPLETE';
    if(!Array.isArray(links)||!links.length||links.length>10||new Set(links.map(link=>link.declaredEvidenceId)).size!==links.length||new Set(links.map(link=>link.reference.source+':'+link.reference.id)).size!==links.length
     ||new Set(declared).size!==declared.length||declared.length!==links.length||declared.some((value:string)=>!links.some(link=>link.declaredEvidenceId===value)))return 'FINDING_SUPPORT_NOT_BOUND';
    for(const link of links){
     const support=assessment.assessments.filter(s=>s.reference.source===link.reference.source&&s.reference.id===link.reference.id);
     const bound=items.filter(item=>item.reference.source===link.reference.source&&item.reference.id===link.reference.id);
     if(!['PHOTO','DOCUMENT_PHOTO'].includes(link.reference.source)||support.length!==1||bound.length!==1||bound[0].status!=='MATCHED_EXISTING_ELIGIBLE_EVIDENCE'
      ||!support[0].verifiedOriginal||support[0].verifiedOriginal.sha256!==link.sha256||support[0].verifiedOriginal.generation!==link.generation
      ||!/^[a-f0-9]{64}$/.test(link.sha256)||! /^[1-9][0-9]{0,29}$/.test(link.generation))return 'FINDING_SUPPORT_NOT_BOUND';
    }
    const candidates=final.input.findings.filter(f=>f?.findingId===id);
    if(!candidates.length)return 'FINAL_FINDING_NOT_FOUND';if(candidates.length!==1)return 'FINAL_FINDING_AMBIGUOUS';
    const finding=candidates[0];
    if(!matches(finding)||finding.deleted||finding.lifecycleDeletionPending||!['ELIGIBLE','ELIGIBLE_WITH_DISCLOSURE'].includes(finding.publicationEligibility?.eligibility)
     ||finding.publicationEligibility?.role!=='INSTITUTIONAL_FACT')return 'FINAL_FINDING_CHANGED';
    return 'MATCHED_EXISTING_ELIGIBLE_FINDING';
   };
   items[index]={reference:{...a.reference},status:bind()};
  }
  if(final.status==='BOUND_FOR_GOVERNED_GENERATION')await final.revalidate();
  return {schemaVersion:'PANDILLAS_SELECTED_FINAL_BINDING_V1' as const,projectId,draftVersion:version,scope:'SELECTED_EXISTING_FINAL_INPUTS_ONLY' as const,
   items,allMatchedExistingEligibleInput:items.length===refs.length&&items.every(i=>['MATCHED_EXISTING_ELIGIBLE_EVIDENCE','MATCHED_EXISTING_ELIGIBLE_FINDING'].includes(i.status)),
   independentOriginAuthentication:false as const,newAdmissionsCreated:0 as const,selectionPromoted:false as const,publicationAllowed:false as const};
 }catch{throw Error('REPORT_SELECTED_FINAL_BINDING_UNAVAILABLE');}}};
}
