import 'server-only';
import { createHash } from 'node:crypto';
import type { IntelligenceTasking } from './intelligenceTasking';
import type { CaptureBinding, CoverageWindow, CurationBatch, CurationRecord, SourceEvaluation, PipelineResult, CleanEvidence, CurationGap } from './sourceCuration';
import { taskingCanonical, validTaskingDate } from '@/utils/intelligenceTasking';
import { assertBinding, contractError, digest, exact, reference, text, timestamp, window } from '@/utils/collectionCaptureContract';
import { assertCurationBatch } from '@/utils/sourceCurationPipeline';
import { assertSourceEvaluation } from '@/utils/sourceEvaluation';

export const CONTEXTUAL_SCHEMA = 'CONTEXTUAL_ANALYTICAL_SUMMARY_V1' as const;
export const CONTEXTUAL_SOURCES = ['OSINT', 'FIELD', 'STREET_VIEW', 'PANDILLAS'] as const;
export type ContextualSource = typeof CONTEXTUAL_SOURCES[number];
export const contextualDigest = (v: unknown) => createHash('sha256').update(taskingCanonical(v)).digest('hex');
export function contextualBinding(t: IntelligenceTasking): CaptureBinding { return { tasking_id: t.tasking_id, tasking_version: t.version, tasking_sha256: t.content_sha256, geography_ref: t.bindings.geography_id, geography_revision: t.bindings.geography_revision, contextual_area_ref: t.bindings.contextual_area_ref }; }
export type ProviderReceipt = { provider: string; status: 'SUCCESS' | 'NO_DATA' | 'FAILED' | 'NOT_CONFIGURED' | 'UNAVAILABLE'; requested: CoverageWindow; applied: CoverageWindow; proven: CoverageWindow; application_ref: string | null; coverage_ref: string | null; queried_at: string; query: string; anchor_ref: string | null; pagination_complete: boolean; limitations: string[] };
export type ContextualOriginal = {
  original_text: string; summary: string; category: string; place_label: string | null;
  occurred_on: string | null; published_on: string | null; captured_on: string | null;
  capture_date_verified: boolean; date_proof_ref: string | null;
  node_ref: string | null; asset_ref: string | null; asset_sha256: string | null;
  provider_ref: string | null; source_url: string | null; origin_ref: string | null;
  coordinates: { lat: number; lng: number } | null; coordinate_authority: 'VERIFIED_SOURCE' | 'DECLARED' | 'UNKNOWN';
  group_name: string | null; colonia: string | null; sector: string | null;
};
/** Stored, source-bound human decision; not an input accepted from a browser or an AI result. */
export type ContextualAssessment = {
  binding: CaptureBinding; original_sha256: string; review_ref: string; reviewed_by: string; reviewed_at: string;
  spatial: 'IN_SCOPE' | 'OUT_OF_SCOPE' | 'UNKNOWN'; thematic: 'IN_SCOPE' | 'OUT_OF_SCOPE' | 'UNKNOWN';
  temporal: 'IN_SCOPE' | 'OUT_OF_SCOPE' | 'UNKNOWN'; relevance: 'ALTA' | 'MEDIA' | 'BAJA'; rationale: string;
  observable: string; selected: boolean; priority: number; contextual_match_ref: string | null;
};
export type ComparisonProof = { binding: CaptureBinding; original_sha256: string; peer_asset_ref: string; peer_asset_sha256: string; angle: 'COMPATIBLE' | 'INCOMPATIBLE' | 'UNKNOWN'; distance: 'COMPATIBLE' | 'INCOMPATIBLE' | 'UNKNOWN'; temporal: 'COMPATIBLE' | 'INCOMPATIBLE' | 'UNKNOWN'; physical_change: boolean; method_ref: string; reviewed_by: string; reviewed_at: string };
export type ContextualRow = { id: string; source_ref: string; original_ref: string; original_sha256: string; original: ContextualOriginal; assessment: ContextualAssessment | null; evaluation: SourceEvaluation | null; comparison: ComparisonProof | null };
export type ContextualSnapshot = { schema: 'CONTEXTUAL_PERSISTED_SOURCE_V1'; source: ContextualSource; project_id: string; custodian: string; binding: CaptureBinding; revision: string; acquired_at: string; rows: ContextualRow[]; providers: ProviderReceipt[]; inventory_complete: boolean };
export type ContextualPrepared = { source: ContextualSource; snapshot: ContextualSnapshot; batch: CurationBatch; withheld: { id: string; code: string }[]; selection: string[]; gaps: CurationGap[] };
export type ContextualSection = { source: ContextualSource; inventory_count: number; candidate_count: number; withheld_count: number; admitted: number; excluded: number; selected_count: number; evidence: CleanEvidence[]; observations: { evidence_ref: string; occurred_on: string | null; published_on: string | null; captured_on: string | null; capture_date_verified: boolean; node_ref: string | null; asset_ref: string | null; relevance: 'ALTA' | 'MEDIA' | 'BAJA'; rationale: string }[]; gaps: CurationGap[]; coverage: { provider: string; status: ProviderReceipt['status']; requested: CoverageWindow; applied: CoverageWindow; proven: CoverageWindow; pagination_complete: boolean }[] };
export type ContextualSummary = { schema: typeof CONTEXTUAL_SCHEMA; tasking_id: string; tasking_version: number; common_bundle_ref: string; technical_annex_ref: string; cutoff_date: string; timezone: string; sections: ContextualSection[]; source_gaps: CurationGap[] };
export type ContextualBacking = { schema: 'CONTEXTUAL_TECHNICAL_ANNEX_V1'; export_id: string; project_id: string; actor_id: string; created_at: string; binding: CaptureBinding; tasking: IntelligenceTasking; common_annex_ref: string; common_clean_sha256: string; summary_sha256: string; entries: { prepared: ContextualPrepared; pipeline: PipelineResult }[]; source_gaps: CurationGap[] };

export function contextualPrivateSafe(v: unknown, depth = 0): void {
  if (depth > 22) contractError();
  if (typeof v === 'string' && /-----BEGIN|\bBearer\s|(?:access[_ -]?token|refresh[_ -]?token|private[_ -]?key|client[_ -]?secret|api[_ -]?key|password|cookie|authorization|wa5_hmac_secret)["'\s]*[:=]/i.test(v)) contractError();
  if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) { if (/^(?:__proto__|constructor|prototype|credentials|session|token|secret|raw_json|doc_b)$/i.test(k)) contractError(); contextualPrivateSafe(x, depth + 1); }
}
export function assertProviderReceipt(v: unknown): asserts v is ProviderReceipt {
  exact(v, ['provider','status','requested','applied','proven','application_ref','coverage_ref','queried_at','query','anchor_ref','pagination_complete','limitations']);
  reference(v.provider); if (!['SUCCESS','NO_DATA','FAILED','NOT_CONFIGURED','UNAVAILABLE'].includes(v.status)) contractError();
  [v.requested,v.applied,v.proven].forEach(window); timestamp(v.queried_at); text(v.query);
  for (const k of ['application_ref','coverage_ref','anchor_ref']) if (v[k] !== null) reference(v[k]);
  if (typeof v.pagination_complete !== 'boolean' || !Array.isArray(v.limitations) || v.limitations.length > 30) contractError(); v.limitations.forEach((s: unknown) => text(s));
  if (v.applied.state !== 'UNKNOWN' && v.application_ref === null || v.proven.state !== 'UNKNOWN' && v.coverage_ref === null) contractError();
}
export function assertContextualSnapshot(v: unknown, now = new Date()): asserts v is ContextualSnapshot {
  exact(v, ['schema','source','project_id','custodian','binding','revision','acquired_at','rows','providers','inventory_complete']);
  if (v.schema !== 'CONTEXTUAL_PERSISTED_SOURCE_V1' || !CONTEXTUAL_SOURCES.includes(v.source) || typeof v.inventory_complete !== 'boolean') contractError();
  [v.project_id,v.custodian,v.revision].forEach(reference); assertBinding(v.binding); timestamp(v.acquired_at); if (Date.parse(v.acquired_at) > +now) contractError();
  if (!Array.isArray(v.rows) || v.rows.length > 5000 || !Array.isArray(v.providers) || v.providers.length > 50) contractError();
  v.providers.forEach((p: unknown) => { assertProviderReceipt(p); if (Date.parse(p.queried_at) > +now) contractError(); });
  if (new Set(v.providers.map((p: ProviderReceipt) => p.provider)).size !== v.providers.length) contractError();
  const ids = new Set(), refs = new Set();
  for (const r of v.rows as ContextualRow[]) {
    exact(r, ['id','source_ref','original_ref','original_sha256','original','assessment','evaluation','comparison']); [r.id,r.source_ref,r.original_ref].forEach(reference); digest(r.original_sha256);
    if (ids.has(r.id) || refs.has(r.source_ref)) contractError(); ids.add(r.id); refs.add(r.source_ref);
    const o = r.original;
    exact(o, ['original_text','summary','category','place_label','occurred_on','published_on','captured_on','capture_date_verified','date_proof_ref','node_ref','asset_ref','asset_sha256','provider_ref','source_url','origin_ref','coordinates','coordinate_authority','group_name','colonia','sector']);
    text(o.original_text, 12000); text(o.summary); text(o.category, 200);
    for (const k of ['place_label','occurred_on','published_on','captured_on','group_name','colonia','sector'] as const) if (o[k] !== null) text(o[k], 300);
    for (const k of ['date_proof_ref','node_ref','asset_ref','provider_ref','origin_ref'] as const) if (o[k] !== null) reference(o[k]);
    if (o.asset_sha256 !== null) digest(o.asset_sha256);
    if (o.source_url !== null) { const u = new URL(o.source_url); if (!['https:','http:'].includes(u.protocol) || u.username || u.password || Array.from(u.searchParams.keys()).some(k => /key|token|secret|signature/i.test(k))) contractError(); }
    if (typeof o.capture_date_verified !== 'boolean' || !['VERIFIED_SOURCE','DECLARED','UNKNOWN'].includes(o.coordinate_authority)) contractError();
    if (o.capture_date_verified && (!validTaskingDate(o.captured_on) || !o.date_proof_ref)) contractError();
    if (o.coordinates !== null) { exact(o.coordinates, ['lat','lng']); if (!Number.isFinite(o.coordinates.lat) || !Number.isFinite(o.coordinates.lng) || Math.abs(o.coordinates.lat) > 90 || Math.abs(o.coordinates.lng) > 180) contractError(); }
    if (contextualDigest(o) !== r.original_sha256) contractError();
    if (r.evaluation !== null) { assertSourceEvaluation(r.evaluation, now); if (r.evaluation.project_id !== v.project_id || r.evaluation.source_record_ref !== r.source_ref || r.evaluation.original_sha256 !== r.original_sha256) contractError(); }
    if (r.comparison !== null) {
      const p = r.comparison; exact(p,['binding','original_sha256','peer_asset_ref','peer_asset_sha256','angle','distance','temporal','physical_change','method_ref','reviewed_by','reviewed_at']);
      assertBinding(p.binding); digest(p.original_sha256); digest(p.peer_asset_sha256); reference(p.peer_asset_ref); reference(p.method_ref); timestamp(p.reviewed_at);
      if (p.original_sha256 !== r.original_sha256 || contextualDigest(p.binding) !== contextualDigest(v.binding) || !/^user:[A-Za-z0-9:._-]+$/.test(p.reviewed_by) || Date.parse(p.reviewed_at) > +now || typeof p.physical_change !== 'boolean') contractError();
      for (const k of ['angle','distance','temporal'] as const) if (!['COMPATIBLE','INCOMPATIBLE','UNKNOWN'].includes(p[k])) contractError();
    }
    if (r.assessment !== null) {
      const a = r.assessment; exact(a, ['binding','original_sha256','review_ref','reviewed_by','reviewed_at','spatial','thematic','temporal','relevance','rationale','observable','selected','priority','contextual_match_ref']); assertBinding(a.binding); digest(a.original_sha256); reference(a.review_ref); timestamp(a.reviewed_at);
      if (!/^user:[A-Za-z0-9:._-]+$/.test(a.reviewed_by) || Date.parse(a.reviewed_at) > +now || a.original_sha256 !== r.original_sha256 || contextualDigest(a.binding) !== contextualDigest(v.binding) || typeof a.selected !== 'boolean' || !Number.isSafeInteger(a.priority) || a.priority < 0 || a.priority > 5000) contractError();
      for (const k of ['spatial','thematic','temporal'] as const) if (!['IN_SCOPE','OUT_OF_SCOPE','UNKNOWN'].includes(a[k])) contractError();
      if (!['ALTA','MEDIA','BAJA'].includes(a.relevance)) contractError(); text(a.rationale); text(a.observable); if (a.contextual_match_ref !== null) reference(a.contextual_match_ref);
    }
  }
  contextualPrivateSafe(v);
}
export function prepareContextualBatch(s: ContextualSnapshot, t: IntelligenceTasking, rows: ContextualRow[], withheld: ContextualPrepared['withheld'] = [], gaps: CurationGap[] = [], now = new Date()): ContextualPrepared {
  assertContextualSnapshot(s, now); if (s.project_id !== t.project_id || contextualDigest(s.binding) !== contextualDigest(contextualBinding(t))) throw Error('CONTEXTUAL_SOURCE_STALE');
  const unknown = { state: 'UNKNOWN' as const, value: null, timezone: null }, h = contextualDigest(s);
  const states = [...new Set(s.providers.map(p => p.status))];
  const acquisitionState = s.source !== 'OSINT' ? s.rows.length ? 'SUCCESS' : 'NO_DATA' : states.includes('SUCCESS') ? 'SUCCESS' : states.length === 0 ? 'NOT_CONFIGURED' : states.length === 1 ? states[0] : 'UNAVAILABLE';
  const records: CurationRecord[] = rows.map(r => ({ id: r.id, source_class: s.source, source_record_ref: r.source_ref, original_ref: r.original_ref, original_sha256: r.original_sha256,
    observation: { summary: r.assessment?.observable ?? 'Observación pendiente de revisión', category: r.original.category, place_label: r.original.place_label, occurred_on: s.source === 'OSINT' ? r.original.occurred_on : null }, evaluation: r.evaluation,
    eligibility: { temporal: s.source === 'OSINT' && validTaskingDate(r.original.occurred_on) && (r.original.occurred_on < t.payload.observation_period.date_from || r.original.occurred_on > t.payload.observation_period.date_to) ? 'OUT_OF_SCOPE' : r.assessment?.temporal ?? 'UNKNOWN', spatial: r.assessment?.spatial ?? 'UNKNOWN', thematic: r.assessment?.thematic ?? 'UNKNOWN', requires_coordinates: s.source === 'PANDILLAS', coordinates_verified: r.original.coordinates !== null && r.original.coordinate_authority === 'VERIFIED_SOURCE' },
    relevance: { level: r.assessment?.relevance ?? 'BAJA', rationale: r.assessment?.rationale ?? 'Pertinencia pendiente de revisión humana', relevant: r.assessment !== null && r.assessment.thematic === 'IN_SCOPE' }, family: null }));
  const batch: CurationBatch = { capture: { schema: 'COLLECTION_CAPTURE_CONTRACT_V1', capture_id: 'contextual:' + h.slice(0,24), project_id: t.project_id, binding: contextualBinding(t), source_kind: s.source, custodial_project_id: s.custodian, provider: s.source, dataset: 'Inventario persistido autorizado', revision: s.revision, source_record_ref: 'snapshot:' + h.slice(0,24), original_ref: 'original:' + h.slice(0,24), original_sha256: h,
    times: { occurred_at: unknown, published_at: unknown, captured_at: unknown, acquired_at: { state: 'VERIFIED', value: s.acquired_at, timezone: t.payload.timezone }, reference_period: { state: 'UNKNOWN', from: null, to: null } },
    coverage: { requested_filters: ['Tasking y geografía confirmados'], applied_filters: ['Curación de inventario persistido'], requested_window: { state: 'DECLARED', from: t.payload.observation_period.date_from, to: t.payload.observation_period.date_to }, effective_window: { state: 'UNKNOWN', from: null, to: null }, spatial_scope: 'CONTEXTUAL', completeness: 'PARTIAL', limitations: ['Inventario y candidatos tienen universos distintos; consultar el perfil complementario.'] },
    acquisition: { state: acquisitionState, reason: 'PERSISTED_SOURCE_READ' }, evaluation_ref: null, origin_review_state: 'NO_AUTOMATIC_REVIEW' }, records,
    date_policy: s.source === 'OSINT' ? { basis: 'OCCURRED_ON', required: false, minimum: null, cutoff: t.payload.cutoff_date, rationale: 'No se aplica corte 2015 a antecedentes históricos; publicación no reemplaza fecha del hecho.' } : { basis: 'NOT_APPLICABLE', required: false, minimum: null, cutoff: null, rationale: 'Fechas de captura y referencia se controlan por separado.' } };
  assertCurationBatch(batch, now);
  return { source: s.source, snapshot: structuredClone(s), batch, withheld: structuredClone(withheld), selection: [], gaps: structuredClone(gaps) };
}
