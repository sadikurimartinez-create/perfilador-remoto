import type { ProviderResponse } from '@/lib/providers/baseProvider';

/** An HTTP success, normalized object or access-point link is not an acquired record. */
export function providerAcquisitionDiagnostic(response: ProviderResponse) {
  const metadata = response.metadata || {};
  const payload: any = response.payload;
  if (response.status !== 'ok') return { acquisitionStatus: response.status === 'disabled' ? 'DISABLED' : 'FAILED', recordsCount: 0 };
  if (metadata.isConnectivityOnly || metadata.operationalMode === 'CONNECTIVITY_ONLY')
    return { acquisitionStatus: 'CONNECTIVITY_ONLY', recordsCount: 0 };
  if (metadata.isSimulated || metadata.is_simulated || payload?.metadata?.is_simulated || metadata.operationalMode === 'SIMULATED')
    return { acquisitionStatus: 'SIMULATED', recordsCount: 0 };
  if (['FAILED', 'NOT_CONFIGURED', 'UNAVAILABLE', 'NO_DATA'].includes(metadata.acquisitionStatus))
    return { acquisitionStatus: metadata.acquisitionStatus, recordsCount: 0 };
  const layers = [payload, payload?.payload];
  const rows = layers.flatMap(layer => Array.isArray(layer) ? [layer] : layer ?
    ['results','products','timeSeries','monitored_dams','locations','messages','places','establishments','features','collections','datasets','elements']
      .filter(key => Array.isArray(layer[key])).map(key => layer[key]) : []);
  const count = Number.isSafeInteger(metadata.recordsCount) && metadata.recordsCount >= 0 ? metadata.recordsCount :
    rows.length ? rows.reduce((sum, values) => sum + values.length, 0) : null;
  return { acquisitionStatus: count === null ? 'UNVERIFIED' : count > 0 ? 'ACQUIRED' : 'NO_DATA', recordsCount: count ?? 0 };
}
