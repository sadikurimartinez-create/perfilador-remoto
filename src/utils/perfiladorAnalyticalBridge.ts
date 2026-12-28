import { createHash, randomUUID } from 'node:crypto';
import type { IntelligenceTasking } from '@/types/intelligenceTasking';
import type { OrderedInput } from './perfiladorOrderedInputs';
import type { CurationBatch, CurationSource, SourceEvaluation } from '@/types/sourceCuration';
import { BRIDGE_SCHEMA, type AnalyticalBridge, type EvidenceCard, type EvaluationRecord } from '@/types/perfiladorIntelligenceCycle';
import { curateSourceBatch, curationGap } from './sourceCurationPipeline';
import { analyticalSiftingGate } from './analyticalSiftingGate';
import { buildCleanAnalyticalBundle, assertAnalyticalSafe } from './cleanAnalyticalBundle';
import { taskingCanonical } from './intelligenceTasking';
export const cycleHash = (v: unknown) => createHash('sha256').update(taskingCanonical(v)).digest('hex');
const mapping: Record<string, CurationSource> = { scince: 'SCINCE', denue: 'DENUE', incidence: 'C5I', gangs: 'PANDILLAS', cifa: 'OSINT', album: 'FIELD', capture: 'FIELD', geography: 'FIELD' };
const privateKey = /id$|ref$|fingerprint|hash|sha256|token|secret|url|path|lineage|provenance|review|validat|contextualized|metadata|schema|status|state|geometry|coordinates|createdAt|generatedAt|updatedAt/i;
/** Literal scalar views, never inferred facts. Originals and non-selected references remain under custody. */
function inheritedCodes(raw: string): number[] { let value: any; try {
    value = JSON.parse(raw);
}
catch {
    return [4];
} const codes: number[] = []; const walk = (v: any) => { if (Array.isArray(v))
    v.forEach(walk);
else if (v && typeof v === 'object')
    for (const [k, x] of Object.entries(v)) {
        if (/^(handlingCode|handling_code|h_code|codigoManejo)$/.test(k) && Number.isInteger(x) && Number(x) >= 1 && Number(x) <= 5)
            codes.push(Number(x));
        else if (x && typeof x === 'object')
            walk(x);
    } }; walk(value); return codes.length ? [...new Set(codes)] : [4]; }
function literalText(raw: string): string {
    let value: unknown;
    try {
        value = JSON.parse(raw);
    }
    catch {
        value = raw;
    }
    const lines: string[] = [];
    const visit = (v: unknown, label = '') => {
        if (v == null)
            return;
        if (Array.isArray(v)) {
            v.forEach(x => visit(x, label));
            return;
        }
        if (typeof v === 'object') {
            for (const [k, x] of Object.entries(v))
                if (!privateKey.test(k))
                    visit(x, k.replace(/_/g, ' '));
            return;
        }
        const text = String(v).replace(/https?:\/\/\S+/g, '').trim();
        if (!text || /[a-f0-9]{64}|\bBearer\b|(?:src|scripts|projects)\//i.test(text))
            return;
        lines.push((label ? label + ': ' : '') + text);
    };
    visit(value);
    return lines.join('; ');
}
export function documentaryEvidenceCards(records: OrderedInput[], place: string | null): EvidenceCard[] {
    const cards: EvidenceCard[] = [];
    const imageDocuments=new Set<string>();
    for(const r of records){const m=/^(documents|intelligence_cycle_evidence)\/([^/]+)/.exec(r.path);if(!m||r.kind!=='PERSISTED_SOURCE')continue;
      try{const value=JSON.parse(r.content);if(/^image\//.test(value.mimeType??value.type??value.multimodalEvidence?.mimeType??''))imageDocuments.add(m[1]+'/'+m[2]);}catch{if(/\/(?:mimeType|type)$/.test(r.path)&&/^image\//.test(r.content))imageDocuments.add(m[1]+'/'+m[2]);}}
    for (const r of records) {
        const source = mapping[r.step];
        if (!source || r.kind !== 'PERSISTED_SOURCE' || /scinceIncorporation|incorporationMetadata|(?:^|\/)(?:lineage|provenance|metadata|sourceReview|sourceIdentity|inputFingerprint|generatedAt|createdAt|updatedAt|validatedAt|validatedBy|evidenceReview|humanValidationStatus|validationStatus|captureDate|capturedAt|timestamp)(?:\/|$)/i.test(r.path))
            continue;
        if (r.step === 'geography' && !r.path.startsWith('photos/'))
            continue;
        if (/excludedFromAnalyticalUse["\s:]+true|REJECTED|RETURNED_FOR_REANALYSIS/.test(r.content))
            continue;
        let rss:any=null;try{const value=JSON.parse(r.content);if(value.schema==='PERFILADOR_RSS_DOCUMENTARY_REFERENCE_V1')rss=value;}catch{}
        const summary = rss?[rss.sourceType==='RSS_FORUM_UNVERIFIED_CONTEXT'?'Publicación de foro pendiente de corroboración.':'Reporte periodístico pendiente de corroboración.',rss.title,rss.description,'Medio: '+rss.source,'Publicación informada por la fuente: '+(rss.publishedAt??'no consignada')].filter(Boolean).join('\n'):literalText(r.content);
        if (summary.length < 20)
            continue;
        try {
            assertAnalyticalSafe(summary);
        }
        catch {
            continue;
        }
        const match = /^(photos|documents|intelligence_cycle_evidence)\/([^/]+)/.exec(r.path);
        let visualId = match?.[2];
        if(match&&match[1]!=='photos'&&!imageDocuments.has(match[1]+'/'+match[2]))visualId=undefined;
        const parts: string[] = [];
        let remaining = summary;
        while (remaining.length) {
            let end = Math.min(3300, remaining.length);
            if (end < remaining.length) {
                const space = remaining.lastIndexOf(' ', end);
                if (space > 2200)
                    end = space;
                const last = remaining.charCodeAt(end - 1);
                if (last >= 0xd800 && last <= 0xdbff)
                    end--;
            }
            parts.push(remaining.slice(0, end));
            remaining = remaining.slice(end);
        }
        for (const [part, text] of parts.entries())
            cards.push({ id: 'ref-' + cycleHash(r.id + ':' + part).slice(0, 20), source, nativeRef: r.id, originalSha256: cycleHash(r), inheritedHandling: inheritedCodes(r.content), summary: (parts.length > 1 ? 'Parte ' + (part + 1) + '/' + parts.length + ': ' : '') + text, place, ...(rss?{sourceReference:rss.sourceReference,publishedAt:rss.publishedAt,acquiredAt:rss.acquiredAt,nativeCaptureRefs:rss.nativeCaptureRefs}:{}), ...(visualId ? { visualId, visualCollection: match![1] as 'photos' | 'documents' | 'intelligence_cycle_evidence' } : {}), limitation: rss?(rss.sourceType==='RSS_FORUM_UNVERIFIED_CONTEXT'?'Publicación de foro no verificada.':'Reporte periodístico pendiente de corroboración.')+' Publicación no acredita fecha del hecho; coincidencia textual no ubica el evento dentro del área. Las republicaciones no acreditan independencia.'+(rss.excerptTruncated?' La vista de texto es parcial; consulta el original bajo custodia.':''):source === 'C5I' ? 'Referencia agregada: conserva periodo y cobertura; no localiza hechos ni acredita hora individual.' : source === 'SCINCE' ? 'Referencia censal de su año y unidades; no acredita condiciones actuales de una calle.' : source === 'DENUE' ? 'Directorio de establecimientos; no acredita aforo, horarios, licencias ni vigilancia.' : source === 'FIELD' ? 'Contextualización declarada por el analista; la toma no prueba persistencia ni causalidad.' : 'Referencia documental bajo su clase de fuente; no equivale a un hecho judicialmente probado.' });
    }
    return cards;
}
export function buildAnalyticalBridge(projectId: string, tasking: IntelligenceTasking, cards: EvidenceCard[], evaluations: EvaluationRecord[], fingerprint: string, at: string, annexId = randomUUID()): AnalyticalBridge {
    const requested = new Set(tasking.payload.collection_plan.map(p => p.source)), chosen = new Map<string, EvaluationRecord>();
    for (const e of evaluations)
        if (e.inputFingerprint === fingerprint)
            for (const id of e.choices.cardIds)
                chosen.set(id, e);
    const selected = cards.filter(c => chosen.has(c.id) && requested.has(c.source));
    const binding = { tasking_id: tasking.tasking_id, tasking_version: tasking.version, tasking_sha256: tasking.content_sha256, geography_ref: tasking.bindings.geography_id, geography_revision: tasking.bindings.geography_revision, contextual_area_ref: tasking.bindings.contextual_area_ref };
    const unknown = { state: 'UNKNOWN' as const, value: null, timezone: null }, unknownWindow = { state: 'UNKNOWN' as const, from: null, to: null };
    const sourceEvaluations: SourceEvaluation[] = [];
    const pipelines = [...requested].map(source => {
        const rows = selected.filter(c => c.source === source), records = rows.map(c => {
            const saved = chosen.get(c.id)!, v = saved.choices;
            const evaluation: SourceEvaluation = { schema: 'SOURCE_EVALUATION_V1', evaluation_id: saved.id + '-' + c.id, project_id: projectId, source_record_ref: c.id, original_sha256: c.originalSha256, source_reliability: v.sourceReliability, information_validity: v.informationValidity, eval_code_4x4: v.sourceReliability + v.informationValidity, evaluation_state: 'HUMAN_CONFIRMED', evaluated_by: saved.actor, evaluated_at: saved.at, rationale: v.rationale, claim_scope: v.claimScope, rule_ref: 'DOCUMENTARY_REFERENCE_BRIDGE_V1', corroboration_refs: [], independence: 'UNKNOWN', independence_reason: 'No se ha acreditado independencia entre orígenes.', handling_code: v.handlingCode, audience_constraints: ['Sujeto a audiencia y autorización de difusión.'], conditions: [], authority_ref: null, origin_review_state: 'DOCUMENTARY_REFERENCE', local_review_state: 'REVIEWED', reviewed_by: saved.actor, reviewed_at: saved.at };
            sourceEvaluations.push(evaluation);
            return { id: c.id, source_class: 'EVALUATED_DOCUMENTARY_REFERENCE', source_record_ref: c.id, original_ref: c.id, original_sha256: c.originalSha256, observation: { summary: c.summary + ' Límite: ' + c.limitation, category: 'DOCUMENTARY_REFERENCE', place_label: c.place, occurred_on: null }, evaluation, eligibility: { temporal: v.temporal, spatial: v.spatial, thematic: v.thematic, requires_coordinates: false, coordinates_verified: false }, relevance: { level: 'ALTA' as const, rationale: v.claimScope, relevant: true }, family: null };
        });
        const batch: CurationBatch = { capture: { schema: 'COLLECTION_CAPTURE_CONTRACT_V1', capture_id: annexId + '-' + source, project_id: projectId, binding, source_kind: source, custodial_project_id: projectId, provider: source, dataset: 'Referencias documentales seleccionadas del expediente', revision: fingerprint, source_record_ref: 'inventory-' + source, original_ref: 'inventory-' + source, original_sha256: cycleHash(rows), times: { occurred_at: unknown, published_at: unknown, captured_at: unknown, acquired_at: { state: 'VERIFIED', value: at, timezone: 'America/Mexico_City' }, reference_period: unknownWindow }, coverage: { requested_filters: tasking.payload.scope_tags, applied_filters: ['Selección humana de referencias; no conteo de eventos o establecimientos.'], requested_window: { state: 'DECLARED', from: tasking.payload.observation_period.date_from, to: tasking.payload.observation_period.date_to }, effective_window: unknownWindow, spatial_scope: 'CONTEXTUAL', completeness: 'PARTIAL', limitations: ['Las cifras nativas se conservan por separado; los conteos de este adaptador son referencias documentales.'] }, acquisition: { state: rows.length ? 'SUCCESS' : 'NO_DATA', reason: rows.length ? 'PERSISTED_REFERENCE_SELECTION' : 'NO_EVALUATED_REFERENCE' }, evaluation_ref: null, origin_review_state: 'LOCAL_HUMAN_EVALUATION' }, records, date_policy: { basis: 'NOT_APPLICABLE', required: false, minimum: null, cutoff: null, rationale: 'Se evalúan referencias documentales y agregadas; no se admiten aquí eventos individuales ni inferencias de horario.' } };
        return curateSourceBatch(batch, new Date(at));
    });
    const gaps = pipelines.filter(p => !p.admitted.length).map(p => curationGap(p.capture.source_kind, 'NO_EVALUATED_REFERENCE'));
    const gate = analyticalSiftingGate(pipelines, gaps), bundle = buildCleanAnalyticalBundle(tasking, gate, 'analytical-annex:' + annexId);
    return { schema: BRIDGE_SCHEMA, countingUnit: 'DOCUMENTARY_REFERENCES', inventoryCount: cards.length, selectedCount: selected.length, notSelectedCount: cards.length - selected.length, gate, bundle, sourceEvaluations };
}
