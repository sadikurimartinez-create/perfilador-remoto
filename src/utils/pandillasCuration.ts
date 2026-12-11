import type { IntelligenceTasking } from '@/types/intelligenceTasking';
import { prepareContextualBatch, contextualDigest, type ContextualSnapshot } from '@/types/contextualSourceCuration';
import { contractError } from './collectionCaptureContract';
/** Textual references remain private even with a reviewed sector match. No geocoder, centroid or DCAH invocation. */
export function preparePandillasCuration(s: ContextualSnapshot, t: IntelligenceTasking, now = new Date()) {
  if (s.source !== 'PANDILLAS') contractError();
  const p = prepareContextualBatch(s,t,s.rows,[],[],now), families = new Map<string,string[]>();
  for (const r of s.rows) families.set(r.original_ref,[...families.get(r.original_ref) ?? [],r.id]);
  for (const [original,ids] of families) if (ids.length > 1) {
    const members = s.rows.filter(r => ids.includes(r.id));
    if (new Set(members.map(r => r.original_sha256)).size !== 1) throw Error('CONTEXTUAL_ORIGINAL_CONFLICT');
    for (const r of p.batch.records.filter(r => ids.includes(r.id))) r.family = {id:'master-family:'+contextualDigest(original).slice(0,24),canonical_record_id:[...ids].sort()[0],confirmed:true,rule_ref:'EXACT_MASTER_ORIGINAL_V1'};
  }
  return p;
}
