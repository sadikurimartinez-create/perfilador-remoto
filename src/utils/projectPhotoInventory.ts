export type InventoryPhoto = { deleted?: boolean; replacedByInitialPhotoId?: string | null };

/** A replacement remains stored history, but is not current evidence. */
export function projectPhotoInventory(photos: readonly InventoryPhoto[]) {
  const stored = photos.filter(photo => photo.deleted !== true);
  const replaced = stored.filter(photo => Boolean(photo.replacedByInitialPhotoId));
  return { stored: stored.length, current: stored.length - replaced.length, replaced: replaced.length };
}
