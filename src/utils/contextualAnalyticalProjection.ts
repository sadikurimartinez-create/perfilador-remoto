import 'server-only';
import type { IntelligenceTasking } from '@/types/intelligenceTasking';
import type { CleanAnalyticalProfile, CurationGap } from '@/types/sourceCuration';
import { CONTEXTUAL_SCHEMA, CONTEXTUAL_SOURCES, contextualDigest, contextualBinding, type ContextualPrepared, type ContextualSummary } from '@/types/contextualSourceCuration';
import { assertAnalyticalSafe, assertCleanAnalyticalBundle } from './cleanAnalyticalBundle';
import { contractError, exact, reference, text, window } from './collectionCaptureContract';
import { taskingAnalyticalProjection, validTaskingDate } from './intelligenceTasking';
import { curateSourceBatch } from './sourceCurationPipeline';
import { assessOsintCoverage } from './osintCoverageAssessment';

export function consolidateContextualGaps(gaps: CurationGap[]): CurationGap[] {
  const result = new Map<string,CurationGap>();
  for (const g of gaps) { const key = g.source + ':' + g.code, prev = result.get(key); result.set(key, { ...structuredClone(g), count: !prev ? g.count : prev.count === null || g.count === null ? null : prev.count + g.count }); }
  return [...result.values()];
}
export function assertContextualSummary(v: unknown): asserts v is ContextualSummary {
  exact(v,['schema','tasking_id','tasking_version','common_bundle_ref','technical_annex_ref','cutoff_date','timezone','sections','source_gaps']);
  if (v.schema !== CONTEXTUAL_SCHEMA || !Number.isSafeInteger(v.tasking_version) || v.tasking_version < 1 || !validTaskingDate(v.cutoff_date)) contractError(); reference(v.tasking_id);
  const uuid = '[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}';
  if (!new RegExp('^analytical-annex:'+uuid+'$').test(v.common_bundle_ref) || !new RegExp('^contextual-annex:'+uuid+'$').test(v.technical_annex_ref)) contractError();
  try { new Intl.DateTimeFormat('en',{timeZone:v.timezone}); } catch { contractError(); }
  if (!Array.isArray(v.sections) || v.sections.length > 4 || new Set(v.sections.map((s: any) => s.source)).size !== v.sections.length) contractError();
  const count = (n: unknown) => { if (!Number.isSafeInteger(n) || Number(n) < 0 || Number(n) > 5000) contractError(); };
  const gaps = (gs: CurationGap[]) => { if (!Array.isArray(gs) || gs.length > 5000) contractError(); for (const g of gs) { exact(g,['code','source','count','scope','consequence','verification','state']); reference(g.code); if (!CONTEXTUAL_SOURCES.includes(g.source as any) || g.state !== 'OPEN') contractError(); if (g.count !== null) count(g.count); [g.scope,g.consequence,g.verification].forEach(s => text(s)); } };
  for (const s of v.sections) {
    exact(s,['source','inventory_count','candidate_count','withheld_count','admitted','excluded','selected_count','evidence','observations','gaps','coverage']);
    if (!CONTEXTUAL_SOURCES.includes(s.source)) contractError();
    for (const k of ['inventory_count','candidate_count','withheld_count','admitted','excluded','selected_count']) count(s[k]);
    if (s.inventory_count !== s.candidate_count+s.withheld_count || s.candidate_count !== s.admitted+s.excluded || !Array.isArray(s.evidence) || s.evidence.length !== s.admitted || s.selected_count > s.admitted || s.source === 'FIELD' && s.selected_count > 6) contractError();
    for (const e of s.evidence) {
      exact(e,['evidence_ref','source','source_label','source_class','summary','category','place_label','occurred_on','evaluation_ref','eval_code_4x4','source_reliability','information_validity','handling_code','review_state']);
      reference(e.evidence_ref); reference(e.evaluation_ref); if (e.source !== s.source || !['A','B','C','X'].includes(e.source_reliability) || ![1,2,3,4].includes(e.information_validity) || e.eval_code_4x4 !== e.source_reliability+e.information_validity || ![1,2,3,4,5].includes(e.handling_code) || e.review_state !== 'REVIEWED') contractError();
      [e.summary,e.source_label,e.source_class,e.category].forEach(s => text(s)); if (e.place_label !== null) text(e.place_label); if (e.occurred_on !== null && (!validTaskingDate(e.occurred_on) || e.occurred_on > v.cutoff_date)) contractError();
    }
    if (!Array.isArray(s.observations) || s.observations.length !== s.admitted || new Set(s.observations.map((o: any) => o.evidence_ref)).size !== s.admitted) contractError();
    for (const o of s.observations) {
      exact(o,['evidence_ref','occurred_on','published_on','captured_on','capture_date_verified','node_ref','asset_ref','relevance','rationale']);
      if (!s.evidence.some((e: any) => e.evidence_ref === o.evidence_ref) || typeof o.capture_date_verified !== 'boolean' || !['ALTA','MEDIA','BAJA'].includes(o.relevance)) contractError(); text(o.rationale);
      for (const k of ['occurred_on','published_on','captured_on']) if (o[k] !== null && (!validTaskingDate(o[k]) || o[k] > v.cutoff_date)) contractError();
      for (const k of ['node_ref','asset_ref']) if (o[k] !== null) reference(o[k]);
    }
    gaps(s.gaps); if (!Array.isArray(s.coverage) || s.coverage.length > 50) contractError();
    for (const c of s.coverage) { exact(c,['provider','status','requested','applied','proven','pagination_complete']); reference(c.provider); if (!['SUCCESS','NO_DATA','FAILED','NOT_CONFIGURED','UNAVAILABLE'].includes(c.status) || typeof c.pagination_complete !== 'boolean') contractError(); [c.requested,c.applied,c.proven].forEach(window); }
    if (s.gaps.filter((g: CurationGap) => g.code === 'NO_COORDS').length > 1) contractError();
  }
  gaps(v.source_gaps); assertAnalyticalSafe(v);
}
export function projectContextualSummary(t: IntelligenceTasking, bundle: CleanAnalyticalProfile, prepared: ContextualPrepared[], annex: string, sourceGaps: CurationGap[] = []): ContextualSummary {
  assertCleanAnalyticalBundle(bundle);
  if (contextualDigest(bundle.tasking) !== contextualDigest(taskingAnalyticalProjection(t))) contractError();
  const sections = prepared.map(p => {
    if (contextualDigest(p.batch.capture.binding) !== contextualDigest(contextualBinding(t))) contractError();
    const pipeline = curateSourceBatch(p.batch), summary = bundle.quantitative_summaries.find(s => s.source === p.source), evidence = bundle.curated_evidence.filter(e => e.source === p.source);
    if (!summary || summary.acquired !== pipeline.acquired || summary.admitted !== pipeline.admitted.length || contextualDigest(evidence.map(e => e.evidence_ref).sort()) !== contextualDigest(pipeline.admitted.map(r => p.source+':'+r.id).sort())) contractError();
    const observations = pipeline.admitted.map(r => { const row = p.snapshot.rows.find(x => x.id === r.id)!, o = row.original; const date = (d: string | null) => validTaskingDate(d) && d <= t.payload.cutoff_date ? d : null; return { evidence_ref:p.source+':'+r.id, occurred_on:date(o.occurred_on), published_on:date(o.published_on), captured_on:date(o.captured_on), capture_date_verified:o.capture_date_verified, node_ref:o.node_ref, asset_ref:o.asset_ref, relevance:row.assessment!.relevance, rationale:row.assessment!.rationale }; });
    return { source: p.source, inventory_count: p.snapshot.rows.length, candidate_count: pipeline.acquired, withheld_count: p.withheld.length, admitted: pipeline.admitted.length, excluded: pipeline.acquired-pipeline.admitted.length, selected_count: p.selection.length, evidence: structuredClone(evidence), observations, gaps: consolidateContextualGaps([...pipeline.gaps,...p.gaps]), coverage: p.snapshot.providers.map(assessOsintCoverage) };
  });
  const result: ContextualSummary = { schema: CONTEXTUAL_SCHEMA, tasking_id:t.tasking_id, tasking_version:t.version, common_bundle_ref:bundle.technical_annex_ref, technical_annex_ref:annex, cutoff_date:t.payload.cutoff_date, timezone:t.payload.timezone, sections, source_gaps:consolidateContextualGaps(sourceGaps) };
  assertContextualSummary(result); return result;
}
