/**
 * E25.1 - Contrato de disposicion visual del organigrama.
 *
 * Modelo puro, local y sin persistencia.
 * No acredita identidades ni relaciones.
 * No autoriza escrituras institucionales.
 */

export const ORGANIZATION_LAYOUT_SCHEMA_VERSION = 1;

export interface OrganizationLayoutPosition {
  memberIdentityId: string;
  page: number;
  x: number;
  y: number;
}

export interface OrganizationLayoutDocument {
  schemaVersion: number;
  gangId: string;
  dossierVersion: string;
  pageWidth: number;
  pageHeight: number;
  positions: OrganizationLayoutPosition[];
}

export type OrganizationLayoutValidation =
  | { valid: true }
  | {
      valid: false;
      reason:
        | 'INVALID_SCHEMA_VERSION'
        | 'INVALID_GANG'
        | 'INVALID_DOSSIER_VERSION'
        | 'INVALID_PAGE_SIZE'
        | 'INVALID_POSITION'
        | 'DUPLICATE_MEMBER';
    };

function isPositiveFinite(value: number): boolean {
  return Number.isFinite(value) && value > 0;
}

export function validateOrganizationLayout(
  document: OrganizationLayoutDocument,
): OrganizationLayoutValidation {
  if (
    !document ||
    document.schemaVersion !== ORGANIZATION_LAYOUT_SCHEMA_VERSION
  ) {
    return { valid: false, reason: 'INVALID_SCHEMA_VERSION' };
  }

  if (
    typeof document.gangId !== 'string' ||
    !document.gangId.trim()
  ) {
    return { valid: false, reason: 'INVALID_GANG' };
  }

  if (
    typeof document.dossierVersion !== 'string' ||
    !document.dossierVersion.trim()
  ) {
    return { valid: false, reason: 'INVALID_DOSSIER_VERSION' };
  }

  if (
    !isPositiveFinite(document.pageWidth) ||
    !isPositiveFinite(document.pageHeight)
  ) {
    return { valid: false, reason: 'INVALID_PAGE_SIZE' };
  }

  if (!Array.isArray(document.positions)) {
    return { valid: false, reason: 'INVALID_POSITION' };
  }

  const seen = new Set<string>();

  for (const position of document.positions) {
    if (
      !position ||
      typeof position.memberIdentityId !== 'string' ||
      !position.memberIdentityId.trim() ||
      !Number.isSafeInteger(position.page) ||
      position.page < 0 ||
      !Number.isFinite(position.x) ||
      !Number.isFinite(position.y) ||
      position.x < 0 ||
      position.y < 0 ||
      position.x + 172 > document.pageWidth ||
      position.y + 144 > document.pageHeight
    ) {
      return { valid: false, reason: 'INVALID_POSITION' };
    }

    if (seen.has(position.memberIdentityId)) {
      return { valid: false, reason: 'DUPLICATE_MEMBER' };
    }

    seen.add(position.memberIdentityId);
  }

  return { valid: true };
}

/**
 * Compatibilidad de version exclusivamente.
 * No comprueba por si sola que los integrantes sigan siendo los mismos.
 */
export function isOrganizationLayoutVersionCompatible(
  document: OrganizationLayoutDocument,
  currentDossierVersion: string,
): boolean {
  return (
    validateOrganizationLayout(document).valid &&
    typeof currentDossierVersion === 'string' &&
    document.dossierVersion === currentDossierVersion
  );
}