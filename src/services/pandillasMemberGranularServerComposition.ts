import { createHash } from 'crypto';
import type { resolveInstitutionalSessionIdentity } from './institutionalSessionIdentityService';
import type { authorizeInstitutionalProjectAccess } from './institutionalProjectAccessService';
import type { resolvePandillasCustodyScope } from './pandillasCustodyResolver';
import { createSyntheticMemberGrantAdministration, type MemberGrantLedger, type MemberGrantPorts } from './pandillasMemberGranularGrants';
import { createMemberGranularFirestoreBridge, type MemberFirestoreBridgeDependencies } from './pandillasMemberGranularFirestoreBridge';
import { createMemberGranularAdapter, type MemberAdapterResult } from './pandillasMemberGranularAdapter';
import { MemberGranularError, type MemberProposal, type MemberScope, type MemberGranularDependencies } from './pandillasMemberGranularCore';

type Actor = Awaited<ReturnType<typeof resolveInstitutionalSessionIdentity>>;
export type MemberServerCompositionDependencies = {
  environment: 'SYNTHETIC_TEST_ONLY';
  readSession(): Promise<unknown>;
  identity: typeof resolveInstitutionalSessionIdentity;
  sessionActive(token: unknown, actor: Actor): Promise<boolean>;
  access: typeof authorizeInstitutionalProjectAccess;
  custody: typeof resolvePandillasCustodyScope;
  selection(token: unknown, actor: Actor, hints: MemberScope): Promise<{scope: MemberScope; active: boolean}>;
  /** Private server-owned source; never a browser-supplied ledger or permission flag. */
  grantLedger(actor: Actor, scope: MemberScope): Promise<MemberGrantLedger | null>;
  mandate: MemberGrantPorts['mandate'];
  target: MemberGranularDependencies['target'];
  backend: MemberFirestoreBridgeDependencies['backend'];
  references(scope: MemberScope): MemberFirestoreBridgeDependencies['references'];
  now(): number;
};
function fail(code: string): never { throw new MemberGranularError(code); }
function json(value: unknown, seen = new Set<object>()): string {
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return JSON.stringify(value);
  if (typeof value === 'number' && Number.isFinite(value)) return JSON.stringify(value);
  if (!value || typeof value !== 'object' || seen.has(value) || !Array.isArray(value) && ![null,Object.prototype].includes(Object.getPrototypeOf(value))) return fail('COMPOSITION_INPUT_INVALID');
  const ds = Object.getOwnPropertyDescriptors(value);
  if (Reflect.ownKeys(value).some(k=>typeof k!=='string') || Object.entries(ds).some(([k,d])=>
    !(Array.isArray(value)&&k==='length')&&(!d.enumerable||!('value'in d))))return fail('COMPOSITION_INPUT_INVALID');
  seen.add(value);let encoded:string;
  if(Array.isArray(value)){
    if(Object.keys(value).length!==value.length||Object.keys(value).some((k,i)=>k!==String(i)))fail('COMPOSITION_INPUT_INVALID');
    encoded='['+Array.from({length:value.length},(_,i)=>json(ds[String(i)].value,seen)).join(',')+']';
  }else encoded='{'+Object.keys(ds).sort().map(k=>JSON.stringify(k)+':'+json(ds[k].value,seen)).join(',')+'}';
  seen.delete(value);return encoded;
}
const digest=(v:unknown)=>createHash('sha256').update(json(v)).digest('hex');
const same=(a:unknown,b:unknown)=>digest(a)===digest(b);

/** Server composition is prepared only; no cookie reader, client, route or LIVE default. */
export function createMemberGranularServerComposition(deps?:MemberServerCompositionDependencies){
  async function dispatch(input:MemberProposal,reconcile:boolean):Promise<MemberAdapterResult>{
    try{
      if(!deps||deps.environment!=='SYNTHETIC_TEST_ONLY'||['readSession','identity','sessionActive','access','custody','selection','grantLedger','mandate','target','references','now']
        .some(k=>typeof(deps as unknown as Record<string,unknown>)[k]!=='function')||!deps.backend)fail('COMPOSITION_DISABLED');
      const d=deps,request=JSON.parse(json(input)) as MemberProposal;
      if(!request?.scope||!['PANDILLAS.MEMBER.CREATE','PANDILLAS.MEMBER.UPDATE'].includes(request.permission))fail('COMPOSITION_INPUT_INVALID');
      const token=await d.readSession();
      const actor=await d.identity(token);
      if(!actor?.institutionalUserId||!await d.sessionActive(token,actor))fail('SESSION_REJECTED');
      async function common(s:MemberScope){
        const currentToken=await d.readSession();
        if(currentToken!==token)fail('SESSION_CHANGED');
        const current=await d.identity(currentToken);
        if(current.institutionalUserId!==actor.institutionalUserId||!await d.sessionActive(currentToken,current))fail('SESSION_CHANGED');
        const custody=await d.custody(s.gangId);
        if(!custody||custody.kind!=='LEGACY_PROJECT_BACKED'||custody.masterGangId!==s.gangId
          ||custody.custodyProjectId!==s.custodyProjectId||custody.authorizationPolicy!=='EXISTING_PROJECT_GRANTS')fail('CUSTODY_MISMATCH');
        for(const action of ['READ','WRITE'] as const){
          const access=await d.access({sessionToken:token,projectId:custody.custodyProjectId,action});
          if(!access.allowed||access.actor.institutionalUserId!==actor.institutionalUserId||access.projectId!==custody.custodyProjectId
            ||access.action!==action||access.policyVersion!=='EXPLICIT_ACTION_GRANT_V1'||access.authorizationBasis!=='EXPLICIT_ACTIVE_ACTION_GRANT')fail(action==='WRITE'?'WRITE_DENIED':'READ_DENIED');
        }
        const selected=await d.selection(token,current,s);
        if(!selected?.active||!same(selected.scope,s))fail('SELECTION_STALE');
        return current;
      }
      await common(request.scope);
      const baseline=await d.grantLedger(actor,request.scope);
      if(!baseline)fail('GRANULAR_DENIED');
      const expectedLedgerDigest=digest(baseline);
      const grantSource=createSyntheticMemberGrantAdministration({
        identity:async t=>{if(t!==token)fail('SESSION_CHANGED');return common(request.scope);},
        custody:async s=>{await common(s);return {scope:s,resolved:true,readAllowed:true};},
        mandate:d.mandate,auditReference:()=>{fail('ADMINISTRATION_NOT_EXPOSED');},now:d.now,
      },{syntheticOnly:true});
      async function grant(s:MemberScope,permission:MemberProposal['permission']){
        if(!same(s,request.scope)||permission!==request.permission)fail('GRANULAR_SCOPE_MISMATCH');
        await common(s);
        const ledger=await d.grantLedger(actor,s);
        if(!ledger||digest(ledger)!==expectedLedgerDigest)fail('GRANULAR_CHANGED');
        const capability=await grantSource.evaluate(token,ledger,permission,s);
        if(!capability)fail('GRANULAR_DENIED');return capability;
      }
      await grant(request.scope,request.permission);
      const bridge=createMemberGranularFirestoreBridge({
        scope:request.scope,backend:d.backend,references:d.references(request.scope),
        preauthorize:async s=>{await grant(s,request.permission);return {actorId:actor.institutionalUserId,scope:s,readAllowed:true,custodyResolved:true};},
        authority:{
          session:async t=>{if(t!==token)fail('SESSION_CHANGED');return common(request.scope);},
          selection:async(a,s)=>{if(a.institutionalUserId!==actor.institutionalUserId)fail('SESSION_CHANGED');await common(s);
            return {scope:s,active:true,readAllowed:true,custodyResolved:true};},
          grant:async(a,s,p)=>{if(a.institutionalUserId!==actor.institutionalUserId)fail('SESSION_CHANGED');return grant(s,p);},
          target:async(a,s,p)=>{await grant(s,p);return d.target(a,s,p);},
          revalidate:async(a,s)=>{if(a.institutionalUserId!==actor.institutionalUserId)return false;await grant(s,request.permission);return true;},now:d.now,
        },
      });
      const adapter=createMemberGranularAdapter(bridge,{syntheticOnly:true});
      return reconcile?adapter.reconcile(token,request):adapter.execute(token,request);
    }catch(error){return {status:'REJECTED',code:error instanceof MemberGranularError?error.code:'COMPOSITION_UNAVAILABLE'};}
  }
  return Object.freeze({activation:'DISABLED' as const,
    execute:(request:MemberProposal)=>dispatch(request,false),reconcile:(request:MemberProposal)=>dispatch(request,true)});
}
