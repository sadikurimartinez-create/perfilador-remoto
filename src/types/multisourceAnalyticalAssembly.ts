import 'server-only';
import type { CleanAnalyticalProfile, CaptureBinding, CurationSource, CurationGap, CurationReader, CurationBatch } from './sourceCuration';
import type { C5iPrepared, C5iAnalyticalSummary } from './c5iCuration';
import type { InegiPrepared, InegiAnalyticalSummary } from './inegiCuration';
import type { ContextualPrepared, ContextualSummary } from './contextualSourceCuration';
import type { WaInstitutionalPrepared, WaInstitutionalSummary } from './wa5InstitutionalCuration';

export const MULTISOURCE_SCHEMA = 'MULTISOURCE_ANALYTICAL_PACKAGE_V1' as const;
export type MultisourcePrepared = {source:'C5I';value:C5iPrepared} | {source:'SCINCE'|'DENUE';value:InegiPrepared} | {source:'OSINT'|'FIELD'|'STREET_VIEW'|'PANDILLAS';value:ContextualPrepared} | {source:'WA5';value:WaInstitutionalPrepared};
export type MultisourceAdapter = {reader:CurationReader;privateSnapshot:()=>MultisourcePrepared|null};
export function multisourceBatch(p: MultisourcePrepared): CurationBatch { return p.value.batch; }
export type SourceLedgerEntry = {source:CurationSource;state:'NOT_REQUESTED'|'NOT_CONFIGURED'|'ACCESS_DENIED'|'UNAVAILABLE'|'ACQUIRED';counting_unit:'EVENTS'|'INDICATORS'|'ESTABLISHMENTS'|'REFERENCES'|'PHOTOS'|'COMPARISONS'|'REPORTS';admitted:number|null};
export type EvidenceRelation = {left:string;right:string;kind:'POSSIBLE_SAME_EVENT'|'SHARED_ORIGIN'|'CONFIRMED_SAME_EVENT';review_ref:string|null;reviewed_by:string|null;reviewed_at:string|null};
export type MultisourcePackage = {schema:typeof MULTISOURCE_SCHEMA;bundle:CleanAnalyticalProfile;profiles:{c5i:C5iAnalyticalSummary|null;inegi:InegiAnalyticalSummary|null;contextual:ContextualSummary|null;wa5:WaInstitutionalSummary|null};source_ledger:SourceLedgerEntry[];relations:EvidenceRelation[];intelligence_gaps:CurationGap[];technical_registry_ref:string};
export type MultisourceAnnexRef = {kind:'C5I'|'INEGI'|'CONTEXTUAL'|'WA5';reference:string;sha256:string;custodians:string[]};
export type MultisourceRegistry = {schema:'MULTISOURCE_TECHNICAL_REGISTRY_V1';export_id:string;project_id:string;actor_id:string;created_at:string;binding:CaptureBinding;common_annex_ref:string;common_sha256:string;package_sha256:string;source_refs:MultisourceAnnexRef[]};
