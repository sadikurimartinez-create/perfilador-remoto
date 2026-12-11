import 'server-only';
import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { InstitutionalPandillasRepository, diagnoseR4, type R4DiagnosticStage, type DossierR4Selection } from '@/services/institutionalPandillasRepository';
import { resolveInstitutionalSessionIdentity } from '@/services/institutionalSessionIdentityService';
import { authorizeInstitutionalProjectAccess } from '@/services/institutionalProjectAccessService';
import { resolvePandillasCustodyScope } from '@/services/pandillasCustodyResolver';
import { getInstitutionalAdminDb } from '@/lib/firebaseAdmin';
import { ProjectAccessError } from '@/types/institutionalProjectAccess';
import { photoId, photoHash } from '@/modules/pandillas/photo-evidence/storagePaths';
import type { MemberPhotoIdentity } from '@/modules/pandillas/photo-evidence/contracts';
import type { DossierIdentitySnapshot } from '@/services/pandillasDossierIdentityResolver';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const revalidate = 0;
const headers = { 'Cache-Control': 'private, no-store', Vary: 'Cookie', 'X-Content-Type-Options': 'nosniff' };
const maxBytes = 4096;
const reply = (body: object, status: number) => NextResponse.json(body, { status, headers });

/** Stream limit also applies when Content-Length is missing or incorrect. No body is logged. */
async function input(request: Request): Promise<{ selection: DossierR4Selection; generation: number }> {
  if (new URL(request.url).search || request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json') throw Error('INPUT_INVALID');
  const length = request.headers.get('content-length');
  if (length !== null && (!/^\d+$/.test(length) || Number(length) > maxBytes)) throw Error('INPUT_INVALID');
  if (!request.body) throw Error('INPUT_INVALID');
  const reader = request.body.getReader();
  const parts: Uint8Array[] = []; let size = 0;
  try {
    for (;;) {
      const chunk = await reader.read(); if (chunk.done) break;
      size += chunk.value.byteLength;
      if (size > maxBytes) { await reader.cancel(); throw Error('INPUT_INVALID'); }
      parts.push(chunk.value);
    }
  } finally { reader.releaseLock(); }
  const value = JSON.parse(Buffer.concat(parts).toString('utf8'));
  const keys = ['gangId', 'expectedCustodyProjectId', 'legacyMemberName', 'legacyMemberFingerprint',
    'expectedMasterUpdatedAt', 'expectedIdentityVersion', 'selectionGeneration'];
  if (!value || Array.isArray(value) || typeof value !== 'object' || Object.keys(value).some(k => !keys.includes(k))) throw Error('INPUT_INVALID');
  photoId(value.gangId); photoId(value.expectedCustodyProjectId); photoHash(value.legacyMemberFingerprint);
  if (typeof value.legacyMemberName !== 'string' || !value.legacyMemberName.trim() || value.legacyMemberName.length > 300
    || !Number.isSafeInteger(value.expectedMasterUpdatedAt) || value.expectedMasterUpdatedAt < 0
    || !Number.isSafeInteger(value.selectionGeneration) || value.selectionGeneration < 0
    || value.expectedIdentityVersion !== undefined && value.expectedIdentityVersion !== null
      && (!Number.isSafeInteger(value.expectedIdentityVersion) || value.expectedIdentityVersion < 1)) throw Error('INPUT_INVALID');
  return { generation: value.selectionGeneration, selection: { gangId: value.gangId,
    expectedCustodyProjectId: value.expectedCustodyProjectId, legacyMemberName: value.legacyMemberName,
    legacyMemberFingerprint: value.legacyMemberFingerprint, expectedMasterUpdatedAt: value.expectedMasterUpdatedAt,
    expectedIdentityVersion: value.expectedIdentityVersion ?? null } };
}

/** CAT085 discovery adapter: bounded, read-only consistent parent/MASTER/R4 snapshot.
 * CAT063 independently validates the selected identity and CAT085 reads again afterwards.
 * SQL authorization is not atomic with Firestore; general READ never grants private access. */
async function readSelectionSnapshot(scope: { custodyProjectId: string; gangId: string }): Promise<DossierIdentitySnapshot> {
  photoId(scope.custodyProjectId); photoId(scope.gangId);
  let step:R4DiagnosticStage='FIREBASE_INIT';
  try {
  const db = getInstitutionalAdminDb(), base = `projects/${scope.custodyProjectId}`;
  diagnoseR4(step,'OK');
  step='FIRESTORE_R4_READ';
  return await db.runTransaction(async tx => {
    step='PROJECT_READ';
    const parent = await tx.get(db.doc(base));
    diagnoseR4(step,'OK');
    step='MASTER_READ';
    const master = await tx.get(db.doc(`pandillas/${scope.gangId}`));
    diagnoseR4(step,'OK');
    step='R4_QUERY';
    const candidates = await tx.get(db.collection(`${base}/pandillasMemberIdentities`).where('gangId', '==', scope.gangId).limit(201));
    diagnoseR4(step,'OK');
    step='SNAPSHOT_VALIDATION';
    if (candidates.size > 200) throw Object.assign(Error('IDENTITY_READ_CAPACITY'),{code:'IDENTITY_READ_CAPACITY'});
    const identities = candidates.docs.map(doc => {
      const v = doc.data();
      if (v.id !== doc.id || typeof v.legacyMemberName !== 'string' || typeof v.legacyMemberFingerprint !== 'string') throw Object.assign(Error('IDENTITY_READ_INCONSISTENT'),{code:'IDENTITY_READ_INCONSISTENT'});
      const identity: MemberPhotoIdentity = { id: v.id, projectId: v.projectId, gangId: v.gangId,
        legacyMemberName: v.legacyMemberName, legacyMemberFingerprint: v.legacyMemberFingerprint,
        gangVersionAtReview: v.gangVersionAtReview, status: v.status, reviewedBy: v.reviewedBy,
        reviewedAt: v.reviewedAt, createdBy: v.createdBy, createdAt: v.createdAt, updatedAt: v.updatedAt, version: v.version };
      return { documentId: doc.id, identity };
    });
    const p = parent.data(), g = master.data();
    if (g && Object.prototype.hasOwnProperty.call(g, 'id') && g.id !== master.id) throw Object.assign(Error('MASTER_DOCUMENT_INCONSISTENT'),{code:'MASTER_DOCUMENT_INCONSISTENT'});
    diagnoseR4(step,'OK');
    step='FIRESTORE_R4_READ'; // SDK completion outside the callback is not a snapshot-validation failure.
    return { project: p ? { deleted: p.deleted, estado: p.estado, status: p.status } : null,
      gang: g ? { id: master.id, projectId: g.projectId, deleted: g.deleted, updatedAt: g.updatedAt, integrantes: g.integrantes } : null, identities };
  }, { readOnly: true });
  } catch(error) {
    diagnoseR4(step,'ERROR','UNKNOWN',error);
    throw error; // Preserve the original exception; public mapping stays in CAT085/POST.
  }
}

export async function POST(request: Request) {
  if (request.headers.get('origin') !== new URL(request.url).origin || request.headers.get('sec-fetch-site') === 'cross-site') {
    return reply({ status: 'BLOCKED', code: 'ORIGIN_REJECTED' }, 403);
  }
  let parsed: Awaited<ReturnType<typeof input>>;
  try { parsed = await input(request); } catch { return reply({ status: 'BLOCKED', code: 'INPUT_INVALID' }, 400); }
  const selectionGeneration = parsed.generation;
  const failure = (status: string, code: string, http: number) => reply({ status, code, selectionGeneration }, http);
  let stage:R4DiagnosticStage='SESSION';
  try {
    const session = (await cookies()).get('ceipol_session')?.value;
    await resolveInstitutionalSessionIdentity(session);
    diagnoseR4(stage,'OK');
    stage='PROJECT_READ';
    const access = await authorizeInstitutionalProjectAccess({ sessionToken: session, projectId: parsed.selection.expectedCustodyProjectId, action: 'READ' });
    diagnoseR4(stage,access.allowed?'OK':'REJECTED',access.allowed?'UNKNOWN':access.code);
    if (!access.allowed) {
      if (['PROJECT_ACCESS_UNAUTHENTICATED', 'PROJECT_ACCESS_IDENTITY_NOT_FOUND'].includes(access.code)) return failure('SESSION_REJECTED', 'SESSION_REJECTED', 401);
      if (access.code === 'PROJECT_ACCESS_UNAVAILABLE') return failure('BLOCKED', 'DEPENDENCY_UNAVAILABLE', 503);
      return failure('READ_DENIED', access.code === 'PROJECT_ACCESS_REVOKED' ? 'READ_REVOKED' : 'READ_DENIED', 403);
    }
    stage='R4_SELECTION';
    const result = await new InstitutionalPandillasRepository().resolveDossierR4Selection(session, parsed.selection, {
      identity: resolveInstitutionalSessionIdentity, authorize: authorizeInstitutionalProjectAccess,
      custody: resolvePandillasCustodyScope, database: getInstitutionalAdminDb, readSelectionSnapshot,
      // Request-local cancellation only. React must still discard old selection generations.
      isCurrentSelection: () => !request.signal.aborted,
    });
    if (result.status === 'SESSION_REJECTED') return failure(result.status, 'SESSION_REJECTED', 401);
    if (result.status === 'READ_DENIED') return failure(result.status, result.code === 'READ_REVOKED' ? 'READ_REVOKED' : 'READ_DENIED', 403);
    if (result.status === 'RECONCILIATION_REQUIRED') return failure(result.status, 'RECONCILIATION_REQUIRED', 409);
    if (result.status === 'BLOCKED') {
      const conflicts = ['CUSTODY_MISMATCH', 'GANG_MISMATCH', 'MASTER_VERSION_CONFLICT', 'IDENTITY_VERSION_CONFLICT', 'IDENTITY_RETIRED', 'SELECTION_STALE'];
      return failure('BLOCKED', conflicts.includes(result.code) ? result.code : 'DEPENDENCY_UNAVAILABLE', conflicts.includes(result.code) ? 409 : 503);
    }
    if (result.status !== 'VERIFIED') return failure('BLOCKED', 'DEPENDENCY_UNAVAILABLE', 503);
    stage='FINAL_REVALIDATION';
    photoId(result.scope.memberIdentityId);
    if (result.privateStorageEligibility !== 'BLOCKED' || result.scope.gangId !== parsed.selection.gangId
      || result.scope.custodyProjectId !== parsed.selection.expectedCustodyProjectId
      || !Number.isSafeInteger(result.identityVersion) || result.identityVersion < 1
      || parsed.selection.expectedIdentityVersion !== null && result.identityVersion !== parsed.selection.expectedIdentityVersion
      || result.masterUpdatedAt !== parsed.selection.expectedMasterUpdatedAt || request.signal.aborted) return failure('BLOCKED', 'IDENTITY_VERSION_CONFLICT', 409);
    return reply({ status: 'VERIFIED', scope: { gangId: result.scope.gangId, custodyProjectId: result.scope.custodyProjectId,
      memberIdentityId: result.scope.memberIdentityId }, identityVersion: result.identityVersion,
      masterUpdatedAt: result.masterUpdatedAt, privateStorageEligibility: 'BLOCKED', selectionGeneration }, 200);
  } catch (error) {
    diagnoseR4(stage,'ERROR','UNKNOWN',error);
    if (error instanceof ProjectAccessError && ['PROJECT_ACCESS_UNAUTHENTICATED', 'PROJECT_ACCESS_IDENTITY_NOT_FOUND'].includes(error.code)) return failure('SESSION_REJECTED', 'SESSION_REJECTED', 401);
    return failure('BLOCKED', 'DEPENDENCY_UNAVAILABLE', 503);
  }
}
