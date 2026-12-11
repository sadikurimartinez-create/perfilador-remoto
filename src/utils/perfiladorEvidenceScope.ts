/** Pandillas retains its original documents; Perfilador consumes a separate projection. */
export function isPandillasEvidence(item: any): boolean {
  if (!item) return false;
  if (item.photoAsset) return true;
  if ([item.module, item.sourceModule, item.ownerModule].some(value =>
    typeof value === 'string' && value.toUpperCase() === 'PANDILLAS')) return true;
  return [item.storagePath, item.multimodalEvidence?.storageReference,
    item.photoAsset?.original?.storagePath].some(value =>
    typeof value === 'string' && /(?:^|\/)pandillas\//i.test(value));
}

export function perfiladorEvidence<T>(items: T[]): T[] {
  return items.filter(item => !isPandillasEvidence(item));
}
