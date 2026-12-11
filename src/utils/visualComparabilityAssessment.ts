import { contextualDigest, type ContextualRow } from '@/types/contextualSourceCuration';
import type { CaptureBinding } from '@/types/sourceCuration';
import { assertBinding, contractError, digest, exact, reference, timestamp } from './collectionCaptureContract';

export function assessVisualComparability(r: ContextualRow, binding: CaptureBinding, now = new Date()): 'ADMITTED_COMPARISON' | 'LIMITED_COMPARISON' {
  const p = r.comparison; if (!p) return 'LIMITED_COMPARISON';
  exact(p,['binding','original_sha256','peer_asset_ref','peer_asset_sha256','angle','distance','temporal','physical_change','method_ref','reviewed_by','reviewed_at']);
  assertBinding(p.binding); digest(p.original_sha256); digest(p.peer_asset_sha256); reference(p.peer_asset_ref); reference(p.method_ref); timestamp(p.reviewed_at);
  if (p.original_sha256 !== r.original_sha256 || contextualDigest(binding) !== contextualDigest(p.binding) || !/^user:[A-Za-z0-9:._-]+$/.test(p.reviewed_by) || Date.parse(p.reviewed_at) > +now || typeof p.physical_change !== 'boolean') contractError();
  for (const k of ['angle','distance','temporal'] as const) if (!['COMPATIBLE','INCOMPATIBLE','UNKNOWN'].includes(p[k])) contractError();
  return p.angle === 'COMPATIBLE' && p.distance === 'COMPATIBLE' && p.temporal === 'COMPATIBLE' && p.physical_change && r.original.capture_date_verified && p.peer_asset_ref !== r.original.asset_ref && p.peer_asset_sha256 !== r.original.asset_sha256 ? 'ADMITTED_COMPARISON' : 'LIMITED_COMPARISON';
}
