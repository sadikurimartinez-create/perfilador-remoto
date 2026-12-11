import 'server-only';
import type { IntelligenceTasking } from '@/types/intelligenceTasking';
import type { CurationBatch, CurationRecord } from '@/types/sourceCuration';
import { waInstitutionalBinding, waInstitutionalDigest, waOriginalRef, waOriginalDigest, type WaRemoteReceipt, type WaLocalDecision, type WaOriginRecord, type WaInstitutionalPrepared } from '@/types/wa5InstitutionalCuration';
import { assertWaRemoteReceipt } from '@/services/wa5InstitutionalRepository';
import { assertBinding, contractError, exact, reference, text, timestamp } from './collectionCaptureContract';
import { assertSourceEvaluation } from './sourceEvaluation';
import { assertCurationBatch } from './sourceCurationPipeline';
import { institutionalWaWireTasking } from './multisourceLegacyCompatibility';
import { sanitizeInstitutionalWaText } from './multisourceAnalyticalSafety';

export function assertWaLocalDecision(v: WaLocalDecision, r: WaOriginRecord, t: IntelligenceTasking, now = new Date()) {
  exact(v,['binding','original_sha256','evaluation','spatial','thematic','rationale','review_ref','reviewed_by','reviewed_at']); assertBinding(v.binding);
  if (waInstitutionalDigest(v.binding) !== waInstitutionalDigest(waInstitutionalBinding(t)) || v.original_sha256 !== waOriginalDigest(r)) contractError();
  for (const k of ['spatial','thematic'] as const) if (!['IN_SCOPE','OUT_OF_SCOPE','UNKNOWN'].includes(v[k])) contractError(); text(v.rationale);
  if (v.review_ref === null || v.reviewed_by === null || v.reviewed_at === null) { if ([v.review_ref,v.reviewed_by,v.reviewed_at].some(x => x !== null) || v.spatial !== 'UNKNOWN' || v.thematic !== 'UNKNOWN') contractError(); }
  else { reference(v.review_ref); timestamp(v.reviewed_at); if (!/^user:[A-Za-z0-9:._-]+$/.test(v.reviewed_by) || Date.parse(v.reviewed_at) > +now) contractError(); }
  if (v.evaluation !== null) {
    const e = v.evaluation; assertSourceEvaluation(e,now);
    if (e.project_id !== t.project_id || e.source_record_ref !== waOriginalRef(r.report_id) || e.original_sha256 !== v.original_sha256 || e.source_reliability !== r.source_reliability || e.handling_code < r.effective_handling_code || e.origin_review_state !== r.review_state) contractError();
  }
}
export function prepareWaInstitutionalCuration(receipt: WaRemoteReceipt, t: IntelligenceTasking, decisions: {report_id: string; decision: WaLocalDecision | null}[], now = new Date()): WaInstitutionalPrepared {
  assertWaRemoteReceipt(receipt,now);
  if (receipt.project_id !== t.project_id || waInstitutionalDigest(receipt.binding) !== waInstitutionalDigest(waInstitutionalBinding(t)) || waInstitutionalDigest(receipt.tasking) !== waInstitutionalDigest(institutionalWaWireTasking(t))) throw Error('WA5_TASKING_CHANGED');
  const originals = receipt.doc_b.included_records as unknown as WaOriginRecord[];
  if (decisions.length !== originals.length || new Set(decisions.map(d => d.report_id)).size !== originals.length || decisions.some(d => !originals.some(r => r.report_id === d.report_id))) contractError();
  decisions.forEach(d => { exact(d,['report_id','decision']); if (d.decision) assertWaLocalDecision(d.decision,originals.find(r => r.report_id === d.report_id)!,t,now); });
  const records: CurationRecord[] = receipt.doc_a.curated_evidence.map(a => {
    const r = originals.find(r => r.report_id === a.evidence_ref)!, d = decisions.find(d => d.report_id === r.report_id)!.decision, e = d?.evaluation ?? null;
    const handling = Math.max(r.effective_handling_code,e?.handling_code ?? 1);
    return {id:r.report_id,source_class:'REPORTE_OPERATIVO_WA_NO_VALIDADO',source_record_ref:waOriginalRef(r.report_id),original_ref:waOriginalRef(r.report_id),original_sha256:waOriginalDigest(r),
      observation:{summary:sanitizeInstitutionalWaText(String(a.summary),handling),category:sanitizeInstitutionalWaText(typeof a.tipo_evento === 'string' && a.tipo_evento.trim() ? a.tipo_evento : 'Reporte operativo',handling),place_label:typeof a.colonia === 'string' && a.colonia.trim() ? sanitizeInstitutionalWaText(a.colonia,handling) : null,occurred_on:String(a.fecha_hecho)},evaluation:e,
      eligibility:{temporal:String(a.fecha_hecho) >= t.payload.observation_period.date_from && String(a.fecha_hecho) <= t.payload.observation_period.date_to ? 'IN_SCOPE' : 'OUT_OF_SCOPE',spatial:d?.spatial ?? 'UNKNOWN',thematic:d?.thematic ?? 'UNKNOWN',requires_coordinates:false,coordinates_verified:false},
      relevance:{level:d ? 'MEDIA' : 'BAJA',rationale:d?.rationale ?? 'Evaluación local y pertinencia pendientes',relevant:d?.thematic === 'IN_SCOPE'},family:null};
  });
  const unknown = {state:'UNKNOWN' as const,value:null,timezone:null}, hash = waInstitutionalDigest(receipt);
  const batch: CurationBatch = {capture:{schema:'COLLECTION_CAPTURE_CONTRACT_V1',capture_id:'wa5-capture:'+receipt.doc_b.export_id,project_id:t.project_id,binding:waInstitutionalBinding(t),source_kind:'WA5',custodial_project_id:receipt.custodian,provider:'Reportes operativos WA revisados en origen',dataset:'Entrega WA5 normalizada',revision:'export:'+receipt.doc_b.export_id,source_record_ref:'wa5-export:'+receipt.doc_b.export_id,original_ref:'wa5-export:'+receipt.doc_b.export_id,original_sha256:hash,
    times:{occurred_at:unknown,published_at:unknown,captured_at:unknown,acquired_at:{state:'VERIFIED',value:receipt.acquired_at,timezone:'America/Mexico_City'},reference_period:{state:'UNKNOWN',from:null,to:null}},
    coverage:{requested_filters:['Tasking confirmado y filtros WA compatibles'],applied_filters:['Filtro textual WA; selección local independiente'],requested_window:{state:'DECLARED',from:receipt.tasking.date_from,to:receipt.tasking.date_to},effective_window:{state:'UNKNOWN',from:null,to:null},spatial_scope:'CONTEXTUAL',completeness:'PARTIAL',limitations:['Filtros textuales no acreditan inclusión dentro del radio o polígono.','Revisión de origen acreditada en la captura; vigencia remota posterior requiere comprobación.']},acquisition:{state:'SUCCESS',reason:'WA5_VERIFIED_DUAL_RECEIPT'},evaluation_ref:null,origin_review_state:'REMOTE_REVIEWED_SNAPSHOT'},records,
    date_policy:{basis:'OCCURRED_ON',required:true,minimum:'2015-01-01',cutoff:t.payload.cutoff_date,rationale:'Corte operativo WA; publicación/adquisición no sustituyen fecha del hecho.'}};
  assertCurationBatch(batch,now); return {receipt:structuredClone(receipt),tasking:structuredClone(t),decisions:structuredClone(decisions),batch};
}
