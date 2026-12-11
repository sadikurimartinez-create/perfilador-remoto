import type { IntelligenceTasking } from '@/types/intelligenceTasking';
import { prepareContextualBatch, type ContextualSnapshot, type ContextualPrepared } from '@/types/contextualSourceCuration';
import { contractError } from './collectionCaptureContract';
import { validTaskingDate } from './intelligenceTasking';
import { curateSourceBatch, curationGap } from './sourceCurationPipeline';
import { assessVisualComparability } from './visualComparabilityAssessment';

export function prepareVisualCuration(s: ContextualSnapshot, t: IntelligenceTasking, now = new Date()): ContextualPrepared {
  if (!['FIELD','STREET_VIEW'].includes(s.source)) contractError();
  const withheld: ContextualPrepared['withheld'] = [], gaps: ContextualPrepared['gaps'] = [];
  const rows = s.rows.filter(r => {
    const o = r.original, d = o.captured_on;
    const code = !o.node_ref || !o.asset_ref || !o.asset_sha256 ? 'VISUAL_PROVENANCE_INCOMPLETE' : d !== null && (!validTaskingDate(d) || d > t.payload.cutoff_date) ? 'CORRUPT_DATE' : s.source === 'STREET_VIEW' && assessVisualComparability(r,s.binding,now) !== 'ADMITTED_COMPARISON' ? 'LIMITED_COMPARISON' : null;
    if (code) withheld.push({id:r.id,code});
    if (!o.capture_date_verified) gaps.push(curationGap(s.source,'CAPTURE_DATE_UNVERIFIED',1));
    return !code;
  });
  const preliminary = prepareContextualBatch(s,t,rows,[],[],now), eligible = new Set(curateSourceBatch(preliminary.batch,now).admitted.map(r => r.id));
  const selected: string[] = [], nodes = new Set<string>(), assets = new Set<string>();
  const ranked = [...rows].sort((a,b) => (a.assessment?.priority ?? 5001) - (b.assessment?.priority ?? 5001) || a.id.localeCompare(b.id));
  for (const r of ranked) if (eligible.has(r.id)) {
    const o = r.original, allowed = r.assessment?.selected && !nodes.has(o.node_ref!) && !assets.has(o.asset_sha256!) && (s.source !== 'FIELD' || selected.length < 6);
    if (allowed) { selected.push(r.id); nodes.add(o.node_ref!); assets.add(o.asset_sha256!); }
    else withheld.push({id:r.id,code:'EDITORIAL_NOT_SELECTED'});
  }
  const kept = rows.filter(r => !withheld.some(w => w.id === r.id));
  for (const code of [...new Set(withheld.map(w => w.code))]) gaps.push(curationGap(s.source,code,withheld.filter(w => w.code === code).length));
  const p = prepareContextualBatch(s,t,kept,withheld,gaps,now); p.selection = selected; return p;
}
