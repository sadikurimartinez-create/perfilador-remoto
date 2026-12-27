import type { ExecutiveGeointReportDocumentModel } from './executiveGeointReportDocumentModel';
import type { IntelligenceCycle, AnalyticalBridge } from '@/types/perfiladorIntelligenceCycle';
import { aggregateHandling } from './perfiladorCycleControls';
export type CanonicalCycleAdmission = {
    cycle: IntelligenceCycle;
    bridge: AnalyticalBridge;
    nativeBacking?: unknown;
};
export function canonicalCycleBinding(a: CanonicalCycleAdmission) {
    const c = a.cycle;
    if (!c.analysis || !c.acceptance || c.acceptance.outputHash !== c.analysis.outputHash || !['ACCEPTED', 'EN_SEGUIMIENTO'].includes(c.state) || a.bridge.schema !== 'PERFILADOR_ANALYTICAL_CONCILIATION_V1' || a.bridge.gate.schema !== 'ANALYTICAL_SIFTING_GATE_V1' || c.analysis.output.schema !== 'EXPLOITATION_OUTPUT_V1')
        throw Error('CYCLE_ANALYSIS_ACCEPTANCE_REQUIRED');
    return { schema: 'CANONICAL_CYCLE_DOCUMENT_BINDING_V1' as const, cycleId: c.id, version: c.version, outputHash: c.analysis.outputHash, inputFingerprint: c.inputFingerprint, acceptedBy: c.acceptance.actor, acceptedAt: c.acceptance.at, documentaryEvidence: a.bridge.bundle.curated_evidence.map(({ evidence_ref, source, source_class, handling_code, eval_code_4x4 }) => ({ evidence_ref, source, source_class, handling_code, eval_code_4x4 })), handlingCodes: [...new Set(a.bridge.bundle.curated_evidence.map(e => e.handling_code))], handlingCode: aggregateHandling(a.bridge.bundle.curated_evidence.map(e => e.handling_code)), technicalHandlingCode: a.bridge.bundle.curated_evidence.some(e => e.handling_code === 5) ? 5 : 4, audience: a.bridge.bundle.tasking.audience_destination.unit };
}
export function canonicalOutputParagraphs(a: CanonicalCycleAdmission) {
    const o = a.cycle.analysis!.output;
    return [
        'Dictamen operativo: ' + o.dictamen_ejecutivo,
        'Confianza en el juicio: ' + o.nivel_confianza.level + '. ' + o.nivel_confianza.reason,
        'Probabilidad del escenario: ' + (o.probabilidad_escenario.level ?? 'No estimable') + '. ' + o.probabilidad_escenario.reason,
        ...o.premisas_e_inferencias.map((p, i) => 'Relación territorial G' + (i + 1) + ' (' + ({ CONCLUSION_OPERATIVA: 'conclusión operativa', HIPOTESIS_TRABAJO: 'hipótesis de trabajo', ESTIMACION: 'estimación' }[p.nature]) + '): ' + p.text + ' Límite: ' + p.limitation),
        ...o.hipotesis_evaluadas.map(h => 'Explicación ' + (h.kind === 'MAIN' ? 'principal' : 'alternativa') + ': ' + h.text + ' Refutación o brecha: ' + (h.missing_refutation_reason ?? 'Contraste documentado en las referencias de respaldo.') + ' Señal que cambiaría el juicio: ' + h.change_indicator),
        ...o.supuestos_clave.map(s => 'Supuesto sensible: ' + s.text + ' Señal de cambio: ' + s.change_indicator),
        ...Object.entries(o.recomendaciones).flatMap(([kind, rows]) => rows.map(r => 'Acción ' + kind + ': ' + r.finalidad + ' Lugar: ' + r.lugar + '. Horario: ' + r.horario + '. Responsable propuesto: ' + r.responsable_propuesto + '. Proporcionalidad: ' + r.proporcionalidad + '. Cumplimiento: ' + r.metrica)),
        ...o.brechas_verificacion.map(g => 'Verificación propuesta: ' + g.evidencia_requerida + ' Lugar: ' + g.lugar + '. Horario: ' + g.horario),
    ];
}
/** Only server-resolved, explicitly accepted data can be attached. Original sections stay in B. */
export function attachCanonicalCycleDocument(model: ExecutiveGeointReportDocumentModel, admission: CanonicalCycleAdmission,completeDocumentaryCustody=false) {
    const binding = {...canonicalCycleBinding(admission),...(completeDocumentaryCustody?{technicalHandlingCode:5 as const}:{})}, c = admission.cycle, audit = model.semanticIntegrity!;
    if (c.projectId !== model.technicalMetadata.sourceProjectId)
        throw Error('CYCLE_DOCUMENT_PROJECT_MISMATCH');
    const referenceId = 'canonical-cycle-' + c.id;
    (audit.sourceRegistry ??= []).push({ referenceId, source: { schema: 'ACCEPTED_CANONICAL_ANALYSIS_V1', projectId: c.projectId, cycleId: c.id, binding, acceptedOutput: c.analysis!.output, technicalBackingRef: c.analysis!.bridgeRef } });
    let section = model.sections.find(s => s.sectionId === 'additional-context');
    if (!section) {
        section = { sectionId: 'additional-context', order: 10, title: 'Análisis integrado aceptado', role: 'Síntesis canónica con límites y decisiones propuestas', content: [], densityPolicy: { targetPages: 'Respaldo íntegro; selección ejecutiva literal' }, status: 'READY' };
        model.sections.push(section);
        model.technicalMetadata.sectionCount = model.sections.length;
    }
    for (const [i, text] of canonicalOutputParagraphs(admission).entries()) {
        const index = section.content.length;
        section.content.push(text);
        audit.narrativeClaims.push({ claimId: referenceId + '-' + i, sectionId: section.sectionId, paragraphIndex: index, text, state: 'DERIVED', sourceIds: [referenceId], evidenceIds: admission.bridge.bundle.curated_evidence.map(e => e.evidence_ref), findingIds: [], analysisIds: [c.id], relationIds: [], visualIds: [], geographyId: admission.bridge.gate.pipelines[0]?.capture.binding.geography_ref ?? null, validation: { status: 'HUMAN_REVIEWED', reviewedBy: c.acceptance!.actor, reviewedAt: c.acceptance!.at }, provenance: { sources: [{ sourceReferenceId: referenceId }], canonicalCycleBinding: binding }, numericAssertions: [] });
    }
    audit.sourceAssertions.push({ sourceId: referenceId, provenance: { schemaVersion: 'DOCUMENT_CLAIM_REFERENCES_V1', claimIds: audit.narrativeClaims.filter(c => c.analysisIds.includes(admission.cycle.id)).map(c => c.claimId) } });
    section.status = 'READY';
    model.technicalMetadata.analyticalCycleBinding = binding;
    model.presentation.visibleText = model.sections.flatMap(s => s.content);
}
