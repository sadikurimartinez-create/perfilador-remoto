import {reportContextId} from './pandillasReportDraftContract';
import {readBoundedReportJson} from './pandillasReportFinalGenerationClient';
export type CertificationReviewIdentity={projectId:string;packageId:string;packageVersion:number;inputHash:string;modelHash:string};
export async function readPackageCertificationStatus(identity:CertificationReviewIdentity,signal:AbortSignal){
 const response=await fetch(`/api/pandillas/report-certification-request?${new URLSearchParams({projectId:identity.projectId,packageId:identity.packageId})}`,{credentials:'same-origin',cache:'no-store',signal});
 const result=await readBoundedReportJson(response,16384);
 if(!response.ok||!result||Object.keys(result).sort().join()!=='inputHash,modelHash,packageId,packageVersion,projectId,requests'||result.projectId!==identity.projectId||result.packageId!==identity.packageId||result.packageVersion!==identity.packageVersion||result.inputHash!==identity.inputHash||result.modelHash!==identity.modelHash||!Array.isArray(result.requests)||result.requests.length>20||result.requests.some((row:any)=>!row||!['certificationId,requestedAt,status','canDecide,certificationId,requestedAt,status'].includes(Object.keys(row).sort().join())||(row.canDecide!==undefined&&typeof row.canDecide!=='boolean')||!reportContextId(row.certificationId)||!['PENDING_CERTIFICATION','CERTIFIED','REJECTED','REVOKED','SUPERSEDED'].includes(row.status)||!Number.isFinite(Date.parse(row.requestedAt)))||new Set(result.requests.map((row:any)=>row.certificationId)).size!==result.requests.length||signal.aborted)throw Error('REPORT_CERTIFICATION_STATUS_UNAVAILABLE');
 return result.requests as Array<{certificationId:string;status:string;requestedAt:string;canDecide?:boolean}>;
}
export async function requestPackageCertification(identity:CertificationReviewIdentity,signal:AbortSignal){
 try{
  if(!reportContextId(identity.projectId)||!reportContextId(identity.packageId)||!Number.isSafeInteger(identity.packageVersion)||identity.packageVersion<1||! /^[a-f0-9]{64}$/.test(identity.inputHash)||! /^[a-f0-9]{64}$/.test(identity.modelHash)||signal.aborted)throw Error();
  const body={projectId:identity.projectId,packageId:identity.packageId,packageVersion:identity.packageVersion,inputHash:identity.inputHash,modelHash:identity.modelHash};
  const response=await fetch('/api/pandillas/report-certification-request',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal});
  const result=await readBoundedReportJson(response,16384);
  if(!response.ok||!result||Object.keys(result).sort().join()!=='certificationId,certified,packageId,projectId,published,status'||result.status!=='PENDING_CERTIFICATION'||result.projectId!==identity.projectId||result.packageId!==identity.packageId||!reportContextId(result.certificationId)||result.certified!==false||result.published!==false||signal.aborted)throw Error();
  return result as {status:'PENDING_CERTIFICATION';certificationId:string;certified:false;published:false};
 }catch{throw Error('REPORT_CERTIFICATION_REQUEST_UNCONFIRMED');}
}
