'use server';
import type { GoogleAddressInput, GoogleAddressResult } from './providers/googleProvider';

/** No live lookup or storage authorization exists for personal addresses.
 * Test transport mocks these actions; no caller-controlled activation or DB access.
 */
export async function convertDossierAddress(_address: GoogleAddressInput): Promise<GoogleAddressResult> {
  return {status:'ERROR',code:'EXTERNAL_REQUEST_NOT_AUTHORIZED',candidates:[]};
}
export async function loadDossierAddress(_scope: string): Promise<unknown> {
  throw new Error('DOSSIER_ADDRESS_STORAGE_NOT_ACTIVATED');
}
export async function saveDossierAddress(_scope: string, _snapshot: unknown): Promise<void> {
  throw new Error('DOSSIER_ADDRESS_STORAGE_NOT_ACTIVATED');
}
