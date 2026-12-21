import 'server-only';
import { createHash } from 'node:crypto';
import type { Firestore } from 'firebase-admin/firestore';
import { getInstitutionalAdminDb } from '@/lib/firebaseAdmin';
import { authorizeInstitutionalProjectAccess } from '@/services/institutionalProjectAccessService';
import { isAnalysisObjective, type AnalysisObjective } from '@/types/analysisObjective';
import { canonicalSemanticValue } from '@/utils/institutionalDocumentSemanticIntegrity';
import { perfiladorAnalysisArea } from '@/utils/perfiladorAnalysisArea';
import { TASKING_PROFILE, type IntelligenceTasking, type TaskingBindings, type TaskingState } from '@/types/intelligenceTasking';
import { isIntelligenceTasking, taskingCanonical, validateTaskingPayload, validTaskingBindings } from '@/utils/intelligenceTasking';
import {validateTaskingWithFields} from '@/utils/taskingFieldValidation';
const digest = (v: unknown) => createHash('sha256').update(taskingCanonical(v)).digest('hex');
type Reader = (ref: any) => Promise<any>;
type Dependencies = { database: () => Firestore; authorize: typeof authorizeInstitutionalProjectAccess; now: () => Date };
export function taskingSourceBindings(project: Record<string, any>, objective: AnalysisObjective | null): TaskingBindings | null {
  const area = perfiladorAnalysisArea(project);
  if (!objective || !isAnalysisObjective(objective) || !area || objective.projectId !== project.id) return null;
  return { objective_id: objective.id, objective_version: objective.version, objective_sha256: objective.contentSha256, geography_id: area.geography.geographyId,
    geography_revision: digest({ id: area.geography.geographyId, type: area.geography.type, geometry: area.geography.geometry, validationStatus: area.geography.validationStatus, updatedAt: area.geography.updatedAt }),
    contextual_area_ref: digest({ center: area.center, radiusMeters: area.radiusMeters, policy: area.policy, centerMethod: area.centerMethod, radiusRule: area.radiusRule }) };
}
export function checkedTasking(record: unknown, projectId: string, now = new Date()): IntelligenceTasking {
  if (!isIntelligenceTasking(record) || record.project_id !== projectId) throw Error('TASKING_RECORD_INVALID');
  const { content_sha256, ...body } = record;
  if (Date.parse(record.confirmed_at) > +now || digest(body) !== content_sha256 || taskingCanonical(validateTaskingPayload(record.payload, now,record.schema)) !== taskingCanonical(record.payload) || digest({ payload: record.payload, bindings: record.bindings, actor: record.confirmed_by }) !== record.confirmation_sha256) throw Error('TASKING_INTEGRITY_FAILED');
  return record;
}
/** Internal only: caller authorizes first; an optional reader keeps all reads in one transaction. */
export async function readInstitutionalTaskingState(projectId: string, db: Firestore = getInstitutionalAdminDb(), read: Reader = ref => ref.get(), now = new Date()): Promise<TaskingState> {
  const ref = db.doc('projects/' + projectId), root = (await read(ref)).data();
  if (!root || root.deleted || root.lifecycleDeletionPending || root.estado === 'ARCHIVADO' || root.status === 'ARCHIVADO') throw Error('TASKING_PROJECT_UNAVAILABLE');
  const objectiveHead = (await read(ref.collection('analysis_objective_state').doc('current'))).data();
  let objective: AnalysisObjective | null = null;
  if (objectiveHead) {
    if (objectiveHead.projectId !== projectId || !Number.isSafeInteger(objectiveHead.version) || objectiveHead.version < 1 || objectiveHead.objectiveId !== 'analysis-objective-v' + objectiveHead.version) throw Error('TASKING_OBJECTIVE_INVALID');
    const raw = (await read(ref.collection('analysis_objective_versions').doc(objectiveHead.objectiveId))).data();
    if (!isAnalysisObjective(raw, projectId) || raw.version !== objectiveHead.version) throw Error('TASKING_OBJECTIVE_INVALID');
    const { contentSha256, ...body } = raw;
    if (createHash('sha256').update(canonicalSemanticValue(body)).digest('hex') !== contentSha256) throw Error('TASKING_OBJECTIVE_INVALID');
    objective = raw;
  }
  const expected_bindings = taskingSourceBindings({ ...root, id: projectId }, objective);
  const head = (await read(ref.collection('intelligence_tasking_state').doc('current'))).data();
  const writable = !['CERRADO', 'EN REVISIÓN', 'ARCHIVADO'].includes(root.estado) && !['CERRADO', 'EN REVISIÓN', 'ARCHIVADO'].includes(root.status);
  const base = { project_id: projectId, expected_bindings, writable, objective_text: objective?.text ?? '' };
  if (!head) return { ...base, status: 'MISSING', current: null, head_version: 0, reasons: [expected_bindings ? 'TASKING_CONFIRMATION_REQUIRED' : 'TASKING_SOURCE_REQUIREMENTS_MISSING'] };
  if (head.project_id !== projectId || !Number.isSafeInteger(head.version) || head.version < 1 || head.tasking_ref !== 'tasking-v' + head.version) throw Error('TASKING_HEAD_INVALID');
  const record = checkedTasking((await read(ref.collection('intelligence_tasking_versions').doc(head.tasking_ref))).data(), projectId, now);
  if (record.version !== head.version) throw Error('TASKING_HEAD_INVALID');
  const current = expected_bindings !== null && taskingCanonical(record.bindings) === taskingCanonical(expected_bindings);
  return { ...base, status: current ? 'CURRENT' : 'STALE', current: record, head_version: record.version, reasons: current ? writable ? [] : ['TASKING_PROJECT_READ_ONLY'] : ['TASKING_SOURCES_CHANGED'] };
}
export async function executeInstitutionalTasking(input: { session: unknown; projectId: string; operation: 'READ' | 'CONFIRM'; payload?: unknown; expectedVersion?: unknown; expectedBindings?: unknown; confirm?: unknown }, overrides: Partial<Dependencies> = {}): Promise<TaskingState> {
  const deps = { database: getInstitutionalAdminDb, authorize: authorizeInstitutionalProjectAccess, now: () => new Date(), ...overrides };
  const action = input.operation === 'READ' ? 'READ' : 'WRITE';
  const access = await deps.authorize({ sessionToken: input.session, projectId: input.projectId, action });
  if (!access.allowed) throw Error('TASKING_ACCESS_DENIED');
  const db = deps.database(), id = access.projectId;
  let canWrite = input.operation === 'CONFIRM';
  if (!canWrite) canWrite = (await deps.authorize({ sessionToken: input.session, projectId: id, action: 'WRITE' })).allowed;
  return db.runTransaction(async tx => {
    const state = await readInstitutionalTaskingState(id, db, ref => tx.get(ref), deps.now());
    state.writable = state.writable && canWrite;
    if (input.operation === 'READ') {
      const fresh = await deps.authorize({ sessionToken: input.session, projectId: id, action: 'READ' });
      if (!fresh.allowed || fresh.actor.institutionalUserId !== access.actor.institutionalUserId) throw Error('TASKING_ACCESS_DENIED');
      return state;
    }
    if (!state.writable) throw Error('TASKING_READ_ONLY');
    if (input.confirm !== true) throw Error('TASKING_CONFIRMATION_REQUIRED');
    if (!validTaskingBindings(input.expectedBindings) || !state.expected_bindings || taskingCanonical(input.expectedBindings) !== taskingCanonical(state.expected_bindings)) throw Error('TASKING_SOURCE_CHANGED');
    if (!Number.isSafeInteger(input.expectedVersion) || Number(input.expectedVersion) < 0) throw Error('TASKING_INPUT_INVALID');
    const payload = validateTaskingWithFields(input.payload, deps.now()), actor = 'user:' + access.actor.institutionalUserId;
    const confirmation_sha256 = digest({ payload, bindings: state.expected_bindings, actor });
    const retry = state.status === 'CURRENT' && state.current?.schema===TASKING_PROFILE && state.current.confirmation_sha256 === confirmation_sha256 && (input.expectedVersion === state.head_version || input.expectedVersion === state.head_version - 1);
    if (!retry && input.expectedVersion !== state.head_version) throw Error('TASKING_VERSION_CONFLICT');
    const version = state.head_version + 1, ref = db.doc('projects/' + id), recordRef = ref.collection('intelligence_tasking_versions').doc('tasking-v' + version), auditRef = db.collection('audit_logs').doc(digest({ tasking: id, version }));
    if (!retry) {
      const [record, audit] = await Promise.all([tx.get(recordRef), tx.get(auditRef)]);
      if (record.exists || audit.exists) throw Error('TASKING_VERSION_COLLISION');
    }
    const fresh = await deps.authorize({ sessionToken: input.session, projectId: id, action: 'WRITE' });
    if (!fresh.allowed || fresh.actor.institutionalUserId !== access.actor.institutionalUserId || fresh.actor.role !== access.actor.role) throw Error('TASKING_ACCESS_DENIED');
    if (retry) return state;
    const body = { schema: TASKING_PROFILE, project_id: id, id: 'tasking-v' + version, tasking_id: 'task-' + digest(id).slice(0, 16) + '-v' + version, version, previous_version_ref: state.current?.id ?? null,
      authored_by: actor, confirmed_by: actor, confirmed_at: deps.now().toISOString(), review_status: 'HUMAN_CONFIRMED' as const, bindings: state.expected_bindings, payload, confirmation_sha256 };
    const record: IntelligenceTasking = { ...body, content_sha256: digest(body) };
    tx.create(recordRef, record);
    tx.set(ref.collection('intelligence_tasking_state').doc('current'), { project_id: id, tasking_ref: record.id, version });
    tx.create(auditRef, { action: 'INTELLIGENCE_TASKING_CONFIRMED', projectId: id, actorInstitutionalUserId: access.actor.institutionalUserId, policyVersion: access.policyVersion ?? null, tasking_ref: record.id, version, previous_version_ref: record.previous_version_ref, timestamp: record.confirmed_at, content_sha256: record.content_sha256 });
    return { ...state, status: 'CURRENT' as const, current: record, head_version: version, reasons: [] };
  });
}
/** Used before generate-profile can read another source or call any external service. */
export async function requireConfirmedIntelligenceTasking(projectId: string, session: unknown, overrides: Partial<Dependencies> = {}) {
  const state = await executeInstitutionalTasking({ projectId, session, operation: 'READ' }, overrides);
  if (state.status !== 'CURRENT' || !state.current || state.reasons.includes('TASKING_PROJECT_READ_ONLY')) throw Error('TASKING_CONFIRMED_CURRENT_REQUIRED');
  return state.current;
}
