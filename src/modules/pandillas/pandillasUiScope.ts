import type { GangEntity } from './pandillas.mapper';
export const PANDILLAS_LEGACY_EDIT_MESSAGE = 'Para guardar se requiere una custodia institucional identificada y autorización WRITE vigente.';
export const PANDILLAS_CASE_MESSAGE = 'Esta función requiere un expediente activo porque genera un resultado contextual del caso.';
/** Direct entry defaults to MASTER even if another module has a remembered project. */
export function resolvePandillasUiScope(caseRequested: boolean, caseProjectId?: string) {
  const caseEnabled = caseRequested && !!caseProjectId;
  return { mode: caseEnabled ? 'CASE' as const : 'MASTER' as const,
    caseEnabled, caseProjectId: caseEnabled ? caseProjectId : undefined };
}
export function canEditPandillasLegacy(scope: ReturnType<typeof resolvePandillasUiScope>,
  authenticated: boolean, gang?: GangEntity | null) {
  return authenticated && scope.caseEnabled && (!gang || gang.projectId === scope.caseProjectId);
}
export function selectPandillasMasterGang(gangs: GangEntity[], gangId: string) {
  const matches = gangs.filter(gang => gang.id === gangId);
  return matches.length === 1 ? matches[0] : null;
}
/** Existing MASTER edits use their persisted custody; only new records need an explicit destination. */
export function resolvePandillasWriteProject(scope: ReturnType<typeof resolvePandillasUiScope>,
  gangId: string, gang: GangEntity | null, selectedWriteCustody?: string): string | undefined {
  if (gangId) return gang && gang.id === gangId && !gangId.startsWith('static-gang-') ? gang.projectId : undefined;
  // CASE never supplies a new MASTER's custody. The server revalidates this selection.
  return selectedWriteCustody?.trim() || undefined;
}
