/**
 * E25.6B — Comprobacion estructural de un conjunto de identidades R4.
 *
 * Este modulo NO autentica respuestas, NO concede READ,
 * NO resuelve personas y NO autoriza persistencia.
 *
 * Debe utilizarse exclusivamente despues de obtener resultados
 * de una fuente institucional autorizada y vigente.
 */

export interface OrganizationR4Identity {
  memberIdentityId: string;
  gangId: string;
  custodyProjectId: string;
  identityVersion: number;
  masterUpdatedAt: number;
}

export interface OrganizationR4BatchContext {
  gangId: string;
  custodyProjectId: string;
  masterUpdatedAt: number;
  expectedMemberIdentityIds: readonly string[];
}

export type OrganizationR4BatchResult =
  | {
      valid: true;
      identities: readonly OrganizationR4Identity[];
    }
  | {
      valid: false;
      reason:
        | 'INVALID_CONTEXT'
        | 'INVALID_IDENTITY'
        | 'SCOPE_MISMATCH'
        | 'MASTER_VERSION_MISMATCH'
        | 'DUPLICATE_IDENTITY'
        | 'MEMBER_SET_MISMATCH';
    };

const validId = (value: unknown): value is string =>
  typeof value === 'string' &&
  /^[-A-Za-z0-9_]{1,128}$/.test(value);

export function validateOrganizationR4Batch(
  context: OrganizationR4BatchContext,
  identities: readonly OrganizationR4Identity[],
): OrganizationR4BatchResult {
  const reject = (reason: Extract<
    OrganizationR4BatchResult,
    { valid: false }
  >['reason']): OrganizationR4BatchResult => ({
    valid: false,
    reason,
  });

  if (
    !context ||
    !validId(context.gangId) ||
    !validId(context.custodyProjectId) ||
    !Number.isSafeInteger(context.masterUpdatedAt) ||
    context.masterUpdatedAt < 0 ||
    !Array.isArray(context.expectedMemberIdentityIds) ||
    context.expectedMemberIdentityIds.length === 0 ||
    !context.expectedMemberIdentityIds.every(validId)
  ) {
    return reject('INVALID_CONTEXT');
  }

  const expected = new Set(context.expectedMemberIdentityIds);

  if (expected.size !== context.expectedMemberIdentityIds.length) {
    return reject('INVALID_CONTEXT');
  }

  if (!Array.isArray(identities) || identities.length === 0) {
    return reject('MEMBER_SET_MISMATCH');
  }

  const actual = new Set<string>();

  for (const identity of identities) {
    if (
      !identity ||
      !validId(identity.memberIdentityId) ||
      !Number.isSafeInteger(identity.identityVersion) ||
      identity.identityVersion < 1
    ) {
      return reject('INVALID_IDENTITY');
    }

    if (
      identity.gangId !== context.gangId ||
      identity.custodyProjectId !== context.custodyProjectId
    ) {
      return reject('SCOPE_MISMATCH');
    }

    if (
      !Number.isSafeInteger(identity.masterUpdatedAt) ||
      identity.masterUpdatedAt !== context.masterUpdatedAt
    ) {
      return reject('MASTER_VERSION_MISMATCH');
    }

    if (actual.has(identity.memberIdentityId)) {
      return reject('DUPLICATE_IDENTITY');
    }

    actual.add(identity.memberIdentityId);
  }

  if (
    actual.size !== expected.size ||
    [...actual].some(id => !expected.has(id))
  ) {
    return reject('MEMBER_SET_MISMATCH');
  }

  return {
    valid: true,
    identities: identities.map(identity => ({ ...identity })),
  };
}