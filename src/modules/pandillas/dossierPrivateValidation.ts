import { photoId, expectedPhotoVersion } from './photo-evidence/storagePaths';
import type { GoogleAddressCandidate, GoogleAddressInput } from '@/lib/providers/googleProvider';

/** Structural preparation only. No input is evidence of identity, grants or residence. */
export type PrivateLocationStatus = 'UNCONFIRMED' | 'PROPOSED' | 'VISUALLY_CONFIRMED' | 'INVALIDATED';
export interface PrivateScope { custodyProjectId: string; gangId: string; memberIdentityId: string }
export interface DeclaredPrivateIdentity extends PrivateScope { version: number }
export interface PrivateCandidate {
  latitude: number; longitude: number; precision: GoogleAddressCandidate['precision'];
  providerPlaceId: string; address: GoogleAddressInput;
}
export interface PrivateGeography {
  address: GoogleAddressInput; locationStatus: PrivateLocationStatus; candidate: PrivateCandidate | null;
  visualReview: { candidateId: string; acknowledged: true } | null;
  invalidation: { antecedentRef: string; cause: string } | null;
}
export interface StructuralResult {
  structurallyValid: boolean; issues: { code: string; field: string }[];
  institutionalEligibility: 'BLOCKED'; residenceAccredited: false;
}
type RecordValue = Record<string, unknown>;
const object = (v: unknown): v is RecordValue => !!v && typeof v === 'object' && !Array.isArray(v)
  && (Object.getPrototypeOf(v) === null || Object.getPrototypeOf(Object.getPrototypeOf(v)) === null);
const text = (v: unknown): v is string => typeof v === 'string' && !!v.trim() && !/[\x00-\x1f\x7f]/.test(v);
const positive = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v) && v > 0;
const id = (v: unknown) => { try { photoId(v); return true; } catch { return false; } };
const keys = (v: RecordValue, allowed: readonly string[]) => Object.keys(v).every(k => allowed.includes(k));
const scopeKeys = ['custodyProjectId','gangId','memberIdentityId'] as const;
const addressKeys = ['municipality','neighborhood','street','exteriorNumber'] as const;
const address = (v: unknown): v is GoogleAddressInput => object(v) && keys(v,addressKeys) && addressKeys.every(k => text(v[k]));
const sameAddress = (a: GoogleAddressInput,b: GoogleAddressInput) => addressKeys.every(k => a[k] === b[k]);
const result = (issues: StructuralResult['issues']): StructuralResult => ({structurallyValid:issues.length === 0,issues,institutionalEligibility:'BLOCKED',residenceAccredited:false});
// Existing Google precision union; this is not an institutional eligibility catalog.
const precisions: Record<GoogleAddressCandidate['precision'], true> = {
  ROOFTOP:true,RANGE_INTERPOLATED:true,GEOMETRIC_CENTER:true,APPROXIMATE:true,UNKNOWN:true,
};
const states: PrivateLocationStatus[] = ['UNCONFIRMED','PROPOSED','VISUALLY_CONFIRMED','INVALIDATED'];
export function validatePrivateScope(value: unknown, expected?: PrivateScope,
  declaredIdentities?: readonly DeclaredPrivateIdentity[]): StructuralResult {
  const issues: StructuralResult['issues'] = [];
  if (!object(value) || !keys(value,scopeKeys) || !scopeKeys.every(k => id(value[k]))) return result([{code:'SCOPE_INVALID',field:'scope'}]);
  if (expected && (!scopeKeys.every(k => id(expected[k])) || scopeKeys.some(k => value[k] !== expected[k]))) issues.push({code:'SCOPE_MISMATCH',field:'scope'});
  if (declaredIdentities) {
    const matches = declaredIdentities.filter(i => i.memberIdentityId === value.memberIdentityId);
    if (matches.length !== 1) issues.push({code:matches.length ? 'IDENTITY_AMBIGUOUS' : 'IDENTITY_NOT_DECLARED',field:'identityReference'});
    else if (!scopeKeys.every(k => id(matches[0][k])) || scopeKeys.some(k => matches[0][k] !== value[k]) || !positive(matches[0].version)) issues.push({code:'IDENTITY_REFERENCE_MISMATCH',field:'identityReference'});
  }
  return result(issues);
}
export function validatePrivateRevision(expectedRevision: unknown, currentRevision: unknown,
  nextRevision: unknown): StructuralResult {
  if (!(expectedRevision === null || positive(expectedRevision)) || !(currentRevision === null || positive(currentRevision)) || !positive(nextRevision)) return result([{code:'REVISION_INVALID',field:'revision'}]);
  if (currentRevision === null) return result(expectedRevision === null && nextRevision === 1 ? [] : [{code:'REVISION_CONFLICT',field:'revision'}]);
  try { expectedPhotoVersion(currentRevision,expectedRevision); } catch { return result([{code:'REVISION_CONFLICT',field:'expectedRevision'}]); }
  return result(currentRevision < Number.MAX_SAFE_INTEGER && nextRevision === currentRevision + 1 ? [] : [{code:'REVISION_INCREMENT_INVALID',field:'revision'}]);
}
export function validatePrivateGeography(value: unknown): StructuralResult {
  if (!object(value) || !keys(value,['address','locationStatus','candidate','visualReview','invalidation'])
    || !address(value.address) || !states.includes(value.locationStatus as PrivateLocationStatus)
    || !['candidate','visualReview','invalidation'].every(k => Object.hasOwn(value,k))) return result([{code:'GEOGRAPHY_INVALID',field:'geography'}]);
  const issues: StructuralResult['issues'] = [];
  const candidate = value.candidate;
  if (candidate !== null && (!object(candidate) || !keys(candidate,['latitude','longitude','precision','providerPlaceId','address'])
    || typeof candidate.latitude !== 'number' || !Number.isFinite(candidate.latitude) || Math.abs(candidate.latitude)>90
    || typeof candidate.longitude !== 'number' || !Number.isFinite(candidate.longitude) || Math.abs(candidate.longitude)>180
    || typeof candidate.precision !== 'string' || !Object.hasOwn(precisions,candidate.precision)
    || !text(candidate.providerPlaceId) || !address(candidate.address) || !sameAddress(candidate.address,value.address))) issues.push({code:'CANDIDATE_INVALID',field:'candidate'});
  const review = value.visualReview, invalidation = value.invalidation;
  if (review !== null && (!object(review) || !keys(review,['candidateId','acknowledged']) || review.acknowledged !== true
    || !text(review.candidateId) || !object(candidate) || review.candidateId !== candidate.providerPlaceId)) issues.push({code:'VISUAL_REVIEW_INVALID',field:'visualReview'});
  if (invalidation !== null && (!object(invalidation) || !keys(invalidation,['antecedentRef','cause']) || !id(invalidation.antecedentRef) || !text(invalidation.cause))) issues.push({code:'INVALIDATION_INVALID',field:'invalidation'});
  const status = value.locationStatus;
  if ((status === 'UNCONFIRMED' || status === 'INVALIDATED') && (candidate !== null || review !== null)
    || (status === 'PROPOSED' || status === 'VISUALLY_CONFIRMED') && candidate === null
    || status === 'PROPOSED' && review !== null || status === 'VISUALLY_CONFIRMED' && review === null
    || status === 'INVALIDATED' && invalidation === null) issues.push({code:'LOCATION_STATE_INCONSISTENT',field:'locationStatus'});
  return result(issues);
}
const transitions: Record<PrivateLocationStatus, readonly PrivateLocationStatus[]> = {
  UNCONFIRMED:['PROPOSED'],PROPOSED:['PROPOSED','VISUALLY_CONFIRMED','UNCONFIRMED'],
  VISUALLY_CONFIRMED:['INVALIDATED'],INVALIDATED:['PROPOSED','UNCONFIRMED'],
};
const sameCandidate = (a: PrivateCandidate | null,b: PrivateCandidate | null) => a === null || b === null ? a === b
  : a.latitude === b.latitude && a.longitude === b.longitude && a.precision === b.precision
  && a.providerPlaceId === b.providerPlaceId && sameAddress(a.address,b.address);
export function validatePrivateLocationTransition(previous: unknown, next: unknown): StructuralResult {
  const checked = [validatePrivateGeography(previous),validatePrivateGeography(next)];
  if (checked.some(r => !r.structurallyValid)) return result(checked.flatMap(r => r.issues));
  const a = previous as PrivateGeography,b = next as PrivateGeography;
  const sameHistory = a.invalidation === null || b.invalidation === null ? a.invalidation === b.invalidation
    : a.invalidation.antecedentRef === b.invalidation.antecedentRef && a.invalidation.cause === b.invalidation.cause;
  const unchanged = a.locationStatus === b.locationStatus && sameAddress(a.address,b.address) && sameCandidate(a.candidate,b.candidate)
    && (a.visualReview?.candidateId ?? null) === (b.visualReview?.candidateId ?? null) && sameHistory;
  if (unchanged) return result([]); // No new confirmation implied.
  if (!transitions[a.locationStatus].includes(b.locationStatus)
    || a.locationStatus === 'PROPOSED' && b.locationStatus === 'VISUALLY_CONFIRMED' && (!sameAddress(a.address,b.address) || !sameCandidate(a.candidate,b.candidate))
    || a.locationStatus === 'PROPOSED' && b.locationStatus === 'PROPOSED' && !sameAddress(a.address,b.address)
    || a.invalidation !== null && !sameHistory && b.locationStatus !== 'INVALIDATED') return result([{code:'LOCATION_TRANSITION_INVALID',field:'locationStatus'}]);
  return result([]);
}
/** Exact client whitelist: actor, dates, approvals and stored revision are never accepted. */
export function validatePrivateClientRequest(value: unknown, expected?: PrivateScope,
  identities?: readonly DeclaredPrivateIdentity[]): StructuralResult {
  if (!object(value) || !keys(value,['schemaVersion','scope','identityVersion','expectedRevision','geography'])) return result([{code:'CLIENT_FIELDS_FORBIDDEN',field:'request'}]);
  const issues = validatePrivateScope(value.scope,expected,identities).issues;
  if (value.schemaVersion !== 1) issues.push({code:'SCHEMA_VERSION_INVALID',field:'schemaVersion'});
  if (!positive(value.identityVersion)) issues.push({code:'IDENTITY_VERSION_INVALID',field:'identityVersion'});
  if (identities && object(value.scope)) {
    const matches = identities.filter(i => i.memberIdentityId === (value.scope as RecordValue).memberIdentityId);
    if (matches.length === 1 && matches[0].version !== value.identityVersion) issues.push({code:'IDENTITY_VERSION_MISMATCH',field:'identityVersion'});
  }
  if (!Object.hasOwn(value,'expectedRevision') || !(value.expectedRevision === null || positive(value.expectedRevision))) issues.push({code:'REVISION_INVALID',field:'expectedRevision'});
  issues.push(...validatePrivateGeography(value.geography).issues);
  return result(issues);
}
/** Minimal projection of declared metadata, not validation of server authority or event execution. */
export function projectPrivateAuditMetadata(value: unknown): StructuralResult & { metadata: RecordValue | null } {
  if (!object(value) || !validatePrivateScope(value.scope).structurallyValid || !id(value.operationId) || !id(value.actorInstitutionalUserId)
    || typeof value.event !== 'string' || !['CONFIRM','INVALIDATE','UPDATE'].includes(value.event) || typeof value.recordedAt !== 'number'
    || !Number.isSafeInteger(value.recordedAt) || value.recordedAt<0
    || !validatePrivateRevision(value.previousRevision,value.previousRevision,value.revision).structurallyValid) return {...result([{code:'AUDIT_METADATA_INVALID',field:'audit'}]),metadata:null};
  const scope = value.scope as unknown as PrivateScope;
  return {...result([]),metadata:{custodyProjectId:scope.custodyProjectId,gangId:scope.gangId,memberIdentityId:scope.memberIdentityId,
    operationId:value.operationId,actorInstitutionalUserId:value.actorInstitutionalUserId,event:value.event,
    recordedAt:value.recordedAt,previousRevision:value.previousRevision,revision:value.revision}};
}
