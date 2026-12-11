import 'server-only';
import type { EvidenceRelation } from '@/types/multisourceAnalyticalAssembly';
import type { CleanAnalyticalProfile } from '@/types/sourceCuration';
import { contractError, exact, reference, timestamp } from './collectionCaptureContract';

/** Cross-channel links do not alter source totals or establish independent corroboration. */
export function validateMultisourceRelations(values: EvidenceRelation[], bundle: CleanAnalyticalProfile, now = new Date()): EvidenceRelation[] {
  if (!Array.isArray(values) || values.length > 5000) contractError(); const ids = new Set(bundle.curated_evidence.map(e => e.evidence_ref)), seen = new Set();
  for (const r of values) {
    exact(r,['left','right','kind','review_ref','reviewed_by','reviewed_at']); reference(r.left); reference(r.right);
    if (r.left === r.right || !ids.has(r.left) || !ids.has(r.right) || !['POSSIBLE_SAME_EVENT','SHARED_ORIGIN','CONFIRMED_SAME_EVENT'].includes(r.kind)) contractError();
    const key = [r.left,r.right].sort().join('|')+'|'+r.kind; if (seen.has(key)) contractError(); seen.add(key);
    if (r.kind === 'POSSIBLE_SAME_EVENT' && r.review_ref === null && r.reviewed_by === null && r.reviewed_at === null) continue;
    reference(r.review_ref); timestamp(r.reviewed_at); if (!r.reviewed_by || !/^user:[A-Za-z0-9:._-]+$/.test(r.reviewed_by) || Date.parse(r.reviewed_at!) > +now) contractError();
  }
  return structuredClone(values);
}
