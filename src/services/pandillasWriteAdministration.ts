import 'server-only';
import {createHash, randomUUID} from 'crypto';
import {resolveInstitutionalSessionIdentity} from '@/services/institutionalSessionIdentityService';
import {verifySession} from '@/utils/authCrypto';
import {readSelectionMaster} from '@/services/pandillasSelectionService';
import {authorizeInstitutionalProjectAccess} from '@/services/institutionalProjectAccessService';
import {getPandillasSelectionPool} from '@/lib/pandillasSelectionPool';

// Prepared service only. No production backend or endpoint is installed here.
// The backend must use two independent, reviewed capabilities, never DATABASE_URL.
type Mode='REGISTRATION'|'EXECUTION';
type Ref={contextId:string;tabId:string;revision:number};
type Scope={proposal_id:string;context_id:string;tab_id:string;selection_revision:number;
 session_digest:string;recipient_id:string;gang_id:string;custody_project_id:string;
 master_revision:string;expires_at:string};
export interface WriteTransaction {
 query(sql:string,parameters:unknown[]):Promise<{rows:Record<string,unknown>[]}>
}
export interface WriteBackend {
 // SERIALIZABLE, same SQL connection; commit only after callback; rollback on any error.
 transaction<T>(mode:Mode,body:(tx:WriteTransaction)=>Promise<T>):Promise<T>;
}
export class WriteAdministrationError extends Error {
 constructor(public readonly code:'WRITE_ADMIN_BLOCKED'|'WRITE_SESSION_REJECTED'|'WRITE_SCOPE_STALE'|'WRITE_READ_DENIED'|'WRITE_OPERATION_REJECTED',
  public readonly blockedAt?:'REGISTRATION_CONFIGURATION'|'EXECUTION_CONFIGURATION'|'RUNTIME_DESTINATION_MISMATCH'|'SQL_CAPABILITY_CHECK'){super(code);}
}
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const opaque=(s:unknown):s is string=>typeof s==='string'&&uuid.test(s);
export function assertWriteAdministrativeOrigin(origin:string|null,url:string,fetchSite:string|null):void {
 try{const target=new URL(url);
  if(!['localhost','127.0.0.1','[::1]'].includes(target.hostname)||origin!==target.origin||fetchSite==='cross-site')throw Error();
 }catch{throw new WriteAdministrationError('WRITE_OPERATION_REJECTED');}
}
export function validateWriteCapabilityConfiguration(env:NodeJS.ProcessEnv,mode:Mode):string {
 try{
  const value=env[mode==='REGISTRATION'?'PANDILLAS_WRITE_REGISTRATION_DATABASE_URL':'PANDILLAS_WRITE_EXECUTION_DATABASE_URL'];
  if(!value||value.trim()!==value)throw Error();
  const url=new URL(value),runtime=new URL(env.DATABASE_URL||'');
  const login=mode==='REGISTRATION'?'pandillas_write_registration_client':'pandillas_write_execution_client';
  if(url.hostname!==runtime.hostname||(url.port||'5432')!==(runtime.port||'5432')||url.pathname!==runtime.pathname){
   if(env.NODE_ENV==='development'){
    const loopback=['localhost','127.0.0.1','[::1]'];
    const classify=(host:string)=>loopback.includes(host)?host:'NON_LOOPBACK';
    console.warn('[CAT148_WRITE_TARGET]',JSON.stringify({
     channel:mode,runtimeHost:classify(runtime.hostname),administrativeHost:classify(url.hostname),
     hostMatches:url.hostname===runtime.hostname,portMatches:(url.port||'5432')===(runtime.port||'5432'),
     databaseMatches:url.pathname===runtime.pathname,runtimePort5432:(runtime.port||'5432')==='5432',
     runtimeDatabaseExpected:runtime.pathname==='/Perfil_Remoto',
    }));
   }
   throw new WriteAdministrationError('WRITE_ADMIN_BLOCKED','RUNTIME_DESTINATION_MISMATCH');
  }
  if(!['postgres:','postgresql:'].includes(url.protocol)||decodeURIComponent(url.username)!==login||!url.password
   ||!['localhost','127.0.0.1','[::1]'].includes(url.hostname)||decodeURIComponent(url.pathname.slice(1))!=='Perfil_Remoto'
   ||url.hostname!==runtime.hostname||(url.port||'5432')!==(runtime.port||'5432')||url.pathname!==runtime.pathname
   ||url.hash||[...url.searchParams.keys()].some(k=>k!=='sslmode')||url.searchParams.getAll('sslmode').length!==1
   ||!['disable','verify-full'].includes(url.searchParams.get('sslmode')||''))throw Error();
  return value;
 }catch(error){
  if(error instanceof WriteAdministrationError)throw error;
  throw new WriteAdministrationError('WRITE_ADMIN_BLOCKED',mode==='REGISTRATION'?'REGISTRATION_CONFIGURATION':'EXECUTION_CONFIGURATION');
 }
}
export interface WriteDependencies {
 identity:typeof resolveInstitutionalSessionIdentity;
 verify:typeof verifySession;
 master:typeof readSelectionMaster;
 authorize:typeof authorizeInstitutionalProjectAccess;
 selection:(ref:Ref,digest:string)=>Promise<Record<string,unknown>>;
 now:()=>number;
 uuid:()=>string;
}
const defaults:WriteDependencies={identity:resolveInstitutionalSessionIdentity,verify:verifySession,master:readSelectionMaster,
 authorize:authorizeInstitutionalProjectAccess,now:Date.now,uuid:randomUUID,
 selection:async(ref,digest)=>(await (await getPandillasSelectionPool()).query(
  'SELECT * FROM public.pandillas_selection_read($1,$2,$3,$4)',[ref.contextId,digest,ref.tabId,ref.revision])).rows[0]};

export function createWriteAdministration(backend:WriteBackend|undefined,overrides:Partial<WriteDependencies>={}) {
 const d={...defaults,...overrides};
 const actor=async(token:string)=>{
  const issued=d.verify(token)?.createdAt;
  if(!token||typeof issued!=='number'||!Number.isFinite(issued)||issued>d.now()||d.now()-issued>=7200000)
   throw new WriteAdministrationError('WRITE_SESSION_REJECTED');
  try{return await d.identity(token);}catch{throw new WriteAdministrationError('WRITE_SESSION_REJECTED');}
 };
 const atomic=async<T>(mode:Mode,body:(tx:WriteTransaction)=>Promise<T>)=>{
  if(!backend)throw new WriteAdministrationError('WRITE_ADMIN_BLOCKED');
  try{return await backend.transaction(mode,body);}catch(error){
   if(error instanceof WriteAdministrationError)throw error;
   throw new WriteAdministrationError('WRITE_OPERATION_REJECTED');
  }
 };
 const checkMaster=async(s:Scope)=>{
  const m=await d.master(s.gang_id);
  if(m.gangId!==s.gang_id||m.projectId!==s.custody_project_id||m.revision!==s.master_revision)
   throw new WriteAdministrationError('WRITE_SCOPE_STALE');
  // SQL checks the persisted selection again atomically. No distributed atomicity.
 };
 const load=async(tx:WriteTransaction,id:string,actorId:string,mandate:string)=>{
  if(!opaque(id)||!opaque(mandate))throw new WriteAdministrationError('WRITE_OPERATION_REJECTED');
  const s=(await tx.query('SELECT public.pandillas_write_scope($1,$2,$3) AS scope',[id,actorId,mandate])).rows[0]?.scope as Scope|undefined;
  if(!s||s.proposal_id!==id||!s.recipient_id||!s.custody_project_id||!s.gang_id||!s.master_revision)
   throw new WriteAdministrationError('WRITE_SCOPE_STALE');
  await checkMaster(s);return s;
 };
 // Server-derived event reference: stable across preparation and execution retries.
 // This is correlation only, never proof of enrollment, identity or authorization.
 const executionEvent=(s:Scope,executorId:string,mandate:string)=>{
  const hex=createHash('sha256').update(JSON.stringify([
   'CAT148_EXECUTION_EVENT_V1',s.proposal_id.toLowerCase(),mandate.toLowerCase(),
   executorId,s.recipient_id,s.custody_project_id,s.gang_id,s.master_revision,
  ])).digest('hex').slice(0,32).split('');
  hex[12]='8';hex[16]=((parseInt(hex[16],16)&3)|8).toString(16);
  const value=hex.join('');
  return `${value.slice(0,8)}-${value.slice(8,12)}-${value.slice(12,16)}-${value.slice(16,20)}-${value.slice(20)}`;
 };
 const actions={
  async prepareExecution(token:string,id:string,mandate:string){
   const a=await actor(token);
   return atomic('EXECUTION',async tx=>{
    const s=await load(tx,id,a.institutionalUserId,mandate);
    return {status:'PREPARED' as const,eventReference:executionEvent(s,a.institutionalUserId,mandate)};
   });
  },
  async capture(token:string,ref:Ref){
   if(!backend)throw new WriteAdministrationError('WRITE_ADMIN_BLOCKED');
   if(!opaque(ref.contextId)||!opaque(ref.tabId)||!Number.isSafeInteger(ref.revision)||ref.revision<=0)
    throw new WriteAdministrationError('WRITE_SCOPE_STALE');
   const a=await actor(token),digest=createHash('sha256').update(token).digest('hex');
   const s=await d.selection(ref,digest);
   if(!s||s.context_id!==ref.contextId||s.tab_id!==ref.tabId||Number(s.revision)!==ref.revision||s.state!=='ACTIVE'
    ||typeof s.expires_at!=='string'&&!(s.expires_at instanceof Date)||!Number.isFinite(new Date(s.expires_at as string).getTime())||new Date(s.expires_at as string).getTime()<=d.now())
    throw new WriteAdministrationError('WRITE_SCOPE_STALE');
   const m=await d.master(String(s.gang_id));
   if(m.gangId!==s.gang_id||m.projectId!==s.custody_project_id||m.revision!==s.master_revision)
    throw new WriteAdministrationError('WRITE_SCOPE_STALE');
   const read=await d.authorize({sessionToken:token,projectId:m.projectId,action:'READ'});
   if(!read.allowed||read.actor.institutionalUserId!==a.institutionalUserId||read.projectId!==m.projectId)
    throw new WriteAdministrationError('WRITE_READ_DENIED');
   const id=d.uuid();
   return atomic('REGISTRATION',async tx=>{
    await tx.query('SELECT public.pandillas_write_capture($1,$2,$3,$4,$5,$6,$7)',[id,ref.contextId,ref.tabId,ref.revision,digest,a.institutionalUserId,m.revision]);
    await checkMaster({gang_id:m.gangId,custody_project_id:m.projectId,master_revision:m.revision} as Scope);
    return {status:'PROPOSED' as const,approvalReference:id};
   });
  },
  async approve(token:string,id:string,mandate:string,folio:string,purpose:string,basis:string){
   if(purpose!=='PANDILLAS_MEMBER_ADMINISTRATION'||![folio,basis].every(s=>typeof s==='string'&&s.trim()===s&&s.length>0&&s.length<=100&&!/[\x00-\x1f\x7f]/.test(s)))
    throw new WriteAdministrationError('WRITE_OPERATION_REJECTED');
   const a=await actor(token);
   return atomic('REGISTRATION',async tx=>{
    const s=await load(tx,id,a.institutionalUserId,mandate);
    await tx.query('SELECT public.pandillas_write_approve($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)',
     [id,folio,mandate,s.context_id,s.tab_id,s.selection_revision,s.session_digest,s.recipient_id,a.institutionalUserId,s.master_revision,purpose,basis]);
    await checkMaster(s);return {status:'APPROVED' as const,approvalReference:id};
   });
  },
  async execute(token:string,id:string,mandate:string){
   const a=await actor(token);
   return atomic('EXECUTION',async tx=>{
    const s=await load(tx,id,a.institutionalUserId,mandate);
    const status=(await tx.query('SELECT public.pandillas_write_apply($1,$2,$3,$4) AS status',[id,executionEvent(s,a.institutionalUserId,mandate),a.institutionalUserId,s.master_revision])).rows[0]?.status;
    if(!['APPLIED','UNCHANGED','ALREADY_APPLIED'].includes(String(status)))throw new WriteAdministrationError('WRITE_OPERATION_REJECTED');
    await checkMaster(s);return {status:status as 'APPLIED'|'UNCHANGED'|'ALREADY_APPLIED'};
   });
  }
 };
 const safe=async<T>(body:()=>Promise<T>):Promise<T>=>{
  if(!backend)throw new WriteAdministrationError('WRITE_ADMIN_BLOCKED');
  try{return await body();}catch(error){
   if(error instanceof WriteAdministrationError)throw error;
   throw new WriteAdministrationError('WRITE_OPERATION_REJECTED');
  }
 };
 return {prepareExecution:(...args:Parameters<typeof actions.prepareExecution>)=>safe(()=>actions.prepareExecution(...args)),
  capture:(...args:Parameters<typeof actions.capture>)=>safe(()=>actions.capture(...args)),
  approve:(...args:Parameters<typeof actions.approve>)=>safe(()=>actions.approve(...args)),
  execute:(...args:Parameters<typeof actions.execute>)=>safe(()=>actions.execute(...args))};
}
