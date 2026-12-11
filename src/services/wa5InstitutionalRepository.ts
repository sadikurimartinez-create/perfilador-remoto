import 'server-only';
import type { IntelligenceTasking } from '@/types/intelligenceTasking';
import { waInstitutionalBinding, waInstitutionalDigest, type WaOriginRecord, type WaRemoteReceipt } from '@/types/wa5InstitutionalCuration';
import { contextualPrivateSafe } from '@/types/contextualSourceCuration';
import { assertBinding, contractError, exact, reference, text, timestamp } from '@/utils/collectionCaptureContract';
import { reconcileWaRemote } from '@/utils/multisourceCurationAccounting';
import { institutionalWaWireTasking, validatedWaDual } from '@/utils/multisourceLegacyCompatibility';
import type { wa5Client, Wa5ClientDependencies, Wa5DocB } from './wa5Client';
import { parseWa5Response, wa5Canonical } from './wa5Client';
import type { authorizeInstitutionalProjectAccess } from './institutionalProjectAccessService';

const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
export function assertWaRemoteReceipt(v: unknown, now = new Date()): asserts v is WaRemoteReceipt {
  exact(v,['schema','project_id','custodian','account_binding_ref','binding','acquired_at','tasking','doc_a','doc_b']);
  if (v.schema !== 'WA5_INSTITUTIONAL_RECEIPT_V1') contractError(); [v.project_id,v.custodian,v.account_binding_ref].forEach(reference); assertBinding(v.binding); timestamp(v.acquired_at); if (Date.parse(v.acquired_at) > +now) contractError();
  parseWa5Response({doc_a:v.doc_a,doc_b:v.doc_b},v.tasking);
  for(const g of v.doc_a.intelligence_gaps){reference(g.code);if(g.code.length>130)contractError();}
  const b = v.doc_b;
  exact(b,['export_id','doc_a_sha256','doc_b_sha256','included_report_ids','excluded_records_by_code','source_groups','review_states','tasking','included_records','excluded_records','hash_contract','effective_handling_code','excluded_count','excluded_counts']);
  if (!Number.isInteger(b.effective_handling_code) || b.effective_handling_code < 1 || b.effective_handling_code > 5) contractError();
  reconcileWaRemote(b as Wa5DocB);
  const rows = [...b.included_records,...b.excluded_records] as (WaOriginRecord & {exclusion_codes?: string[]})[];
  for (const r of rows) {
    const keys = ['report_id','canonical_report_id','group_id','original_text','parsed_fields','source_reliability','handling_code','effective_handling_code','scope_tags','review_state','reviewed_by','reviewed_at','review_version','eligible_for_exploitation','source_class'];
    exact(r,r.exclusion_codes === undefined ? keys : [...keys,'exclusion_codes']);
    if (![r.report_id,r.canonical_report_id,r.group_id].every(x => uuid.test(x)) || r.source_class !== 'REPORTE_OPERATIVO_WA_NO_VALIDADO' || !['A','B','C','X'].includes(r.source_reliability) || typeof r.eligible_for_exploitation !== 'boolean') contractError();
    text(r.original_text,40000); if(!['PENDING','REVIEWED','REJECTED'].includes(r.review_state))contractError();
    if (!r.parsed_fields || typeof r.parsed_fields !== 'object' || Array.isArray(r.parsed_fields) || !Array.isArray(r.scope_tags) || r.scope_tags.length > 20) contractError(); r.scope_tags.forEach(s => text(s,100));
    for (const n of [r.handling_code,r.effective_handling_code]) if (!Number.isInteger(n) || n < 1 || n > 5) contractError();
    if (r.effective_handling_code < r.handling_code || !Number.isSafeInteger(r.review_version) || r.review_version < 0) contractError();
    if (r.reviewed_by !== null) reference(r.reviewed_by); if (r.reviewed_at !== null) { timestamp(r.reviewed_at); if (Date.parse(r.reviewed_at) > +now) contractError(); }
  }
  for (const a of v.doc_a.curated_evidence) {
    const r = rows.find(r => r.report_id === a.evidence_ref)!;
    if (!r || r.review_state !== 'REVIEWED' || !r.eligible_for_exploitation || !r.reviewed_by || !r.reviewed_at || r.review_version < 1 || r.report_id !== r.canonical_report_id || r.source_reliability !== a.source_reliability || r.effective_handling_code !== a.handling_code) contractError();
    const normalized=r.parsed_fields.normalized as Record<string,unknown>|undefined;if(!normalized||normalized.fecha_hecho!==a.fecha_hecho)contractError();
  }
  if(b.effective_handling_code!==(rows.length?Math.max(...rows.map(r=>r.effective_handling_code)):4))contractError();
  if (!Array.isArray(b.review_states) || b.review_states.length !== rows.length || new Set(b.review_states.map((x: any) => x.report_id)).size !== rows.length) contractError();
  for (const x of b.review_states) { exact(x,['report_id','state','eligible_for_exploitation']); const r = rows.find(r => r.report_id === x.report_id); if (!r || r.review_state !== x.state || r.eligible_for_exploitation !== x.eligible_for_exploitation) contractError(); }
  if (!Array.isArray(b.source_groups) || b.source_groups.length > 5000 || new Set(b.source_groups.map((g: any) => g.group_id)).size !== b.source_groups.length) contractError();
  for (const g of b.source_groups) { exact(g,['group_id','name']); if (!uuid.test(g.group_id)) contractError(); text(g.name); }
  if (rows.some(r => !b.source_groups.some((g: any) => g.group_id === r.group_id))) contractError();
  contextualPrivateSafe([v.doc_a,v.doc_b,v.account_binding_ref]); if (Buffer.byteLength(wa5Canonical(v)) > 18*1024*1024) throw Error('MULTISOURCE_CAPACITY_EXCEEDED');
}
export type WaInstitutionalReadDependencies = { custodian: string; accountBindingRef: string; authorize: typeof authorizeInstitutionalProjectAccess; client: typeof wa5Client; clientOptions: Wa5ClientDependencies; sourceCurrent: (receipt: WaRemoteReceipt) => Promise<boolean>; now: () => Date };
export async function readWaInstitutionalSource(t: IntelligenceTasking, session: unknown, d: WaInstitutionalReadDependencies): Promise<WaRemoteReceipt> {
  const initial = await d.authorize({projectId:t.project_id,sessionToken:session,action:'GENERATE_REPORT'});
  const checkpoint = async () => { const c = await d.authorize({projectId:t.project_id,sessionToken:session,action:'GENERATE_REPORT'}), s = await d.authorize({projectId:d.custodian,sessionToken:session,action:'READ'}); if (!initial.allowed || !c.allowed || !s.allowed || c.projectId !== t.project_id || s.projectId !== d.custodian || [c,s].some(g => g.actor.institutionalUserId !== initial.actor.institutionalUserId || g.actor.role !== initial.actor.role)) throw Error('WA5_INSTITUTIONAL_ACCESS_DENIED'); };
  await checkpoint(); if (t.payload.timezone !== 'America/Mexico_City') throw Error('WA5_TEMPORAL_BASIS_UNSUPPORTED');
  reference(d.accountBindingRef); const wire = institutionalWaWireTasking(t), result = await d.client(wire,d.clientOptions);
  if (result.status !== 'AVAILABLE') throw Error(result.status === 'NOT_CONFIGURED' ? 'WA5_NOT_CONFIGURED' : 'WA5_API_UNAVAILABLE');
  const parsed = validatedWaDual(result,t), value: WaRemoteReceipt = {schema:'WA5_INSTITUTIONAL_RECEIPT_V1',project_id:t.project_id,custodian:d.custodian,account_binding_ref:d.accountBindingRef,binding:waInstitutionalBinding(t),acquired_at:d.now().toISOString(),tasking:wire,doc_a:parsed.docA,doc_b:parsed.technicalAnnex};
  assertWaRemoteReceipt(value,d.now()); await checkpoint();
  if (!await d.sourceCurrent(structuredClone(value))) throw Error('WA5_SOURCE_STALE');
  if (waInstitutionalDigest(value.binding) !== waInstitutionalDigest(waInstitutionalBinding(t))) contractError();
  return structuredClone(value);
}
