"use client";
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { IntelligenceJudgmentReview } from './IntelligenceJudgmentReview';
import Image from 'next/image';
import { useAuth } from '@/context/AuthContext';
import type { IntelligenceCycle, DeliveryControl, FeedbackEvaluation, EvaluationChoice } from '@/types/perfiladorIntelligenceCycle';
import { cycleRecommendations, cycleGaps } from '@/utils/perfiladorCycleControls';
type Card = {
    id: string;
    source: string;
    summary: string;
    limitation: string;
    nativeRef: string;
};
type View = {
    cycle: IntelligenceCycle | null;
    analysisEvidence: import('@/types/sourceCuration').CleanEvidence[];
    cards: Card[];
    total: number;
    inventoryCount: number;
    inputFingerprint: string;
    tasking: string;
    requestedSources: string[];
    taskingHash: string;
    sourcePlan: any[];
    availableSources: string[];
    deliveries: DeliveryControl[];
    feedback: FeedbackEvaluation[];
    decisions: {
        certifications: {
            status: string;
            artifactHash: string;
            revoked: boolean;
            superseded: boolean;
        }[];
        publications: {
            status: string;
            artifactHash: string;
            revoked: boolean;
            superseded: boolean;
        }[];
    };
    versions: {
        id: string;
        version: number;
        state: string;
        createdAt: string;
        priorJudgment: string | null;
    }[];
    packages: {
        id: string;
        version: number;
        snapshotHash: string;
        handlingCode: number;
        technicalHandlingCode: number;
        classification: string;
    }[];
    evidenceIds: string[];
    indicators: {
        evaluatedCycles: number;
        averageClarity: number | null;
        gapClosure: number | null;
        actionability: number | null;
        comparableImpactCuts: number;
    };
};
const cls = 'block w-full rounded border border-slate-500 bg-slate-950 p-2 text-slate-100';
const scopeOptions = [['', 'Sin confirmar'], ['IN_SCOPE', 'Pertinente en este alcance'], ['OUT_OF_SCOPE', 'Fuera del alcance']];
const labels: Record<string, string> = { SCINCE: 'Censo y entorno', DENUE: 'Establecimientos', C5I: 'Incidencia', FIELD: 'Evidencia de campo', STREET_VIEW: 'Street View', OSINT: 'Fuentes abiertas', PANDILLAS: 'Pandillas', WA5: 'WhatsApp' };
/** All edits stay in this mounted panel. Reading, previewing or changing tabs never saves an analyst decision. */
export function PerfiladorIntelligenceCyclePanel({ projectId, readOnly = false, onBusyChange, planningPending = false }: {
    projectId: string;
    readOnly?: boolean;
    onBusyChange?: (busy: boolean) => void;
    planningPending?: boolean;
}) {
    const { user } = useAuth();
    const supervisor = ['ADMIN', 'SUPER_ADMIN'].includes(String(user?.role));
    const [view, setView] = useState<View | null>(null), [tab, setTab] = useState('sources'), [busy, setBusy] = useState(false), [message, setMessage] = useState(''), [errors, setErrors] = useState<Record<string, string>>({});
    const [query, setQuery] = useState(''), [source, setSource] = useState(''), [offset, setOffset] = useState(0), [selected, setSelected] = useState<string[]>([]);
    const [sourcePlanDraft, setSourcePlanDraft] = useState<any[]>([]), [sourcePlanExpected, setSourcePlanExpected] = useState('');
    const sourcePlanDirty = useRef(false);
    const [evaluation, setEvaluation] = useState<any>({ sourceReliability: '', informationValidity: '', handlingCode: '', rationale: '', claimScope: '', spatial: '', thematic: '', temporal: '' });
    const [reviewReason, setReviewReason] = useState(''), [newReason, setNewReason] = useState('');
    const [delivery, setDelivery] = useState<any>({ packageId: '', mode: 'EXECUTIVE', handlingCode: '', recipient: { unit: '', position: '', purpose: '' }, conditions: '', custodyReason: '', sanitizationConfirmed: false });
    const [evidenceFile, setEvidenceFile] = useState<File | null>(null), [evidenceDescription, setEvidenceDescription] = useState('');
    const [summaryFrom, setSummaryFrom] = useState(''), [summaryTo, setSummaryTo] = useState(''), [summary, setSummary] = useState<any>(null);
    const [decisionConfirmed, setDecisionConfirmed] = useState(false);
    const [preview, setPreview] = useState<any>(null), [feedback, setFeedback] = useState<any>(null), [impactEnabled, setImpactEnabled] = useState(false);
    const projectScope = useRef(projectId), feedbackCycle = useRef(''), op = useRef<AbortController | null>(null);
    projectScope.current = projectId;
    useEffect(() => () => { op.current?.abort(); }, []);
    async function post(operation: string, input: unknown) {
        const response = await fetch('/api/expedientes/' + encodeURIComponent(projectId) + '/intelligence-cycle', { method: 'POST', credentials: 'same-origin', cache: 'no-store', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ operation, input }), signal: op.current?.signal });
        const body = await response.json();
        if (!response.ok) {
            setErrors(body.fields ?? {});
            const d = body.providerFailure, detail = d ? [d.errorMessage, d.reason, ...(d.details ?? []).map((r: any) => [r.service, r.resource, r.reason].filter(Boolean).join(' · '))].filter(Boolean).join(' · ') : '';
            throw Error((body.message ?? body.error ?? 'La operación no se confirmó.') + (detail ? ' ' + detail : ''));
        }
        return body;
    }
    function initFeedback(v: View) {
        if (!v.cycle?.analysis || feedbackCycle.current === v.cycle.id + ':' + v.cycle.analysis.outputHash)
            return;
        feedbackCycle.current = v.cycle.id + ':' + v.cycle.analysis.outputHash;
        setFeedback({ deliveryId: '', answersObjective: '', timeliness: '', clarity: '', actions: cycleRecommendations(v.cycle).map(a => ({ id: a.id, status: '', reason: '', evidenceRefs: [] })), gaps: cycleGaps(v.cycle).map(g => ({ id: g.id, result: 'OPEN', observation: '', evidenceRefs: [] })), impact: null, continuity: 'FOLLOW_UP', lessons: '' });
    }
    async function load(at = offset) {
        const v = await post('READ', { query, source, offset: at }) as View;
        if (projectScope.current !== projectId)
            return;
        setView(v);
        setOffset(at);
        initFeedback(v);
        if (!sourcePlanDirty.current) {
            setSourcePlanDraft(v.sourcePlan ?? []);
            setSourcePlanExpected(v.taskingHash);
        }
    }
    async function run(fn: () => Promise<void>) {
        if (op.current || readOnly)
            return;
        const controller = new AbortController();
        op.current = controller;
        setBusy(true);
        onBusyChange?.(true);
        setErrors({});
        setMessage('');
        try {
            await fn();
        }
        catch (error) {
            if (!controller.signal.aborted && projectScope.current === projectId)
                setMessage(error instanceof Error ? error.message : 'No se confirmó la operación. Tu captura se conserva.');
        }
        finally {
            if (op.current === controller) {
                op.current = null;
                setBusy(false);
                onBusyChange?.(false);
            }
        }
    }
    function focusError(path: string) { setTab(/^(recipient|packageId|mode|handlingCode|conditions|custodyReason|sanitization|decision)/.test(path) ? 'delivery' : /^(actions|gaps|impact|deliveryId|answersObjective|timeliness|clarity|continuity|lessons)/.test(path) ? 'feedback' : /^(review|analysis|reason|confirm)/.test(path) ? 'analysis' : 'sources'); requestAnimationFrame(() => { const target = document.getElementById('cycle-' + path) ?? document.getElementById(path==='review'?'cycle-analysis':path==='objective'?'report-readiness-hypothesis':'canonical-intelligence-cycle'); target?.scrollIntoView({ block: 'center', behavior: 'smooth' }); target?.querySelector<HTMLElement>('input,select,textarea,button')?.focus(); }); }
    const field = (path: string, label: string, children: ReactNode, hint?: string) => <label id={'cycle-' + path} data-field-path={path} className={'block rounded p-2 ' + (errors[path] ? 'border-2 border-red-500 bg-red-950/40' : '')}><span className="block font-medium">{label}</span>{children}{hint && <small className="block text-slate-300">{hint}</small>}{errors[path] && <span role="alert" className="block text-red-300">{errors[path]}</span>}</label>;
    const input = (path: string, label: string, value: string, change: (v: string) => void, lines = false) => field(path, label, lines ? <textarea className={cls} value={value} onChange={e => change(e.target.value)} rows={3}/> : <input className={cls} value={value} onChange={e => change(e.target.value)}/>);
    const select = (path: string, label: string, value: string, change: (v: string) => void, options: string[][]) => field(path, label, <select className={cls} value={value} onChange={e => change(e.target.value)}>{options.map(([key, text]) => <option key={key} value={key}>{text}</option>)}</select>);
    const btn = (text: string, fn: () => Promise<void>, disabled = false) => <button type="button" className="rounded border border-sky-500 px-3 py-2 disabled:opacity-50" disabled={busy || readOnly || disabled} onClick={() => void run(fn)}>{text}</button>;
    const mutate = async (operation: string, data: unknown) => { await post(operation, data); await load(); setMessage('Operación confirmada. Los datos anteriores permanecen en su historial.'); };
    const cycle = view?.cycle, actions = cycle ? cycleRecommendations(cycle) : [], gaps = cycle ? cycleGaps(cycle) : [];
    const deliveryPatch = (key: string, value: unknown) => { setDelivery((d: any) => ({ ...d, [key]: value, ...(key === 'mode' ? { handlingCode: value === 'SANITIZED' ? 2 : value === 'TECHNICAL' ? view?.packages.find(p => p.id === d.packageId)?.technicalHandlingCode ?? '' : view?.packages.find(p => p.id === d.packageId)?.handlingCode ?? '' } : {}), ...(key === 'packageId' ? { handlingCode: d.mode === 'SANITIZED' ? 2 : d.mode === 'TECHNICAL' ? view?.packages.find(p => p.id === value)?.technicalHandlingCode ?? '' : view?.packages.find(p => p.id === value)?.handlingCode ?? '' } : {}), sanitizationConfirmed: false })); setDecisionConfirmed(false); setPreview(null); };
    async function uploadEvidence() {
        if (!evidenceFile)
            throw Error('Selecciona un archivo de evidencia.');
        const form = new FormData();
        form.set('file', evidenceFile);
        form.set('description', evidenceDescription);
        const response = await fetch('/api/expedientes/' + encodeURIComponent(projectId) + '/intelligence-cycle/evidence', { method: 'POST', credentials: 'same-origin', body: form, signal: op.current?.signal });
        const result = await response.json();
        if (!response.ok)
            throw Error(result.message ?? result.error);
        setEvidenceFile(null);
        setEvidenceDescription('');
        await load();
        setMessage('Evidencia de seguimiento guardada. El documento original permanece intacto. Selecciona el soporte en la acción o brecha que corresponda.');
    }
    async function loadSummary(cursor?: string) {
        const response = await fetch('/api/institutional/intelligence-cycle-summary?' + new URLSearchParams({ from: summaryFrom, to: summaryTo, ...(cursor ? { cursor } : {}) }), { credentials: 'same-origin', cache: 'no-store', signal: op.current?.signal });
        const result = await response.json();
        if (!response.ok)
            throw Error('No se pudo consultar el corte. Revisa fechas y permisos.');
        setSummary((old: any) => ({ ...result, rows: cursor ? [...(old?.rows ?? []), ...result.rows] : result.rows }));
    }
    const evidence = (path: string, values: string[], change: (v: string[]) => void) => field(path, 'Evidencias o documentos guardados', <select multiple className={cls} value={values} onChange={e => change(Array.from(e.target.selectedOptions).map(o => o.value))}>{view?.evidenceIds.map(id => <option key={id} value={id}>{id}</option>)}</select>, 'Selecciona los soportes guardados; no se admiten enlaces externos ni pruebas inventadas.');
    return <section id="canonical-intelligence-cycle" className="scroll-mt-52 space-y-3 rounded-xl border border-sky-600 bg-slate-900 p-4 text-slate-100" aria-label="Ciclo de inteligencia y entrega del informe">
  <h3 className="text-lg font-semibold">Revisión analítica, difusión y seguimiento</h3>
  <p>Un mismo análisis aceptado alimenta el informe y su respaldo. La aceptación, certificación, emisión y entrega son decisiones distintas. La captura sin guardar permanece en esta pantalla.</p>
  <div className="flex flex-wrap gap-2">{btn(view ? 'Actualizar consulta' : 'Consultar ciclo', () => load(0))}{(!cycle || ['CLOSED', 'REOPENED', 'ESCALATED'].includes(cycle.state)) && btn('Iniciar ciclo', () => mutate('START', {}))}{cycle && <span>Ciclo {cycle.version} · {cycle.state}</span>}</div>
  {message && <p role="status" className={'rounded border p-3 ' + (Object.keys(errors).length ? 'border-red-500 text-red-200' : 'border-sky-400')}>{message}</p>}
  {Object.entries(errors).length > 0 && <ul role="alert" className="text-red-300">{Object.entries(errors).map(([path, error]) => <li key={path}><button type="button" className="underline" onClick={() => focusError(path)}>{error}</button></li>)}</ul>}
  {view && <><nav aria-label="Etapas del ciclo" className="flex flex-wrap gap-2">{[['sources', '1. Fuentes'], ['analysis', '2. Análisis'], ['delivery', '3. Difusión'], ['feedback', '4. Retroalimentación e impacto']].map(([id, text]) => <button type="button" key={id} className={'rounded border px-3 py-2 ' + (tab === id ? 'border-sky-400 bg-sky-950' : 'border-slate-500')} onClick={() => setTab(id)}>{text}</button>)}</nav>
  <fieldset disabled={busy || readOnly} className="space-y-3">
  <div hidden={tab !== 'sources'} className="space-y-3"><p><strong>Encargo:</strong> {view.tasking}</p><p>Este adaptador evalúa referencias documentales; sus conteos no son delitos, personas o establecimientos. Las cifras nativas y las referencias no seleccionadas se conservan.</p>
   <details id="cycle-sourcePlan" open={!view.sourcePlan?.length} className={'rounded border p-3 ' + (errors.sourcePlan ? 'border-red-500' : 'border-slate-500')}><summary>Fuentes de este ciclo · revisar y confirmar</summary><p>Conserva la pregunta, la decisión y el encargo original. Esta confirmación guarda un plan propio de la nueva versión analítica; no cambia la captura ni habilita hipótesis obligatorias. Incidencia utiliza su resumen guardado.</p><div className="flex flex-wrap gap-3">{[...new Set([...(view.availableSources ?? []), ...view.requestedSources])].map(code => <label key={code}><input type="checkbox" checked={sourcePlanDraft.some(p => p.source === code)} onChange={e => { sourcePlanDirty.current = true; setSourcePlanDraft(rows => e.target.checked ? [...rows, { source: code, priority: 2, question: '¿Qué referencias de ' + (labels[code] ?? code) + ' aportan al objetivo confirmado?', expected_evidence: 'Referencias documentales guardadas con su ámbito, periodo y limitaciones.', limitations: 'Cobertura parcial del expediente; no demuestra persistencia ni causalidad.', uses_confirmed_tasking_filters: true }] : rows.filter(p => p.source !== code)); }}/> {labels[code] ?? code}</label>)}</div>{sourcePlanDraft.map((row, i) => <div key={row.source} className="rounded border p-2"><strong>{labels[row.source] ?? row.source}</strong>{(['question', 'expected_evidence', 'limitations'] as const).map(k => input('sourcePlan.' + i + '.' + k, { question: 'Pregunta que atiende', expected_evidence: 'Referencia que se utilizará', limitations: 'Límite que debe respetar el análisis' }[k], row[k], v => { sourcePlanDirty.current = true; setSourcePlanDraft(rows => rows.map((r, n) => n === i ? { ...r, [k]: v } : r)); }, true))}</div>)}{planningPending && <p className="text-amber-200">Guarda o resuelve primero la captura pendiente en Objetivo y planeación.</p>}{btn('Confirmar este plan de fuentes para el ciclo', async () => { await post('CONFIRM_SOURCE_PLAN', { plans: sourcePlanDraft, expectedTaskingHash: sourcePlanExpected, confirm: true }); sourcePlanDirty.current = false; await load(); setMessage('Plan del ciclo confirmado. El encargo original permanece intacto; ahora evalúa las referencias pertinentes.'); }, planningPending || !cycle || cycle.state !== 'PLANNING' || !!cycle.analysis || !sourcePlanDraft.length)}</details>
   <div className="grid gap-2 md:grid-cols-2">{input('query', 'Buscar una referencia', query, setQuery)}{select('source', 'Fuente', source, setSource, [['', 'Todas'], ...view.requestedSources.map(s => [s, labels[s] ?? s])])}</div>{btn('Buscar', () => load(0))}
   <div id="cycle-selection" className={'max-h-96 space-y-2 overflow-auto ' + (errors.selection ? 'border-2 border-red-500' : '')}>{view.cards.map(c => <label key={c.id} className="block rounded border border-slate-600 p-3"><input type="checkbox" disabled={!view.requestedSources.includes(c.source)} checked={selected.includes(c.id)} onChange={e => setSelected(s => e.target.checked ? [...s, c.id] : s.filter(id => id !== c.id))}/> <strong>{labels[c.source]}</strong><p className="whitespace-pre-wrap text-sm">{c.summary}</p><p className="text-xs text-amber-200">{c.limitation}</p></label>)}</div>
   <div className="flex gap-2">{btn('Anterior', () => load(Math.max(0, offset - 30)), offset === 0)}<span>{offset + 1}–{Math.min(offset + 30, view.total)} de {view.total}</span>{btn('Siguiente', () => load(offset + 30), offset + 30 >= view.total)}</div><p>{selected.length} referencias seleccionadas. Las partes de un mismo registro se evaluarán juntas.</p>
   <div className="grid gap-2 md:grid-cols-3">{select('evaluation.sourceReliability', 'Confiabilidad de la fuente', evaluation.sourceReliability, v => setEvaluation({ ...evaluation, sourceReliability: v }), [['', 'Selecciona'], ['A', 'A · alta, justificada'], ['B', 'B · generalmente confiable'], ['C', 'C · limitada'], ['X', 'X · no evaluable']])}{select('evaluation.informationValidity', 'Validez del dato', String(evaluation.informationValidity), v => setEvaluation({ ...evaluation, informationValidity: v }), [['', 'Selecciona'], ['1', '1 · exactitud sustentada en el alcance'], ['2', '2 · conocimiento directo de la fuente'], ['4', '4 · no corroborado independientemente']])}{select('evaluation.handlingCode', 'Manejo de las fuentes', String(evaluation.handlingCode), v => setEvaluation({ ...evaluation, handlingCode: v }), [['', 'Selecciona'], ['1', '1 · seguridad pública'], ['2', '2 · dependencias no policiales'], ['3', '3 · convenio interinstitucional'], ['4', '4 · unidad emisora'], ['5', '5 · condicionado']])}</div>
   <div className="grid gap-2 md:grid-cols-3">{(['spatial', 'thematic', 'temporal'] as const).map(k => select('evaluation.'+k, { spatial: 'Ámbito territorial', thematic: 'Pertinencia al objetivo', temporal: 'Vigencia o alcance histórico' }[k], evaluation[k], v => setEvaluation({ ...evaluation, [k]: v }), scopeOptions))}</div>
   {input('evaluation.rationale', 'Fundamento de la evaluación', evaluation.rationale, v => setEvaluation({ ...evaluation, rationale: v }), true)}{input('evaluation.claimScope', 'Qué afirmación permite sostener y con qué límite', evaluation.claimScope, v => setEvaluation({ ...evaluation, claimScope: v }), true)}
   {btn('Confirmar evaluación de las referencias seleccionadas', async () => { await post('EVALUATE', { inputFingerprint: view.inputFingerprint, choice: { ...evaluation, informationValidity: Number(evaluation.informationValidity), handlingCode: Number(evaluation.handlingCode), cardIds: selected, confirm: true } }); setSelected([]); await load(); setMessage('Evaluación guardada con tu identidad y la versión de las fuentes.'); }, !cycle || !selected.length)}
  </div>
  <div id="cycle-analysis" hidden={tab !== 'analysis'} className={'space-y-3 '+(errors.analysis||errors.review?'rounded border-2 border-red-500 p-3':'')}><p>Las propuestas anteriores se conservan. La síntesis final usa el filtro común de fuentes evaluadas y distingue confianza, probabilidad, rivales, supuestos y recomendaciones.</p>{btn('Preparar análisis con las fuentes evaluadas', () => mutate('ANALYZE', {}), !cycle || !['PLANNING', 'PENDING_REVIEW'].includes(cycle.state))}
   {cycle?.analysis && <div className="space-y-3"><IntelligenceJudgmentReview output={cycle.analysis.output} evidence={view.analysisEvidence}/>
   {cycle.state === 'PENDING_REVIEW' && <>{input('review.rationale', 'Resultado de la revisión analítica', reviewReason, setReviewReason, true)}{btn('Aceptar este análisis para preparar el informe', () => mutate('ACCEPT', { expectedOutputHash: cycle.analysis!.outputHash, rationale: reviewReason, confirm: true }), !supervisor || cycle.analysis.output.status !== 'PROPOSED')}</>}
   {cycle.acceptance && <p className="text-emerald-300">Análisis aceptado. Genera PDF y Word al final de este módulo; después completa la certificación y emisión antes de difundir.</p>}</div>}
   {input('reason', 'Motivo de un nuevo ciclo', newReason, setNewReason, true)}{btn('Abrir un nuevo ciclo conservando el anterior', async () => { await mutate('NEW_CYCLE', { reason: newReason, confirm: true }); setSelected([]); }, !cycle || cycle.state === 'PLANNING')}
  </div>
  <div hidden={tab !== 'delivery'} className="space-y-3"><p>La descarga interna para revisión no es difusión oficial. La autorización de entrega exige una edición certificada y emitida. El respaldo no se adjunta por defecto.</p>
   {select('packageId', 'Edición almacenada del análisis aceptado', delivery.packageId, v => deliveryPatch('packageId', v), [['', 'Selecciona una versión'], ...view.packages.map(p => [p.id, 'Versión ' + p.version + ' · ' + p.classification])])}
   {delivery.packageId && <div className="rounded border border-slate-500 p-3"><p>Actos institucionales sobre esta edición: {view.decisions?.certifications.map((c, i) => <span key={'c' + i}>{c.status}{c.revoked ? ' (revocada)' : ''}{c.superseded ? ' (sustituida)' : ''} · </span>)}{view.decisions?.publications.map((c, i) => <span key={'p' + i}>{c.status}{c.revoked ? ' (revocada)' : ''}{c.superseded ? ' (sustituida)' : ''} · </span>)}</p><p>Revisa los cuatro documentos desde el historial antes de decidir. Certificar, emitir y autorizar destinatario son actos separados.</p><label><input type="checkbox" checked={decisionConfirmed} onChange={e => setDecisionConfirmed(e.target.checked)}/> Confirmo que revisé la edición seleccionada para la decisión que voy a ejecutar.</label><div className="flex flex-wrap gap-2">{[['REQUEST_CERTIFICATION', 'Solicitar certificación'], ['CERTIFY', 'Certificar edición revisada'], ['REQUEST_PUBLICATION', 'Solicitar emisión'], ['PUBLISH', 'Emitir versión certificada']].map(([decision, label]) => btn(label, async () => { await mutate('DECIDE_PACKAGE', { packageId: delivery.packageId, decision, expectedSnapshotHash: view.packages.find(p => p.id === delivery.packageId)!.snapshotHash, confirm: true }); setDecisionConfirmed(false); }, !supervisor || !decisionConfirmed))}</div></div>}
   {select('mode', 'Producto para entregar', delivery.mode, v => deliveryPatch('mode', v), [['EXECUTIVE', 'Informe ejecutivo'], ['BRIEFING', 'Briefing · una página'], ['SANITIZED', 'Extracto interinstitucional sanitizado'], ['TECHNICAL', 'Anexo técnico bajo custodia']])}
   {select('handlingCode', 'Código de manejo', String(delivery.handlingCode), v => deliveryPatch('handlingCode', Number(v)), [['', 'Selecciona'], ['1', '1 · Seguridad pública'], ['2', '2 · No policial'], ['3', '3 · Convenio'], ['4', '4 · Unidad emisora'], ['5', '5 · Condicionado']])}
   {(['unit', 'position', 'purpose'] as const).map(k => input('recipient.' + k, { unit: 'Área destinataria', position: 'Cargo o función destinataria', purpose: 'Finalidad de la entrega' }[k], delivery.recipient[k], v => deliveryPatch('recipient', { ...delivery.recipient, [k]: v })))}
   {input('conditions', 'Condiciones o autorización especial', delivery.conditions, v => deliveryPatch('conditions', v), true)}{delivery.mode === 'TECHNICAL' && input('custodyReason', 'Motivo de consulta del respaldo', delivery.custodyReason, v => deliveryPatch('custodyReason', v), true)}
   {btn('Revisar el producto exacto antes de autorizar', async () => setPreview(await post('PREVIEW_DELIVERY', { packageId: delivery.packageId, mode: delivery.mode })), !delivery.packageId)}
   {preview && <div className="rounded border border-sky-500 p-3"><h4>{preview.preview.title}</h4>{preview.preview.lines.map((l: string, i: number) => <p key={i}>{l}</p>)}{preview.preview.map && <Image src={'data:image/png;base64,' + preview.preview.map} alt="Mapa de la entrega propuesta" width={800} height={600} unoptimized/>}<p>{preview.preview.warning}</p>{delivery.mode === 'SANITIZED' && <label id="cycle-sanitization" className={errors.sanitization ? 'border-2 border-red-500' : ''}><input type="checkbox" checked={delivery.sanitizationConfirmed} onChange={e => setDelivery({ ...delivery, sanitizationConfirmed: e.target.checked })}/> Revisé que el extracto y el mapa no expongan datos personales, incidencia sensible, Pandillas o fuentes internas.</label>}{btn('Autorizar esta entrega', async () => { await mutate('AUTHORIZE_DELIVERY', { ...delivery, expectedDigest: preview.digest, confirm: true }); setPreview(null); }, !supervisor)}</div>}
   {view.deliveries.map(d => <div key={d.id} className="rounded border border-slate-600 p-3"><p>{d.mode} · {d.recipient.unit} · Manejo {d.handlingCode} · {d.status}</p>{d.status === 'AUTHORIZED' && <div className="flex flex-wrap gap-3">{(d.mode === 'BRIEFING' || d.mode === 'SANITIZED' ? ['PDF'] : d.mode === 'TECHNICAL' ? ['PDF', 'WORD', 'ZIP'] : ['PDF', 'WORD']).map(f => <a className="underline" key={f} href={'/api/expedientes/' + encodeURIComponent(projectId) + '/intelligence-cycle?' + new URLSearchParams({ deliveryId: d.id, format: f })}>Descargar entrega {f}</a>)}{supervisor && btn('Revocar esta entrega', () => mutate('REVOKE_DELIVERY', { deliveryId: d.id, reason: 'Revocación expresa del supervisor desde el control de difusión.' }))}</div>}</div>)}
  </div>
  <div hidden={tab !== 'feedback'} className="space-y-3"><p>El seguimiento registra lo observado o declarado con sus soportes. Una variación no demuestra causalidad. Los cortes requieren 15, 30 o 60 días reales desde la entrega.</p>
   {feedback && <>{select('deliveryId', 'Entrega evaluada', feedback.deliveryId, v => setFeedback({ ...feedback, deliveryId: v }), [['', 'Selecciona'], ...view.deliveries.filter(d => d.status === 'AUTHORIZED').map(d => [d.id, d.mode + ' · ' + d.recipient.unit])])}<div className="grid gap-2 md:grid-cols-3">{select('answersObjective', '¿Respondió al objetivo?', feedback.answersObjective, v => setFeedback({ ...feedback, answersObjective: v }), [['', 'Selecciona'], ['YES', 'Sí'], ['PARTIAL', 'Parcial'], ['NO', 'No']])}{select('timeliness', '¿Llegó oportunamente?', feedback.timeliness, v => setFeedback({ ...feedback, timeliness: v }), [['', 'Selecciona'], ['ON_TIME', 'Oportuno'], ['LATE', 'Tardío']])}{select('clarity', 'Claridad del producto', String(feedback.clarity), v => setFeedback({ ...feedback, clarity: Number(v) }), [['', 'Selecciona'], ...Array.from({ length: 5 }, (_, i) => [String(i + 1), String(i + 1)])])}</div>
   {actions.map((a, i) => <div key={a.id} className="rounded border border-slate-600 p-3"><p>{a.finalidad}</p>{select('actions.' + a.id, 'Decisión adoptada', feedback.actions[i]?.status ?? '', v => setFeedback({ ...feedback, actions: feedback.actions.map((r: any, n: number) => n === i ? { ...r, status: v } : r) }), [['', 'Selecciona'], ['EXECUTED', 'Aprobada y ejecutada'], ['IN_PROGRESS', 'Aprobada en proceso'], ['MODIFIED', 'Modificada'], ['NOT_ADOPTED', 'No adoptada']])}{input('actions.' + a.id + '.reason', 'Qué se decidió o realizó y por qué', feedback.actions[i]?.reason ?? '', v => setFeedback({ ...feedback, actions: feedback.actions.map((r: any, n: number) => n === i ? { ...r, reason: v } : r) }), true)}{evidence('actions.' + a.id + '.evidenceRefs', feedback.actions[i]?.evidenceRefs ?? [], v => setFeedback({ ...feedback, actions: feedback.actions.map((r: any, n: number) => n === i ? { ...r, evidenceRefs: v } : r) }))}</div>)}
   {gaps.map((g, i) => <div key={g.id} className="rounded border p-3"><p>{g.evidencia_requerida}</p>{select('gaps.' + g.id, 'Resultado de la comprobación', feedback.gaps[i]?.result ?? 'OPEN', v => setFeedback({ ...feedback, gaps: feedback.gaps.map((r: any, n: number) => n === i ? { ...r, result: v } : r) }), [['OPEN', 'Pendiente'], ['CONFIRMED', 'Confirmó el supuesto'], ['REFUTED', 'Refutó o cambió el supuesto']])}{input('gaps.' + g.id + '.observation', 'Observación y fecha de comprobación', feedback.gaps[i]?.observation ?? '', v => setFeedback({ ...feedback, gaps: feedback.gaps.map((r: any, n: number) => n === i ? { ...r, observation: v } : r) }), true)}{evidence('gaps.' + g.id + '.evidenceRefs', feedback.gaps[i]?.evidenceRefs ?? [], v => setFeedback({ ...feedback, gaps: feedback.gaps.map((r: any, n: number) => n === i ? { ...r, evidenceRefs: v } : r) }))}</div>)}
   <label className="block"><input type="checkbox" checked={impactEnabled} onChange={e => {
                    setImpactEnabled(e.target.checked);
                    if (e.target.checked && !feedback.impact)
                        setFeedback({ ...feedback, impact: { days: 15, observedOn: '', unit: '', baseline: { from: '', to: '', value: 0, sourceRef: '' }, followup: { from: '', to: '', value: 0, sourceRef: '' }, sameScope: false, coverageComparable: false, displacement: '', limitations: '' } });
                }}/> Registrar un corte de impacto documentado</label>
   {impactEnabled && feedback.impact && <div className="rounded border border-slate-500 p-3">{select('impact.days', 'Corte', String(feedback.impact.days), v => setFeedback({ ...feedback, impact: { ...feedback.impact, days: Number(v) } }), [['15', '15 días'], ['30', '30 días'], ['60', '60 días']])}{input('impact.observedOn', 'Fecha observada (AAAA-MM-DD)', feedback.impact.observedOn, v => setFeedback({ ...feedback, impact: { ...feedback.impact, observedOn: v } }))}{input('impact.unit', 'Indicador y unidad comparada', feedback.impact.unit, v => setFeedback({ ...feedback, impact: { ...feedback.impact, unit: v } }))}
   {(['baseline', 'followup'] as const).map(k => <fieldset id={'cycle-impact.' + k} key={k} className="rounded border p-2"><legend>{k === 'baseline' ? 'Línea base' : 'Corte posterior'}</legend>{(['from', 'to', 'value', 'sourceRef'] as const).map(f => f === 'sourceRef' ? select('impact.' + k + '.sourceRef', 'Documento de soporte', feedback.impact[k][f], v => setFeedback({ ...feedback, impact: { ...feedback.impact, [k]: { ...feedback.impact[k], [f]: v } } }), [['', 'Selecciona'], ...view.evidenceIds.map(id => [id, id])]) : input('impact.' + k + '.' + f, { from: 'Desde (AAAA-MM-DD)', to: 'Hasta (AAAA-MM-DD)', value: 'Valor declarado' }[f], String(feedback.impact[k][f]), v => setFeedback({ ...feedback, impact: { ...feedback.impact, [k]: { ...feedback.impact[k], [f]: f === 'value' ? Number(v) : v } } })))}</fieldset>)}
   {(['sameScope', 'coverageComparable'] as const).map(k => <label className="block" key={k}><input type="checkbox" checked={feedback.impact[k]} onChange={e => setFeedback({ ...feedback, impact: { ...feedback.impact, [k]: e.target.checked } })}/>{k === 'sameScope' ? 'Mismo territorio, indicador y ventana horaria' : 'Cobertura y métodos comparables'}</label>)}{input('impact.displacement', 'Desplazamiento o efectos secundarios observados', feedback.impact.displacement, v => setFeedback({ ...feedback, impact: { ...feedback.impact, displacement: v } }), true)}{input('impact.limitations', 'Limitaciones de la comparación', feedback.impact.limitations, v => setFeedback({ ...feedback, impact: { ...feedback.impact, limitations: v } }), true)}</div>}
   {select('continuity', 'Continuidad del ciclo', feedback.continuity, v => setFeedback({ ...feedback, continuity: v }), [['FOLLOW_UP', 'Continuar seguimiento'], ['CLOSE', 'Cerrar este ciclo'], ['NEW_CYCLE', 'Abrir nuevo ciclo con historial'], ['ESCALATE', 'Escalar a análisis estratégico']])}{input('lessons', 'Lecciones y cambios que necesita el siguiente análisis', feedback.lessons, v => setFeedback({ ...feedback, lessons: v }), true)}{btn('Guardar evaluación y continuidad', () => mutate('FEEDBACK', { feedback: { ...feedback, impact: impactEnabled ? feedback.impact : null } }), cycle?.state !== 'EN_SEGUIMIENTO')}
   </>}
   <fieldset className="rounded border p-3"><legend>Agregar soporte al seguimiento</legend>{input('evidence.description', 'Descripción, fecha observada y alcance del soporte', evidenceDescription, setEvidenceDescription, true)}<input aria-label="Archivo de evidencia de seguimiento" type="file" accept="image/jpeg,image/png,image/webp,application/pdf" onChange={e => setEvidenceFile(e.target.files?.[0] ?? null)}/><p>Imagen o PDF de hasta 3 MB. Se agrega a la bitácora; no sustituye fotografías ni archivos del expediente emitido.</p>{btn('Guardar evidencia de seguimiento', uploadEvidence, !evidenceFile || evidenceDescription.trim().length < 20)}</fieldset>
   <details><summary>Consultar soportes agregados al seguimiento</summary>{view.evidenceIds.filter(id => id.startsWith('intelligence_cycle_evidence/')).map(id => <p key={id}><a className="underline" href={'/api/expedientes/' + encodeURIComponent(projectId) + '/intelligence-cycle/evidence?' + new URLSearchParams({ id: id.split('/')[1] })}>Descargar soporte {id.split('/')[1]}</a></p>)}</details>
   <p>Indicadores de este expediente: {view.indicators.evaluatedCycles} ciclos evaluados; claridad {view.indicators.averageClarity?.toFixed(1) ?? 'sin evaluación'}; cierre de brechas {view.indicators.gapClosure === null ? 'no evaluable' : (view.indicators.gapClosure * 100).toFixed(0) + ' %'}; cortes comparables {view.indicators.comparableImpactCuts}. Se conservan las observaciones no comparables.</p>
  </div>
  <details><summary>Historial de ciclos conservados</summary>{view.versions?.map(v => <section className="rounded border p-3" key={v.id}><p>Ciclo {v.version} · {v.state} · {v.createdAt}</p>{v.priorJudgment && <p>{v.priorJudgment}</p>}</section>)}</details>
  {supervisor && <details><summary>Cortes mensuales o trimestrales de los expedientes autorizados</summary>{input('summary.from', 'Desde (AAAA-MM-DD)', summaryFrom, setSummaryFrom)}{input('summary.to', 'Hasta (AAAA-MM-DD)', summaryTo, setSummaryTo)}{btn('Consultar corte institucional', () => loadSummary(), !summaryFrom || !summaryTo)}{summary && <><p>{summary.from} a {summary.to}. {summary.partial ? 'Consulta parcial; carga la siguiente página.' : 'Consulta completa.'} Sin atribución causal automática.</p>{summary.rows.map((r: any) => <div key={r.projectId} className="rounded border p-2"><p>Expediente {r.projectId}: {r.evaluatedCycles} ciclos, claridad {r.averageClarity?.toFixed(1) ?? 'sin evaluar'}, {r.executedActions} acciones declaradas ejecutadas; cierre de brechas {r.gapClosure === null ? 'no evaluable' : (r.gapClosure * 100).toFixed(0) + ' %'}.</p>{r.lessons.map((l: string, i: number) => <p key={i}>{l}</p>)}</div>)}{summary.nextCursor && btn('Cargar más expedientes del mismo corte', () => loadSummary(summary.nextCursor))}</>}</details>}
  </fieldset></>}
 </section>;
}
