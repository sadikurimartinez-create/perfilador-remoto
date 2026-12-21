export const LEGACY_TASKING_PROFILE = 'INTELLIGENCE_TASKING_PROFILE_V1' as const;
export const TASKING_PROFILE = 'INTELLIGENCE_TASKING_PROFILE_V2' as const;
export type TaskingProfile=typeof TASKING_PROFILE|typeof LEGACY_TASKING_PROFILE;
export const TASKING_AUDIENCES = ['POLICE_OPERATIONS', 'PREVENTION', 'MUNICIPAL_SERVICES', 'STRATEGIC_DIRECTION'] as const;
export const TASKING_SOURCES = ['C5I', 'SCINCE', 'DENUE', 'OSINT', 'FIELD', 'STREET_VIEW', 'PANDILLAS', 'WA5'] as const;
export type TaskingPayload = {
  question: string; decision_to_support: string;
  observation_period: { date_from: string; date_to: string }; cutoff_date: string;
  timezone: string; timezone_reason: string | null;
  critical_window: { state: 'APPLIES'; days: number[]; intervals: { start: string; end: string }[] } | { state: 'NOT_APPLICABLE'; reason: string };
  audience_destination: { profiles: (typeof TASKING_AUDIENCES)[number][]; unit: string; purpose: string };
  product_level: 'TACTICAL_OPERATIONAL' | 'STRATEGIC_TERRITORIAL';
  scope_tags: string[]; municipio_key: string | null; colonia: string | null;
  territorial_filter_origin: 'ANALYST_DECLARED' | 'UNKNOWN';
  event_keywords: string[]; theme_not_applicable_reason: string | null;
  collection_plan: { source: (typeof TASKING_SOURCES)[number]; priority: number; question: string; expected_evidence: string; limitations: string; uses_confirmed_tasking_filters: true }[];
  initial_hypotheses: { kind: 'MAIN' | 'ALTERNATIVE' | 'NULL'; text: string; review_status: 'PENDING_HUMAN_REVIEW' }[];
};
export type TaskingBindings = { objective_id: string; objective_version: number; objective_sha256: string; geography_id: string; geography_revision: string; contextual_area_ref: string };
export type IntelligenceTasking = {
  schema: TaskingProfile; project_id: string; id: string; tasking_id: string; version: number; previous_version_ref: string | null;
  authored_by: string; confirmed_by: string; confirmed_at: string; review_status: 'HUMAN_CONFIRMED';
  bindings: TaskingBindings; payload: TaskingPayload; confirmation_sha256: string; content_sha256: string;
};
export type TaskingState = { status: 'CURRENT' | 'STALE' | 'MISSING'; project_id: string; current: IntelligenceTasking | null; head_version: number; expected_bindings: TaskingBindings | null; writable: boolean; reasons: string[]; objective_text: string };
export type TaskingProposal = { origin: 'AI_SUGGESTION'; review_status: 'PENDING_HUMAN_REVIEW'; payload: TaskingPayload; limitations: string[]; model: string };
