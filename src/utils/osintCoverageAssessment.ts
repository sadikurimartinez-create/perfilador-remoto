import { assertProviderReceipt, type ProviderReceipt } from '@/types/contextualSourceCuration';
/** No local day constants: explicit saved request receipts only. Index completeness remains a separate claim. */
export function assessOsintCoverage(receipt: ProviderReceipt) {
  assertProviderReceipt(receipt);
  return { provider: receipt.provider, status: receipt.status, requested: structuredClone(receipt.requested), applied: structuredClone(receipt.applied), proven: structuredClone(receipt.proven), pagination_complete: receipt.pagination_complete };
}
