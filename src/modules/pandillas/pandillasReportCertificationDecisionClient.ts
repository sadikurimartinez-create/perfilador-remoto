import type {CertificationReviewIdentity} from './pandillasReportCertificationRequestClient';
import {reportContextId} from './pandillasReportDraftContract';
import {readBoundedReportJson} from './pandillasReportFinalGenerationClient';
export async function decidePackageCertification(identity:CertificationReviewIdentity,certificationId:string,action:'CERTIFY'|'REJECT_CERTIFICATION',reason:string,signal:AbortSignal){try{
 if(!reportContextId(identity.projectId)||!reportContextId(identity.packageId)||!reportContextId(certificationId)||!['CERTIFY','REJECT_CERTIFICATION'].includes(action)||typeof reason!=='string'||reason.length>4000||(action==='CERTIFY'?reason!=='':!reason.trim())||signal.aborted)throw Error();
 const body={projectId:identity.projectId,packageId:identity.packageId,packageVersion:identity.packageVersion,inputHash:identity.inputHash,modelHash:identity.modelHash,certificationId,action,reason};
 const response=await fetch('/api/pandillas/report-certification-decision',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal});
 const result=await readBoundedReportJson(response,16384),certified=action==='CERTIFY';
 if(!response.ok||!result||Object.keys(result).sort().join()!=='certificationId,certified,packageId,projectId,published,status'||result.projectId!==identity.projectId||result.packageId!==identity.packageId||!reportContextId(result.certificationId)||result.status!==(certified?'CERTIFIED':'REJECTED')||result.certified!==certified||result.published!==false||signal.aborted)throw Error();
 return result as {status:'CERTIFIED'|'REJECTED';certified:boolean;published:false};
 }catch{throw Error('REPORT_CERTIFICATION_DECISION_UNCONFIRMED');}}
