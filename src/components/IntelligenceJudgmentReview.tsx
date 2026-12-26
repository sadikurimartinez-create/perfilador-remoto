import type { ExploitationOutput } from '@/types/intelligenceExploitation';
import type { CleanEvidence } from '@/types/sourceCuration';
/** Review aid only: displaying a proposal never accepts it. */
export function IntelligenceJudgmentReview({ output: o, evidence = [] }: {
    output: ExploitationOutput;
    evidence?: CleanEvidence[];
}) {
    const support = (refs: string[]) => <details className="mt-2"><summary>Consultar soporte documental ({refs.length})</summary>{refs.map(ref => { const row = evidence.find(e => e.evidence_ref === ref); return row ? <blockquote key={ref} className="rounded border p-2"><strong>{row.source_label} · {row.eval_code_4x4} · Manejo {row.handling_code}</strong><p>{row.summary}</p><p>{row.place_label} · {row.occurred_on ?? 'Sin fecha individual acreditada'}</p><small>{row.source_class}</small></blockquote> : <p key={ref}>Referencia del respaldo: {ref}</p>; })}</details>;
    return <div className="space-y-3"><p className="font-semibold">{o.dictamen_ejecutivo}</p><p>Confianza: {o.nivel_confianza.level}. {o.nivel_confianza.reason}</p><p>Probabilidad: {o.probabilidad_escenario.level ?? 'No estimable'}. {o.probabilidad_escenario.reason}</p>
 <details open><summary>Premisas, inferencias y límites</summary>{o.premisas_e_inferencias.map((p, i) => <article key={i} className="mt-2 rounded border p-2"><p>{p.text}</p><p><strong>Límite:</strong> {p.limitation}</p>{support(p.evidence_refs)}</article>)}</details>
 <details><summary>Explicaciones rivales, refutación y supuestos</summary>{o.hipotesis_evaluadas.map(h => <article key={h.id} className="rounded border p-2"><strong>{h.kind === 'MAIN' ? 'Explicación principal' : 'Explicación alternativa'}</strong><p>{h.text}</p><p>Supuesto: {h.assumption}</p><p>Señal de cambio: {h.change_indicator}</p>{support(h.support)}{h.refutation.length ? support(h.refutation) : <p>Falta de refutación: {h.missing_refutation_reason}</p>}</article>)}{o.supuestos_clave.map((s, i) => <p key={i}>Supuesto sensible: {s.text} · Qué cambiaría el juicio: {s.change_indicator}</p>)}</details>
 <details><summary>Acciones proporcionales y verificaciones</summary>{Object.values(o.recomendaciones).flat().map((a, i) => <article key={i} className="rounded border p-2"><p>{a.finalidad}</p><p>{a.lugar} · {a.horario} · Responsable propuesto: {a.responsable_propuesto}</p><p>Proporcionalidad: {a.proporcionalidad}</p><p>Medida de cumplimiento: {a.metrica}</p>{support(a.evidence_refs)}</article>)}{o.brechas_verificacion.map((g, i) => <p key={i}>Verificar: {g.evidencia_requerida} · {g.lugar} · {g.horario}</p>)}</details></div>;
}
