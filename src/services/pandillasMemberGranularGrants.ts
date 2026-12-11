import { createHash } from 'crypto';
import { MEMBER_POLICY, MEMBER_PERMISSIONS, MemberGranularError,
  type MemberPermission, type MemberScope, type MemberGranularDependencies } from './pandillasMemberGranularCore';

export const GRANT_CONTRACT = 'PANDILLAS_MEMBER_GRANT_V1' as const;
type Actor = { institutionalUserId: string };
export type VerifiedMemberMandate = {
  reference: string; revision: number; verified: true; basisReference: string;
  subjectId: string; scope: MemberScope; permission: MemberPermission;
  approverId: string; executorId: string; suspenderId: string; revokerId: string;
  validFrom: number; expiresAt: number; revoked: boolean;
};
type Proposal = { reference: string; subjectId: string; scope: MemberScope; permission: MemberPermission;
  basisReference: string; expiresAt: number; grantExpiresAt: number; status: 'REQUESTED' | 'APPROVED' | 'APPLIED';
  approval: null | { actorId: string; mandateReference: string; mandateRevision: number; executorId: string } };
export type SyntheticMemberGrant = {
  contract: typeof GRANT_CONTRACT; environment: 'SYNTHETIC_ONLY'; reference: string;
  subjectId: string; scope: MemberScope; permission: MemberPermission; policy: typeof MEMBER_POLICY;
  mandateReference: string; mandateRevision: number; basisReference: string;
  approverId: string; executorId: string; validFrom: number; expiresAt: number;
  state: 'ACTIVE' | 'SUSPENDED' | 'REVOKED'; revision: number; auditReference: string;
};
type GrantEvent = { operationId: string; kind: GrantCommand['kind']; actorId: string;
  auditReference: string; beforeRevision: number; afterRevision: number; recordedAt: number;
  grantBefore: SyntheticMemberGrant | null; grantAfter: SyntheticMemberGrant | null };
export type MemberGrantLedger = { revision: number; proposal: Proposal | null; grant: SyntheticMemberGrant | null; history: GrantEvent[] };
export type GrantCommand =
  | { kind: 'REQUEST'; operationId: string; scope: MemberScope; permission: MemberPermission; basisReference: string; grantExpiresAt: number }
  | { kind: 'APPROVE' | 'PREPARE_APPLY'; operationId: string; proposalReference: string; mandateReference: string }
  | { kind: 'SUSPEND' | 'REVOKE'; operationId: string; grantReference: string; mandateReference: string };
export type MemberGrantPorts = {
  identity(token: unknown): Promise<Actor | null>;
  custody(scope: MemberScope): Promise<{scope: MemberScope; resolved: boolean; readAllowed: boolean}>;
  mandate(reference: string): Promise<VerifiedMemberMandate | null>;
  auditReference(operationId: string): string;
  now(): number;
};
export type SyntheticGrantPlan = { environment: 'SYNTHETIC_ONLY'; expectedRevision: number; beforeDigest: string;
  status: 'PREPARED_SYNTHETIC_ONLY'; next: MemberGrantLedger };
function deny(code: string): never { throw new MemberGranularError(code); }
function canonical(v: unknown, seen = new Set<object>()): string {
  if (v === null || typeof v === 'string' || typeof v === 'boolean') return JSON.stringify(v);
  if (typeof v === 'number' && Number.isFinite(v)) return JSON.stringify(v);
  if (!v || typeof v !== 'object' || seen.has(v) || !Array.isArray(v) && ![null,Object.prototype].includes(Object.getPrototypeOf(v))) return deny('GRANT_DATA_INVALID');
  const descriptors = Object.getOwnPropertyDescriptors(v);
  if (Reflect.ownKeys(v).some(k=>typeof k!=='string') || Object.entries(descriptors).some(([k,d])=>
    !(Array.isArray(v)&&k==='length')&&(!d.enumerable||!('value'in d)))) return deny('GRANT_DATA_INVALID');
  seen.add(v);
  let out: string;
  if (Array.isArray(v)) {
    if(Object.keys(v).length!==v.length||Object.keys(v).some((k,i)=>k!==String(i)))deny('GRANT_DATA_INVALID');
    out='['+Array.from({length:v.length},(_,i)=>canonical(descriptors[String(i)].value,seen)).join(',')+']';
  } else out='{'+Object.keys(descriptors).sort().map(k=>JSON.stringify(k)+':'+canonical(descriptors[k].value,seen)).join(',')+'}';
  seen.delete(v);return out;
}
const clone = <T>(v:T):T => JSON.parse(canonical(v));
const hash = (v:unknown) => createHash('sha256').update(canonical(v)).digest('hex');
function freeze<T>(v:T):T {if(v&&typeof v==='object'){Object.values(v).forEach(freeze);Object.freeze(v);}return v;}
function id(v:unknown): asserts v is string {if(typeof v!=='string'||!/^[A-Za-z0-9_-]{1,1500}$/.test(v))deny('GRANT_REFERENCE_INVALID');}
function scope(s:MemberScope) {
  if(!s||Object.keys(s).sort().join(',')!=='contextId,custodyProjectId,gangId,generation,memberIdentityId,selectionRevision,tabId')deny('GRANT_SCOPE_INVALID');
  [s.gangId,s.custodyProjectId,s.contextId,s.tabId,s.memberIdentityId].forEach(id);
  if(!Number.isSafeInteger(s.generation)||s.generation<0||!Number.isSafeInteger(s.selectionRevision)||s.selectionRevision<0)deny('GRANT_SCOPE_INVALID');
}
function ledger(s:MemberGrantLedger) {
  if(!s||Object.keys(s).sort().join(',')!=='grant,history,proposal,revision'||!Number.isSafeInteger(s.revision)
    ||!Array.isArray(s.history)||s.revision!==s.history.length)deny('GRANT_LEDGER_INVALID');
  if(s.history.some((e,i)=>e.beforeRevision!==i||e.afterRevision!==i+1)||new Set(s.history.map(e=>e.operationId)).size!==s.history.length)deny('GRANT_LEDGER_INVALID');
}
function mandate(m:VerifiedMemberMandate|null, s:MemberScope, permission:MemberPermission, subjectId:string, now:number) {
  if(!Number.isFinite(now)||!m||m.verified!==true||m.revoked!==false||!Number.isSafeInteger(m.revision)||m.revision<1
    ||m.subjectId!==subjectId||m.permission!==permission||hash(m.scope)!==hash(s)
    ||!Number.isFinite(m.validFrom)||!Number.isFinite(m.expiresAt)||now<m.validFrom||now>=m.expiresAt)deny('MANDATE_INVALID');
  [m.reference,m.basisReference,m.subjectId,m.approverId,m.executorId,m.suspenderId,m.revokerId].forEach(id);
  if(m.approverId===m.executorId)deny('ACTOR_SEPARATION_REQUIRED');
  return m;
}
export function emptyMemberGrantLedger(): MemberGrantLedger { return freeze({revision:0,proposal:null,grant:null,history:[]}); }
/** Pure fixture CAS. Not a database transaction, signature, durable grant or live gate. */
export function applySyntheticGrantPlan(current:MemberGrantLedger,plan:SyntheticGrantPlan):MemberGrantLedger {
  ledger(current);ledger(plan.next);
  if(plan.environment!=='SYNTHETIC_ONLY'||plan.status!=='PREPARED_SYNTHETIC_ONLY'||current.revision!==plan.expectedRevision
    ||hash(current)!==plan.beforeDigest||plan.next.revision!==current.revision+1
    ||hash(plan.next.history.slice(0,-1))!==hash(current.history))deny('GRANT_REVISION_CONFLICT');
  return freeze(clone(plan.next));
}
export function createSyntheticMemberGrantAdministration(ports?:MemberGrantPorts,options?:{syntheticOnly:true}) {
  const enabled=()=>{if(!ports||options?.syntheticOnly!==true||['identity','custody','mandate','auditReference','now']
    .some(k=>typeof(ports as unknown as Record<string,unknown>)[k]!=='function'))deny('GRANT_ADMIN_DISABLED');return ports;};
  async function custody(p:MemberGrantPorts,s:MemberScope){scope(s);const resolved=await p.custody(s);
    if(!resolved?.resolved||!resolved.readAllowed||hash(resolved.scope)!==hash(s))deny('GRANT_CUSTODY_DENIED');}
  return Object.freeze({activation:'DISABLED' as const,
    async plan(token:unknown,input:MemberGrantLedger,expectedRevision:number,action:GrantCommand):Promise<SyntheticGrantPlan>{
      const p=enabled(),state=clone(input),cmd=clone(action),beforeDigest=hash(state);ledger(state);id(cmd.operationId);
      let usedMandate: VerifiedMemberMandate | null = null;
      if(expectedRevision!==state.revision)deny('GRANT_REVISION_CONFLICT');
      if(state.history.some(e=>e.operationId===cmd.operationId))deny('GRANT_REPLAY_REJECTED');
      const actor=await p.identity(token);if(!actor?.institutionalUserId)deny('GRANT_SESSION_INVALID');id(actor.institutionalUserId);
      const now=p.now();if(!Number.isFinite(now)||now<0)deny('GRANT_TIME_INVALID');
      const audit=p.auditReference(cmd.operationId);id(audit);if(state.history.some(e=>e.auditReference===audit))deny('GRANT_AUDIT_COLLISION');
      const before=clone(state.grant);
      if(cmd.kind==='REQUEST') {
        scope(cmd.scope);id(cmd.basisReference);if(!MEMBER_PERMISSIONS.includes(cmd.permission))deny('GRANT_PERMISSION_INVALID');
        if(!Number.isFinite(cmd.grantExpiresAt)||cmd.grantExpiresAt<=now)deny('GRANT_EXPIRY_INVALID');
        await custody(p,cmd.scope);
        if(state.proposal||state.grant)deny('GRANT_ALREADY_REQUESTED');
        state.proposal={reference:cmd.operationId,subjectId:actor.institutionalUserId,scope:cmd.scope,permission:cmd.permission,
          basisReference:cmd.basisReference,expiresAt:now+300000,grantExpiresAt:cmd.grantExpiresAt,status:'REQUESTED',approval:null};
      } else if(cmd.kind==='APPROVE'||cmd.kind==='PREPARE_APPLY') {
        const proposal=state.proposal;if(!proposal||proposal.reference!==cmd.proposalReference||now>=proposal.expiresAt||now>=proposal.grantExpiresAt)deny('GRANT_PROPOSAL_INVALID');
        await custody(p,proposal.scope);const m=mandate(await p.mandate(cmd.mandateReference),proposal.scope,proposal.permission,proposal.subjectId,now);
        if(m.reference!==cmd.mandateReference||m.basisReference!==proposal.basisReference)deny('MANDATE_INVALID');
        usedMandate=clone(m);
        if(cmd.kind==='APPROVE') {
          if(proposal.status!=='REQUESTED'||actor.institutionalUserId!==m.approverId)deny('GRANT_APPROVAL_DENIED');
          proposal.status='APPROVED';proposal.expiresAt=Math.min(proposal.expiresAt,m.expiresAt,proposal.grantExpiresAt);
          proposal.approval={actorId:m.approverId,mandateReference:m.reference,mandateRevision:m.revision,executorId:m.executorId};
        } else {
          const approval=proposal.approval;
          if(proposal.status!=='APPROVED'||state.grant||!approval||actor.institutionalUserId!==m.executorId
            ||actor.institutionalUserId===approval.actorId||approval.actorId!==m.approverId||approval.executorId!==m.executorId
            ||approval.mandateReference!==m.reference||approval.mandateRevision!==m.revision)deny('GRANT_APPLICATION_DENIED');
          proposal.status='APPLIED';state.grant={contract:GRANT_CONTRACT,environment:'SYNTHETIC_ONLY',reference:cmd.operationId,
            subjectId:proposal.subjectId,scope:proposal.scope,permission:proposal.permission,policy:MEMBER_POLICY,
            mandateReference:m.reference,mandateRevision:m.revision,basisReference:m.basisReference,
            approverId:m.approverId,executorId:m.executorId,validFrom:now,expiresAt:Math.min(proposal.grantExpiresAt,m.expiresAt),
            state:'ACTIVE',revision:1,auditReference:audit};
        }
      } else if(cmd.kind==='SUSPEND'||cmd.kind==='REVOKE') {
        const grant=state.grant;
        if(!grant||grant.reference!==cmd.grantReference||grant.state==='REVOKED'||cmd.kind==='SUSPEND'&&grant.state!=='ACTIVE')deny('GRANT_REVOCATION_TARGET_INVALID');
        await custody(p,grant.scope);const m=mandate(await p.mandate(cmd.mandateReference),grant.scope,grant.permission,grant.subjectId,now);
        if(m.reference!==cmd.mandateReference||actor.institutionalUserId!==(cmd.kind==='SUSPEND'?m.suspenderId:m.revokerId))deny('GRANT_REVOCATION_DENIED');
        usedMandate=clone(m);
        grant.state=cmd.kind==='SUSPEND'?'SUSPENDED':'REVOKED';grant.revision++;grant.auditReference=audit;
      } else deny('GRANT_COMMAND_INVALID');
      // Recheck server identity and custody after awaiting documentary dependencies.
      const currentActor=await p.identity(token);if(currentActor?.institutionalUserId!==actor.institutionalUserId)deny('GRANT_SESSION_CHANGED');
      await custody(p,(state.grant??state.proposal)!.scope);
      if(usedMandate){const resource=state.grant??state.proposal!;
        const current=mandate(await p.mandate(usedMandate.reference),resource.scope,resource.permission,resource.subjectId,p.now());
        if(hash(current)!==hash(usedMandate))deny('MANDATE_CHANGED');}
      state.history.push({operationId:cmd.operationId,kind:cmd.kind,actorId:actor.institutionalUserId,auditReference:audit,
        beforeRevision:state.revision,afterRevision:state.revision+1,recordedAt:now,grantBefore:before,grantAfter:clone(state.grant)});
      state.revision++;
      return freeze({environment:'SYNTHETIC_ONLY',expectedRevision,beforeDigest,status:'PREPARED_SYNTHETIC_ONLY',next:state});
    },
    async evaluate(token:unknown,input:MemberGrantLedger,permission:MemberPermission,s:MemberScope):Promise<Awaited<ReturnType<MemberGranularDependencies['grant']>>>{
      try {
        const p=enabled(),state=clone(input);ledger(state);scope(s);
        const actor=await p.identity(token),g=state.grant,now=p.now();
        if(!actor||!g||g.contract!==GRANT_CONTRACT||g.environment!=='SYNTHETIC_ONLY'||g.policy!==MEMBER_POLICY
          ||g.subjectId!==actor.institutionalUserId||g.permission!==permission||!MEMBER_PERMISSIONS.includes(permission)
          ||hash(g.scope)!==hash(s)||g.state!=='ACTIVE'||!Number.isSafeInteger(g.revision)||g.revision<1
          ||!Number.isFinite(now)||!Number.isFinite(g.validFrom)||!Number.isFinite(g.expiresAt)||now<g.validFrom||now>=g.expiresAt
          ||g.approverId===g.executorId||!g.auditReference) return null;
        const applied=state.history.find(e=>e.kind==='PREPARE_APPLY'&&e.operationId===g.reference);
        if(!applied||applied.actorId!==g.executorId||!applied.grantAfter
          ||!state.history.some(e=>e.kind==='APPROVE'&&e.actorId===g.approverId&&e.afterRevision<applied.afterRevision)
          ||hash(state.history.at(-1)?.grantAfter)!==hash(g))return null;
        await custody(p,s);const m=mandate(await p.mandate(g.mandateReference),s,permission,g.subjectId,now);
        if(m.reference!==g.mandateReference||m.revision!==g.mandateRevision||m.basisReference!==g.basisReference
          ||m.approverId!==g.approverId||m.executorId!==g.executorId) return null;
        return freeze({policy:MEMBER_POLICY,permission,scope:clone(s),institutionalUserId:g.subjectId,state:'ACTIVE',validFrom:g.validFrom,expiresAt:g.expiresAt});
      } catch { return null; }
    },
  });
}
