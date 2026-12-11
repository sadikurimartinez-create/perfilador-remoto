/** Technical storage for the institutional catalogue; never an operational case. */
export const PANDILLAS_DEDICATED_CUSTODY_KIND = 'PANDILLAS_MASTER_CUSTODY_V1';
export function isPandillasDedicatedCustody(value: unknown): boolean {
  return !!value && typeof value === 'object'
    && (value as {institutionalStorageKind?: unknown}).institutionalStorageKind === PANDILLAS_DEDICATED_CUSTODY_KIND;
}
export function assertPandillasCustodyLifecycle(value: unknown, operation: string): void {
  if (isPandillasDedicatedCustody(value) && ['SOFT_DELETE','DELETE','PURGE','ARCHIVE'].includes(operation)) {
    throw Error('La custodia institucional de Pandillas no es un expediente operativo y no se puede eliminar ni archivar desde este módulo.');
  }
}
