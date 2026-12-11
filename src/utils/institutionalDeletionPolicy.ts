import {isPlatformOperatorRole} from './platformOperatorPolicy';
/** Role eligibility supplements, and never replaces, an explicit project WRITE grant. */
export function canDeleteInstitutionalRecords(role: unknown): boolean {
  return role === 'ADMIN' || role === 'SUPER_ADMIN';
}
const recordLists = ['integrantes', 'imagenesGrafiti', 'archivos', 'archivosAnexos', 'cronologiaEventos'] as const;
export function gangRecordReductions(previous: Record<string, any>, next: Record<string, any>) {
  return Object.fromEntries(recordLists.flatMap(field => {
    const before = Array.isArray(previous[field]) ? previous[field].length : 0;
    const after = Array.isArray(next[field]) ? next[field].length : 0;
    return before > after ? [[field, before - after]] : [];
  }));
}
export function assertGangRecordRemovalAllowed(role: unknown, previous: Record<string, any>, next: Record<string, any>) {
  const reductions=gangRecordReductions(previous,next);
  const operator=isPlatformOperatorRole(role);
  if (!canDeleteInstitutionalRecords(role) && (reductions.integrantes || !operator&&Object.keys(reductions).length)) {
    throw new Error('GANG_DELETE_ADMIN_REQUIRED');
  }
}
