import 'server-only';
import {createHash} from 'crypto';
import type {EvidenceReviewSource} from '@/utils/institutionalEvidenceReview';
import type {HumanValidationAction} from '@/utils/humanValidationPolicy';
import {reportContextId} from '@/modules/pandillas/pandillasReportDraftContract';
const fail=():never=>{throw Error('EVIDENCE_REVIEW_SEAL_INVALID');};
const sha=(value:string)=>createHash('sha256').update(value).digest('hex');
/** Fingerprint of stored JSON metadata, not a file hash or forensic verification. */
export function reviewedMetadataHash(value:unknown):string {
 const text=JSON.stringify(value);if(typeof text!=='string'||Buffer.byteLength(text)>2*1024*1024) return fail();
 const canonical=(v:any):string=>Array.isArray(v)?'['+v.map(canonical).join(',')+']':v&&typeof v==='object'?'{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+canonical(v[k])).join(',')+'}':JSON.stringify(v);
 return sha(canonical(JSON.parse(text)));
}
export interface EvidenceReviewSeal {
 schemaVersion:'INSTITUTIONAL_EVIDENCE_REVIEW_SEAL_V1';sealId:string;projectId:string;
 source:EvidenceReviewSource;entityId:string;action:HumanValidationAction;
 actorId:string;reviewedAt:string;metadataHash:string;publicationAllowed:false;
}
export function buildEvidenceReviewSeal(input:Omit<EvidenceReviewSeal,'schemaVersion'|'metadataHash'|'publicationAllowed'>,record:any):EvidenceReviewSeal {
 const status={APPROVE:'APPROVED',REJECT:'REJECTED',RETURN_FOR_REANALYSIS:'RETURNED_FOR_REANALYSIS'}[input.action];
 if(!/^[a-f0-9]{64}$/.test(input.sealId)||!reportContextId(input.projectId)||!reportContextId(input.entityId)||!reportContextId(input.actorId)
  ||!['PHOTO','DOCUMENT_PHOTO','TACTICAL_STREET_VIEW','STREETVIEW_FINDING'].includes(input.source)||!status||!Number.isFinite(Date.parse(input.reviewedAt))
  ||!record||record.institutionalReviewSealId!==input.sealId||record.validationSource!=='ADR_020_24_HUMAN_ACTION'||record.humanValidationStatus!==status
  ||record.validatedBy?.id!==input.actorId||record.validatedAt!==input.reviewedAt
  ||record.projectId!==undefined&&record.projectId!==input.projectId||record.expedienteId!==undefined&&record.expedienteId!==input.projectId) return fail();
 return {schemaVersion:'INSTITUTIONAL_EVIDENCE_REVIEW_SEAL_V1',...input,metadataHash:reviewedMetadataHash(record),publicationAllowed:false};
}
export function inspectEvidenceReviewSeal(value:unknown,record:unknown,projectId:string,source:EvidenceReviewSource,entityId:string):EvidenceReviewSeal {
 try{const r=value as EvidenceReviewSeal;if(r.projectId!==projectId||r.source!==source||r.entityId!==entityId)fail();
  const expected=buildEvidenceReviewSeal({sealId:r.sealId,projectId,source,entityId,action:r.action,actorId:r.actorId,reviewedAt:r.reviewedAt},record);
  if(reviewedMetadataHash(r)!==reviewedMetadataHash(expected))fail();return expected;
 }catch{return fail();}
}
