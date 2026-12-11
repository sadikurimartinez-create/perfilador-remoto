/** Pure, inactive SDK representation decoder. No SDK imports, clients or clocks.
 * The host must provide an exact SDK Timestamp recognizer and component reader.
 * This converts existing values only; it never invents dates, IDs or records.
 */
import {isOrganizationDesignId, isOrganizationOperationId, validateOrganizationEnvelope, validateOrganizationVersion,
  validateOrganizationOperationMarker, validateOrganizationCommitRecords, ORGANIZATION_REASON_CODES,
  type OrganizationPersistenceContext, type OrganizationTimestamp} from './organizationLayoutPersistenceContract';

export interface OrganizationSdkTimestampReader {
  isTimestamp(value: unknown): boolean;
  components(value: unknown): {seconds: number; nanoseconds: number};
}
export interface OrganizationSdkSnapshot {id: string; exists: boolean; data(): unknown}
export class OrganizationSdkCodecRejection extends Error {
  constructor(readonly code: 'INVALID_REQUEST' | 'TIMESTAMP_INVALID' | 'CUSTODY_MISMATCH' | 'RECORD_INCONSISTENT') {super(code);}
}
const fail = (code: OrganizationSdkCodecRejection['code']): never => {throw new OrganizationSdkCodecRejection(code);};
const plain = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && Object.getPrototypeOf(v) === Object.prototype;
const opaque = (v: unknown) => typeof v === 'string' && /^[-A-Za-z0-9_]{1,128}$/.test(v);
function keys(v: unknown, expected: string[]): asserts v is Record<string, unknown> {
  if (!plain(v) || Reflect.ownKeys(v).length !== expected.length || expected.some(k => !Object.hasOwn(v, k)
    || !Object.getOwnPropertyDescriptor(v, k)?.enumerable || !('value' in Object.getOwnPropertyDescriptor(v, k)!))) fail('INVALID_REQUEST');
}
function frozen<T>(value: T): T {
  if (value && typeof value === 'object') {Object.values(value).forEach(frozen); Object.freeze(value);} return value;
}
const timestampFields = new Set(['createdAt', 'updatedAt', 'committedAt', 'recordedAt']);
const auditKeys = ['event', 'actorId', 'operationId', 'designId', 'previousRevision', 'revision', 'digest', 'gangId', 'custodyProjectId', 'reasonCode', 'recordedAt', 'policyVersion'];

export function createOrganizationLayoutFirestoreSdkCodec(reader: OrganizationSdkTimestampReader) {
  if (!reader || typeof reader.isTimestamp !== 'function' || typeof reader.components !== 'function') fail('INVALID_REQUEST');
  function timestamp(value: unknown): OrganizationTimestamp {
    const v = reader.isTimestamp(value) ? reader.components(value) : value;
    keys(v, ['seconds', 'nanoseconds']);
    if (!Number.isSafeInteger(v.seconds) || !Number.isInteger(v.nanoseconds) || (v.nanoseconds as number) < 0 || (v.nanoseconds as number) > 999999999) fail('TIMESTAMP_INVALID');
    return {seconds: v.seconds as number, nanoseconds: v.nanoseconds as number};
  }
  function json(value: unknown): unknown {
    if (value === null || typeof value === 'string' || typeof value === 'boolean') return value;
    if (typeof value === 'number' && Number.isFinite(value)) return value;
    if (Array.isArray(value)) return value.map(json);
    if (!plain(value)) return fail('INVALID_REQUEST');
    const result: Record<string, unknown> = {};
    for (const key of Reflect.ownKeys(value)) {
      const descriptor = Object.getOwnPropertyDescriptor(value, key)!;
      if (typeof key !== 'string' || !descriptor.enumerable || !('value' in descriptor)) return fail('INVALID_REQUEST');
      Object.defineProperty(result, key, {value: json(descriptor.value), enumerable: true, writable: true, configurable: true});
    }
    return result;
  }
  function guarded<T>(work: () => T): T {
    try {return work();} catch (error) {if (error instanceof OrganizationSdkCodecRejection) throw error; return fail('INVALID_REQUEST');}
  }
  /** Stored IDs/versions/pages are used only to check internal structure with the
   * existing validators. The required structural identity tag is NOT an R4
   * verification decision; this context is never returned or used for READ.
   * The LOAD motor independently checks the real current server context.
   */
  function storedStructure(v: Record<string, unknown>, c: OrganizationPersistenceContext): OrganizationPersistenceContext {
    const members = Array.isArray(v.members) ? v.members : fail('RECORD_INCONSISTENT');
    const positions = Array.isArray(v.positions) ? v.positions : fail('RECORD_INCONSISTENT');
    return {...c, masterRevision: v.masterRevision as number, currentRevision: v.revision as number,
      identityCandidateCount: members.length,
      identities: members.map(m => {if (!plain(m)) return fail('RECORD_INCONSISTENT');
        return {memberIdentityId: m.memberIdentityId as string, identityVersion: m.identityVersion as number,
          gangId: c.gangId, custodyProjectId: c.custodyProjectId, masterUpdatedAt: v.masterRevision as number, identityState: 'VERIFIED_R4' as const};}),
      expectedPages: positions.map(p => {if (!plain(p)) return fail('RECORD_INCONSISTENT'); return {memberIdentityId: p.memberIdentityId as string, page: p.page as number};})};
  }
  function audit(v: unknown, c: OrganizationPersistenceContext) {
    keys(v, auditKeys);
    if (v.event !== 'ORGANIZATION_LAYOUT_SAVED' || !opaque(v.actorId) || !isOrganizationOperationId(v.operationId)
      || !isOrganizationDesignId(v.designId) || v.designId !== c.designId || v.gangId !== c.gangId || v.custodyProjectId !== c.custodyProjectId
      || !Number.isSafeInteger(v.revision) || (v.revision as number) < 1 || v.revision !== c.currentRevision || v.previousRevision !== (v.revision as number) - 1
      || typeof v.digest !== 'string' || !/^[a-f0-9]{64}$/.test(v.digest) || !ORGANIZATION_REASON_CODES.includes(v.reasonCode as any)
      || v.policyVersion !== 'EXPLICIT_ACTION_GRANT_V1') fail('RECORD_INCONSISTENT');
    const time = timestamp(v.recordedAt); if (time.seconds < 0) fail('TIMESTAMP_INVALID');
  }
  function decodeSnapshot(path: string, snapshot: OrganizationSdkSnapshot, context: OrganizationPersistenceContext): Readonly<Record<string, unknown>> | null {
    return guarded(() => {
      const parts = path.split('/'), binding = parts[2] === 'pandillasOrganizationLayoutBindings';
      if (parts[0] !== 'projects' || parts[1] !== context.custodyProjectId || !opaque(context.gangId) || !opaque(context.custodyProjectId)) fail('CUSTODY_MISMATCH');
      if (binding ? parts.length !== 4 || parts[3] !== context.gangId
        : parts[2] !== 'pandillasOrganizationLayouts' || parts[3] !== context.designId || !isOrganizationDesignId(parts[3])
          || !(parts.length === 4 || parts.length === 6 && ['versions', 'operations', 'audit'].includes(parts[4]))) fail('INVALID_REQUEST');
      if (parts.length === 6 && (parts[4] === 'versions' ? !/^[1-9][0-9]*$/.test(parts[5]) || !Number.isSafeInteger(Number(parts[5])) : !isOrganizationOperationId(parts[5]))) fail('INVALID_REQUEST');
      if (!snapshot || typeof snapshot.exists !== 'boolean' || snapshot.id !== parts.at(-1) || typeof snapshot.data !== 'function') fail('INVALID_REQUEST');
      if (!snapshot.exists) return null; // Never invoke data() for an absent snapshot.
      const data = snapshot.data(), raw = plain(data) ? data : fail('INVALID_REQUEST');
      const converted: Record<string, unknown> = {};
      for (const key of Reflect.ownKeys(raw)) {
        const descriptor = Object.getOwnPropertyDescriptor(raw, key)!;
        if (typeof key !== 'string' || !descriptor.enumerable || !('value' in descriptor)) return fail('INVALID_REQUEST');
        Object.defineProperty(converted, key, {value: timestampFields.has(key) ? timestamp(descriptor.value) : json(descriptor.value), enumerable: true});
      }
      const v = converted;
      if (v.gangId !== context.gangId || v.custodyProjectId !== context.custodyProjectId) fail('CUSTODY_MISMATCH');
      if (v.designId !== context.designId || !isOrganizationDesignId(v.designId)) fail('RECORD_INCONSISTENT');
      if (binding) {
        keys(v, ['schemaVersion', 'designId', 'gangId', 'custodyProjectId', 'createdAt']);
        if (v.schemaVersion !== 1 || timestamp(v.createdAt).seconds < 0) fail('RECORD_INCONSISTENT');
      } else if (parts.length === 4) {
        if (!validateOrganizationEnvelope(v, storedStructure(v, context)).valid) fail('RECORD_INCONSISTENT');
      } else if (parts[4] === 'versions') {
        if (parts[5] !== String(v.revision) || !validateOrganizationVersion(v, storedStructure(v, context)).valid) fail('RECORD_INCONSISTENT');
      } else if (parts[4] === 'operations') {
        if (parts[5] !== v.operationId || !validateOrganizationOperationMarker(v).valid) fail('RECORD_INCONSISTENT');
      } else {
        if (parts[5] !== v.operationId) fail('RECORD_INCONSISTENT'); audit(v, {...context, currentRevision: v.revision as number});
      }
      return frozen(v);
    });
  }
  function validateCommit(records: {binding: unknown; principal: unknown; version: unknown; marker: unknown; audit: unknown}, context: OrganizationPersistenceContext): void {
    guarded(() => {
      keys(records, ['binding', 'principal', 'version', 'marker', 'audit']);
      const r = records as any;
      keys(r.binding, ['schemaVersion', 'designId', 'gangId', 'custodyProjectId', 'createdAt']);
      const structure = storedStructure(r.principal, context);
      if (!validateOrganizationCommitRecords(r.principal, r.version, r.marker, structure).valid) fail('RECORD_INCONSISTENT');
      audit(r.audit, structure);
      if (r.binding.schemaVersion !== 1 || r.binding.designId !== context.designId || r.binding.gangId !== context.gangId
        || r.binding.custodyProjectId !== context.custodyProjectId || JSON.stringify(r.binding.createdAt) !== JSON.stringify(r.principal.createdAt)
        || r.audit.actorId !== r.version.actorInstitutionalId || r.audit.operationId !== r.marker.operationId || r.audit.digest !== r.principal.canonicalDigest
        || r.audit.reasonCode !== r.version.reasonCode || JSON.stringify(r.audit.recordedAt) !== JSON.stringify(r.principal.updatedAt)) fail('RECORD_INCONSISTENT');
    });
  }
  return {decodeSnapshot, validateCommit};
}
