import 'server-only';
import { verifyLegacyBinding } from '@/modules/pandillas/photo-evidence/identity';
import { photoId, photoHash, expectedPhotoVersion } from '@/modules/pandillas/photo-evidence/storagePaths';
import { resolvePandillasMasterVersion } from '@/modules/pandillas/pandillasMasterContracts';
import { validatePrivateScope } from '@/modules/pandillas/dossierPrivateValidation';
import type { MemberPhotoIdentity } from '@/modules/pandillas/photo-evidence/contracts';
import type { resolveInstitutionalSessionIdentity } from './institutionalSessionIdentityService';
import type { authorizeInstitutionalProjectAccess } from './institutionalProjectAccessService';
import type { resolvePandillasCustodyScope } from './pandillasCustodyResolver';

export interface DossierIdentityRequest {
  gangId: string; memberIdentityId: string; expectedIdentityVersion: number;
  expectedMasterUpdatedAt: number | null;
}
export interface DossierIdentitySnapshot {
  project: { deleted?: unknown; estado?: unknown; status?: unknown } | null;
  gang: { id: string; projectId: string; deleted?: unknown; updatedAt?: number; integrantes?: Array<{ nombre: string }> } | null;
  identities: Array<{ documentId: string; identity: MemberPhotoIdentity }>;
}
/** Trusted server dependencies only; no default database adapter or browser entry point.
 * readSnapshot must read the parent, MASTER and all gang identity candidates consistently,
 * including retired/inconsistent candidates. It must never read photos or private addresses.
 */
export interface DossierIdentityDependencies {
  identity: typeof resolveInstitutionalSessionIdentity;
  authorize: typeof authorizeInstitutionalProjectAccess;
  custody: typeof resolvePandillasCustodyScope;
  readSnapshot: (scope: { custodyProjectId: string; gangId: string; memberIdentityId: string }) => Promise<DossierIdentitySnapshot>;
  isCurrentSelection: () => boolean;
}
export type DossierIdentityResult =
  | { status: 'VERIFIED'; scope: { custodyProjectId: string; gangId: string; memberIdentityId: string }; identityVersion: number; masterUpdatedAt: number | null; privateStorageEligibility: 'BLOCKED' }
  | { status: 'RECONCILIATION_REQUIRED' | 'BLOCKED'; code: string };

/** Read-only preparation. VERIFIED establishes a reviewed R4 binding, never private access. */
export async function resolveDossierIdentity(session: unknown, input: DossierIdentityRequest,
  deps: DossierIdentityDependencies): Promise<DossierIdentityResult> {
  const blocked = (code: string): DossierIdentityResult => ({ status: 'BLOCKED', code });
  const reconcile = (code: string): DossierIdentityResult => ({ status: 'RECONCILIATION_REQUIRED', code });
  try {
    if (!input || Object.keys(input).some(k => !['gangId','memberIdentityId','expectedIdentityVersion','expectedMasterUpdatedAt'].includes(k))) return blocked('INPUT_INVALID');
    photoId(input.gangId); photoId(input.memberIdentityId);
    if (!Number.isSafeInteger(input.expectedIdentityVersion) || input.expectedIdentityVersion < 1
      || input.expectedMasterUpdatedAt !== null && (typeof input.expectedMasterUpdatedAt !== 'number' || !Number.isFinite(input.expectedMasterUpdatedAt) || input.expectedMasterUpdatedAt < 0)) return blocked('VERSION_INVALID');
    if (typeof session !== 'string' || !session) return blocked('SESSION_REJECTED');
    const actor = await deps.identity(session);
    if (!deps.isCurrentSelection()) return blocked('SELECTION_STALE');
    const custody = await deps.custody(input.gangId);
    if (!custody) return blocked('MASTER_UNAVAILABLE');
    const scope = { custodyProjectId: custody.custodyProjectId, gangId: input.gangId, memberIdentityId: input.memberIdentityId };
    if (custody.masterGangId !== input.gangId || !validatePrivateScope(scope).structurallyValid) return blocked('CUSTODY_MISMATCH');
    const access = await deps.authorize({ sessionToken: session, projectId: scope.custodyProjectId, action: 'READ' });
    if (!access.allowed) return blocked(access.code === 'PROJECT_ACCESS_REVOKED' ? 'READ_REVOKED' : 'READ_DENIED');
    if (access.actor.institutionalUserId !== actor.institutionalUserId || access.projectId !== scope.custodyProjectId || access.action !== 'READ') return blocked('AUTHORIZATION_SCOPE_MISMATCH');
    if (!deps.isCurrentSelection()) return blocked('SELECTION_STALE');
    const snapshot = await deps.readSnapshot(scope);
    if (!deps.isCurrentSelection()) return blocked('SELECTION_STALE');
    const { project, gang, identities } = snapshot;
    if (!project || project.deleted !== undefined && project.deleted !== false || project.estado === 'ARCHIVADO' || project.status === 'ARCHIVADO') return blocked('PROJECT_UNAVAILABLE');
    if (!gang || gang.deleted !== undefined && gang.deleted !== false) return blocked('MASTER_UNAVAILABLE');
    if (gang.id !== input.gangId) return blocked('GANG_MISMATCH');
    if (gang.projectId !== scope.custodyProjectId) return blocked('CUSTODY_MISMATCH');
    const master = resolvePandillasMasterVersion(gang).updatedAt;
    if (master !== input.expectedMasterUpdatedAt || master !== custody.masterVersion.updatedAt) return blocked('MASTER_VERSION_CONFLICT');
    const matches = identities.filter(row => row.documentId === input.memberIdentityId || row.identity.id === input.memberIdentityId);
    if (!matches.length) return reconcile('IDENTITY_ABSENT');
    if (matches.length !== 1) return reconcile('IDENTITY_AMBIGUOUS');
    const { documentId, identity } = matches[0];
    if (documentId !== identity.id || documentId !== input.memberIdentityId) return blocked('IDENTITY_INCONSISTENT');
    if (identity.gangId !== input.gangId) return blocked('GANG_MISMATCH');
    if (identity.projectId !== scope.custodyProjectId) return blocked('CUSTODY_MISMATCH');
    if (identity.status === 'RETIRED') return blocked('IDENTITY_RETIRED');
    if (identity.status !== 'ACTIVE' || !Number.isSafeInteger(identity.version) || identity.version < 1
      || !identity.reviewedBy?.institutionalUserId || !identity.reviewedBy?.username
      || !Number.isFinite(identity.reviewedAt) || identity.reviewedAt < 0
      || !identity.legacyMemberName || identity.gangVersionAtReview !== null && (typeof identity.gangVersionAtReview !== 'number' || !Number.isFinite(identity.gangVersionAtReview) || identity.gangVersionAtReview < 0)) return blocked('IDENTITY_INCONSISTENT');
    photoHash(identity.legacyMemberFingerprint);
    try { expectedPhotoVersion(identity.version, input.expectedIdentityVersion); } catch { return blocked('IDENTITY_VERSION_CONFLICT'); }
    if (identities.filter(row => row.identity.legacyMemberName === identity.legacyMemberName || row.identity.legacyMemberFingerprint === identity.legacyMemberFingerprint).length !== 1) return reconcile('IDENTITY_AMBIGUOUS');
    const members = (gang.integrantes || []).filter(member => member.nombre === identity.legacyMemberName);
    if (!members.length) return reconcile('LEGACY_MEMBER_ABSENT');
    if (members.length !== 1) return reconcile('LEGACY_MEMBER_AMBIGUOUS');
    try { await verifyLegacyBinding(gang, identity); } catch { return reconcile('LEGACY_SNAPSHOT_CHANGED'); }
    // Revalidate READ after asynchronous resolution; no cached role or grant substitutes it.
    const fresh = await deps.authorize({ sessionToken: session, projectId: scope.custodyProjectId, action: 'READ' });
    if (!fresh.allowed) return blocked(fresh.code === 'PROJECT_ACCESS_REVOKED' ? 'READ_REVOKED' : 'READ_DENIED');
    if (fresh.actor.institutionalUserId !== actor.institutionalUserId || fresh.projectId !== scope.custodyProjectId || fresh.action !== 'READ') return blocked('AUTHORIZATION_SCOPE_MISMATCH');
    if (!deps.isCurrentSelection()) return blocked('SELECTION_STALE');
    return { status: 'VERIFIED', scope, identityVersion: identity.version, masterUpdatedAt: master, privateStorageEligibility: 'BLOCKED' };
  } catch (error) {
    const code = (error as { code?: unknown })?.code;
    return blocked(code === 'PROJECT_ACCESS_UNAUTHENTICATED' || code === 'PROJECT_ACCESS_IDENTITY_NOT_FOUND' ? 'SESSION_REJECTED' : 'RESOLUTION_UNAVAILABLE');
  }
}
