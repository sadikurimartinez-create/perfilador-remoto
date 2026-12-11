import 'server-only';
import {createHash} from 'crypto';
import type {Firestore} from 'firebase-admin/firestore';
import {getInstitutionalAdminDb} from '@/lib/firebaseAdmin';
import {authorizeInstitutionalProjectAccess} from '@/services/institutionalProjectAccessService';
import {canonicalSemanticValue} from '@/utils/institutionalDocumentSemanticIntegrity';
import {isAnalysisObjective,type AnalysisObjective} from '@/types/analysisObjective';
type Dependencies={database:()=>Firestore;authorize:typeof authorizeInstitutionalProjectAccess};
const digest=(value:unknown)=>createHash('sha256').update(canonicalSemanticValue(value)).digest('hex');
function checked(record:unknown,projectId:string):AnalysisObjective{
 if(!isAnalysisObjective(record,projectId))throw Error('ANALYSIS_OBJECTIVE_RECORD_INVALID');
 const {contentSha256,...body}=record;if(digest(body)!==contentSha256)throw Error('ANALYSIS_OBJECTIVE_INTEGRITY_FAILED');
 return record;
}
/** Internal reader, called only after the caller authorizes access. Root project fields are not authoritative. */
export async function readPersistedAnalysisObjective(projectId:string,database:Firestore=getInstitutionalAdminDb()):Promise<AnalysisObjective|null>{
 const project=database.collection('projects').doc(projectId),head=await project.collection('analysis_objective_state').doc('current').get();
 if(!head.exists)return null;
 const data=head.data();if(data?.projectId!==projectId||!Number.isInteger(data.version)||data.version<1||data.objectiveId!==`analysis-objective-v${data.version}`)throw Error('ANALYSIS_OBJECTIVE_HEAD_INVALID');
 const version=await project.collection('analysis_objective_versions').doc(data.objectiveId).get();
 if(!version.exists)throw Error('ANALYSIS_OBJECTIVE_VERSION_MISSING');
 const record=checked(version.data(),projectId);
 if(record.version!==data.version||record.id!==data.objectiveId)throw Error('ANALYSIS_OBJECTIVE_HEAD_INVALID');
 return record;
}
export async function executeInstitutionalAnalysisObjective(input:{session:unknown;projectId:string;operation:'READ'|'SAVE';text?:unknown;expectedVersion?:unknown},overrides:Partial<Dependencies>={}){
 const deps={database:getInstitutionalAdminDb,authorize:authorizeInstitutionalProjectAccess,...overrides};
 const access=await deps.authorize({sessionToken:input.session,projectId:input.projectId,action:input.operation==='READ'?'READ':'WRITE'});
 if(!access.allowed)throw Error('ANALYSIS_OBJECTIVE_ACCESS_DENIED');
 const db=deps.database(),projectId=access.projectId;
 if(input.operation==='READ')return readPersistedAnalysisObjective(projectId,db);
 const text=typeof input.text==='string'?input.text.trim():'';
 if(text.length<10||text.length>12000||!Number.isInteger(input.expectedVersion)||Number(input.expectedVersion)<0)throw Error('ANALYSIS_OBJECTIVE_INPUT_INVALID');
 const projectRef=db.collection('projects').doc(projectId),headRef=projectRef.collection('analysis_objective_state').doc('current');
 return db.runTransaction(async transaction=>{
  const parent=await transaction.get(projectRef),head=await transaction.get(headRef),project=parent.data(),state=head.data();
  if(!project||project.lifecycleDeletionPending||(project.deleted!==undefined&&project.deleted!==false)||project.estado==='ARCHIVADO'||project.status==='ARCHIVADO')throw Error('ANALYSIS_OBJECTIVE_PROJECT_UNAVAILABLE');
  if(head.exists&&(state?.projectId!==projectId||!Number.isInteger(state.version)||state.version<1||state.objectiveId!==`analysis-objective-v${state.version}`))throw Error('ANALYSIS_OBJECTIVE_HEAD_INVALID');
  const version=head.exists?state!.version:0;
  let previous:AnalysisObjective|null=null;
  if(version){const saved=await transaction.get(projectRef.collection('analysis_objective_versions').doc(state!.objectiveId));previous=checked(saved.data(),projectId);if(previous.version!==version||previous.id!==state!.objectiveId)throw Error('ANALYSIS_OBJECTIVE_HEAD_INVALID');}
  const actor=`user:${access.actor.institutionalUserId}`;
  if(previous?.text===text&&previous.authorId===actor&&(input.expectedVersion===version||Number(input.expectedVersion)===version-1))return previous;
  if(input.expectedVersion!==version)throw Error('ANALYSIS_OBJECTIVE_VERSION_CONFLICT');
  const id=`analysis-objective-v${version+1}`,recordRef=projectRef.collection('analysis_objective_versions').doc(id),auditRef=db.collection('audit_logs').doc(digest(`analysis-objective:${projectId}:${version+1}`));
  const [collision,audit]=await Promise.all([transaction.get(recordRef),transaction.get(auditRef)]);
  if(collision.exists||audit.exists)throw Error('ANALYSIS_OBJECTIVE_VERSION_COLLISION');
  const body={schema:'ANALYSIS_OBJECTIVE_V1' as const,origin:'HUMAN_CONFIRMED' as const,id,projectId,
   geographyId:project.canonicalGeography?.geographyId??null,text,version:version+1,authorId:actor,authorUsername:access.actor.username,
   createdAt:new Date().toISOString(),previousId:previous?.id??null};
  const record:AnalysisObjective={...body,contentSha256:digest(body)};
  transaction.set(recordRef,record);transaction.set(headRef,{projectId,objectiveId:id,version:record.version,updatedAt:record.createdAt});
  transaction.set(auditRef,{projectId,action:'ANALYSIS_OBJECTIVE_ESTABLISHED',actorInstitutionalUserId:access.actor.institutionalUserId,user:access.actor.username,
   timestamp:record.createdAt,source:'SERVER',policyVersion:access.policyVersion,objectiveId:id,version:record.version,contentSha256:record.contentSha256,previousId:record.previousId});
  return record;
 });
}
