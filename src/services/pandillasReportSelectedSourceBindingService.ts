import 'server-only';
import {resolveAuthorizedInstitutionalReportSource} from './institutionalReportSourceService';
import {reviewedMetadataHash} from './institutionalEvidenceReviewSeal';
import {parseReviewedInputRefs} from '@/modules/pandillas/pandillasReportReviewedInputContract';
import {reportContextId} from '@/modules/pandillas/pandillasReportDraftContract';
import type {assessSelectedInstitutionalContracts} from './pandillasReportSelectedInstitutionalContracts';
import type {ReviewedInputRef} from '@/modules/pandillas/pandillasReportReviewedInputContract';

type Assessment=ReturnType<typeof assessSelectedInstitutionalContracts>;
/** Persistence correspondence only. Normalized fields are never substituted
 * for a missing native ID, approval, origin or authority. No model promotion. */
export function createPandillasReportSelectedSourceBindingService(overrides:Partial<{resolve:typeof resolveAuthorizedInstitutionalReportSource}>={}){
 const resolve=overrides.resolve??resolveAuthorizedInstitutionalReportSource;
 return {async inspect(token:unknown,projectId:string,actorId:string,assessment:Assessment){try{
  if(!reportContextId(projectId)||!reportContextId(actorId)||assessment?.schemaVersion!=='PANDILLAS_SELECTED_INSTITUTIONAL_CONTRACTS_V1'||assessment.publicationAllowed!==false||!Array.isArray(assessment.assessments)||!assessment.assessments.length)throw Error();
  parseReviewedInputRefs(assessment.assessments.map(a=>a.reference));
  const needsNative=assessment.assessments.some(a=>['STREETVIEW_FINDING','TACTICAL_STREET_VIEW'].includes(a.reference.source));
  const sourceRequest={projectId,sessionToken:token,...(needsNative?{includeNativeReviewSources:true}:{})};
  const rowsFor=(s:Awaited<ReturnType<typeof resolve>>,ref:ReviewedInputRef):Array<{locatorId:string;record:any}>|null=>{
   const channel=ref.source==='PHOTO'?'album':ref.source==='DOCUMENT_PHOTO'?'documents':null;
   let rows:Array<{locatorId:string;record:any}>;
   if(channel){const records=s.project[channel];if(records!==undefined&&!Array.isArray(records))throw Error();rows=(records??[]).map((record:any)=>({locatorId:record?.id,record}));}
   else{if(!s.nativeReviewSources)return null;const records=ref.source==='STREETVIEW_FINDING'?s.nativeReviewSources.streetviewFindings:s.nativeReviewSources.tacticalStreetViews;if(!Array.isArray(records)||records.some(r=>typeof r?.locatorId!=='string'||!r.record||typeof r.record!=='object'))throw Error();rows=records;}
   return rows.filter(({record:r})=>r&&!r.deleted&&!r.lifecycleDeletionPending&&r.estado!=='ARCHIVADO'&&r.status!=='ARCHIVADO');
  };
  const check=(s:Awaited<ReturnType<typeof resolve>>)=>{if(s.projectId!==projectId||s.actor.uid!==`user:${actorId}`||s.action!=='GENERATE_REPORT'||!/^sha256:[a-f0-9]{64}$/.test(s.sourceFingerprint))throw Error();};
  const source=await resolve(sourceRequest);check(source);
  const items=assessment.assessments.map(a=>{
   if(!Array.isArray(a.nativeFieldNames)||!a.nativeFieldNames.length||a.nativeFieldNames.length>128||new Set(a.nativeFieldNames).size!==a.nativeFieldNames.length||a.nativeFieldNames.some(k=>typeof k!=='string'||!k||k.length>200)||!/^[a-f0-9]{64}$/.test(a.nativeMetadataHash))throw Error();
   const rows=rowsFor(source,a.reference);if(!rows)return {reference:a.reference,status:'CHANNEL_NOT_PROJECTED' as const};
   const matches=rows.filter(r=>r.locatorId===a.reference.id).map(r=>r.record);
   if(matches.length>1)throw Error();if(!matches.length)return {reference:a.reference,status:'NOT_FOUND_IN_AUTHORIZED_PROJECTION' as const};
   const record=matches[0],complete=a.nativeFieldNames.every(k=>Object.hasOwn(record,k)),projected=Object.fromEntries(a.nativeFieldNames.map(k=>[k,record[k]]));
   return {reference:a.reference,status:complete&&reviewedMetadataHash(projected)===a.nativeMetadataHash?'MATCHED_PERSISTED_FIELDS' as const:'NORMALIZED_OR_CHANGED_FIELDS' as const};
  });
  // Compare selected fields only; do not duplicate/hash the complete dossier
  // through the bounded metadata helper. The source fingerprint covers it.
  const selectionHash=(s:typeof source)=>reviewedMetadataHash(assessment.assessments.map(a=>{
   const rows=rowsFor(s,a.reference);return [a.reference,rows?rows.filter(r=>r.locatorId===a.reference.id).map(({record:r})=>Object.fromEntries(a.nativeFieldNames.filter(k=>Object.hasOwn(r,k)).map(k=>[k,r[k]]))):null];
  }));
  const initialHash=selectionHash(source),fresh=await resolve(sourceRequest);check(fresh);if(fresh.sourceFingerprint!==source.sourceFingerprint||selectionHash(fresh)!==initialHash)throw Error();
  return {schemaVersion:'PANDILLAS_SELECTED_SOURCE_BINDING_V1' as const,projectId,scope:'AUTHORIZED_PROJECT_PROJECTION_ONLY' as const,sourceFingerprint:source.sourceFingerprint,items,
   allSelectedMatched:items.every(i=>i.status==='MATCHED_PERSISTED_FIELDS'),sourceAuthorityVerified:false as const,admissionGranted:false as const,publicationAllowed:false as const};
 }catch{throw Error('REPORT_SELECTED_SOURCE_BINDING_UNAVAILABLE');}}};
}
