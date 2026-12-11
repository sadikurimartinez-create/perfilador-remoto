import 'server-only';
import {createInstitutionalReportReviewContextService} from './institutionalReportReviewContextService';
import {authorizeInstitutionalProjectAccess} from './institutionalProjectAccessService';
import {getInstitutionalAdminDb} from '@/lib/firebaseAdmin';
import {reportContextId} from '@/modules/pandillas/pandillasReportDraftContract';
const statuses=['PENDING_CERTIFICATION','CERTIFIED','REJECTED','REVOKED','SUPERSEDED'];
export function createPandillasReportCertificationStatusService(overrides:Partial<{
 read:ReturnType<typeof createInstitutionalReportReviewContextService>['read'];
 authorize:typeof authorizeInstitutionalProjectAccess;
 list:(projectId:string,reference:string)=>Promise<any[]>;
}>={}){
 const deps={read:createInstitutionalReportReviewContextService().read,authorize:authorizeInstitutionalProjectAccess,
  list:async(p:string,reference:string)=>(await getInstitutionalAdminDb().collection('projects').doc(p).collection('reportCertifications').where('documentArtifactReference','==',reference).limit(21).get()).docs.map(doc=>doc.data()),...overrides};
 return {async read(token:unknown,projectId:string,packageId:string){
  if(!reportContextId(projectId)||!reportContextId(packageId))throw Error('REPORT_CERTIFICATION_STATUS_UNAVAILABLE');
  const context=await deps.read(token,projectId,packageId);
  const rows=await deps.list(projectId,context.documentArtifactReference);
  if(rows.length>20)throw Error('REPORT_CERTIFICATION_STATUS_UNAVAILABLE');
  const requests=rows.map(row=>{
   const recordedAt=row.requestedAt??row.certifiedAt;
   if(row.projectId!==projectId||row.documentArtifactReference!==context.documentArtifactReference||row.documentArtifactHash!==context.documentArtifactHash||!reportContextId(row.certificationId)||!statuses.includes(row.status)||!Number.isFinite(Date.parse(recordedAt)))throw Error('REPORT_CERTIFICATION_STATUS_UNAVAILABLE');
   return {certificationId:row.certificationId,status:row.status,requestedAt:recordedAt};
  }).sort((a,b)=>b.requestedAt.localeCompare(a.requestedAt));
  if(new Set(requests.map(row=>row.certificationId)).size!==requests.length)throw Error('REPORT_CERTIFICATION_STATUS_UNAVAILABLE');
  const grant=await deps.authorize({sessionToken:token,projectId,action:'GENERATE_REPORT'});
  if(!grant.allowed||grant.projectId!==projectId)throw Error('REPORT_CERTIFICATION_STATUS_UNAVAILABLE');
  return {projectId,packageId,packageVersion:context.packageVersion,inputHash:context.inputHash,modelHash:context.modelHash,requests:requests.map(row=>({...row,canDecide:row.status==='PENDING_CERTIFICATION'&&context.currentSourceMatchesSnapshot===true&&['ADMIN','SUPER_ADMIN'].includes(grant.actor?.role)}))};
 }};
}
