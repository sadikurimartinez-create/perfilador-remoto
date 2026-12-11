/**
 * E25.3 - Reconstruccion determinista del diseno visual.
 *
 * Funcion pura sin efectos secundarios.
 * No autentica identidades R4.
 * No consulta ni escribe registros institucionales.
 * No modifica el renderizador ni autoriza persistencia.
 */

import {
  isOrganizationLayoutVersionCompatible,
  type OrganizationLayoutDocument,
  type OrganizationLayoutPosition,
} from './organizationLayoutContract';

import {
  matchOrganizationLayoutMembers,
  type CurrentOrganizationMember,
} from './organizationLayoutMemberMatch';

export type OrganizationLayoutRestoreResult =
  | {
      restored: true;
      positions: OrganizationLayoutPosition[];
    }
  | {
      restored: false;
      reason:
        | 'DOSSIER_VERSION_MISMATCH'
        | 'MEMBER_VALIDATION_FAILED';
    };

export function restoreOrganizationLayout(
  layout: OrganizationLayoutDocument,
  currentMembers: CurrentOrganizationMember[],
  currentDossierVersion: string,
): OrganizationLayoutRestoreResult {
  if (
    !isOrganizationLayoutVersionCompatible(
      layout,
      currentDossierVersion,
    )
  ) {
    return {
      restored: false,
      reason: 'DOSSIER_VERSION_MISMATCH',
    };
  }

  const memberMatch = matchOrganizationLayoutMembers(
    layout,
    currentMembers,
  );

  if (!memberMatch.matched) {
    return {
      restored: false,
      reason: 'MEMBER_VALIDATION_FAILED',
    };
  }

  const byIdentity = new Map(
    layout.positions.map(position => [
      position.memberIdentityId,
      position,
    ]),
  );

  const positions: OrganizationLayoutPosition[] = [];

  for (const member of currentMembers) {
    const id = member.memberIdentityId;

    if (!id) {
      return {
        restored: false,
        reason: 'MEMBER_VALIDATION_FAILED',
      };
    }

    const saved = byIdentity.get(id);

    if (!saved) {
      return {
        restored: false,
        reason: 'MEMBER_VALIDATION_FAILED',
      };
    }

    positions.push({
      memberIdentityId: saved.memberIdentityId,
      page: saved.page,
      x: saved.x,
      y: saved.y,
    });
  }

  return {
    restored: true,
    positions,
  };
}