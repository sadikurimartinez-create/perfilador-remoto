import type { IntelligenceTasking, TaskingPayload } from './intelligenceTasking';
import type { CaptureBinding, CurationBatch, PipelineResult, SourceEvaluation } from './sourceCuration';

export const C5I_SUMMARY_SCHEMA = 'C5I_ANALYTICAL_SUMMARY_V1' as const;
export const C5I_CAPACITY = 5000;
/** Private, typed originals. Null is retained; no acquisition/publication date substitutes the event date. */
export type C5iRow = {
  id: string; dataset_id: string; source_fingerprint: string;
  occurred_on: string | null; occurred_time: string | null; midnight_confirmed: boolean;
  category: string; place_label: string | null; municipality: string | null; folio: string | null;
  latitude: number | null; longitude: number | null; spatial_match: boolean | null;
};
export type C5iDataset = { id: string; revision: string; temporal_start: string | null; temporal_end: string | null };
/** Server capability resolved from canonical geography, never from a browser request. Custody must exist. */
export type C5iReadScope = {
  custodial_project_id: string; binding: CaptureBinding; dataset_ids: string[];
  spatial_scope: 'RECTOR' | 'CONTEXTUAL';
  geometry: { type: 'Point'; coordinates: [number, number] } | { type: 'Polygon'; coordinates: number[][][] };
  radius_meters: number | null;
};
export type C5iSnapshot = { rows: C5iRow[]; datasets: C5iDataset[]; scope: C5iReadScope; acquired_at: string; complete: true };
export type C5iFamilyCandidate = { members: string[]; reason: 'INCOMPLETE_IDENTITY'; confirmed: false };
export type C5iPrepared = { batch: CurationBatch; snapshot: C5iSnapshot; candidates: C5iFamilyCandidate[] };
export type C5iDistribution = { value: string; records: number }[];
export type C5iMetrics = {
  admitted: number; selected_range: { start: string | null; end: string | null };
  by_category: C5iDistribution; top_five: C5iDistribution; rest: number;
  by_year: C5iDistribution; by_iso_weekday: C5iDistribution; by_hour: C5iDistribution; by_band: C5iDistribution;
  known_hours: number; missing_hours: number; invalid_hours: number; ambiguous_midnight: number;
  hourly_coverage: number | null;
  critical_window: { state: TaskingPayload['critical_window']['state']; records: number | null; denominator: number; percentage: number | null };
};
export type C5iAnalyticalSummary = {
  schema: typeof C5I_SUMMARY_SCHEMA; tasking_id: string; tasking_version: number;
  common_bundle_ref: string; technical_annex_ref: string; spatial_scope: C5iReadScope['spatial_scope'];
  requested_period: TaskingPayload['observation_period']; cutoff_date: string; timezone: string;
  acquired: number; admitted: number; excluded: number; coverage: 'COMPLETE' | 'PARTIAL';
  metrics: C5iMetrics; limitations: string[];
};
export type C5iTechnicalBacking = {
  schema: 'C5I_TECHNICAL_ANNEX_V1'; export_id: string; project_id: string; actor_id: string; created_at: string;
  binding: CaptureBinding; common_annex_ref: string; common_clean_sha256: string; summary_sha256: string;
  snapshot: C5iSnapshot; batch: CurationBatch; pipeline: PipelineResult; candidates: C5iFamilyCandidate[];
};
export type C5iEvaluationReader = (reference: string, originalHash: string, tasking: IntelligenceTasking) => Promise<SourceEvaluation | null>;
