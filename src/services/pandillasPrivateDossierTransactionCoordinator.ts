import 'server-only';
import { validatePrivateClientRequest, validatePrivateRevision, validatePrivateLocationTransition,
  projectPrivateAuditMetadata, type PrivateScope, type PrivateGeography } from '@/modules/pandillas/dossierPrivateValidation';
import { photoId } from '@/modules/pandillas/photo-evidence/storagePaths';
import type { DossierIdentityRequest, DossierIdentityResult } from './pandillasDossierIdentityResolver';
import type { GeoProofContent, GeoProofVerification } from './pandillasDossierGeoProof';

export interface SyntheticPrivateRecord {
  schemaVersion: 1; scope: PrivateScope; identityVersion: number; revision: number; geography: PrivateGeography;
  actorInstitutionalUserId: string; recordedAt: number; institutionalEligibility: 'BLOCKED';
}
export interface SyntheticPrivateRequest {
  operationId: string; identity: DossierIdentityRequest;
  changes: { schemaVersion: 1; scope: PrivateScope; identityVersion: number; expectedRevision: number | null; geography: PrivateGeography };
  proof?: string;
}
type Saved = { status: 'SIMULATED_COMMITTED'; revision: number; institutionalEligibility: 'BLOCKED' };
export interface PrivateOperationMarker { actor: string; scope: PrivateScope; content: string; result: Saved; proposalId: string | null }
export interface SyntheticPrivateTransaction {
  resolveIdentity(request: DossierIdentityRequest): Promise<DossierIdentityResult>;
  readCurrent(scope: PrivateScope): Promise<SyntheticPrivateRecord | null>;
  readOperation(operationId: string): Promise<PrivateOperationMarker | null>;
  proposalConsumed(proposalId: string): Promise<boolean>;
  stageCurrent(record: SyntheticPrivateRecord): Promise<void>;
  stageHistory(record: SyntheticPrivateRecord, operationId: string): Promise<void>;
  stageMarker(operationId: string, marker: PrivateOperationMarker): Promise<void>;
  stageAudit(metadata: Record<string, unknown>): Promise<void>;
}
export interface PrivateCoordinatorDependencies {
  // Test-owned dependencies, not a browser flag or production activation mechanism.
  environment: 'SYNTHETIC_TEST_ONLY';
  session(token: unknown): Promise<{ actorInstitutionalUserId: string; expiresAt: number }>;
  authorize(actor: string, scope: PrivateScope, action: 'READ' | 'WRITE'): Promise<boolean>;
  resolveIdentity(session: unknown, request: DossierIdentityRequest): Promise<DossierIdentityResult>;
  prepareEvidence(actor: string, request: SyntheticPrivateRequest): Promise<GeoProofContent>;
  verifyProof(proof: unknown, expected: GeoProofContent, session: string, expiresAt: number): GeoProofVerification;
  transaction<T>(callback: (tx: SyntheticPrivateTransaction) => Promise<T>): Promise<T>;
  readCurrent(scope: PrivateScope): Promise<SyntheticPrivateRecord | null>;
  now(): number;
}
type Failure = { status: 'BLOCKED'; code: string };
function fail(code: string): never { throw new Error(code); }
function canonical(v: any): any {
  if (Array.isArray(v)) return v.map(canonical);
  if (v && typeof v === 'object') return Object.fromEntries(Object.keys(v).sort().map(k => [k,canonical(v[k])]));
  return v;
}
const equal = (a: unknown,b: unknown) => JSON.stringify(canonical(a)) === JSON.stringify(canonical(b));
const safeCodes = new Set(['SESSION_REJECTED','ACCESS_DENIED','IDENTITY_REJECTED','SCOPE_MISMATCH','VALIDATION_REJECTED','REVISION_CONFLICT','PROOF_REJECTED','OPERATION_CONFLICT','PROPOSAL_CONSUMED','HISTORY_POLICY_REQUIRED','SYNTHETIC_ONLY']);
function sanitized(error: unknown): Failure {
  const code = error instanceof Error ? error.message : '';
  return {status:'BLOCKED',code:safeCodes.has(code)?code:'TRANSACTION_UNAVAILABLE'};
}
function verified(result: DossierIdentityResult, request: DossierIdentityRequest, scope: PrivateScope) {
  if (result.status !== 'VERIFIED') fail('IDENTITY_REJECTED');
  if (!equal(result.scope,scope) || result.identityVersion !== request.expectedIdentityVersion
    || result.masterUpdatedAt !== request.expectedMasterUpdatedAt) fail('SCOPE_MISMATCH');
}
/** No real persistence adapter, credentials, routes or defaults. Atomicity is a contract
 * of the injected simulator and must be demonstrated through commit/rollback tests.
 * Marker content is PRIVATE simulation control, never a general audit field.
 */
export function createSyntheticPrivateDossierCoordinator(deps: PrivateCoordinatorDependencies) {
  const gate = () => { if (deps.environment !== 'SYNTHETIC_TEST_ONLY') fail('SYNTHETIC_ONLY'); };
  async function access(session: unknown, identity: DossierIdentityRequest, scope: PrivateScope, action: 'READ' | 'WRITE') {
    gate(); if (typeof session !== 'string' || !session) fail('SESSION_REJECTED');
    let actor; try { actor = await deps.session(session); } catch { return fail('SESSION_REJECTED'); }
    photoId(actor.actorInstitutionalUserId);
    if (!Number.isSafeInteger(actor.expiresAt) || actor.expiresAt <= deps.now()) fail('SESSION_REJECTED');
    if (!await deps.authorize(actor.actorInstitutionalUserId,scope,action)) fail('ACCESS_DENIED');
    verified(await deps.resolveIdentity(session,identity),identity,scope);
    return actor;
  }
  return {
    async save(session: unknown, request: SyntheticPrivateRequest): Promise<Saved | Failure> {
      try {
        gate(); photoId(request.operationId);
        if (Object.keys(request).some(k=>!['operationId','identity','changes','proof'].includes(k))
          || !validatePrivateClientRequest(request.changes).structurallyValid
          || request.changes.identityVersion !== request.identity.expectedIdentityVersion
          || request.changes.scope.gangId !== request.identity.gangId
          || request.changes.scope.memberIdentityId !== request.identity.memberIdentityId) fail('VALIDATION_REJECTED');
        const actor = await access(session,request.identity,request.changes.scope,'WRITE');
        const next = request.changes.geography;
        if (next.locationStatus === 'PROPOSED') fail('VALIDATION_REJECTED');
        // This external preparation is never performed inside retryable transaction callbacks.
        const evidence = next.locationStatus === 'VISUALLY_CONFIRMED' ? await deps.prepareEvidence(actor.actorInstitutionalUserId,request) : null;
        if (evidence && (!equal(evidence.scope,request.changes.scope) || evidence.actorInstitutionalUserId !== actor.actorInstitutionalUserId
          || evidence.identityVersion !== request.changes.identityVersion || evidence.privateRevision !== request.changes.expectedRevision
          || evidence.masterVersion.updatedAt !== request.identity.expectedMasterUpdatedAt
          || !equal(evidence.address,next.address) || !equal(evidence.candidate,next.candidate))) fail('PROOF_REJECTED');
        const content = JSON.stringify(canonical({identity:request.identity,changes:request.changes,evidence}));
        const recordedAt = deps.now(); if (!Number.isSafeInteger(recordedAt) || recordedAt < 0) fail('VALIDATION_REJECTED');
        return await deps.transaction(async tx => {
          verified(await tx.resolveIdentity(request.identity),request.identity,request.changes.scope);
          const current = await tx.readCurrent(request.changes.scope);
          const marker = await tx.readOperation(request.operationId);
          if (marker) {
            if (marker.actor !== actor.actorInstitutionalUserId || !equal(marker.scope,request.changes.scope) || marker.content !== content) fail('OPERATION_CONFLICT');
            return marker.result;
          }
          if (current && (!equal(current.scope,request.changes.scope) || current.schemaVersion !== 1
            || current.identityVersion !== request.changes.identityVersion)) fail('SCOPE_MISMATCH');
          const revision = (current?.revision ?? 0) + 1;
          if (!validatePrivateRevision(request.changes.expectedRevision,current?.revision ?? null,revision).structurallyValid) fail('REVISION_CONFLICT');
          let proposalId: string | null = null;
          if (evidence) {
            const proof = deps.verifyProof(request.proof,evidence,session as string,actor.expiresAt);
            if (!proof.valid || deps.now() >= proof.expiresAt) fail('PROOF_REJECTED');
            proposalId = proof.proposalId;
            if (await tx.proposalConsumed(proposalId)) fail('PROPOSAL_CONSUMED');
            const base = current?.geography ?? {address:next.address,locationStatus:'UNCONFIRMED' as const,candidate:null,visualReview:null,invalidation:null};
            const proposed: PrivateGeography = {...base,address:next.address,locationStatus:'PROPOSED',candidate:next.candidate,visualReview:null};
            if (!validatePrivateLocationTransition(base,proposed).structurallyValid
              || !validatePrivateLocationTransition(proposed,next).structurallyValid) fail('VALIDATION_REJECTED');
          } else if (current && !validatePrivateLocationTransition(current.geography,next).structurallyValid
            || !current && next.locationStatus !== 'UNCONFIRMED') fail('VALIDATION_REJECTED');
          if (next.locationStatus === 'INVALIDATED' && next.invalidation?.antecedentRef !== `revision-${current?.revision}`) fail('VALIDATION_REJECTED');
          const record: SyntheticPrivateRecord = {schemaVersion:1,scope:{...request.changes.scope},identityVersion:request.changes.identityVersion,
            revision,geography:structuredClone(next),actorInstitutionalUserId:actor.actorInstitutionalUserId,recordedAt,institutionalEligibility:'BLOCKED'};
          const audit = projectPrivateAuditMetadata({scope:record.scope,operationId:request.operationId,actorInstitutionalUserId:actor.actorInstitutionalUserId,
            event:next.locationStatus==='INVALIDATED'?'INVALIDATE':next.locationStatus==='VISUALLY_CONFIRMED'?'CONFIRM':'UPDATE',
            recordedAt,previousRevision:current?.revision ?? null,revision});
          if (!audit.structurallyValid || !audit.metadata) fail('VALIDATION_REJECTED');
          const result: Saved = {status:'SIMULATED_COMMITTED',revision,institutionalEligibility:'BLOCKED'};
          await tx.stageCurrent(record); await tx.stageHistory(record,request.operationId);
          await tx.stageMarker(request.operationId,{actor:actor.actorInstitutionalUserId,scope:record.scope,content,result,proposalId});
          await tx.stageAudit(audit.metadata);
          return result;
        });
      } catch (error) { return sanitized(error); }
    },
    async read(session: unknown, identity: DossierIdentityRequest, scope: PrivateScope, historical = false): Promise<{status:'SIMULATED_READ';record:SyntheticPrivateRecord|null}|Failure> {
      try {
        await access(session,identity,scope,'READ'); if (historical) fail('HISTORY_POLICY_REQUIRED');
        const record = await deps.readCurrent(scope);
        if (record && (!equal(record.scope,scope) || record.identityVersion !== identity.expectedIdentityVersion)) fail('SCOPE_MISMATCH');
        return {status:'SIMULATED_READ',record:record?structuredClone(record):null};
      } catch (error) { return sanitized(error); }
    },
  };
}
