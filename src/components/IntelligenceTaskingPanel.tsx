'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useProject } from '@/context/ProjectContext';
import { useAuth } from '@/context/AuthContext';
import { TASKING_AUDIENCES, TASKING_SOURCES, type TaskingPayload, type TaskingProposal, type TaskingState } from '@/types/intelligenceTasking';
import { validateTaskingPayload } from '@/utils/intelligenceTasking';
import { readIntelligenceTasking, confirmIntelligenceTasking, suggestIntelligenceTasking } from '@/services/intelligenceTaskingClient';
const audienceLabels = ['Mando policial operativo', 'Prevención / proximidad', 'Autoridad municipal / servicios públicos', 'Dirección estratégica'];
function message(e: unknown) { return e instanceof Error && ['TASKING_SOURCE_CHANGED', 'TASKING_VERSION_CONFLICT'].includes(e.message) ? 'Cambió el encargo, el objetivo o la geografía. Tu borrador se conserva; actualiza y revisa antes de confirmar.' : 'No se confirmó la operación. Revisa los campos y conserva tu borrador antes de reintentar.'; }
function emptyDraft(): TaskingPayload {
  return { question: '', decision_to_support: '', observation_period: { date_from: '', date_to: '' }, cutoff_date: '', timezone: 'America/Mexico_City', timezone_reason: null,
    critical_window: { state: 'APPLIES', days: [], intervals: [{ start: '', end: '' }] }, audience_destination: { profiles: [], unit: '', purpose: '' }, product_level: 'TACTICAL_OPERATIONAL',
    scope_tags: [], municipio_key: null, colonia: null, territorial_filter_origin: 'UNKNOWN', event_keywords: [], theme_not_applicable_reason: null,
    collection_plan: [{ source: 'C5I', priority: 1, question: '', expected_evidence: '', limitations: '', uses_confirmed_tasking_filters: true }],
    initial_hypotheses: [{ kind: 'MAIN', text: '', review_status: 'PENDING_HUMAN_REVIEW' }, { kind: 'ALTERNATIVE', text: '', review_status: 'PENDING_HUMAN_REVIEW' }] };
}
export function IntelligenceTaskingPanel() {
  const { project, isReadOnly } = useProject(), { user } = useAuth();
  const id = project?.id ?? '', scopeKey = `${id}:${user?.id}`;
  const scope = useRef(scopeKey); scope.current = scopeKey;
  const operation = useRef<AbortController | null>(null), dirty = useRef(false);
  const [state, setState] = useState<TaskingState | null>(null), [draft, setDraft] = useState<TaskingPayload>(emptyDraft), [proposal, setProposal] = useState<TaskingProposal | null>(null);
  const [busy, setBusy] = useState(false), [error, setError] = useState(''), [notice, setNotice] = useState('');
  const draftRef = useRef(''); draftRef.current = JSON.stringify(draft);
  function update<K extends keyof TaskingPayload>(key: K, value: TaskingPayload[K]) { dirty.current = true; setDraft(d => ({ ...d, [key]: value })); setProposal(null); setNotice(''); }
  const reloadTasking = useCallback(async () => {
    if (!id || operation.current) return;
    const controller = new AbortController(); operation.current = controller; setBusy(true); setError('');
    try { const value = await readIntelligenceTasking(id, controller.signal); if (controller.signal.aborted || scope.current !== scopeKey) return;
      setState(value); setProposal(null);
      if (!dirty.current) setDraft(value.current?.payload ?? { ...emptyDraft(), question: value.objective_text });
      else setNotice('Versión consultada. El borrador se conserva; contrástalo con la versión guardada antes de confirmar.');
    } catch (e) { if (!controller.signal.aborted && scope.current === scopeKey) { setState(null); setError(message(e)); } }
    finally { if (operation.current === controller) { operation.current = null; setBusy(false); } }
  }, [id, scopeKey]);
  useEffect(() => { operation.current?.abort(); operation.current = null; dirty.current = false; setState(null); setDraft(emptyDraft()); setProposal(null); setError(''); setNotice(''); void reloadTasking(); return () => operation.current?.abort(); }, [reloadTasking]);
  async function confirmTasking() {
    if (!id || isReadOnly || !state?.writable || !state.expected_bindings || operation.current) return;
    let payload: TaskingPayload; try { payload = validateTaskingPayload(draft); } catch { setError('Completa pregunta, decisión, fechas y corte, audiencia, filtros, plan e hipótesis. Verifica días, franjas y motivos de no aplicación.'); return; }
    const controller = new AbortController(); operation.current = controller; setBusy(true); setError(''); setProposal(null);
    try { const saved = await confirmIntelligenceTasking(id, payload, state, controller.signal); if (controller.signal.aborted || scope.current !== scopeKey) return;
      setState(saved); setDraft(saved.current!.payload); dirty.current = false; setNotice('Encargo confirmado por el servidor. Las hipótesis siguen pendientes de revisión; no son hechos o hallazgos.');
    } catch (e) { if (!controller.signal.aborted && scope.current === scopeKey) setError(message(e)); }
    finally { if (operation.current === controller) { operation.current = null; setBusy(false); } }
  }
  async function requestProposal() {
    if (!id || isReadOnly || !state?.writable || !state.expected_bindings || operation.current) return;
    const snapshot = draftRef.current, controller = new AbortController(); operation.current = controller; setBusy(true); setError(''); setProposal(null);
    try { const value = await suggestIntelligenceTasking(id, draft, state, controller.signal); if (controller.signal.aborted || scope.current !== scopeKey || draftRef.current !== snapshot) return;
      setProposal(value); setNotice('Propuesta pendiente de revisión. No se guardó ni confirmó el encargo.');
    } catch (e) { if (!controller.signal.aborted && scope.current === scopeKey) setError(message(e)); }
    finally { if (operation.current === controller) { operation.current = null; setBusy(false); } }
  }
  function useProposal() { if (!proposal || isReadOnly || !state?.writable || busy) return; dirty.current = true; setDraft(proposal.payload); setProposal(null); setNotice('Propuesta copiada al borrador. Revisa todos los campos y confirma expresamente para guardarla.'); }
  const disabled = busy || isReadOnly || !state?.writable;
  const csv = (value: string) => value.trim() ? value.split(',').map(v => v.trim()) : [];
  const inputClass = 'block w-full rounded border border-slate-600 bg-slate-900 p-2';
  return <section aria-label="Planeación institucional" className="space-y-3 rounded border border-slate-600 p-3">
    <h3 className="font-semibold">Encargo de inteligencia</h3>
    <p>Define la decisión, audiencia, periodo y búsqueda. La confirmación del encargo no valida evidencia ni hipótesis.</p>
    <p>Antes de confirmar, revisa la geografía rectora y su área contextual en el mapa: el encargo quedará vinculado a esa versión, junto con tu pregunta y la audiencia elegida.</p>
    {state && <p>Versión {state.head_version} · {state.status === 'CURRENT' ? 'Vigente' : state.status === 'STALE' ? 'Requiere nueva confirmación por cambios de origen' : 'Sin confirmar'}</p>}
    {state && !state.expected_bindings && <p role="alert">Guarda primero un objetivo humano y confirma una geografía válida. El encargo no puede confirmarse aún.</p>}
    {error && <p role="alert">{error}</p>}{notice && <p role="status">{notice}</p>}
    <button type="button" disabled={busy} onClick={() => void reloadTasking()}>Actualizar encargo guardado</button>
    {state?.current && <details><summary>Consultar encargo guardado</summary><p className="whitespace-pre-wrap">{state.current.payload.question}</p><p>{state.current.payload.decision_to_support}</p><p>Confirmación: {new Date(state.current.confirmed_at).toLocaleString('es-MX', { timeZone: 'America/Mexico_City' })}</p><button type="button" disabled={disabled} onClick={() => { setDraft(state.current!.payload); dirty.current = false; setProposal(null); }}>Abrir versión guardada en el borrador</button></details>}
    <fieldset disabled={disabled} className="space-y-3">
      <label>Pregunta central<textarea className={inputClass} value={draft.question} maxLength={2000} onChange={e => update('question', e.target.value)} /></label>
      <label>Decisión que apoyará<textarea className={inputClass} value={draft.decision_to_support} maxLength={2000} onChange={e => update('decision_to_support', e.target.value)} /></label>
      <div className="grid gap-2 sm:grid-cols-3"><label>Periodo desde<input className={inputClass} type="date" value={draft.observation_period.date_from} onChange={e => update('observation_period', { ...draft.observation_period, date_from: e.target.value })} /></label><label>Periodo hasta<input className={inputClass} type="date" value={draft.observation_period.date_to} onChange={e => update('observation_period', { ...draft.observation_period, date_to: e.target.value })} /></label><label>Fecha de corte<input className={inputClass} type="date" value={draft.cutoff_date} onChange={e => update('cutoff_date', e.target.value)} /></label></div>
      <label>Zona horaria<input className={inputClass} value={draft.timezone} onChange={e => update('timezone', e.target.value)} /></label>
      {draft.timezone !== 'America/Mexico_City' && <label>Razón de otra zona horaria<input className={inputClass} value={draft.timezone_reason ?? ''} onChange={e => update('timezone_reason', e.target.value || null)} /></label>}
      <label><input type="checkbox" checked={draft.critical_window.state === 'NOT_APPLICABLE'} onChange={e => update('critical_window', e.target.checked ? { state: 'NOT_APPLICABLE', reason: '' } : { state: 'APPLIES', days: [], intervals: [{ start: '', end: '' }] })} />La ventana crítica no aplica a este encargo</label>
      {draft.critical_window.state === 'NOT_APPLICABLE' ? <label>Razón de no aplicación<input className={inputClass} value={draft.critical_window.reason} onChange={e => update('critical_window', { state: 'NOT_APPLICABLE', reason: e.target.value })} /></label> : <div>
        <p>Días de inicio de la franja (si cruza medianoche, continúa en el día siguiente).</p>
        {['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'].map((label, i) => <label key={label} className="mr-3"><input type="checkbox" checked={draft.critical_window.state === 'APPLIES' && draft.critical_window.days.includes(i + 1)} onChange={e => { const w = draft.critical_window; if (w.state === 'APPLIES') update('critical_window', { ...w, days: e.target.checked ? [...w.days, i + 1] : w.days.filter(d => d !== i + 1) }); }} />{label}</label>)}
        {draft.critical_window.intervals.map((range, i) => <div key={i} className="flex gap-2"><label>Inicio<input type="time" value={range.start} onChange={e => { const w = draft.critical_window; if (w.state === 'APPLIES') update('critical_window', { ...w, intervals: w.intervals.map((r, j) => i === j ? { ...r, start: e.target.value } : r) }); }} /></label><label>Fin<input type="text" inputMode="numeric" placeholder="HH:mm (24:00 permitido)" value={range.end} onChange={e => { const w = draft.critical_window; if (w.state === 'APPLIES') update('critical_window', { ...w, intervals: w.intervals.map((r, j) => i === j ? { ...r, end: e.target.value } : r) }); }} /></label><button type="button" onClick={() => { const w = draft.critical_window; if (w.state === 'APPLIES') update('critical_window', { ...w, intervals: w.intervals.filter((_, j) => i !== j) }); }}>Quitar franja</button></div>)}
        <button type="button" disabled={draft.critical_window.intervals.length >= 8} onClick={() => { const w = draft.critical_window; if (w.state === 'APPLIES') update('critical_window', { ...w, intervals: [...w.intervals, { start: '', end: '' }] }); }}>Agregar franja</button>
      </div>}
      <div><p>Audiencia destinataria</p>{TASKING_AUDIENCES.map((key, i) => <label key={key} className="mr-3"><input type="checkbox" checked={draft.audience_destination.profiles.includes(key)} onChange={e => update('audience_destination', { ...draft.audience_destination, profiles: e.target.checked ? [...draft.audience_destination.profiles, key] : draft.audience_destination.profiles.filter(v => v !== key) })} />{audienceLabels[i]}</label>)}</div>
      <label>Unidad destinataria<input className={inputClass} value={draft.audience_destination.unit} onChange={e => update('audience_destination', { ...draft.audience_destination, unit: e.target.value })} /></label>
      <label>Propósito para esa audiencia<input className={inputClass} value={draft.audience_destination.purpose} onChange={e => update('audience_destination', { ...draft.audience_destination, purpose: e.target.value })} /></label>
      <label>Nivel del producto<select className={inputClass} value={draft.product_level} onChange={e => update('product_level', e.target.value as TaskingPayload['product_level'])}><option value="TACTICAL_OPERATIONAL">Táctico operativo</option><option value="STRATEGIC_TERRITORIAL">Estratégico territorial</option></select></label>
      <label>Etiquetas de ámbito, separadas por coma<input className={inputClass} value={draft.scope_tags.join(', ')} onChange={e => update('scope_tags', csv(e.target.value))} /></label>
      <label>Palabras de interés, separadas por coma<input className={inputClass} value={draft.event_keywords.join(', ')} onChange={e => update('event_keywords', csv(e.target.value))} /></label>
      {!draft.event_keywords.length && <label>Razón para no aplicar filtro temático<input className={inputClass} value={draft.theme_not_applicable_reason ?? ''} onChange={e => update('theme_not_applicable_reason', e.target.value || null)} /></label>}
      <label><input type="checkbox" checked={draft.territorial_filter_origin === 'ANALYST_DECLARED'} onChange={e => { update('territorial_filter_origin', e.target.checked ? 'ANALYST_DECLARED' : 'UNKNOWN'); if (!e.target.checked) setDraft(d => ({ ...d, municipio_key: null, colonia: null })); }} />Añadir referencias textuales declaradas por el analista (no generan coordenadas)</label>
      {draft.territorial_filter_origin === 'ANALYST_DECLARED' && <><label>Municipio / clave conocida<input className={inputClass} value={draft.municipio_key ?? ''} onChange={e => update('municipio_key', e.target.value || null)} /></label><label>Colonia declarada<input className={inputClass} value={draft.colonia ?? ''} onChange={e => update('colonia', e.target.value || null)} /></label></>}
      <h4>Plan de recopilación propuesto</h4>
      {draft.collection_plan.map((row, i) => <div key={i} className="space-y-2 rounded border p-2"><label>Fuente<select value={row.source} onChange={e => update('collection_plan', draft.collection_plan.map((r, j) => i === j ? { ...r, source: e.target.value as typeof row.source } : r))}>{TASKING_SOURCES.map(s => <option key={s}>{s}</option>)}</select></label><label>Prioridad<select value={row.priority} onChange={e => update('collection_plan', draft.collection_plan.map((r, j) => i === j ? { ...r, priority: Number(e.target.value) } : r))}>{[1, 2, 3].map(n => <option key={n}>{n}</option>)}</select></label>{(['question', 'expected_evidence', 'limitations'] as const).map((key, k) => <label key={key}>{['Pregunta que atiende', 'Evidencia a buscar', 'Limitaciones a comprobar'][k]}<input className={inputClass} value={row[key]} onChange={e => update('collection_plan', draft.collection_plan.map((r, j) => i === j ? { ...r, [key]: e.target.value } : r))} /></label>)}<button type="button" onClick={() => update('collection_plan', draft.collection_plan.filter((_, j) => i !== j))}>Quitar fuente</button></div>)}
      <button type="button" disabled={draft.collection_plan.length >= 8} onClick={() => update('collection_plan', [...draft.collection_plan, { source: 'FIELD', priority: 2, question: '', expected_evidence: '', limitations: '', uses_confirmed_tasking_filters: true }])}>Agregar fuente al plan</button>
      <h4>Hipótesis de trabajo — pendientes de revisión</h4>
      {draft.initial_hypotheses.map((h, i) => <label key={i} className="block">{h.kind === 'MAIN' ? 'Principal' : h.kind === 'NULL' ? 'Nula' : 'Alternativa'}<textarea className={inputClass} value={h.text} onChange={e => update('initial_hypotheses', draft.initial_hypotheses.map((r, j) => i === j ? { ...r, text: e.target.value } : r))} /></label>)}
      <button type="button" onClick={() => update('initial_hypotheses', draft.initial_hypotheses.length === 2 ? [...draft.initial_hypotheses, { kind: 'NULL', text: '', review_status: 'PENDING_HUMAN_REVIEW' }] : draft.initial_hypotheses.slice(0, 2))}>{draft.initial_hypotheses.length === 2 ? 'Agregar hipótesis nula' : 'Quitar tercera hipótesis'}</button>
      <div className="flex gap-3"><button type="button" disabled={!state?.expected_bindings} onClick={() => void requestProposal()}>Proponer plan e hipótesis con IA</button><button type="button" disabled={!state?.expected_bindings} onClick={() => void confirmTasking()}>Confirmar encargo revisado</button></div>
    </fieldset>
    {proposal && <article className="space-y-2 rounded border border-amber-500 p-3"><p>Propuesta IA pendiente de revisión · {proposal.model}</p><p>{proposal.payload.question}</p><p>{proposal.payload.decision_to_support}</p>{proposal.payload.collection_plan.map((r, i) => <p key={i}>{r.source}: {r.question} · {r.expected_evidence} · {r.limitations}</p>)}{proposal.payload.initial_hypotheses.map((h, i) => <p key={i}>Hipótesis propuesta: {h.text}</p>)}{proposal.limitations.map((l, i) => <p key={i}>{l}</p>)}<button type="button" disabled={disabled} onClick={useProposal}>Usar propuesta como borrador</button></article>}
  </section>;
}
