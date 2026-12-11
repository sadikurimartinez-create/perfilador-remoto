import 'server-only';
import type { Firestore, DocumentSnapshot } from 'firebase-admin/firestore';
import { getInstitutionalAdminDb } from '@/lib/firebaseAdmin';
import { resolveInstitutionalSessionIdentity } from './institutionalSessionIdentityService';
import { authorizeInstitutionalProjectAccess } from './institutionalProjectAccessService';
import { resolvePandillasCustodyScope } from './pandillasCustodyResolver';
import { resolveDossierIdentity, type DossierIdentityDependencies, type DossierIdentityRequest,
  type DossierIdentityResult, type DossierIdentitySnapshot } from './pandillasDossierIdentityResolver';
import { photoId } from '@/modules/pandillas/photo-evidence/storagePaths';
import type { MemberPhotoIdentity } from '@/modules/pandillas/photo-evidence/contracts';

export interface DossierIdentityReadDependencies {
  identity: DossierIdentityDependencies['identity'];
  authorize: DossierIdentityDependencies['authorize'];
  custody: DossierIdentityDependencies['custody'];
  database: () => Firestore;
}
const defaults: DossierIdentityReadDependencies = {
  identity: resolveInstitutionalSessionIdentity, authorize: authorizeInstitutionalProjectAccess,
  custody: resolvePandillasCustodyScope, database: getInstitutionalAdminDb,
};

/** Internal server boundary only. No endpoint, Server Action, cache or private persistence.
 * Callers supply the actual server session and a request-local selection guard.
 * Custody discovery precedes a read-only Firestore transaction. CAT-062 rejects a
 * different MASTER version/custody in that transaction and rechecks SQL READ after it.
 * SQL grants and Firestore are not a distributed atomic snapshot.
 */
export async function resolveInstitutionalDossierIdentity(session: unknown, request: DossierIdentityRequest,
  isCurrentSelection: () => boolean, overrides: Partial<DossierIdentityReadDependencies> = {}): Promise<DossierIdentityResult> {
  const deps = { ...defaults, ...overrides };
  return resolveDossierIdentity(session, request, {
    identity: deps.identity, authorize: deps.authorize, custody: deps.custody, isCurrentSelection,
    async readSnapshot(scope): Promise<DossierIdentitySnapshot> {
      // Scope was reconstructed and authorized by CAT-062, never accepted as client authority.
      photoId(scope.custodyProjectId); photoId(scope.gangId); photoId(scope.memberIdentityId);
      const db = deps.database();
      const base = `projects/${scope.custodyProjectId}`;
      const identitiesPath = `${base}/pandillasMemberIdentities`;
      return db.runTransaction(async tx => {
        const projectDoc = await tx.get(db.doc(base));
        const gangDoc = await tx.get(db.doc(`pandillas/${scope.gangId}`));
        const target = await tx.get(db.doc(`${identitiesPath}/${scope.memberIdentityId}`));
        // Include retired and inconsistent rows: never select around an ambiguous binding.
        const candidates = await tx.get(db.collection(identitiesPath).where('gangId', '==', scope.gangId).limit(201));
        if (candidates.size > 200) throw new Error('IDENTITY_READ_CAPACITY');
        const rows: DocumentSnapshot[] = [...candidates.docs];
        if (target.exists && !rows.some(doc => doc.id === target.id)) rows.push(target);
        const identities = rows.map(doc => {
          const value = doc.data();
          if (!value || typeof value.id !== 'string' || value.id !== doc.id
            || typeof value.legacyMemberName !== 'string' || typeof value.legacyMemberFingerprint !== 'string') {
            throw new Error('IDENTITY_READ_INCONSISTENT');
          }
          // Explicit R4 projection: no photo associations, private content or unrelated metadata.
          const identity: MemberPhotoIdentity = {
            id: value.id, projectId: value.projectId, gangId: value.gangId,
            legacyMemberName: value.legacyMemberName, legacyMemberFingerprint: value.legacyMemberFingerprint,
            gangVersionAtReview: value.gangVersionAtReview, status: value.status,
            reviewedBy: value.reviewedBy, reviewedAt: value.reviewedAt, createdBy: value.createdBy,
            createdAt: value.createdAt, updatedAt: value.updatedAt, version: value.version,
          };
          return { documentId: doc.id, identity };
        });
        const parent = projectDoc.data();
        const gang = gangDoc.data();
        if (gang && Object.prototype.hasOwnProperty.call(gang, 'id') && gang.id !== gangDoc.id) throw new Error('MASTER_DOCUMENT_INCONSISTENT');
        // Complete legacy member snapshots stay internal: R4 fingerprints require exact content.
        // They are never returned by this boundary, logged or cached.
        return {
          project: parent ? { deleted: parent.deleted, estado: parent.estado, status: parent.status } : null,
          gang: gang ? { id: gangDoc.id, projectId: gang.projectId, deleted: gang.deleted,
            updatedAt: gang.updatedAt, integrantes: gang.integrantes } : null,
          identities,
        };
      }, { readOnly: true });
    },
  });
}
