import type { IntelligenceTasking } from './intelligenceTasking';

export const CAPTURE_SCHEMA = 'COLLECTION_CAPTURE_CONTRACT_V1' as const;
export const EVALUATION_SCHEMA = 'SOURCE_EVALUATION_V1' as const;
export const PIPELINE_SCHEMA = 'SOURCE_CURATION_PIPELINE_V1' as const;
export const GATE_SCHEMA = 'ANALYTICAL_SIFTING_GATE_V1' as const;
export const CLEAN_SCHEMA = 'CLEAN_ANALYTICAL_BUNDLE_PROFILE_V1' as const;
export const CURATION_SOURCES = ['C5I', 'SCINCE', 'DENUE', 'OSINT', 'FIELD', 'STREET_VIEW', 'PANDILLAS', 'WA5'] as const;
export type CurationSource = typeof CURATION_SOURCES[number];
export type CaptureBinding = { tasking_id: string; tasking_version: number; tasking_sha256: string; geography_ref: string; geography_revision: string; contextual_area_ref: string };
export type TimeValue = { state: 'UNKNOWN' | 'DECLARED' | 'VERIFIED'; value: string | null; timezone: string | null };
export type CoverageWindow = { state: 'UNKNOWN' | 'DECLARED' | 'VERIFIED'; from: string | null; to: string | null };
export type CollectionCapture = {
  schema: typeof CAPTURE_SCHEMA; capture_id: string; project_id: string; binding: CaptureBinding;
  source_kind: CurationSource; custodial_project_id: string; provider: string; dataset: string; revision: string;
  source_record_ref: string; original_ref: string; original_sha256: string;
  times: { occurred_at: TimeValue; published_at: TimeValue; captured_at: TimeValue; acquired_at: TimeValue; reference_period: CoverageWindow };
  coverage: { requested_filters: string[]; applied_filters: string[]; requested_window: CoverageWindow; effective_window: CoverageWindow; spatial_scope: 'RECTOR' | 'CONTEXTUAL' | 'NON_SPATIAL' | 'UNKNOWN'; completeness: 'COMPLETE' | 'PARTIAL' | 'UNKNOWN'; limitations: string[] };
  acquisition: { state: 'SUCCESS' | 'NO_DATA' | 'FAILED' | 'NOT_CONFIGURED' | 'UNAVAILABLE'; reason: string };
  evaluation_ref: string | null; origin_review_state: string;
};
export type SourceEvaluation = {
  schema: typeof EVALUATION_SCHEMA; evaluation_id: string; project_id: string; source_record_ref: string; original_sha256: string;
  source_reliability: 'A' | 'B' | 'C' | 'X'; information_validity: 1 | 2 | 3 | 4; eval_code_4x4: string;
  evaluation_state: 'PROPOSED' | 'HUMAN_CONFIRMED'; evaluated_by: string | null; evaluated_at: string | null;
  rationale: string; claim_scope: string; rule_ref: string | null;
  corroboration_refs: { ref: string; origin_ref: string; relationship: 'INDEPENDENT' | 'FORWARDED' | 'REPLICATED' | 'UNKNOWN' }[];
  independence: 'INDEPENDENT' | 'DEPENDENT' | 'UNKNOWN'; independence_reason: string;
  handling_code: 1 | 2 | 3 | 4 | 5; audience_constraints: string[]; conditions: string[]; authority_ref: string | null;
  origin_review_state: string; local_review_state: 'PENDING' | 'REVIEWED' | 'REJECTED'; reviewed_by: string | null; reviewed_at: string | null;
};
export type ExclusionCode = 'CORRUPT_DATE' | 'NO_COORDS' | 'OUT_OF_SCOPE' | 'DUPLICATE' | 'NOT_VALIDATED' | 'IRRELEVANT_NOISE' | 'EVALUATION_PENDING';
export type CurationGap = { code: string; source: CurationSource; count: number | null; scope: string; consequence: string; verification: string; state: 'OPEN' };
export type CurationRecord = {
  id: string; source_class: string; source_record_ref: string; original_ref: string; original_sha256: string;
  observation: { summary: string; category: string; place_label: string | null; occurred_on: string | null };
  evaluation: SourceEvaluation | null;
  eligibility: { temporal: 'IN_SCOPE' | 'OUT_OF_SCOPE' | 'UNKNOWN'; spatial: 'IN_SCOPE' | 'OUT_OF_SCOPE' | 'UNKNOWN'; thematic: 'IN_SCOPE' | 'OUT_OF_SCOPE' | 'UNKNOWN'; requires_coordinates: boolean; coordinates_verified: boolean };
  relevance: { level: 'ALTA' | 'MEDIA' | 'BAJA'; rationale: string; relevant: boolean };
  family: { id: string; canonical_record_id: string; confirmed: boolean; rule_ref: string } | null;
};
export type CurationBatch = { capture: CollectionCapture; records: CurationRecord[]; date_policy: { basis: 'OCCURRED_ON' | 'NOT_APPLICABLE'; required: boolean; minimum: string | null; cutoff: string | null; rationale: string } };
export type CurationDecision = { record_id: string; source_record_ref: string; original_ref: string; original_sha256: string; evaluation_ref: string | null; admitted: boolean; primary: ExclusionCode | null; secondary: ExclusionCode[]; date_reason: 'NULL' | 'INVALID' | 'BEFORE_OPERATIONAL_CUTOFF' | 'AFTER_CUTOFF' | null; family_ref: string | null };
export type PipelineResult = {
  schema: typeof PIPELINE_SCHEMA; capture: CollectionCapture; date_policy: CurationBatch['date_policy']; acquired: number; admitted: CurationRecord[];
  decisions: CurationDecision[]; excluded_counts: Record<ExclusionCode, number>; gaps: CurationGap[];
  transformations: { rule_ref: string; record_id: string; operation: string }[];
};
export type SiftingResult = { schema: typeof GATE_SCHEMA; status: 'READY' | 'PARTIAL' | 'BLOCKED'; pipelines: PipelineResult[]; gaps: CurationGap[] };
export type CleanEvidence = {
  evidence_ref: string; source: CurationSource; source_label: string; source_class: string; summary: string; category: string; place_label: string | null; occurred_on: string | null;
  evaluation_ref: string; eval_code_4x4: string; source_reliability: SourceEvaluation['source_reliability']; information_validity: SourceEvaluation['information_validity']; handling_code: SourceEvaluation['handling_code']; review_state: 'REVIEWED';
};
export type CleanSummary = { source: CurationSource; acquired: number; admitted: number; excluded: number; coverage: CollectionCapture['coverage']['completeness']; acquisition_state: CollectionCapture['acquisition']['state'] };
export type CleanAnalyticalProfile = { schema: typeof CLEAN_SCHEMA; tasking: ReturnType<typeof import('../utils/intelligenceTasking').taskingAnalyticalProjection>; quantitative_summaries: CleanSummary[]; curated_evidence: CleanEvidence[]; intelligence_gaps: CurationGap[]; technical_annex_ref: string };
export type AnalyticalAnnex = {
  schema: 'ANALYTICAL_TECHNICAL_ANNEX_V1'; export_id: string; project_id: string; actor_id: string; created_at: string;
  binding: CaptureBinding; clean_sha256: string; pipelines: PipelineResult[]; gaps: CurationGap[];
};
/** Internal server capability, not a request-body contract. Must resolve original references under source custody. */
export type CurationReader = { source: CurationSource; custodial_project_id: string; read: (tasking: IntelligenceTasking) => Promise<unknown>; assertCurrent: (capture: CollectionCapture) => Promise<boolean> };
