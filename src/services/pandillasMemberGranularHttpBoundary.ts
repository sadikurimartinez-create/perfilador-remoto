import 'server-only';
import {createHmac} from 'crypto';
import {createOrganizationHttpSecurity} from './organizationLayoutHttpSecurity';
import {createMemberGranularServerComposition,type MemberServerCompositionDependencies} from './pandillasMemberGranularServerComposition';
import {MEMBER_EDIT_FIELDS,type MemberProposal} from './pandillasMemberGranularCore';
import type {MemberAdapterResult} from './pandillasMemberGranularAdapter';

const path='/api/pandillas/dossier/member-mutations';
const headers={'Content-Type':'application/json','Cache-Control':'private, no-store','Vary':'Cookie, Origin','X-Content-Type-Options':'nosniff'};
const unavailable=()=>new Response(JSON.stringify({error:'GRANULAR_DISABLED'}),{status:503,headers});
export type MemberHttpIntent={operation:'CREATE'|'UPDATE'|'RECONCILE';intent:'CREATE'|'UPDATE';operationId:string;
  gangId:string;custodyProjectId:string;contextId:string;tabId:string;selectionRevision:number;generation:number;
  expectedUpdatedAt:number|null;memberReference:string|null;changes:Record<string,string|number>};
export type MemberHttpDependencies={enabled:true;environment:'SYNTHETIC_TEST_ONLY';origin:string;csrfKey:Buffer;now():number;
  /** Bind readSession/identity/sessionActive to the verified HttpOnly cookie; no client authority. */
  forSession(token:string):Promise<MemberServerCompositionDependencies>;
  /** Server READ/custody/selection + canonical identity resolution and original MASTER projection. */
  prepare(token:string,input:Readonly<MemberHttpIntent>):Promise<MemberProposal|null>};
const fields=['operation','intent','operationId','gangId','custodyProjectId','contextId','tabId','selectionRevision','generation','expectedUpdatedAt','memberReference','changes'];
const id=(v:unknown)=>typeof v==='string'&&/^[-A-Za-z0-9_]{1,1500}$/.test(v);
function valid(value:unknown):value is MemberHttpIntent{
  if(!value||typeof value!=='object'||Array.isArray(value))return false;
  const x=value as MemberHttpIntent;
  return Object.keys(x).length===fields.length&&Object.keys(x).every(k=>fields.includes(k))
    &&['CREATE','UPDATE','RECONCILE'].includes(x.operation)&&['CREATE','UPDATE'].includes(x.intent)
    &&(x.operation==='RECONCILE'||x.operation===x.intent)&&[x.operationId,x.gangId,x.custodyProjectId,x.contextId,x.tabId].every(id)
    &&Number.isSafeInteger(x.selectionRevision)&&x.selectionRevision>=1&&Number.isSafeInteger(x.generation)&&x.generation>=0
    &&(x.expectedUpdatedAt===null||Number.isFinite(x.expectedUpdatedAt)&&x.expectedUpdatedAt>=0)
    &&(x.intent==='CREATE'?x.memberReference===null:typeof x.memberReference==='string'&&/^[a-f0-9]{64}$/.test(x.memberReference))
    &&!!x.changes&&typeof x.changes==='object'&&!Array.isArray(x.changes)&&Object.keys(x.changes).length>0
    &&Object.entries(x.changes).every(([k,v])=>(MEMBER_EDIT_FIELDS as readonly string[]).includes(k)
      &&(typeof v==='string'&&v.length<=4000||typeof v==='number'&&Number.isFinite(v)));
}
export function createMemberGranularHttpBoundary(deps?:MemberHttpDependencies){
  if(!deps||deps.enabled!==true||deps.environment!=='SYNTHETIC_TEST_ONLY'||typeof deps.forSession!=='function'||typeof deps.prepare!=='function'
    ||!Buffer.isBuffer(deps.csrfKey)||deps.csrfKey.length<32||typeof deps.now!=='function')return async(_request:Request)=>unavailable();
  const d=deps;
  // Existing CSRF implementation, independent cryptographic purpose; no cross-route reuse.
  const key=createHmac('sha256',d.csrfKey).update('PANDILLAS_MEMBER_MUTATION_V1|'+path).digest();
  const pending=new Map<string,{input:string;proposal:MemberProposal;expires:number}>();
  const sessionCookie=(r:Request)=>{const parts=(r.headers.get('cookie')||'').split(';').map(p=>p.trim()).filter(p=>p.startsWith('ceipol_session='));
    if(parts.length!==1)return null;try{return decodeURIComponent(parts[0].slice('ceipol_session='.length))||null;}catch{return null;}};
  const verified=async(token:string)=>{const p=await d.forSession(token);if(p?.environment!=='SYNTHETIC_TEST_ONLY'||await p.readSession()!==token)throw Error('SESSION_REJECTED');
    const actor=await p.identity(token);if(!actor?.institutionalUserId||!await p.sessionActive(token,actor))throw Error('SESSION_REJECTED');return p;};
  const handler=createOrganizationHttpSecurity({origin:d.origin,csrfKey:key,now:d.now,path,limit:64*1024,
    readVerifiedSession:async r=>{const token=sessionCookie(r);if(!token)return null;try{await verified(token);return token;}catch{return null;}},validRequest:valid,
    invoke:async(token,input:MemberHttpIntent)=>{
      const p=await verified(token),permission=input.intent==='CREATE'?'PANDILLAS.MEMBER.CREATE':'PANDILLAS.MEMBER.UPDATE';
      const custody=await p.custody(input.gangId);
      if(!custody||custody.kind!=='LEGACY_PROJECT_BACKED'||custody.masterGangId!==input.gangId||custody.authorizationPolicy!=='EXISTING_PROJECT_GRANTS'||custody.custodyProjectId!==input.custodyProjectId)return {status:'REJECTED',code:'CUSTODY_MISMATCH'};
      const actor=await p.identity(token);
      for(const action of ['READ','WRITE'] as const){const access=await p.access({sessionToken:token,projectId:custody.custodyProjectId,action});if(!access.allowed||access.actor.institutionalUserId!==actor.institutionalUserId
        ||access.projectId!==custody.custodyProjectId||access.action!==action||access.policyVersion!=='EXPLICIT_ACTION_GRANT_V1')return {status:'REJECTED',code:action+'_DENIED'};}
      const lookup=createHmac('sha256',key).update(token+'|'+input.operationId).digest('hex');
      const identity=JSON.stringify({...input,operation:input.intent});
      let stored=pending.get(lookup);
      if(stored&&stored.input!==identity)return {status:'REJECTED',code:'OPERATION_DIVERGENT'};
      if(stored&&stored.expires<=d.now())return {status:'REJECTED',code:'OPERATION_EXPIRED'};
      if(!stored){
        if(input.operation==='RECONCILE')return {status:'REJECTED',code:'RECONCILIATION_CONTEXT_MISSING'};
        for(const [k,v]of pending)if(v.expires<=d.now())pending.delete(k);
        if(pending.size>=128)return {status:'REJECTED',code:'CAPACITY_REJECTED'};
        const proposal=await d.prepare(token,JSON.parse(JSON.stringify(input)));
        if(!proposal||!id(proposal.scope?.memberIdentityId)||proposal.permission!==permission||proposal.operationId!==input.operationId
          ||proposal.scope.gangId!==input.gangId||proposal.scope.custodyProjectId!==custody.custodyProjectId
          ||proposal.scope.contextId!==input.contextId||proposal.scope.tabId!==input.tabId
          ||proposal.scope.selectionRevision!==input.selectionRevision||proposal.scope.generation!==input.generation
          ||proposal.expectedVersion?.strategy!=='LEGACY_UPDATED_AT'||proposal.expectedVersion.updatedAt!==input.expectedUpdatedAt)return {status:'REJECTED',code:'CANONICAL_PREPARATION_REJECTED'};
        stored={input:identity,proposal:JSON.parse(JSON.stringify(proposal)),expires:d.now()+300000};pending.set(lookup,stored);
      }
      const selected=await p.selection(token,await p.identity(token),stored.proposal.scope);
      if(!selected?.active||Object.keys(selected.scope).length!==7||!['gangId','custodyProjectId','contextId','tabId','selectionRevision','generation','memberIdentityId']
        .every(k=>selected.scope[k as keyof typeof selected.scope]===stored!.proposal.scope[k as keyof typeof stored.proposal.scope]))return {status:'REJECTED',code:'SELECTION_STALE'};
      const composition=createMemberGranularServerComposition(p);
      return input.operation==='RECONCILE'?composition.reconcile(stored.proposal):composition.execute(stored.proposal);
    },validResponse:(request:unknown,response:unknown)=>{
      const input=request as MemberHttpIntent,result=response as MemberAdapterResult;
      if(result?.status==='REJECTED')return typeof result.code==='string'&&/^[A-Z0-9_]{1,100}$/.test(result.code);
      if(result?.status==='UNCERTAIN')return result.code==='RECONCILIATION_REQUIRED';
      if(result?.status!=='CONFIRMED_SYNTHETIC')return false;
      return result.receipt?.environment==='SYNTHETIC_ONLY'&&result.receipt.schema==='PANDILLAS_MEMBER_RECEIPT_V1'
        &&result.receipt.operationId===input.operationId&&result.receipt.scope.gangId===input.gangId
        &&result.receipt.scope.custodyProjectId===input.custodyProjectId&&result.receipt.scope.contextId===input.contextId
        &&result.receipt.scope.tabId===input.tabId&&result.receipt.scope.selectionRevision===input.selectionRevision&&result.receipt.scope.generation===input.generation;
    }});
  return async(request:Request)=>{const response=await handler(request);
    if(new URL(request.url).pathname===path+'/csrf'&&response.ok){const body=await response.json();return new Response(JSON.stringify({...body,fields:MEMBER_EDIT_FIELDS,environment:'SYNTHETIC_TEST_ONLY'}),{status:response.status,headers:response.headers});}
    return response;};
}
let registered:ReturnType<typeof createMemberGranularHttpBoundary>|undefined;
/** Explicit test registration only; no environment-variable or production fallback. */
export function registerMemberGranularHttpForTest(deps:MemberHttpDependencies){if(registered||deps.environment!=='SYNTHETIC_TEST_ONLY'||deps.enabled!==true)throw Error('REGISTRATION_REJECTED');const handler=createMemberGranularHttpBoundary(deps);registered=handler;return()=>{if(registered===handler)registered=undefined;};}
export async function dispatchMemberGranularHttp(request:Request){return registered?registered(request):unavailable();}
