import 'server-only';
import type { IntelligenceTasking } from './intelligenceTasking';
import type { CaptureBinding, CurationBatch, PipelineResult, SourceEvaluation, CurationGap } from './sourceCuration';
import type { Wa5DocA, Wa5DocB, Wa5Tasking } from '@/services/wa5Client';
import { contextualDigest, contextualBinding } from './contextualSourceCuration';

export const WA5_INSTITUTIONAL_SCHEMA = 'WA5_INSTITUTIONAL_ANALYTICAL_SUMMARY_V1' as const;
export const waInstitutionalDigest = contextualDigest;
export const waInstitutionalBinding = contextualBinding;
export type WaOriginRecord = {
  report_id: string; canonical_report_id: string; group_id: string; original_text: string;
  parsed_fields: Record<string, unknown>; source_reliability: 'A' | 'B' | 'C' | 'X'; handling_code: number;
  effective_handling_code: number; scope_tags: string[]; review_state: string;
  reviewed_by: string | null; reviewed_at: string | null; review_version: number;
  eligible_for_exploitation: boolean; source_class: 'REPORTE_OPERATIVO_WA_NO_VALIDADO';
};
export type WaRemoteReceipt = { schema: 'WA5_INSTITUTIONAL_RECEIPT_V1'; project_id: string; custodian: string; account_binding_ref: string; binding: CaptureBinding; acquired_at: string; tasking: Wa5Tasking; doc_a: Wa5DocA; doc_b: Wa5DocB };
export type WaLocalDecision = { binding: CaptureBinding; original_sha256: string; evaluation: SourceEvaluation | null; spatial: 'IN_SCOPE' | 'OUT_OF_SCOPE' | 'UNKNOWN'; thematic: 'IN_SCOPE' | 'OUT_OF_SCOPE' | 'UNKNOWN'; rationale: string; review_ref: string | null; reviewed_by: string | null; reviewed_at: string | null };
export type WaInstitutionalPrepared = { receipt: WaRemoteReceipt; tasking: IntelligenceTasking; decisions: { report_id: string; decision: WaLocalDecision | null }[]; batch: CurationBatch };
export type WaInstitutionalSummary = {
  schema: typeof WA5_INSTITUTIONAL_SCHEMA; tasking_id: string; tasking_version: number; common_bundle_ref: string; technical_annex_ref: string;
  remote_received: number; remote_included: number; remote_excluded: number; local_admitted: number; local_excluded: number;
  remote_primary_exclusions: { code: string; records: number }[];
  temporal: { known_hours: number; missing_hours: number; ambiguous_hours: number; invalid_hours: number; by_hour: { value: string; records: number }[]; by_iso_weekday: { value: string; records: number }[]; critical_window: { applicable: boolean; records: number | null; denominator: number; fraction: number | null } };
  limitations: string[]; gaps: CurationGap[];
};
export type WaInstitutionalBacking = { schema: 'WA5_INSTITUTIONAL_TECHNICAL_ANNEX_V1'; export_id: string; project_id: string; actor_id: string; created_at: string; binding: CaptureBinding; common_annex_ref: string; common_clean_sha256: string; summary_sha256: string; prepared: WaInstitutionalPrepared; pipeline: PipelineResult };
/** Metadata digest, not a forensic file hash. Export UUID and acquisition time are deliberately absent. */
export function waOriginalDigest(record: WaOriginRecord) { return waInstitutionalDigest(record); }
export const waOriginalRef = (id: string) => 'wa5-report:' + id;
