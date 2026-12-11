import 'server-only';
import {createHash} from 'crypto';
import {createSyntheticMemberGrantAdministration} from './pandillasMemberGranularGrants';
import type {MemberServerCompositionDependencies} from './pandillasMemberGranularServerComposition';
import type {MemberPermission,MemberScope} from './pandillasMemberGranularCore';
type Actor=Awaited<ReturnType<MemberServerCompositionDependencies['identity']>>;
export type MemberAuthorityDependencies=Pick<MemberServerCompositionDependencies,'environment'|'readSession'|'identity'|'access'|'custody'|'selection'|'grantLedger'|'mandate'|'now'> & {
 sessionState(token:string,actor:Actor):Promise<'ACTIVE'|'EXPIRED'|'REVOKED'|'UNKNOWN'>;
 revocationCurrent(token:string,actor:Actor,scope:MemberScope):Promise<boolean>;
};
export type MemberAuthorityEvaluation={status:'EVALUATED_TEST_ONLY';permission:MemberPermission;scope:MemberScope;ledgerRevision:number}
 | {status:'REJECTED';code:string};
// Strict JSON data only, stable comparison of scope/ledger and no coercion via getters/toJSON.
export function memberPreparationDigest(value:unknown):string{
 const seen=new Set<object>();
 const encode=(v:unknown):string=>{
  if(v===null||typeof v==='string'||typeof v==='boolean')return JSON.stringify(v);
  if(typeof v==='number'&&Number.isFinite(v))return JSON.stringify(v);
  if(!v||typeof v!=='object'||seen.has(v)||!Array.isArray(v)&&![Object.prototype,null].includes(Object.getPrototypeOf(v)))throw Error('INVALID_DATA');
  const ds=Object.getOwnPropertyDescriptors(v);if(Reflect.ownKeys(v).some(k=>typeof k!=='string')||Object.entries(ds).some(([k,d])=>!(Array.isArray(v)&&k==='length')&&(!d.enumerable||!('value'in d))))throw Error('INVALID_DATA');
  seen.add(v);let result:string;
  if(Array.isArray(v)){if(Object.keys(v).length!==v.length)throw Error('INVALID_DATA');result='['+Array.from({length:v.length},(_,i)=>encode(ds[String(i)].value)).join(',')+']';}
  else result='{'+Object.keys(ds).sort().map(k=>JSON.stringify(k)+':'+encode(ds[k].value)).join(',')+'}';seen.delete(v);return result;
 };return createHash('sha256').update(encode(value)).digest('hex');
}
export function createMemberGranularAuthorityProvider(d?:MemberAuthorityDependencies){
 const configured=!!d&&d.environment==='SYNTHETIC_TEST_ONLY'&&['readSession','identity','access','custody','selection','grantLedger','mandate','now','sessionState','revocationCurrent']
  .every(k=>typeof(d as unknown as Record<string,unknown>)[k]==='function');
 const reject=(code:string):MemberAuthorityEvaluation=>({status:'REJECTED',code});
 return Object.freeze({institutionalActivation:'DISABLED' as const,
  async evaluate(token:unknown,scope:MemberScope,permission:MemberPermission):Promise<MemberAuthorityEvaluation>{
   if(!configured||!d||d.environment!=='SYNTHETIC_TEST_ONLY')return reject('AUTHORITY_DISABLED');
   try{
    if(typeof token!=='string'||!token||await d.readSession()!==token)return reject('SESSION_REJECTED');
    const actor=await d.identity(token);if(!actor?.institutionalUserId)return reject('IDENTITY_REJECTED');
    const check=async()=>{
     const current=await d.identity(token);if(current?.institutionalUserId!==actor.institutionalUserId||await d.readSession()!==token)return 'IDENTITY_CHANGED';
     if(await d.sessionState(token,current)!=='ACTIVE')return 'SESSION_REJECTED';
     if(await d.revocationCurrent(token,current,scope)!==true)return 'REVOCATION_REJECTED';
     const custody=await d.custody(scope.gangId);
     if(!custody||custody.kind!=='LEGACY_PROJECT_BACKED'||custody.masterGangId!==scope.gangId||custody.custodyProjectId!==scope.custodyProjectId||custody.authorizationPolicy!=='EXISTING_PROJECT_GRANTS')return 'CUSTODY_MISMATCH';
     for(const action of ['READ','WRITE'] as const){const a=await d.access({sessionToken:token,projectId:scope.custodyProjectId,action});
      if(!a.allowed||a.actor.institutionalUserId!==actor.institutionalUserId||a.projectId!==scope.custodyProjectId||a.action!==action||a.policyVersion!=='EXPLICIT_ACTION_GRANT_V1'||a.authorizationBasis!=='EXPLICIT_ACTIVE_ACTION_GRANT')return action+'_DENIED';}
     const selected=await d.selection(token,current,scope);if(!selected?.active||memberPreparationDigest(selected.scope)!==memberPreparationDigest(scope))return 'SELECTION_STALE';return null;
    };
    let failure=await check();if(failure)return reject(failure);
    const ledger=await d.grantLedger(actor,scope);if(!ledger)return reject('GRANULAR_DENIED');const initial=memberPreparationDigest(ledger);
    const source=createSyntheticMemberGrantAdministration({identity:async()=>actor,custody:async s=>({scope:s,resolved:memberPreparationDigest(s)===memberPreparationDigest(scope),readAllowed:true}),
     mandate:d.mandate,now:d.now,auditReference:()=>{throw Error('ADMINISTRATION_NOT_EXPOSED');}},{syntheticOnly:true});
    if(!await source.evaluate(token,ledger,permission,scope))return reject('GRANULAR_DENIED');
    failure=await check();if(failure)return reject(failure);const fresh=await d.grantLedger(actor,scope);
    if(!fresh||memberPreparationDigest(fresh)!==initial||!await source.evaluate(token,fresh,permission,scope))return reject('GRANULAR_CHANGED');
    return {status:'EVALUATED_TEST_ONLY',permission,scope:JSON.parse(JSON.stringify(scope)),ledgerRevision:ledger.revision};
   }catch{return reject('AUTHORITY_UNAVAILABLE');}
  },
 });
}
