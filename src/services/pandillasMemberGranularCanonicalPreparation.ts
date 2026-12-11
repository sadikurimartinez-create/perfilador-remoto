import 'server-only';
import {MEMBER_EDIT_FIELDS,validateMemberMutation,MemberGranularError,type MemberAggregate,type MemberScope,type MemberProposal} from './pandillasMemberGranularCore';
import type {MemberHttpIntent} from './pandillasMemberGranularHttpBoundary';
import {memberPreparationDigest,type createMemberGranularAuthorityProvider} from './pandillasMemberGranularAuthorityProvider';
type Master={gangId:string;custodyProjectId:string;version:MemberProposal['expectedVersion'];aggregate:MemberAggregate};
export type MemberCanonicalDependencies={environment:'SYNTHETIC_TEST_ONLY';authority:ReturnType<typeof createMemberGranularAuthorityProvider>;
 /** Server source must independently authenticate token and authorize READ before returning a snapshot. */
 readMaster(token:string,gangId:string):Promise<Master>;
 resolveIdentity(token:string,input:Readonly<MemberHttpIntent>,master:Master):Promise<{
  status:'VERIFIED';memberIdentityId:string;memberIndex:number;identityVersion:number;expectedIdentityVersion:number;r4Bound:boolean;bindingVerified:boolean;
 }|{status:'ABSENT'|'AMBIGUOUS'|'RETIRED'|'INCONSISTENT'}>;
 identityPolicy(token:string,input:Readonly<MemberHttpIntent>,master:Master):Promise<{environment:'SYNTHETIC_ONLY';eligible:boolean;duplicate:boolean;memberIdentityId:string;policyReference:string}>;
 reserve(token:string,operationId:string,memberIdentityId:string,digest:string):Promise<{environment:'SYNTHETIC_ONLY';operationId:string;memberIdentityId:string;requestDigest:string}>;
};
export type MemberCanonicalResult={status:'PREPARED_TEST_ONLY';proposal:MemberProposal;masterDigest:string}
 | {status:'REJECTED'|'RECONCILIATION_REQUIRED';code:string};
const id=(v:unknown)=>typeof v==='string'&&/^[-A-Za-z0-9_]{1,1500}$/.test(v);
export function createMemberGranularCanonicalPreparation(d?:MemberCanonicalDependencies){
 const configured=!!d&&d.environment==='SYNTHETIC_TEST_ONLY'&&typeof d.authority?.evaluate==='function'&&['readMaster','resolveIdentity','identityPolicy','reserve'].every(k=>typeof(d as unknown as Record<string,unknown>)[k]==='function');
 // Ephemeral, explicit test reservation/replay tracking; never a durable grant/identity store.
 const attempts=new Map<string,{digest:string;identity:string}>();
 return Object.freeze({institutionalActivation:'DISABLED' as const,
  async prepare(token:unknown,input:MemberHttpIntent):Promise<MemberCanonicalResult>{
   if(!configured||!d||d.environment!=='SYNTHETIC_TEST_ONLY')return {status:'REJECTED',code:'PREPARATION_DISABLED'};
   try{
    if(typeof token!=='string'||!token)return {status:'REJECTED',code:'SESSION_REJECTED'};
    const request=JSON.parse(JSON.stringify(input)) as MemberHttpIntent;
    if(!request||!['CREATE','UPDATE'].includes(request.intent)||request.operation!==request.intent||!id(request.operationId)||!id(request.gangId)||!id(request.custodyProjectId)||!id(request.contextId)||!id(request.tabId)
     ||!Number.isSafeInteger(request.selectionRevision)||request.selectionRevision<1||!Number.isSafeInteger(request.generation)||request.generation<0
     ||!(request.expectedUpdatedAt===null||Number.isFinite(request.expectedUpdatedAt)&&request.expectedUpdatedAt>=0)
     ||Object.keys(request).sort().join(',')!=='changes,contextId,custodyProjectId,expectedUpdatedAt,gangId,generation,intent,memberReference,operation,operationId,selectionRevision,tabId'
     ||!request.changes||!Object.keys(request.changes).length||Object.keys(request.changes).some(k=>!(MEMBER_EDIT_FIELDS as readonly string[]).includes(k)))return {status:'REJECTED',code:'INVALID_REQUEST'};
    if(request.intent==='CREATE'?request.memberReference!==null:typeof request.memberReference!=='string'||!/^[a-f0-9]{64}$/.test(request.memberReference))return {status:'REJECTED',code:'IDENTITY_REFERENCE_INVALID'};
    const master=await d.readMaster(token,request.gangId),baseline=memberPreparationDigest(master);
    if(master.gangId!==request.gangId||master.custodyProjectId!==request.custodyProjectId||master.aggregate.projectId!==master.custodyProjectId
     ||master.aggregate.id!==undefined&&master.aggregate.id!==master.gangId)return {status:'REJECTED',code:'CUSTODY_MISMATCH'};
    if((master.aggregate.updatedAt??null)!==master.version.updatedAt)return {status:'RECONCILIATION_REQUIRED',code:'MASTER_VERSION_CONFLICT'};
    if(master.version.strategy!=='LEGACY_UPDATED_AT'||master.version.updatedAt!==request.expectedUpdatedAt)return {status:'RECONCILIATION_REQUIRED',code:'MASTER_VERSION_CONFLICT'};
    let identity:string,index:number,r4Bound=false;
    if(request.intent==='CREATE'){
     const policy=await d.identityPolicy(token,request,master);
     if(policy?.environment!=='SYNTHETIC_ONLY'||!policy.eligible||policy.duplicate||!id(policy.memberIdentityId)||!policy.policyReference)return {status:'REJECTED',code:'CREATE_IDENTITY_UNAVAILABLE'};
     identity=policy.memberIdentityId;index=master.aggregate.integrantes.length;
    }else{
     const target=await d.resolveIdentity(token,request,master);
     if(target.status!=='VERIFIED')return {status:target.status==='ABSENT'||target.status==='AMBIGUOUS'?'RECONCILIATION_REQUIRED':'REJECTED',code:'IDENTITY_'+target.status};
     if(!id(target.memberIdentityId)||!target.bindingVerified||!Number.isSafeInteger(target.identityVersion)||target.identityVersion<1||target.identityVersion!==target.expectedIdentityVersion||!Number.isSafeInteger(target.memberIndex)||target.memberIndex<0||target.memberIndex>=master.aggregate.integrantes.length||typeof target.r4Bound!=='boolean')return {status:'REJECTED',code:'IDENTITY_BINDING_INVALID'};
     identity=target.memberIdentityId;index=target.memberIndex;r4Bound=target.r4Bound;
    }
    const scope:MemberScope={gangId:master.gangId,custodyProjectId:master.custodyProjectId,contextId:request.contextId,tabId:request.tabId,selectionRevision:request.selectionRevision,generation:request.generation,memberIdentityId:identity};
    const permission=request.intent==='CREATE'?'PANDILLAS.MEMBER.CREATE':'PANDILLAS.MEMBER.UPDATE';
    const authorization=await d.authority.evaluate(token,scope,permission);if(authorization.status!=='EVALUATED_TEST_ONLY')return authorization;
    const digest=memberPreparationDigest(request),key=memberPreparationDigest([token,request.operationId]),prior=attempts.get(key);
    if(prior&&(prior.digest!==digest||prior.identity!==identity))return {status:'REJECTED',code:'OPERATION_DIVERGENT'};
    if(!prior&&attempts.size>=128)return {status:'REJECTED',code:'PREPARATION_CAPACITY_REJECTED'};
    const proposed=JSON.parse(JSON.stringify(master.aggregate)) as MemberAggregate;
    if(request.intent==='CREATE')proposed.integrantes.push({...request.changes});else Object.assign(proposed.integrantes[index],request.changes);
    validateMemberMutation({original:master.aggregate,proposed,permission,memberIndex:index,r4Bound});
    // Record before awaiting reservation so divergent concurrent requests cannot share operationId.
    attempts.set(key,{digest,identity});
    if(request.intent==='CREATE'){
     const reservation=await d.reserve(token,request.operationId,identity,digest);
     if(reservation?.environment!=='SYNTHETIC_ONLY'||reservation.operationId!==request.operationId||reservation.memberIdentityId!==identity||reservation.requestDigest!==digest)return {status:'REJECTED',code:'RESERVATION_REJECTED'};
    }
    if(memberPreparationDigest(await d.readMaster(token,request.gangId))!==baseline)return {status:'RECONCILIATION_REQUIRED',code:'MASTER_CHANGED'};
    const current=await d.authority.evaluate(token,scope,permission);if(current.status!=='EVALUATED_TEST_ONLY')return current;
    if(current.ledgerRevision!==authorization.ledgerRevision)return {status:'REJECTED',code:'AUTHORITY_CHANGED'};
    return {status:'PREPARED_TEST_ONLY',masterDigest:baseline,proposal:{permission,scope,expectedVersion:master.version,operationId:request.operationId,proposed}};
   }catch(error){return {status:'REJECTED',code:error instanceof MemberGranularError?error.code:'PREPARATION_UNAVAILABLE'};}
  },
 });
}
