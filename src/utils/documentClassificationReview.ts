import {accessClassification,type AccessClassification,type DocumentModule} from './documentGovernance';

export const DOCUMENT_CLASSIFICATION_REVIEW_POLICY='INSTITUTIONAL_INFORMATION_CLASSIFICATION_20261127_V1';
export type ClassificationReviewModule=Extract<DocumentModule,'Per'|'Geo'|'Inu'>;
export function requiresAiDocumentClassification(module:DocumentModule):module is ClassificationReviewModule{return ['Per','Geo','Inu'].includes(module);}
export type DocumentClassificationReview={
 schema:'DOCUMENT_CLASSIFICATION_REVIEW_V1';policy:typeof DOCUMENT_CLASSIFICATION_REVIEW_POLICY;policySha256:string;
 decisionId:string;proposalId:string;inputFingerprint:string;
 proposedClassification:AccessClassification;proposedReason:string;finalClassification:AccessClassification;finalReason:string;
 mode:'ACCEPT'|'RECLASSIFY';validatedBy:string;validatedAt:string;model:string;provider:string;
};
export function classificationReason(value:unknown){
 if(typeof value!=='string')throw Error('CLASSIFICATION_REASON_REQUIRED');
 const reason=value.trim().normalize('NFC');if(reason.length<10||reason.length>600||/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(reason))throw Error('CLASSIFICATION_REASON_REQUIRED');
 return reason;
}
export function parseClassificationProposal(raw:unknown,sourceIds:string[]){
 const v=raw as any,classification=accessClassification(v?.classification),reason=classificationReason(v?.reason),allowed=new Set(sourceIds);
 if(!Array.isArray(v?.sourceIds)||!v.sourceIds.length||v.sourceIds.some((id:unknown)=>typeof id!=='string'||!allowed.has(id))||!Array.isArray(v.limitations)||v.limitations.length>10||v.limitations.some((s:unknown)=>typeof s!=='string'||s.length>400))throw Error('CLASSIFICATION_PROPOSAL_INVALID');
 return {classification,reason,sourceIds:[...new Set(v.sourceIds)] as string[],limitations:v.limitations as string[]};
}
export function assertClassificationReview(v:unknown):asserts v is DocumentClassificationReview{
 const r=v as DocumentClassificationReview;
 if(!r||r.schema!=='DOCUMENT_CLASSIFICATION_REVIEW_V1'||r.policy!==DOCUMENT_CLASSIFICATION_REVIEW_POLICY||!/^[a-f0-9]{64}$/.test(r.policySha256)||!/^[a-f0-9-]{36}$/.test(r.decisionId)||!/^[a-f0-9]{64}$/.test(r.proposalId)||!/^[a-f0-9]{64}$/.test(r.inputFingerprint)||!r.validatedBy||!Number.isFinite(Date.parse(r.validatedAt))||!r.model||!r.provider||!['ACCEPT','RECLASSIFY'].includes(r.mode))throw Error('CLASSIFICATION_REVIEW_INVALID');
 accessClassification(r.proposedClassification);accessClassification(r.finalClassification);classificationReason(r.proposedReason);classificationReason(r.finalReason);
 if(r.mode==='ACCEPT'&&(r.proposedClassification!==r.finalClassification||r.proposedReason!==r.finalReason))throw Error('CLASSIFICATION_REVIEW_INVALID');
}

export function sameClassificationReviewContent(a:unknown,b:unknown){try{assertClassificationReview(a);assertClassificationReview(b);return (['policy','policySha256','proposalId','inputFingerprint','proposedClassification','proposedReason','finalClassification','finalReason','mode','validatedBy','model','provider'] as const).every(key=>a[key]===b[key]);}catch{return false;}}
