/**
 * E25.2 - Correspondencia estructural del diseño visual.
 * Sin autenticación, persistencia ni certificación institucional.
 */

import {
  validateOrganizationLayout,
  type OrganizationLayoutDocument,
} from './organizationLayoutContract';

export type OrganizationLayoutMemberMatch =
  | { matched: true }
  | {
      matched: false;
      reason:
        | 'INVALID_LAYOUT'
        | 'INVALID_CURRENT_IDENTITIES'
        | 'UNRESOLVED_IDENTITY'
        | 'DUPLICATE_CURRENT_IDENTITY'
        | 'MEMBER_SET_MISMATCH';
    };

export interface CurrentOrganizationMember {
  memberIdentityId: string | null;
  identityState: 'VERIFIED_R4' | 'NOT_RESOLVED'
    | 'RECONCILIATION_REQUIRED' | 'BLOCKED';
}

export function matchOrganizationLayoutMembers(
  layout: OrganizationLayoutDocument,
  currentMembers: CurrentOrganizationMember[],
): OrganizationLayoutMemberMatch {
  if (!validateOrganizationLayout(layout).valid) {
    return { matched: false, reason: 'INVALID_LAYOUT' };
  }

  if (!Array.isArray(currentMembers)) {
    return { matched: false, reason: 'INVALID_CURRENT_IDENTITIES' };
  }

  const currentIds = new Set<string>();

  for (const member of currentMembers) {
    if (!member || member.identityState !== 'VERIFIED_R4') {
      return { matched: false, reason: 'UNRESOLVED_IDENTITY' };
    }

    if (
      typeof member.memberIdentityId !== 'string' ||
      !member.memberIdentityId.trim()
    ) {
      return { matched: false, reason: 'UNRESOLVED_IDENTITY' };
    }

    if (currentIds.has(member.memberIdentityId)) {
      return { matched: false, reason: 'DUPLICATE_CURRENT_IDENTITY' };
    }

    currentIds.add(member.memberIdentityId);
  }

  const layoutIds = new Set(
    layout.positions.map(position => position.memberIdentityId),
  );

  if (
    layoutIds.size !== currentIds.size ||
    [...layoutIds].some(id => !currentIds.has(id))
  ) {
    return { matched: false, reason: 'MEMBER_SET_MISMATCH' };
  }

  return { matched: true };
}