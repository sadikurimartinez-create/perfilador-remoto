/**
 * E25.9 / D07-6A.6D.3.D
 * Validacion de contexto inicial desconectado.
 *
 * No autoriza WRITE ni reemplaza la revalidacion del servidor.
 */

import {ORGANIZATION_MAX_MEMBERS, type OrganizationPersistenceContext}
  from './organizationLayoutPersistenceContract';
import {validateOrganizationR4Batch} from './organizationR4BatchValidation';

export type OrganizationInitialContext =
  Omit<OrganizationPersistenceContext, 'designId' | 'currentRevision'>;

export type OrganizationInitialValidation =
  | Readonly<{valid: true}>
  | Readonly<{
      valid: false;
      error: 'INVALID_REQUEST' | 'MASTER_STALE' | 'R4_INCOMPATIBLE'
        | 'LIMIT_EXCEEDED' | 'LAYOUT_INVALID';
    }>;

type InitialError =
  Extract<OrganizationInitialValidation, {valid: false}>['error'];

const reject = (error: InitialError): OrganizationInitialValidation =>
  ({valid: false, error});

function plainRecord(value: unknown, keys: readonly string[]): boolean {
  if (!value || typeof value !== 'object' || Array.isArray(value)
      || Object.getPrototypeOf(value) !== Object.prototype) return false;

  const own = Reflect.ownKeys(value);
  return own.length === keys.length && own.every(key => {
    if (typeof key !== 'string' || !keys.includes(key)) return false;
    const descriptor = Object.getOwnPropertyDescriptor(value, key);
    return descriptor?.enumerable === true && 'value' in descriptor;
  });
}

const natural = (value: unknown): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;

export function validateOrganizationInitialContext(
  value: unknown
): OrganizationInitialValidation {
  const keys = [
    'gangId', 'custodyProjectId', 'masterRevision',
    'identities', 'expectedPages', 'identityCandidateCount',
    'associationCount'
  ];

  if (!plainRecord(value, keys)) return reject('INVALID_REQUEST');

  const c = value as OrganizationInitialContext;

  if (
    !/^[-A-Za-z0-9_]{1,128}$/.test(c.gangId) ||
    !/^[-A-Za-z0-9_]{1,128}$/.test(c.custodyProjectId)
  ) return reject('INVALID_REQUEST');

  if (!natural(c.masterRevision)) return reject('MASTER_STALE');

  if (
    !Array.isArray(c.identities) ||
    !Array.isArray(c.expectedPages) ||
    !c.identities.length ||
    c.identities.length > ORGANIZATION_MAX_MEMBERS ||
    !natural(c.identityCandidateCount) ||
    c.identityCandidateCount < c.identities.length ||
    c.identityCandidateCount > 200 ||
    !natural(c.associationCount) ||
    c.associationCount > 1000
  ) return reject('LIMIT_EXCEEDED');

  for (const identity of c.identities) {
    if (!plainRecord(identity, [
      'memberIdentityId', 'identityVersion',
      'gangId', 'custodyProjectId',
      'masterUpdatedAt', 'identityState'
    ]) || identity.identityState !== 'VERIFIED_R4') {
      return reject('R4_INCOMPATIBLE');
    }
  }

  const r4 = validateOrganizationR4Batch({
    gangId: c.gangId,
    custodyProjectId: c.custodyProjectId,
    masterUpdatedAt: c.masterRevision,
    expectedMemberIdentityIds: c.identities.map(i => i.memberIdentityId)
  }, c.identities);

  if (!r4.valid) return reject('R4_INCOMPATIBLE');

  if (c.expectedPages.length !== c.identities.length) {
    return reject('LAYOUT_INVALID');
  }

  const ids = new Set(c.identities.map(i => i.memberIdentityId));
  const seen = new Set<string>();
  const pages = new Set<number>();

  for (const item of c.expectedPages) {
    if (
      !plainRecord(item, ['memberIdentityId', 'page']) ||
      typeof item.memberIdentityId !== 'string' ||
      !ids.has(item.memberIdentityId) ||
      seen.has(item.memberIdentityId) ||
      !natural(item.page) ||
      item.page >= c.identities.length
    ) return reject('LAYOUT_INVALID');

    seen.add(item.memberIdentityId);
    pages.add(item.page);
  }

  if ([...pages].some(page => page >= pages.size)) {
    return reject('LAYOUT_INVALID');
  }

  return {valid: true};
}