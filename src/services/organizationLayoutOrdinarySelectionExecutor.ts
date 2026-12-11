import {isInstitutionalDataGrant} from '@/utils/platformOperatorPolicy';
import 'server-only';
import {createHash} from 'crypto';
import {createOrganizationLayoutOrdinarySelection,OrdinarySelectionRejection,type OrdinarySelectionDependencies,type OrdinarySelectionRow} from './organizationLayoutOrdinarySelection';
import type {SelectionRequest} from './pandillasSelectionService';
export class OrdinarySelectionExecutionError extends Error {
 constructor(readonly code:string,readonly status:number){super(code);}
}
export interface OrdinarySelectionExecutorDependencies extends OrdinarySelectionDependencies {
 uuid:()=>string;
 /** Bound by the HTTP composition to its verified readiness/resource/revocation gate. */
 assertReady:(serverToken:string)=>Promise<void>;
 sessionState:(serverToken:string)=>Promise<'ACTIVE'|'REVOKED'|'UNKNOWN'>;
}
const fail=(code:string,status=409):never=>{throw new OrdinarySelectionExecutionError(code,status);};
const uuid=(v:unknown):v is string=>typeof v==='string'&&/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(v);
const opaque=(v:unknown):v is string=>typeof v==='string'&&/^[-A-Za-z0-9_]{1,128}$/.test(v);
const revision=(v:unknown)=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0?v:typeof v==='string'&&/^(0|[1-9][0-9]*)$/.test(v)&&Number.isSafeInteger(Number(v))?Number(v):fail('MASTER_SCOPE_STALE');
/** Server-only ordinary executor. No clients, env, diagnostic service or default authority.
 * generation remains the existing React correlation counter, never a SQL grant.
 * Known mutations are never retried here; postcommit failures are not rollbacks. */
export function createOrdinarySelectionExecutor(d:OrdinarySelectionExecutorDependencies){
 if(!d||['identity','verify','authorize','query','master','now','uuid','assertReady','sessionState'].some(k=>typeof d[k as keyof typeof d]!=='function'))fail('DEPENDENCY_UNAVAILABLE',503);
 const resolve=createOrganizationLayoutOrdinarySelection(d);
 return async(token:unknown,input:SelectionRequest,signal:AbortSignal):Promise<Record<string,unknown>>=>{
  try{
   if(typeof window!=='undefined'||typeof token!=='string'||!token)return fail('SESSION_REJECTED',401);
   const session=token;
   if(!input||!['OPEN','CHANGE','CLOSE','DIAGNOSE'].includes(input.operation))fail('INVALID_REQUEST',400);
   const open=input.operation==='OPEN',gang=open||input.operation==='CHANGE';
   const keys=['operation',...(open?[]:['contextId','tabId','expectedRevision']),...(gang?['gangId']:[])];
   if(Object.keys(input).length!==keys.length||Object.keys(input).some(k=>!keys.includes(k))||(gang&&!opaque(input.gangId))
     ||(!open&&(!uuid(input.contextId)||!uuid(input.tabId)||!Number.isSafeInteger(input.expectedRevision)||Number(input.expectedRevision)<1)))fail('INVALID_REQUEST',400);
   async function authenticate(){
    if(signal.aborted)fail('SELECTION_STALE');
    await d.assertReady(session);
    if(await d.sessionState(session)!=='ACTIVE')fail('SESSION_REJECTED',401);
    const actor=await d.identity(session),issued=d.verify(session)?.createdAt,now=d.now();
    if(!actor?.institutionalUserId||!actor.username||!['USER','ADMIN','SUPER_ADMIN'].includes(actor.role)||typeof issued!=='number'||!Number.isFinite(issued)||!Number.isFinite(now)||issued>now||now-issued>=7200000)fail('SESSION_REJECTED',401);
    if(signal.aborted)fail('SELECTION_STALE');return {actor,issued:typeof issued==='number'?issued:fail('SESSION_REJECTED',401),now};
   }
   const initial=await authenticate(),digest=createHash('sha256').update(session).digest('hex');
   async function current(){const next=await authenticate();if(next.actor.institutionalUserId!==initial.actor.institutionalUserId||next.issued!==initial.issued)fail('SESSION_REJECTED',401);return next;}
   async function masterRead(gangId:string){
    const m=await d.master(gangId);if(!m||m.gangId!==gangId||!opaque(m.projectId))fail('CUSTODY_UNAVAILABLE');
    const masterRevision=revision(m.revision),access=await d.authorize({sessionToken:session,projectId:m.projectId,action:'READ'});
    if(!access.allowed)fail(access.code==='PROJECT_ACCESS_UNAVAILABLE'?'DEPENDENCY_UNAVAILABLE':'READ_DENIED',access.code==='PROJECT_ACCESS_UNAVAILABLE'?503:403);
    if(!access.allowed||access.actor.institutionalUserId!==initial.actor.institutionalUserId||access.projectId!==m.projectId||access.action!=='READ'||!isInstitutionalDataGrant(access))fail('READ_DENIED',403);
    return {gangId:m.gangId,projectId:m.projectId,revision:masterRevision};
   }
   const ref=(contextId:string,tabId:string,selectionRevision:number)=>({contextId,tabId,selectionRevision,generation:0});
   let row:OrdinarySelectionRow;
   if(open){
    const m=await masterRead(input.gangId!),contextId=d.uuid(),tabId=d.uuid();if(!uuid(contextId)||!uuid(tabId)||contextId===tabId)fail('DEPENDENCY_UNAVAILABLE',503);
    const at=await current();const last=await masterRead(m.gangId);if(last.projectId!==m.projectId||last.revision!==m.revision)fail('MASTER_SCOPE_STALE');await current();
    const rows=(await d.query('SELECT * FROM public.pandillas_selection_create($1,$2,$3,$4,$5,$6,$7,$8,$9)',[contextId,digest,tabId,new Date(initial.issued),new Date(initial.issued+7200000),new Date(Math.min(at.now+600000,initial.issued+7200000)),m.gangId,m.projectId,String(m.revision)])).rows;
    if(rows.length!==1)fail('DEPENDENCY_UNAVAILABLE',503);row=rows[0];
    if(row.context_id!==contextId||row.tab_id!==tabId||revision(row.revision)!==1)fail('SELECTION_STALE');
   }else{
    const prior=await resolve(session,ref(input.contextId!,input.tabId!,input.expectedRevision!));await current();
    if(input.operation==='DIAGNOSE'){
     const write=await d.authorize({sessionToken:session,projectId:prior.custodyProjectId,action:'WRITE'});
     const granted=write.allowed&&write.actor.institutionalUserId===initial.actor.institutionalUserId&&write.projectId===prior.custodyProjectId&&write.action==='WRITE'&&isInstitutionalDataGrant(write);
     if(!write.allowed&&write.code==='PROJECT_ACCESS_UNAVAILABLE')fail('DEPENDENCY_UNAVAILABLE',503);
     const final=await resolve(session,ref(input.contextId!,input.tabId!,input.expectedRevision!));await current();
     if(final.gangId!==prior.gangId||final.custodyProjectId!==prior.custodyProjectId||final.masterRevision!==prior.masterRevision)fail('SELECTION_STALE');
     return {status:granted?'WRITE_GRANTED':'WRITE_NOT_GRANTED',revision:input.expectedRevision!};
    }
    const next=input.operation==='CHANGE'?await masterRead(input.gangId!):{gangId:prior.gangId,projectId:prior.custodyProjectId,revision:prior.masterRevision};
    const final=await resolve(session,ref(input.contextId!,input.tabId!,input.expectedRevision!));if(final.gangId!==prior.gangId||final.custodyProjectId!==prior.custodyProjectId||final.masterRevision!==prior.masterRevision)fail('SELECTION_STALE');
    if(input.operation==='CHANGE'){const last=await masterRead(next.gangId);if(last.projectId!==next.projectId||last.revision!==next.revision)fail('MASTER_SCOPE_STALE');}
    await current();const rows=(await d.query('SELECT * FROM public.pandillas_selection_change($1,$2,$3,$4,$5,$6,$7,$8)',[input.contextId,digest,input.tabId,input.expectedRevision,next.gangId,next.projectId,String(next.revision),input.operation==='CLOSE'])).rows;
    if(rows.length!==1)fail('DEPENDENCY_UNAVAILABLE',503);row=rows[0];
    if(row.context_id!==input.contextId||row.tab_id!==input.tabId||row.session_digest!==digest||revision(row.revision)!==input.expectedRevision!+1||row.gang_id!==next.gangId||row.custody_project_id!==next.projectId||revision(row.master_revision)!==next.revision)fail('SELECTION_STALE');
    if(input.operation==='CLOSE'){if(row.state!=='CLOSED')fail('SELECTION_STALE');await current();return {status:'CLOSED',contextId:row.context_id,tabId:row.tab_id,revision:revision(row.revision),expiresAt:new Date(row.expires_at).toISOString()};}
   }
   const verified=await resolve(session,ref(row.context_id,row.tab_id,revision(row.revision)));await current();
   if(verified.gangId!==row.gang_id||verified.custodyProjectId!==row.custody_project_id||verified.masterRevision!==revision(row.master_revision))fail('SELECTION_STALE');
   return {status:'ACTIVE',contextId:verified.contextId,tabId:verified.tabId,revision:verified.selectionRevision,expiresAt:new Date(verified.expiresAt).toISOString()};
  }catch(error){
   if(error instanceof OrdinarySelectionExecutionError)throw error;
   if(error instanceof OrdinarySelectionRejection)fail(error.code==='CUSTODY_MISMATCH'?'CUSTODY_UNAVAILABLE':error.code==='MASTER_STALE'?'MASTER_SCOPE_STALE':error.code,error.code==='SESSION_REJECTED'?401:error.code==='READ_DENIED'?403:error.code==='DEPENDENCY_UNAVAILABLE'?503:409);
   if(error&&typeof error==='object'&&'code' in error&&'message' in error&&error.code==='P0001'&&error.message==='SELECTION_UNAVAILABLE')fail('SELECTION_STALE');
   if(error&&typeof error==='object'&&'code' in error&&('message' in error&&error.code==='P0001'&&error.message==='SELECTION_CONFLICT'||error.code==='23505'))fail('SELECTION_CONFLICT');
   return fail('DEPENDENCY_UNAVAILABLE',503);
  }
 };
}
