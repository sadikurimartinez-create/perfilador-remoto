import {reportContextId} from './pandillasReportDraftContract';
import {readBoundedReportJson} from './pandillasReportFinalGenerationClient';
import {canonicalSemanticValue} from '@/utils/institutionalDocumentSemanticIntegrity';
export async function requestReportPackageReview(projectId:string,packageId:string,signal:AbortSignal){try{
 if(!reportContextId(projectId)||!reportContextId(packageId))throw Error();
 const response=await fetch(`/api/pandillas/report-package-review?${new URLSearchParams({projectId,packageId})}`,{credentials:'same-origin',cache:'no-store',signal});
 const b=await readBoundedReportJson(response,3*1024*1024);
 if(!response.ok||!b||Object.keys(b).sort().join()!=='certificationGranted,currentSourceMatchesSnapshot,documentArtifactHash,documentArtifactReference,generatedAt,inputHash,institutionalDocumentModel,institutionalReportInput,modelHash,packageId,packageVersion,projectId,publicationGranted,schemaVersion,scope'
  ||b.schemaVersion!=='INSTITUTIONAL_REPORT_REVIEW_CONTEXT_V1'||b.projectId!==projectId||b.packageId!==packageId||!Number.isSafeInteger(b.packageVersion)||b.packageVersion<1
  ||!Number.isFinite(Date.parse(b.generatedAt))||b.certificationGranted!==false||b.publicationGranted!==false||typeof b.currentSourceMatchesSnapshot!=='boolean'
  ||! /^[a-f0-9]{64}$/.test(b.inputHash)||! /^[a-f0-9]{64}$/.test(b.modelHash)||!/^sha256:[a-f0-9]{64}$/.test(b.documentArtifactHash)
  ||typeof b.documentArtifactReference!=='string'||!b.documentArtifactReference.startsWith(`projects/${projectId}/reports/${packageId}/v${b.packageVersion}/`)
  ||!b.scope||Object.keys(b.scope).sort().join()!=='contentFingerprint,draftVersion,kind,originalSourceFingerprint'||b.scope.kind!=='SELECTED_EXISTING_FINAL_INPUTS_ONLY'
  ||!Number.isSafeInteger(b.scope.draftVersion)||b.scope.draftVersion<1||! /^[a-f0-9]{64}$/.test(b.scope.contentFingerprint)||!/^sha256:[a-f0-9]{64}$/.test(b.scope.originalSourceFingerprint)
  ||b.institutionalReportInput?.projectId!==projectId||b.institutionalDocumentModel?.technicalMetadata?.sourceProjectId!==projectId||!Array.isArray(b.institutionalDocumentModel.sections)||b.institutionalDocumentModel.sections.length>40
  ||b.institutionalDocumentModel.sections.some((s:any)=>!s||typeof s.title!=='string'||s.title.length>500||!Array.isArray(s.content)||s.content.length>500||s.content.some((p:unknown)=>typeof p!=='string'||p.length>100000)))throw Error();
 const filename=b.documentArtifactReference.slice(`projects/${projectId}/reports/${packageId}/v${b.packageVersion}/`.length);
 if(!/^[^\\/\x00-\x1f\x7f<>:"|?*]{1,180}\.docx$/i.test(filename))throw Error();
 const digest=async(value:unknown)=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(canonicalSemanticValue(value))))).map(v=>v.toString(16).padStart(2,'0')).join('');
 if(await digest(b.institutionalReportInput)!==b.inputHash||await digest(b.institutionalDocumentModel)!==b.modelHash||signal.aborted)throw Error();
 return b as {projectId:string;packageId:string;packageVersion:number;inputHash:string;modelHash:string;generatedAt:string;currentSourceMatchesSnapshot:boolean;institutionalDocumentModel:{sections:Array<{title:string;content:string[]}>}};
 }catch{throw Error('REPORT_REVIEW_CONTEXT_UNAVAILABLE');}}
