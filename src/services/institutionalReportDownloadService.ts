import 'server-only';
import {authorizeInstitutionalProjectAccess} from './institutionalProjectAccessService';
import {AdminInstitutionalReportPackageRepository} from './institutionalReportAdminRepository';
import {getInstitutionalAdminBucket} from '@/lib/firebaseAdmin';
import {isCompleteInstitutionalReportPackage} from './institutionalReportPackageService';
import {validAuthorizationId} from './institutionalAuthorizationProjectionService';
import {authorizePerfiladorWa5V1Download} from './perfiladorWa5V1ProductPackage';
export async function authorizeStoredReportDownload(token:string,input:{projectId:string;packageId:string;format:'PDF'|'WORD'|'ZIP';product?:'EXECUTIVE'|'TECHNICAL'},deps={authorize:authorizeInstitutionalProjectAccess,repository:()=>new AdminInstitutionalReportPackageRepository(),bucket:getInstitutionalAdminBucket,now:Date.now}){
 if(!token||!validAuthorizationId(input.projectId)||!validAuthorizationId(input.packageId)||!['PDF','WORD','ZIP'].includes(input.format)||input.product!==undefined&&!['EXECUTIVE','TECHNICAL'].includes(input.product)||input.format==='ZIP'&&input.product!=='TECHNICAL')throw Error('REPORT_DOWNLOAD_INVALID');
 const access=await deps.authorize({sessionToken:token,projectId:input.projectId,action:'READ'});if(!access.allowed)throw Error('REPORT_DOWNLOAD_DENIED');
 const v1=input.format==='ZIP'?null:await authorizePerfiladorWa5V1Download(token,{...input,format:input.format});if(v1)return v1;
 const manifest=await deps.repository().get(input.projectId,input.packageId);if(!manifest||manifest.projectId!==input.projectId||manifest.packageId!==input.packageId||!isCompleteInstitutionalReportPackage(manifest))throw Error('REPORT_DOWNLOAD_UNAVAILABLE');
 // These are internal review copies. Official deliveries use the cycle endpoint,
 // with recipient, handling, authorization and a download audit record.
 if(manifest.analyticalCycleBinding){
  const supervisor=['ADMIN','SUPER_ADMIN'].includes(access.actor.role);
  if(input.product==='TECHNICAL'&&!supervisor||!supervisor&&manifest.generatedBy.uid!=='user:'+access.actor.institutionalUserId)throw Error('REPORT_DOWNLOAD_DENIED');
 }
 const artifact=input.format==='ZIP'?manifest.artifacts.technicalData:input.product==='TECHNICAL'?(input.format==='PDF'?manifest.artifacts.technicalAnnexPdf!:manifest.artifacts.technicalAnnex):(input.format==='PDF'?manifest.artifacts.executivePdf!:manifest.artifacts.executiveReport);
 if(!artifact)throw Error('REPORT_DOWNLOAD_UNAVAILABLE');
 const file=deps.bucket().file(artifact.storagePath),[metadata]=await file.getMetadata();
 if(Number(metadata.size)!==artifact.sizeBytes||metadata.metadata?.sha256!==artifact.sha256)throw Error('REPORT_PACKAGE_INTEGRITY_VIOLATION');
 const mime=input.format==='ZIP'?'application/zip':input.format==='PDF'?'application/pdf':'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
 const filename=artifact.filename.replace(/[^A-Za-z0-9._-]/g,'_');const [url]=await file.getSignedUrl({version:'v4',action:'read',expires:deps.now()+300000,responseType:mime,responseDisposition:'attachment; filename="'+filename+'"'});
 return {url,filename,format:input.format,sizeBytes:artifact.sizeBytes};
}
