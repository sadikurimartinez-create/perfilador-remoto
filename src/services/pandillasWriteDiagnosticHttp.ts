import 'server-only';
import {createHash} from 'crypto';
import {createOrganizationHttpSecurity} from './organizationLayoutHttpSecurity';
import {diagnosePandillasWrite,DiagnosticDenied,unverifiedDiagnostic,validDiagnosticRequest,validDiagnosticResult,
  classifyDiagnosticError,diagnosticRejections,type DiagnosticRejection,type DiagnosticDependencies,type DiagnosticSelection,type DiagnosticSelectionState} from './pandillasWriteDiagnostic';
import {diagnosticState} from './pandillasWriteDiagnosticTrace';
import {createCanonicalReadReceipt,validCanonicalReadReceipt} from './pandillasCanonicalReadReceipt';
import type {ProjectAccessRelation} from '../types/institutionalProjectAccess';

export function diagnosticDestinationGuard(env:Record<string,string|undefined>) {
  try {
  const read=new URL(env.INSTITUTIONAL_READ_DATABASE_URL||''),runtime=new URL(env.DATABASE_URL||'');
  for(const url of [read,runtime])if(!['postgres:','postgresql:'].includes(url.protocol)
    ||!['127.0.0.1','localhost','[::1]'].includes(url.hostname)||(url.port||'5432')!=='5432'
    ||decodeURIComponent(url.pathname)!=='/Perfil_Remoto'||!url.username||!url.password||url.hash)throw new DiagnosticDenied();
  if(decodeURIComponent(read.username)!=='ceipol_app'||read.hostname!==runtime.hostname
    ||read.pathname!==runtime.pathname||(read.port||'5432')!==(runtime.port||'5432'))throw new DiagnosticDenied();
  }catch{throw new DiagnosticDenied('CONFIG_GUARD_REJECTED');}
}
export function recordDiagnosticRejection(category:DiagnosticRejection) {
  // Local server terminal only; never body/header/identifier/payload/error-object logging.
  try{if(process.env.NODE_ENV==='development'&&!process.env.VERCEL_ENV)
    console.warn('P27_REJECTION='+ (diagnosticRejections.includes(category)?category:'UNCLASSIFIED_REJECTION'));}catch{/* Log failure cannot change authorization. */}
}
type ReadClient={query:(sql:string,args?:unknown[])=>Promise<{rows:any[]}>;release:()=>void};
export async function readDiagnosticSelection(connect:()=>Promise<ReadClient>,token:string,ref:DiagnosticSelection):Promise<DiagnosticSelectionState>{
  const client=await connect();
  try{
    await client.query('BEGIN READ ONLY');
    const identity=(await client.query("SELECT current_database()='Perfil_Remoto' AND current_user='pandillas_selection_client' AND session_user=current_user AND host(inet_server_addr()) IN ('127.0.0.1','::1') AND inet_server_port()=5432 AS safe")).rows;
    if(identity.length!==1||identity[0].safe!==true)throw new DiagnosticDenied('CONFIG_GUARD_REJECTED');
    const rows=(await client.query('SELECT * FROM public.pandillas_selection_read($1,$2,$3,$4)',
      [ref.contextId,createHash('sha256').update(token).digest('hex'),ref.tabId,ref.selectionRevision])).rows;
    if(rows.length!==1)throw new DiagnosticDenied('MASTER_CUSTODY_REJECTED');
    const row=rows[0];
    return {contextId:row.context_id,tabId:row.tab_id,revision:Number(row.revision),state:row.state,
      expiresAt:new Date(row.expires_at).getTime(),gangId:row.gang_id,custodyProjectId:row.custody_project_id,masterRevision:row.master_revision};
  }catch(error){if((error as {code?:unknown})?.code==='P0001')throw new DiagnosticDenied('MASTER_CUSTODY_REJECTED');throw error;}
  finally{try{await client.query('ROLLBACK');}finally{client.release();}}
}
export async function readDiagnosticRelation(connect:()=>Promise<ReadClient>,project:string,actor:string):Promise<ProjectAccessRelation|null> {
  const client=await connect();
  try {
    await client.query('BEGIN READ ONLY');
    const identity=(await client.query("SELECT current_database() AS db, current_user AS role, host(inet_server_addr()) AS host, inet_server_port() AS port, has_table_privilege(current_user, 'public.institutional_project_access', 'SELECT') AS readable")).rows;
    const row=identity[0];
    // SQL returns an address, not the configured hostname; allow only canonical loopbacks.
    if(identity.length!==1||row.db!=='Perfil_Remoto'||row.role!=='ceipol_app'||!['127.0.0.1','::1'].includes(row.host)||row.port!==5432)throw new DiagnosticDenied('CONFIG_GUARD_REJECTED');
    if(row.readable!==true)throw new DiagnosticDenied('RELATION_READ_REJECTED');
    const rows=(await client.query('SELECT project_id, institutional_user_id, relation, allowed_actions, revoked_at FROM public.institutional_project_access WHERE project_id = $1 AND institutional_user_id = $2 LIMIT 2',[project,actor])).rows;
    if(rows.length>1)throw new DiagnosticDenied('RELATION_READ_REJECTED');
    return rows.length?{projectId:rows[0].project_id,institutionalUserId:rows[0].institutional_user_id,
      relation:rows[0].relation,allowedActions:rows[0].allowed_actions,revokedAt:rows[0].revoked_at}:null;
  } catch(error) {
    if((error as {code?:unknown})?.code==='42501')throw new DiagnosticDenied('RELATION_READ_REJECTED');
    throw error;
  } finally {
    try{await client.query('ROLLBACK');}finally{client.release();}
  }
}
export function createWriteDiagnosticHandler(options:{environment:string|undefined;cloudEnvironment?:string;origin:string;csrfKey:Buffer;
  session:(request:Request)=>Promise<string|null>;dependencies:DiagnosticDependencies;now?:()=>number;report?:(category:DiagnosticRejection)=>void;
  sessionFailure?:()=>DiagnosticRejection|undefined;canonicalReceipt?:boolean}) {
  return async(request:Request):Promise<Response>=>{
    let recorded=false;
    const record=(category:DiagnosticRejection)=>{
      recorded=true;
      try{(options.report||recordDiagnosticRejection)(diagnosticRejections.includes(category)?category:'UNCLASSIFIED_REJECTION');}catch{/* Observability cannot alter access decisions. */}
    };
    if(options.environment!=='development'||options.cloudEnvironment||!['http://localhost:3000','http://127.0.0.1:3000'].includes(options.origin)) {
      if(options.environment==='development'&&!options.cloudEnvironment)record('LOCAL_GUARD_REJECTED');
      return new Response(JSON.stringify({error:'DIAGNOSTIC_UNAVAILABLE',...unverifiedDiagnostic()}),{status:404,headers:{'Cache-Control':'private, no-store','Content-Type':'application/json'}});
    }
    const handler=createOrganizationHttpSecurity({origin:options.origin,csrfKey:options.csrfKey,now:options.now||Date.now,
      path:options.canonicalReceipt?'/api/pandillas/dossier/canonical-scope':'/api/pandillas/dossier/write-diagnostic',limit:2048,readVerifiedSession:options.session,
      validRequest:validDiagnosticRequest,validResponse:(_body,result)=>options.canonicalReceipt?validCanonicalReadReceipt(result):validDiagnosticResult(result),
      invoke:(token,body)=>options.canonicalReceipt?createCanonicalReadReceipt(token,body,options.dependencies):diagnosePandillasWrite(token,body.gangId,options.dependencies,body),
      failureResponse:(error)=>{record(classifyDiagnosticError(error));return {status:403,body:{error:'DIAGNOSTIC_UNAVAILABLE',...unverifiedDiagnostic()}};}});
    const response=await handler(request);
    // Shared HTTP errors are fixed codes, but expose one generic diagnostic error only.
    if(!response.ok){
      if(!recorded){
        const code=(await response.clone().json()).error;
        record(['DESTINATION_REJECTED','ORIGIN_REJECTED','CSRF_REJECTED','INVALID_REQUEST','BODY_LIMIT_REJECTED','METHOD_REJECTED'].includes(code)?'REQUEST_SECURITY_REJECTED':
          code==='SESSION_REJECTED'?(options.sessionFailure?.()||'SESSION_OR_ROLE_REJECTED'):['INVALID_RESPONSE','DEPENDENCY_UNAVAILABLE'].includes(code)?'DEPENDENCY_FAILURE':'UNCLASSIFIED_REJECTION');
      }
      return new Response(JSON.stringify({error:'DIAGNOSTIC_UNAVAILABLE',...unverifiedDiagnostic()}),{status:response.status,headers:response.headers});
    }
    return response;
  };
}
export async function handleWriteDiagnostic(request:Request,canonicalReceipt=false):Promise<Response> {
  try {
    const origin=new URL(request.url).origin;
    if(process.env.NODE_ENV!=='development'||process.env.VERCEL_ENV||!['http://localhost:3000','http://127.0.0.1:3000'].includes(origin))throw new DiagnosticDenied('LOCAL_GUARD_REJECTED');
    // Reject destination/configuration before resolving identities or initializing pools.
    diagnosticDestinationGuard(process.env);
    const [{resolveInstitutionalSessionIdentity},{readSelectionMaster},{authorizeInstitutionalProjectAccess},
      {institutionalProjectAccessRepository},{getInstitutionalAccessPool},{getPandillasSelectionPool,validateSelectionConnection}]=await Promise.all([
      import('./institutionalSessionIdentityService'),import('./pandillasSelectionService'),import('./institutionalProjectAccessService'),
      import('./institutionalProjectAccessRepository'),import('../lib/db'),import('../lib/pandillasSelectionPool')]);
    const dependencies:DiagnosticDependencies={identity:resolveInstitutionalSessionIdentity,master:readSelectionMaster,
      read:async(token,project)=>{const result=await authorizeInstitutionalProjectAccess({sessionToken:token,projectId:project,action:'READ'});
        return result.allowed?{allowed:true,actorId:result.actor.institutionalUserId,projectId:result.projectId}:{allowed:false,code:result.code};},
      relation:(project,actor)=>readDiagnosticRelation(()=>getInstitutionalAccessPool().connect(),project,actor),
      write:async(token,project,actor,relation)=>{
        const result=await authorizeInstitutionalProjectAccess({sessionToken:token,projectId:project,action:'WRITE'},
          {identity:async()=>actor,repository:{findRelation:async()=>relation,readProject:institutionalProjectAccessRepository.readProject}});
        if(!result.allowed&&result.code==='PROJECT_ACCESS_UNAVAILABLE')throw new DiagnosticDenied('DEPENDENCY_FAILURE');
        return result.allowed;
      },selection:async(token,ref)=>{
        validateSelectionConnection(process.env);
        const pool=await getPandillasSelectionPool();
        return readDiagnosticSelection(()=>pool.connect(),token,ref);
      },evaluateWrite:async(token,project)=>{
        // This is the effective guard used by checkInstitutionalProjectWrite, with its actual server audit.
        const result=await authorizeInstitutionalProjectAccess({sessionToken:token,projectId:project,action:'WRITE'});
        return {allowed:result.allowed,projectId:result.audit.projectId,actorId:result.audit.institutionalUserId,
          ...(!result.allowed?{code:result.code}:{})};
      }};
    let sessionFailure:DiagnosticRejection|undefined;
    return await createWriteDiagnosticHandler({environment:process.env.NODE_ENV,cloudEnvironment:process.env.VERCEL_ENV,sessionFailure:()=>sessionFailure,
      origin,csrfKey:diagnosticState().csrfKey,dependencies,canonicalReceipt,session:async(req)=>{
        // Next's parsed HttpOnly cookie; no client supplied identity/role authority.
        const cookie=(req as Request & {cookies?:{get:(name:string)=>{value:string}|undefined}}).cookies?.get('ceipol_session')?.value;
        if(!cookie)return null;
        try{const actor=await resolveInstitutionalSessionIdentity(cookie);return ['ADMIN','SUPER_ADMIN'].includes(actor.role)?cookie:null;}
        catch(error){sessionFailure=classifyDiagnosticError(error);return null;}
      }})(request);
  }catch(error){recordDiagnosticRejection(classifyDiagnosticError(error));return new Response(JSON.stringify({error:'DIAGNOSTIC_UNAVAILABLE',...unverifiedDiagnostic()}),
    {status:403,headers:{'Content-Type':'application/json','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Vary':'Cookie, Origin'}});}
}
