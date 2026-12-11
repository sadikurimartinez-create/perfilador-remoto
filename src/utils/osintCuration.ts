import type { IntelligenceTasking } from '@/types/intelligenceTasking';
import { prepareContextualBatch, contextualDigest, type ContextualSnapshot, type ContextualPrepared } from '@/types/contextualSourceCuration';
import { contractError } from './collectionCaptureContract';
import { validTaskingDate } from './intelligenceTasking';
import { curationGap } from './sourceCurationPipeline';

export function prepareOsintCuration(s: ContextualSnapshot, t: IntelligenceTasking, now = new Date()): ContextualPrepared {
  if (s.source !== 'OSINT') contractError();
  const withheld: ContextualPrepared['withheld'] = [], gaps: ContextualPrepared['gaps'] = [];
  const rows = s.rows.filter(r => {
    const p = s.providers.find(p => p.provider === r.original.provider_ref);
    const d = r.original.published_on;
    const code = !p ? 'PROVIDER_UNKNOWN' : p.status !== 'SUCCESS' ? p.status : !p.anchor_ref ? 'GEOGRAPHIC_ANCHOR_UNKNOWN' : d !== null && (!validTaskingDate(d) || d > t.payload.cutoff_date) ? 'CORRUPT_DATE' : null;
    if (code) withheld.push({ id: r.id, code }); return !code;
  });
  for (const p of s.providers) {
    if (p.status !== 'SUCCESS') gaps.push(curationGap('OSINT', p.status));
    if (p.proven.state !== 'VERIFIED' || !p.pagination_complete || p.limitations.length) gaps.push(curationGap('OSINT','PROVIDER_COVERAGE_UNKNOWN'));
  }
  if (withheld.length) gaps.push(curationGap('OSINT','WITHHELD_SOURCE_RECORDS',withheld.length));
  const p = prepareContextualBatch(s,t,rows,withheld,gaps,now), families = new Map<string,string[]>();
  for (const r of rows) { const origin = r.original.origin_ref ?? r.original.source_url; if (origin) families.set(origin,[...families.get(origin) ?? [],r.id]); }
  for (const [origin, ids] of families) if (ids.length > 1) {
    const id = 'replication:' + contextualDigest(origin).slice(0,24), canonical = [...ids].sort()[0];
    for (const r of p.batch.records.filter(r => ids.includes(r.id))) {
      if (r.evaluation?.independence === 'INDEPENDENT') throw Error('CONTEXTUAL_REPLICATION_NOT_INDEPENDENT');
      r.family = { id, canonical_record_id: canonical, confirmed: true, rule_ref: 'EXACT_PERSISTED_ORIGIN_V1' };
    }
  }
  return p;
}
