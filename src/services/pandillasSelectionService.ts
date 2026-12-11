import 'server-only';
import {createHash, randomUUID} from 'crypto';
import {getPandillasSelectionPool} from '@/lib/pandillasSelectionPool';
import {getInstitutionalAdminDb} from '@/lib/firebaseAdmin';
import {verifySession} from '@/utils/authCrypto';
import {resolveInstitutionalSessionIdentity} from '@/services/institutionalSessionIdentityService';
import {authorizeInstitutionalProjectAccess} from '@/services/institutionalProjectAccessService';
import {institutionalProjectAccessRepository} from '@/services/institutionalProjectAccessRepository';
import {PROJECT_ACCESS_ACTIONS,type InstitutionalActor} from '@/types/institutionalProjectAccess';
import {resolveLegacyPandillasCustody,resolvePandillasMasterVersion} from '@/modules/pandillas/pandillasMasterContracts';
import {observeDiagnostic,invalidateDiagnostic} from './pandillasWriteDiagnosticTrace';

type Master={gangId:string; projectId:string; revision:string};
type Row={context_id:string;tab_id:string;revision:string|number;gang_id:string;custody_project_id:string;master_revision:string;expires_at:Date|string;state:string};
export type SelectionRequest={operation:'OPEN'|'CHANGE'|'CLOSE'|'DIAGNOSE';gangId?:string;contextId?:string;tabId?:string;expectedRevision?:number};
export class SelectionError extends Error {constructor(public code:string,public status:number){super(code);}}
export interface SelectionDependencies {
 identity:typeof resolveInstitutionalSessionIdentity;
 verify:(token:string)=>{createdAt?:number}|null;
 master:(gangId:string)=>Promise<Master>;
 authorize:typeof authorizeInstitutionalProjectAccess;
 relation:typeof institutionalProjectAccessRepository.findRelation;
 query:(sql:string,args:unknown[])=>Promise<{rows:Row[]}>;
 now:()=>number;
 uuid:()=>string;
}
export async function readSelectionMaster(gangId:string):Promise<Master>{
 return getInstitutionalAdminDb().runTransaction(async tx=>{
  const [snapshot]=await tx.getAll(getInstitutionalAdminDb().collection('pandillas').doc(gangId),{fieldMask:['id','projectId','updatedAt','deleted']});
  const data=snapshot.data();
  if(!snapshot.exists||!data||snapshot.id!==gangId||(Object.prototype.hasOwnProperty.call(data,'id')&&data.id!==snapshot.id)
   ||typeof data.projectId!=='string'||!data.projectId||/[\/\x00-\x1f\x7f]/.test(data.projectId)
   ||(data.deleted!==undefined&&data.deleted!==false)||typeof data.updatedAt!=='number'||!Number.isFinite(data.updatedAt))throw new SelectionError('MASTER_UNAVAILABLE',409);
  const [project]=await tx.getAll(getInstitutionalAdminDb().collection('projects').doc(data.projectId),{fieldMask:['deleted','estado','status']});
  const p=project.data();
  if(!project.exists||!p||(p.deleted!==undefined&&p.deleted!==false)||p.estado==='ARCHIVADO'||p.status==='ARCHIVADO')throw new SelectionError('CUSTODY_UNAVAILABLE',409);
  const custody=resolveLegacyPandillasCustody({id:snapshot.id,projectId:data.projectId});
  const version=resolvePandillasMasterVersion({updatedAt:data.updatedAt});
  return {gangId:snapshot.id,projectId:custody.custodyProjectId,revision:String(version.updatedAt)};
 },{readOnly:true});
}
const defaults:SelectionDependencies={identity:resolveInstitutionalSessionIdentity,verify:verifySession,master:readSelectionMaster,
 authorize:authorizeInstitutionalProjectAccess,relation:(p,u)=>institutionalProjectAccessRepository.findRelation(p,u),
 query:async(sql,args)=>(await getPandillasSelectionPool()).query(sql,args),now:Date.now,uuid:randomUUID};
export async function executePandillasSelection(token:unknown,input:SelectionRequest,overrides:Partial<SelectionDependencies>={}){
 const d={...defaults,...overrides};
 try{
  if(typeof token!=='string'||!token)throw new SelectionError('SESSION_REJECTED',401);
  let actor:InstitutionalActor;
  try{actor=await d.identity(token);}catch{throw new SelectionError('SESSION_REJECTED',401);}
  const issued=d.verify(token)?.createdAt,now=d.now();
  if(typeof issued!=='number'||!Number.isFinite(issued)||issued>now||now-issued>=7200000)throw new SelectionError('SESSION_REJECTED',401);
  // Administrative self-diagnostic only. Role is not a substitute for READ or WRITE.
  if(!['ADMIN','SUPER_ADMIN'].includes(actor.role))throw new SelectionError('DIAGNOSTIC_DENIED',403);
  const digest=createHash('sha256').update(token).digest('hex');
  let row:Row;
  const scoped=async(gang:string)=>{
   const m=await d.master(gang);
   if(m.gangId!==gang)throw new SelectionError('MASTER_SCOPE_MISMATCH',409);
   const read=await d.authorize({sessionToken:token,projectId:m.projectId,action:'READ'});
   if(!read.allowed)throw new SelectionError(
    read.code==='PROJECT_ACCESS_UNAVAILABLE'?'DEPENDENCY_UNAVAILABLE':
    read.code==='PROJECT_ACCESS_REVOKED'?'RELATION_REVOKED':
    read.code==='PROJECT_ACCESS_RECONCILIATION_REQUIRED'?'RELATION_MISSING':'READ_DENIED',
    read.code==='PROJECT_ACCESS_UNAVAILABLE'?503:403);
   if(read.actor.institutionalUserId!==actor.institutionalUserId||read.projectId!==m.projectId)throw new SelectionError('SESSION_SCOPE_MISMATCH',409);
   return m;
  };
  if(input.operation==='OPEN'){
   invalidateDiagnostic(); // P27 observations cannot survive a selection transition.
   const m=await scoped(input.gangId!);
   row=(await d.query('SELECT * FROM public.pandillas_selection_create($1,$2,$3,$4,$5,$6,$7,$8,$9)',
    [d.uuid(),digest,d.uuid(),new Date(issued),new Date(issued+7200000),new Date(Math.min(now+600000,issued+7200000)),m.gangId,m.projectId,m.revision])).rows[0];
  }else{
   row=(await d.query('SELECT * FROM public.pandillas_selection_read($1,$2,$3,$4)',[input.contextId,digest,input.tabId,input.expectedRevision])).rows[0];
   if(!row||row.context_id!==input.contextId||row.tab_id!==input.tabId||Number(row.revision)!==input.expectedRevision||row.state!=='ACTIVE'||new Date(row.expires_at).getTime()<=now)throw new SelectionError('SELECTION_STALE',409);
   const m=await scoped(row.gang_id);
   if(m.projectId!==row.custody_project_id||m.revision!==row.master_revision)throw new SelectionError('MASTER_SCOPE_STALE',409);
   if(input.operation==='CHANGE'||input.operation==='CLOSE'){
    invalidateDiagnostic();
    const next=input.operation==='CHANGE'?await scoped(input.gangId!):m;
    row=(await d.query('SELECT * FROM public.pandillas_selection_change($1,$2,$3,$4,$5,$6,$7,$8)',
     [input.contextId,digest,input.tabId,input.expectedRevision,next.gangId,next.projectId,next.revision,input.operation==='CLOSE'])).rows[0];
   }else{
    // One exact relationship read; reuse it for the existing authorization policy.
    const relation=await d.relation(m.projectId,actor.institutionalUserId);
    const write=await d.authorize({sessionToken:token,projectId:m.projectId,action:'WRITE'},{identity:async()=>actor,
     repository:{findRelation:async()=>relation,readProject:p=>institutionalProjectAccessRepository.readProject(p)}});
    let reason='TECHNICAL_FAILURE';
    if(!relation)reason='RELATION_MISSING';
    else if(relation.projectId!==m.projectId||relation.institutionalUserId!==actor.institutionalUserId||relation.relation!=='ASSIGNED')reason='PROJECT_SCOPE_MISMATCH';
    else if(relation.revokedAt!==null)reason='RELATION_REVOKED';
    else if(!Array.isArray(relation.allowedActions)||relation.allowedActions.some(a=>!PROJECT_ACCESS_ACTIONS.includes(a)))reason='PROJECT_SCOPE_MISMATCH';
    else if(!relation.allowedActions.includes('WRITE'))reason='WRITE_NOT_GRANTED';
    else if(write.allowed)reason='WRITE_GRANTED';
    // Re-read selection and MASTER after diagnosis. No distributed atomicity is claimed.
    const final=(await d.query('SELECT * FROM public.pandillas_selection_read($1,$2,$3,$4)',[input.contextId,digest,input.tabId,input.expectedRevision])).rows[0];
    const last=await d.master(m.gangId);
    if(!final||final.gang_id!==m.gangId||final.custody_project_id!==m.projectId||final.master_revision!==m.revision
     ||last.projectId!==m.projectId||last.revision!==m.revision)throw new SelectionError('SELECTION_STALE',409);
    observeDiagnostic(token,m.gangId,'selection',{projectId:m.projectId,actorId:actor.institutionalUserId,masterRevision:m.revision});
    return {status:reason,revision:Number(row.revision)};
   }
  }
  if(!row)throw new SelectionError('DEPENDENCY_UNAVAILABLE',503);
  return {status:row.state,contextId:row.context_id,tabId:row.tab_id,revision:Number(row.revision),expiresAt:new Date(row.expires_at).toISOString()};
 }catch(error){
  if(error instanceof SelectionError)throw error;
  // SQL raised messages are never emitted. Fixed SQLSTATE alone distinguishes conflicts.
  if((error as {code?:unknown})?.code==='P0001'||(error as {code?:unknown})?.code==='23505')throw new SelectionError('SELECTION_CONFLICT',409);
  throw new SelectionError('DEPENDENCY_UNAVAILABLE',503);
 }
}
