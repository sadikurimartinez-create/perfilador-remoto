/** Inactive projection from ONE consistent read view. No SDK, defaults or storage.
 * A future authorized host must keep MASTER, project, complete R4 candidates and
 * canonical pagination in that same view; separate reads cannot implement this port.
 */
import {legacyMemberFingerprint, verifyLegacyBinding} from '../modules/pandillas/photo-evidence/identity';
import type {MemberPhotoIdentity} from '../modules/pandillas/photo-evidence/contracts';
import {validateOrganizationR4Batch} from '../modules/pandillas/organizationR4BatchValidation';
import type {OrganizationMemberPage} from '../modules/pandillas/organizationLayoutPersistenceContract';
import type {VerifiedOrganizationSelection, VerifiedOrganizationSnapshot} from './organizationLayoutInstitutionalReadProvider';

export interface ConsistentMasterR4View {
  project: {documentId: string; deleted?: unknown; status?: unknown; estado?: unknown; lifecycleDeletionPending?: unknown};
  master: {documentId: string; data: {id?: string; projectId: string; updatedAt: number; deleted?: unknown;
    lifecycleDeletionPending?: unknown; integrantes: Array<{nombre: string; [key: string]: unknown}>}};
  /** Includes retired/inconsistent candidates; never prefilter ambiguity away. */
  identities: Array<{documentId: string; identity: MemberPhotoIdentity}>;
  identityCandidateCount: number; associationCount: number;
  /** Produced by the actual E25 pagination over this view, not browser input. */
  expectedPages: OrganizationMemberPage[];
}
export interface MasterR4SnapshotDependencies {
  readConsistent<T>(selection: VerifiedOrganizationSelection, inspect: (view: ConsistentMasterR4View) => Promise<T>): Promise<T>;
  /** Independent current-selection check, including session, tab, SQL revision and local correlation. */
  isCurrent: (selection: VerifiedOrganizationSelection) => Promise<boolean>;
  now: () => number;
}
export class MasterR4SnapshotRejection extends Error {
  constructor(readonly code: 'SELECTION_STALE' | 'MASTER_STALE' | 'CUSTODY_MISMATCH' | 'R4_INCOMPATIBLE' | 'LIMIT_EXCEEDED' | 'DEPENDENCY_UNAVAILABLE') {super(code);}
}
const fail = (code: MasterR4SnapshotRejection['code']): never => {throw new MasterR4SnapshotRejection(code);};

export function createOrganizationLayoutMasterR4Snapshot(deps: MasterR4SnapshotDependencies) {
  if (!deps || ['readConsistent', 'isCurrent', 'now'].some(k => typeof (deps as any)[k] !== 'function')) fail('DEPENDENCY_UNAVAILABLE');
  return async function resolveMasterR4Snapshot(selection: VerifiedOrganizationSelection): Promise<VerifiedOrganizationSnapshot> {
    try {
      if (typeof window !== 'undefined') fail('SELECTION_STALE');
      const scope = {...selection};
      const current = async () => {
        const now = deps.now();
        if (!Number.isFinite(now) || scope.state !== 'ACTIVE' || !scope.actorId || !scope.sessionReference
          || !Number.isFinite(scope.expiresAt) || !Number.isFinite(scope.sessionExpiresAt) || now >= scope.expiresAt
          || now >= scope.sessionExpiresAt || scope.expiresAt > scope.sessionExpiresAt || !await deps.isCurrent({...scope})) fail('SELECTION_STALE');
      };
      await current();
      const snapshot = await deps.readConsistent({...scope}, async view => {
        const {project, master} = view, gang = master?.data;
        if (!project || !gang || master.documentId !== scope.gangId || project.documentId !== scope.custodyProjectId
          || gang.projectId !== scope.custodyProjectId || (Object.hasOwn(gang, 'id') && gang.id !== master.documentId)
          || (gang.deleted !== undefined && gang.deleted !== false) || (project.deleted !== undefined && project.deleted !== false)
          || project.estado === 'ARCHIVADO' || project.status === 'ARCHIVADO' || project.lifecycleDeletionPending || gang.lifecycleDeletionPending) fail('CUSTODY_MISMATCH');
        if (!Number.isSafeInteger(gang.updatedAt) || gang.updatedAt < 0 || gang.updatedAt !== scope.masterRevision) fail('MASTER_STALE');
        if (!Array.isArray(gang.integrantes) || !gang.integrantes.length || !Array.isArray(view.identities)) fail('R4_INCOMPATIBLE');
        if (gang.integrantes.length > 200 || view.identities.length > 200 || !Number.isSafeInteger(view.identityCandidateCount)
          || view.identityCandidateCount !== view.identities.length || !Number.isSafeInteger(view.associationCount)
          || view.associationCount < 0 || view.associationCount > 1000) fail('LIMIT_EXCEEDED');
        if (view.identities.some(row => !row?.identity || row.documentId !== row.identity.id)
          || new Set(view.identities.map(row => row.documentId)).size !== view.identities.length) fail('R4_INCOMPATIBLE');
        const fingerprints = await Promise.all(gang.integrantes.map(legacyMemberFingerprint));
        if (new Set(fingerprints).size !== fingerprints.length) fail('R4_INCOMPATIBLE');
        const ids: string[] = [], identities: VerifiedOrganizationSnapshot['identities'] = [];
        for (const member of gang.integrantes) {
          const fingerprint = await legacyMemberFingerprint(member);
          const matches = view.identities.filter(row => row?.identity && (row.identity.legacyMemberName === member.nombre || row.identity.legacyMemberFingerprint === fingerprint));
          if (matches.length !== 1) fail('R4_INCOMPATIBLE');
          const row = matches[0], identity = row.identity;
          if (row.documentId !== identity.id || identity.status !== 'ACTIVE' || identity.gangId !== scope.gangId
            || identity.projectId !== scope.custodyProjectId || !Number.isSafeInteger(identity.version) || identity.version < 1) fail('R4_INCOMPATIBLE');
          try {await verifyLegacyBinding(gang, identity);} catch {fail('R4_INCOMPATIBLE');}
          ids.push(identity.id); identities.push({memberIdentityId: identity.id, identityVersion: identity.version,
            gangId: scope.gangId, custodyProjectId: scope.custodyProjectId, masterUpdatedAt: gang.updatedAt, identityState: 'VERIFIED_R4'});
        }
        if (!validateOrganizationR4Batch({gangId: scope.gangId, custodyProjectId: scope.custodyProjectId,
          masterUpdatedAt: gang.updatedAt, expectedMemberIdentityIds: ids}, identities).valid) fail('R4_INCOMPATIBLE');
        if (view.identities.some(row => row.identity.status === 'ACTIVE' && !ids.includes(row.identity.id))) fail('R4_INCOMPATIBLE');
        if (!Array.isArray(view.expectedPages) || view.expectedPages.length !== ids.length) fail('R4_INCOMPATIBLE');
        const mapped = new Set<string>(), pages = new Set<number>();
        for (const p of view.expectedPages) {
          if (!p || Object.keys(p).sort().join(',') !== 'memberIdentityId,page' || !ids.includes(p.memberIdentityId) || mapped.has(p.memberIdentityId)
            || !Number.isSafeInteger(p.page) || p.page < 0 || p.page >= ids.length) fail('R4_INCOMPATIBLE');
          mapped.add(p.memberIdentityId); pages.add(p.page);
        }
        if ([...pages].some(p => !Array.from({length: p + 1}, (_, i) => i).every(i => pages.has(i)))) fail('R4_INCOMPATIBLE');
        return {gangId: scope.gangId, custodyProjectId: scope.custodyProjectId, masterRevision: gang.updatedAt,
          expectedMemberIds: [...ids], identities, expectedPages: view.expectedPages.map(p => ({...p})),
          identityCandidateCount: view.identityCandidateCount, associationCount: view.associationCount};
      });
      await current();
      return snapshot;
    } catch (error) {if (error instanceof MasterR4SnapshotRejection) throw error; return fail('DEPENDENCY_UNAVAILABLE');}
  };
}
