import 'server-only';
import { createHash } from 'node:crypto';
import { getInstitutionalAdminBucket } from '@/lib/firebaseAdmin';
import { readDocx } from '@/utils/institutionalPdfRenderer';
import { sanitizeInstitutionalWaText } from '@/utils/multisourceAnalyticalSafety';
import { cycleHash } from '@/utils/perfiladorAnalyticalBridge';
import { fieldError, cycleRecommendations } from '@/utils/perfiladorCycleControls';
import { renderWa5PortableProduct } from './perfiladorWa5PortableRenderer';
import type { IntelligenceCycle, DeliveryMode } from '@/types/perfiladorIntelligenceCycle';
import type { InstitutionalReportPackageManifest } from './institutionalReportPackageService';
import type { Product } from '@/types/doctrinalProductPackage';
import { PDFDocument } from 'pdf-lib';
const sha = (b: Uint8Array) => 'sha256:' + createHash('sha256').update(b).digest('hex');
/** Short derivatives reuse the approved output and existing physical renderer. No model calls. */
export async function prepareCycleDeliveryArtifact(cycle: IntelligenceCycle, manifest: InstitutionalReportPackageManifest, mode: DeliveryMode, persist = false) {
    const binding = (manifest as any).analyticalCycleBinding;
    if (!cycle.analysis || !cycle.acceptance || binding?.outputHash !== cycle.analysis.outputHash)
        throw Error('CYCLE_PACKAGE_BINDING_REQUIRED');
    if (mode === 'EXECUTIVE' || mode === 'TECHNICAL')
        return { digest: cycleHash({ packageId: manifest.packageId, hash: manifest.snapshotHash, mode }), preview: { title: mode === 'EXECUTIVE' ? 'Informe ejecutivo aprobado' : 'Anexo técnico bajo custodia', lines: ['Se entregará la edición almacenada de este folio y versión.'], map: null }, artifact: undefined };
    const output = cycle.analysis.output, actions = cycleRecommendations(cycle);
    const allowed = new Set<string>(binding.documentaryEvidence.filter((e: any) => ['FIELD', 'STREET_VIEW'].includes(e.source)).map((e: any) => e.evidence_ref));
    const urban = output.premisas_e_inferencias.filter(p => p.evidence_refs.every(r => allowed.has(r))), urbanActions = actions.filter(a => a.evidence_refs.every(r => allowed.has(r)));
    if (mode === 'SANITIZED' && (!urban.length || !urbanActions.length))
        fieldError('sanitization', 'No hay hallazgos y acciones urbanas con soporte independiente de incidencia, WhatsApp o Pandillas. No se fabricará un extracto.');
    const mask = (t: string) => mode === 'SANITIZED' ? sanitizeInstitutionalWaText(t, 4) : t;
    const lines = mode === 'BRIEFING' ? [output.dictamen_ejecutivo, `Confianza ${output.nivel_confianza.level}: ${output.nivel_confianza.reason}`, ...actions.slice(0, 3).map(a => a.finalidad + ' Lugar: ' + a.lugar + '. Horario: ' + a.horario + '. Responsable propuesto: ' + a.responsable_propuesto + '. Cumplimiento: ' + a.metrica)] : [
        ...urban.slice(0, 2).map(p => mask(p.text) + ' Límite: ' + mask(p.limitation)), ...urbanActions.slice(0, 2).map(a => mask(a.finalidad) + ' Lugar: ' + mask(a.lugar) + '. Horario: ' + mask(a.horario) + '. Responsable propuesto: ' + mask(a.responsable_propuesto) + '. Cumplimiento: ' + mask(a.metrica)),
    ];
    const file = getInstitutionalAdminBucket().file(manifest.artifacts.executiveReport.storagePath), [metadata] = await file.getMetadata();
    if (Number(metadata.size) !== manifest.artifacts.executiveReport.sizeBytes || metadata.metadata?.sha256 !== manifest.artifacts.executiveReport.sha256)
        throw Error('CYCLE_DELIVERY_INTEGRITY');
    const [bytes] = await file.download();
    if (sha(bytes) !== manifest.artifacts.executiveReport.sha256)
        throw Error('CYCLE_DELIVERY_INTEGRITY');
    const doc = await readDocx(bytes);
    const images = (blocks: any[]): any[] => blocks.flatMap(b => b.kind === 'IMAGE' ? [b] : b.kind === 'TABLE' ? b.rows.flatMap((r: any) => r.cells.flatMap((c: any) => images(c.blocks))) : []);
    const map = images(doc.blocks).find(i => i.visualId === 'executive-territorial-map');
    if (!map)
        throw Error('CYCLE_CLEAN_MAP_REQUIRED');
    const title = mode === 'BRIEFING' ? 'Briefing ejecutivo' : 'Extracto interinstitucional · condiciones urbanas';
    const preview = { title, lines, map: Buffer.from(map.data).toString('base64'), warning: mode === 'SANITIZED' ? 'Revisa también identificadores indirectos y el ámbito del mapa. El enmascarado automático no sustituye tu revisión expresa.' : 'Síntesis de la edición aceptada; conserva sus límites y confianza.' };
    const digest = cycleHash({ cycleId: cycle.id, outputHash: cycle.analysis.outputHash, packageHash: manifest.snapshotHash, preview });
    if (!persist)
        return { digest, preview, artifact: undefined };
    const g = manifest.documentGovernance!, product: Product = { kind: 'A', binding: { project: cycle.projectId, analysis: cycle.id, version: g.version, tasking: cycle.id, taskingVersion: cycle.version, geography: cycle.geographyRevision, geographyVersion: cycle.version }, identity: { institution: 'SSPE · CEIPOL', folio: g.folio, date: g.issuedAt.slice(0, 10), author: g.authorName, classification: g.classification, handling: mode === 'SANITIZED' ? 2 : binding.handlingCode, audience: mode === 'SANITIZED' ? 'Gestión interinstitucional' : 'Mando operativo' }, pages: [{ title, lines, visuals: [{ kind: 'RECTOR', caption: 'Ámbito del estudio sobre cartografía de referencia; sin puntos DENUE ni ubicaciones de hechos agregados.', png: preview.map, derivativeApproved: true }] }] };
    const rendered = await renderWa5PortableProduct(product, { shortProfile: mode });
    if (rendered.state !== 'READY' || (await PDFDocument.load(rendered.pdf)).getPageCount() > (mode === 'BRIEFING' ? 1 : 2))
        throw Error('CYCLE_SHORT_DOCUMENT_NOT_READY');
    const storagePath = `projects/${cycle.projectId}/intelligence-cycle/${cycle.id}/deliveries/${digest}.pdf`, artifact = { storagePath, sha256: sha(rendered.pdf), sizeBytes: rendered.pdf.length, filename: g.folio + '-v.' + g.version + '-' + mode.toLowerCase() + '.pdf' };
    const target = getInstitutionalAdminBucket().file(storagePath);
    try {
        await target.save(rendered.pdf, { resumable: false, preconditionOpts: { ifGenerationMatch: 0 }, metadata: { contentType: 'application/pdf', cacheControl: 'private, no-store', metadata: { sha256: artifact.sha256, projectId: cycle.projectId } } });
    }
    catch (error: any) {
        if (![409, 412].includes(Number(error?.code)))
            throw error;
        const [old] = await target.download();
        if (sha(old) !== artifact.sha256)
            throw Error('CYCLE_DERIVATIVE_IMMUTABILITY');
    }
    return { digest, preview, artifact };
}
