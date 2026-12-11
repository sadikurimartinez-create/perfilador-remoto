import 'server-only';
import { randomUUID } from 'node:crypto';
import { getInstitutionalAdminDb } from '@/lib/firebaseAdmin';
import { authorizeInstitutionalProjectAccess } from './institutionalProjectAccessService';
import { requireConfirmedIntelligenceTasking } from './institutionalIntelligenceTasking';
import { wa5Client, type Wa5Evidence } from './wa5Client';
import { institutionalWaWireTasking, validatedWaDual } from '@/utils/multisourceLegacyCompatibility';
import { sanitizeInstitutionalWaText } from '@/utils/multisourceAnalyticalSafety';
import { assertWaLocalDecision } from '@/utils/wa5InstitutionalCuration';
import { waInstitutionalBinding, waOriginalDigest, waOriginalRef, type WaLocalDecision, type WaOriginRecord } from '@/types/wa5InstitutionalCuration';
import { EVALUATION_SCHEMA, type SourceEvaluation } from '@/types/sourceCuration';

type ReviewChoice = { reportId: string; informationValidity: 2 | 4; spatial: 'IN_SCOPE' | 'OUT_OF_SCOPE' | 'UNKNOWN'; thematic: 'IN_SCOPE' | 'OUT_OF_SCOPE' | 'UNKNOWN'; rationale: string };
const idPattern = /^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;

export function buildWaLocalHumanDecision(record: WaOriginRecord, choice: ReviewChoice, tasking: Awaited<ReturnType<typeof requireConfirmedIntelligenceTasking>>, actorId: string, now = new Date()): WaLocalDecision {
  if (!idPattern.test(choice.reportId) || choice.reportId !== record.report_id || record.review_state !== 'REVIEWED' || !record.eligible_for_exploitation ||
      ![2, 4].includes(choice.informationValidity) || !['IN_SCOPE', 'OUT_OF_SCOPE', 'UNKNOWN'].includes(choice.spatial) ||
      !['IN_SCOPE', 'OUT_OF_SCOPE', 'UNKNOWN'].includes(choice.thematic) || typeof choice.rationale !== 'string' ||
      choice.rationale.trim().length < 12 || choice.rationale.length > 1500 || /[\x00-\x1f\x7f]/.test(choice.rationale) ||
      !/^user:[A-Za-z0-9:._-]+$/.test(actorId)) throw Error('WA5_REVIEW_INVALID');
  const original_sha256 = waOriginalDigest(record), evaluated_at = now.toISOString();
  const evaluation_id = 'wa5-evaluation:' + randomUUID();
  const evaluation: SourceEvaluation = {
    schema: EVALUATION_SCHEMA, evaluation_id, project_id: tasking.project_id, source_record_ref: waOriginalRef(record.report_id), original_sha256,
    source_reliability: record.source_reliability, information_validity: choice.informationValidity,
    eval_code_4x4: record.source_reliability + choice.informationValidity, evaluation_state: 'HUMAN_CONFIRMED',
    evaluated_by: actorId, evaluated_at, rationale: choice.rationale.trim(), claim_scope: 'Reporte operativo WA sujeto a contraste independiente; no constituye hecho probado.',
    rule_ref: null, corroboration_refs: [], independence: 'UNKNOWN', independence_reason: 'La revisión local no acredita independencia de fuentes ni descarta reenvíos.',
    handling_code: Math.max(4, record.effective_handling_code) as 4 | 5,
    audience_constraints: [tasking.payload.audience_destination.unit], conditions: ['Uso exclusivo en el tasking confirmado y bajo custodia institucional.'], authority_ref: null,
    origin_review_state: record.review_state, local_review_state: 'REVIEWED', reviewed_by: actorId, reviewed_at: evaluated_at,
  };
  const decision: WaLocalDecision = { binding: waInstitutionalBinding(tasking), original_sha256, evaluation,
    spatial: choice.spatial, thematic: choice.thematic, rationale: choice.rationale.trim(), review_ref: evaluation_id,
    reviewed_by: actorId, reviewed_at: evaluated_at };
  assertWaLocalDecision(decision, record, tasking, now);
  return decision;
}

async function readCurrentWa(projectId: string, session: string, action: 'READ' | 'WRITE') {
  const grant = await authorizeInstitutionalProjectAccess({ projectId, sessionToken: session, action });
  if (!grant.allowed) throw Error('WA5_REVIEW_DENIED');
  const tasking = await requireConfirmedIntelligenceTasking(projectId, session);
  const result = await wa5Client(institutionalWaWireTasking(tasking));
  if (result.status !== 'AVAILABLE') return { grant, tasking, gap: result.status, rows: [] as WaOriginRecord[], excluded: [] as (WaOriginRecord & {exclusion_codes?:string[]})[], evidence: [] as Wa5Evidence[] };
  const dual = validatedWaDual(result, tasking);
  if (!Array.isArray(dual.technicalAnnex.included_records) || !Array.isArray(dual.technicalAnnex.excluded_records)) throw Error('WA5_REVIEW_RESPONSE_INVALID');
  const rows = dual.technicalAnnex.included_records as unknown as WaOriginRecord[];
  return { grant, tasking, gap: null, rows,
    excluded: dual.technicalAnnex.excluded_records as unknown as (WaOriginRecord & {exclusion_codes?:string[]})[],
    evidence: dual.docA.curated_evidence };
}

/** Only a sanitized, minimal view crosses the browser boundary; doc_b stays on the server. */
export async function listPerfiladorWa5LocalReviews(projectId: string, session: string | undefined) {
  if (!session) throw Error('WA5_REVIEW_DENIED');
  const source = await readCurrentWa(projectId, session, 'READ');
  if (source.gap) return { status: source.gap, sourceClass: 'REPORTE_OPERATIVO_WA_NO_VALIDADO', rows: [] };
  const db = getInstitutionalAdminDb();
  const rows = await Promise.all(source.rows.map(async record => {
    const evidence = source.evidence.find(item => item.evidence_ref === record.report_id);
    const saved = (await db.doc(`projects/${projectId}/wa5_local_evaluations/${record.report_id}__${source.tasking.version}`).get()).data() ??
      (await db.doc(`projects/${projectId}/wa5_local_evaluations/${record.report_id}`).get()).data();
    const reviewed = Boolean(saved && saved.original_sha256 === waOriginalDigest(record) && saved.binding?.tasking_sha256 === source.tasking.content_sha256);
    return { reportId: record.report_id, canonicalReportId: record.canonical_report_id,
      groupId: record.group_id, sourceClass: 'REPORTE_OPERATIVO_WA_NO_VALIDADO',
      evaluationState: reviewed ? 'REVIEWED' : 'EVALUATION_PENDING',
      sourceReliability: record.source_reliability, handlingCode: record.effective_handling_code,
      summary: sanitizeInstitutionalWaText(String(evidence?.summary ?? ''), Math.max(4,record.effective_handling_code)),
      eventDate: String(evidence?.fecha_hecho ?? ''),
      sharedChain: record.canonical_report_id !== record.report_id };
  }));
  return { status: 'AVAILABLE', sourceClass: 'REPORTE_OPERATIVO_WA_NO_VALIDADO',
    audience: source.tasking.payload.audience_destination.unit,
    classification: (source.grant.project as Record<string, any>).documentGovernance?.classification ?? null,
    documentRequestId: (source.grant.project as Record<string, any>).documentGovernance?.requestId ?? null,
    distinctCanonicalReports: new Set(rows.map(row => row.canonicalReportId)).size,
    forwardedOrDuplicateCount: source.excluded.filter(row => row.canonical_report_id !== row.report_id || row.exclusion_codes?.includes('DUPLICATE')).length,
    sourceGroups: [...new Set([...source.rows,...source.excluded].map(row => row.group_id))].length,
    independentCorroborations: 0, confidenceHighPermitted: false, rows };
}

export async function reviewPerfiladorWa5Local(projectId: string, session: string | undefined, choice: ReviewChoice) {
  if (!session) throw Error('WA5_REVIEW_DENIED');
  const source = await readCurrentWa(projectId, session, 'WRITE');
  if (source.gap) throw Error('WA5_REVIEW_SOURCE_UNAVAILABLE');
  const record = source.rows.find(row => row.report_id === choice?.reportId);
  if (!record) throw Error('WA5_REVIEW_RECORD_NOT_FOUND');
  const actorId = `user:${source.grant.actor.institutionalUserId}`;
  const decision = buildWaLocalHumanDecision(record, choice, source.tasking, actorId);
  const fresh = await requireConfirmedIntelligenceTasking(projectId, session);
  const grant = await authorizeInstitutionalProjectAccess({ projectId, sessionToken: session, action: 'WRITE' });
  if (!grant.allowed || grant.actor.institutionalUserId !== source.grant.actor.institutionalUserId ||
      fresh.content_sha256 !== source.tasking.content_sha256 || fresh.bindings.geography_revision !== source.tasking.bindings.geography_revision)
    throw Error('WA5_REVIEW_STALE');
  const ref = getInstitutionalAdminDb().doc(`projects/${projectId}/wa5_local_evaluations/${record.report_id}__${source.tasking.version}`);
  const legacy = (await getInstitutionalAdminDb().doc(`projects/${projectId}/wa5_local_evaluations/${record.report_id}`).get()).data() as WaLocalDecision | undefined;
  if (legacy?.binding?.tasking_sha256 === decision.binding.tasking_sha256 && legacy.original_sha256 === decision.original_sha256) {
    if (legacy.reviewed_by !== actorId || legacy.rationale !== decision.rationale || legacy.spatial !== decision.spatial ||
        legacy.thematic !== decision.thematic || legacy.evaluation?.information_validity !== decision.evaluation?.information_validity)
      throw Error('WA5_REVIEW_ALREADY_DECIDED');
    return { reportId: record.report_id, evaluationState: 'REVIEWED' as const, sourceClass: 'REPORTE_OPERATIVO_WA_NO_VALIDADO' as const };
  }
  try { await ref.create(decision); }
  catch (error) {
    const old = (await ref.get()).data() as WaLocalDecision | undefined;
    if (!old || old.original_sha256 !== decision.original_sha256 || old.reviewed_by !== actorId ||
        old.binding?.tasking_sha256 !== decision.binding.tasking_sha256 || old.rationale !== decision.rationale ||
        old.spatial !== decision.spatial || old.thematic !== decision.thematic ||
        old.evaluation?.information_validity !== decision.evaluation?.information_validity) throw error;
  }
  return { reportId: record.report_id, evaluationState: 'REVIEWED' as const, sourceClass: 'REPORTE_OPERATIVO_WA_NO_VALIDADO' as const };
}
