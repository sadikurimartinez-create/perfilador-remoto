import 'server-only';
import { createHash } from 'node:crypto';
import type { IntelligenceTasking } from './intelligenceTasking';
import type { CaptureBinding, CollectionCapture, CurationBatch, PipelineResult, SourceEvaluation } from './sourceCuration';
import type { ScinceCompactSnapshotV2 } from './scinceCompactSnapshot';
import type { DenueAnalyticalPublicationInput } from '@/utils/denueAnalyticalPublicationGate';
import { taskingCanonical } from '@/utils/intelligenceTasking';

export const INEGI_SUMMARY_SCHEMA = 'INEGI_ANALYTICAL_SUMMARY_V1' as const;
export const DENUE_OPERATIONAL_CATEGORIES = ['AFFLUENCE_CANDIDATE', 'MOBILITY_FRICTION_CANDIDATE', 'NATURAL_SURVEILLANCE_CANDIDATE'] as const;
export type DenueOperationalCategory = typeof DENUE_OPERATIONAL_CATEGORIES[number];
/** Internal server primitives. A digest proves consistency, never authorization. */
export const inegiDigest = (v: unknown) => createHash('sha256').update(taskingCanonical(v)).digest('hex');
export function inegiBinding(t: IntelligenceTasking): CaptureBinding { return { tasking_id: t.tasking_id, tasking_version: t.version, tasking_sha256: t.content_sha256, geography_ref: t.bindings.geography_id, geography_revision: t.bindings.geography_revision, contextual_area_ref: t.bindings.contextual_area_ref }; }
export type InegiEvaluationReader = (ref: string, originalHash: string, tasking: IntelligenceTasking) => Promise<SourceEvaluation | null>;
export type UnitCoverage = { total: number; available: number; suppressed: number; missing: number; not_available: number; not_applicable: number; not_specified: number; invalid: number };
export type UrbanCategories = { all: number; some: number; none: number; notSpecified: number; notApplicable: number };
export type ScinceMetric = {
  code: string; label: string; source: 'CPV2020' | 'CEU2020'; year: 2020;
  unit: string; level: 'MANZANA' | 'AGEB' | 'MIXED'; universe: string;
  value: number | null; categories: UrbanCategories | null; numerator: number | null; denominator: number | null;
  method: string; coverage: UnitCoverage; rationale: string;
};
export type UrbanSourceProof = { source_url: string; package_sha256: string; dictionary_sha256: string; csv_sha256: string; selected_keys: string[]; matched_rows: { key: string; values: number[] }[]; columns: string[] };
export type ScincePrepared = { source: 'SCINCE'; snapshot: ScinceCompactSnapshotV2; urban: UrbanSourceProof; binding: CaptureBinding; batch: CurationBatch; metrics: ScinceMetric[]; selected_codes: string[] };
/** A typed inventory view; original raw blob remains immutable under its registry reference. */
export type DenueInventoryRow = {
  record_id: string; source_identity: string; strong_identity: boolean; name: string; activity_code: string | null;
  activity_label: string; address: string; latitude: number | null; longitude: number | null;
  observed_at: string | null; acquired_at: string | null;
};
export type DenueSourceSnapshot = {
  schema: 'DENUE_CURATION_SOURCE_V1'; project_id: string; context_id: string; blob_sha256: string;
  geography_fingerprint: string; radius_meters: number; query_references: string[]; incorporated_at: string;
  rows: DenueInventoryRow[]; original_count: number; upstream_exclusions: 'UNKNOWN';
};
export type DenueCategoryEvidence = { binding: CaptureBinding; primary: DenueOperationalCategory; secondary: DenueOperationalCategory[]; publication: DenueAnalyticalPublicationInput };
export type DenueCategoryAssessment = { record_id: string; primary: DenueOperationalCategory | null; secondary: DenueOperationalCategory[]; proposed: DenueOperationalCategory[]; state: 'PENDING' | 'ACCEPTED'; review_ref: string | null };
export type DenuePrepared = { source: 'DENUE'; snapshot: DenueSourceSnapshot; binding: CaptureBinding; timezone: string; batch: CurationBatch; assignments: DenueCategoryAssessment[]; category_evidence: (DenueCategoryEvidence | null)[] };
export type InegiPrepared = ScincePrepared | DenuePrepared;
export type ScinceDiagnosticCard = {
  schema: 'SCINCE_DIAGNOSTIC_CARD_V1'; year: 2020; counting_unit: 'INDICATORS'; acquired: number; admitted: number; excluded: number;
  metrics: ScinceMetric[]; units: { counting_basis: 'MANZANAS'; full: number; partial: number; touched: number; observations: number };
  spatial_scope: 'CONTEXTUAL'; limitations: string[];
};
export type DenueOperationalSummary = {
  schema: 'DENUE_OPERATIONAL_SUMMARY_V1'; counting_unit: 'ESTABLISHMENTS'; acquired: number; admitted: number; excluded: number;
  categories: { category: DenueOperationalCategory; records: number }[]; unclassified: number; pending_categorization: number;
  top_five: { activity: string; records: number }[]; rest: number; spatial_scope: 'CONTEXTUAL'; limitations: string[];
  reference_period: { start: string | null; end: string | null; known_observation_dates: number; unknown_observation_dates: number };
};
export type InegiAnalyticalSummary = {
  schema: typeof INEGI_SUMMARY_SCHEMA; tasking_id: string; tasking_version: number;
  common_bundle_ref: string; technical_annex_ref: string;
  cutoff_date: string; timezone: string;
  scince: ScinceDiagnosticCard | null; denue: DenueOperationalSummary | null;
  source_gaps: { source: 'SCINCE' | 'DENUE'; code: string }[];
};
export type InegiTechnicalBacking = {
  schema: 'INEGI_TECHNICAL_ANNEX_V1'; export_id: string; project_id: string; actor_id: string; created_at: string;
  binding: CaptureBinding; common_annex_ref: string; common_clean_sha256: string; summary_sha256: string;
  entries: { prepared: InegiPrepared; pipeline: PipelineResult }[];
  source_gaps: InegiAnalyticalSummary['source_gaps'];
};
export function inegiCapture(t: IntelligenceTasking, source: 'SCINCE' | 'DENUE', custodian: string, original: unknown, acquired: string, hasRows: boolean): CollectionCapture {
  const hash = inegiDigest(original), unknown = { state: 'UNKNOWN' as const, value: null, timezone: null };
  return { schema: 'COLLECTION_CAPTURE_CONTRACT_V1', capture_id: source.toLowerCase() + '-capture:' + hash.slice(0, 24), project_id: t.project_id, binding: inegiBinding(t), source_kind: source,
    custodial_project_id: custodian, provider: source === 'SCINCE' ? 'INEGI · Censo y entorno urbano 2020' : 'INEGI · DENUE observado', dataset: source === 'SCINCE' ? 'CPV2020 y CEU2020 verificados' : 'Inventario DENUE privado persistido', revision: 'revision:' + hash.slice(0, 24), source_record_ref: 'cohort:' + hash.slice(0, 24), original_ref: 'original:' + hash.slice(0, 24), original_sha256: hash,
    times: { occurred_at: { ...unknown }, published_at: { ...unknown }, captured_at: { ...unknown }, acquired_at: { state: 'VERIFIED', value: acquired, timezone: t.payload.timezone }, reference_period: source === 'SCINCE' ? { state: 'DECLARED', from: '2020-01-01', to: '2020-12-31' } : { state: 'UNKNOWN', from: null, to: null } },
    coverage: { requested_filters: ['Tasking, revisión y geografía confirmados'], applied_filters: ['Lectura de inventario persistido; selección analítica posterior'], requested_window: { state: 'DECLARED', from: t.payload.observation_period.date_from, to: t.payload.observation_period.date_to }, effective_window: source === 'SCINCE' ? { state: 'DECLARED', from: '2020-01-01', to: '2020-12-31' } : { state: 'UNKNOWN', from: null, to: null }, spatial_scope: 'CONTEXTUAL', completeness: 'PARTIAL', limitations: ['Cobertura del inventario disponible; no acredita actualidad operativa ni exhaustividad territorial.'] },
    acquisition: { state: hasRows ? 'SUCCESS' : 'NO_DATA', reason: 'PERSISTED_INVENTORY_READ' }, evaluation_ref: null, origin_review_state: 'NOT_AUTOMATICALLY_VALIDATED' };
}
