/**
 * E25.9 / D07-6A.6D.5.C
 *
 * Validacion pura de posiciones del primer organigrama.
 * No asigna designId, revision, digest ni permisos WRITE.
 */

import {
  validateOrganizationLayout,
  type OrganizationLayoutPosition
} from './organizationLayoutContract';
import {matchOrganizationLayoutMembers} from './organizationLayoutMemberMatch';
import {
  validateOrganizationInitialContext,
  type OrganizationInitialContext
} from './organizationLayoutInitialContext';

export type OrganizationInitialPositionsValidation =
  | Readonly<{valid: true}>
  | Readonly<{
      valid: false;
      error: 'INVALID_REQUEST' | 'R4_INCOMPATIBLE' | 'LAYOUT_INVALID';
    }>;

const reject = (
  error: 'INVALID_REQUEST' | 'R4_INCOMPATIBLE' | 'LAYOUT_INVALID'
): OrganizationInitialPositionsValidation => ({valid: false, error});

function positionRecord(value: unknown): value is OrganizationLayoutPosition {
  if (!value || typeof value !== 'object' || Array.isArray(value)
      || Object.getPrototypeOf(value) !== Object.prototype) return false;

  const keys = ['memberIdentityId', 'page', 'x', 'y'];
  const own = Reflect.ownKeys(value);

  return own.length === keys.length && own.every(key => {
    if (typeof key !== 'string' || !keys.includes(key)) return false;
    const descriptor = Object.getOwnPropertyDescriptor(value, key);
    return descriptor?.enumerable === true && 'value' in descriptor;
  });
}

export function validateOrganizationInitialPositions(
  context: unknown,
  proposedPositions: unknown
): OrganizationInitialPositionsValidation {
  if (!validateOrganizationInitialContext(context).valid) {
    return reject('R4_INCOMPATIBLE');
  }

  if (!Array.isArray(proposedPositions)
      || proposedPositions.length === 0
      || !proposedPositions.every(positionRecord)) {
    return reject('INVALID_REQUEST');
  }

  const c = context as OrganizationInitialContext;
  const positions: OrganizationLayoutPosition[] = proposedPositions;

  if (positions.length !== c.identities.length) {
    return reject('LAYOUT_INVALID');
  }

  const layout = {
    schemaVersion: 1,
    gangId: c.gangId,
    dossierVersion: String(c.masterRevision),
    pageWidth: 930,
    pageHeight: 554,
    positions
  };

  if (!validateOrganizationLayout(layout).valid
      || !matchOrganizationLayoutMembers(layout, c.identities).matched) {
    return reject('LAYOUT_INVALID');
  }

  const expectedPages = new Map(
    c.expectedPages.map(item => [item.memberIdentityId, item.page])
  );

  for (let i = 0; i < positions.length; i++) {
    const a = positions[i];

    if (expectedPages.get(a.memberIdentityId) !== a.page) {
      return reject('LAYOUT_INVALID');
    }

    for (let j = i + 1; j < positions.length; j++) {
      const b = positions[j];

      if (
        a.page === b.page &&
        Math.min(a.x + 172, b.x + 172) > Math.max(a.x, b.x) &&
        Math.min(a.y + 144, b.y + 144) > Math.max(a.y, b.y)
      ) {
        return reject('LAYOUT_INVALID');
      }
    }
  }

  return {valid: true};
}