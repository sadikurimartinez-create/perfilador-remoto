import 'server-only';
import type { IntelligenceTasking } from '@/types/intelligenceTasking';
import type { PipelineResult } from '@/types/sourceCuration';
import { inegiDigest, type ScinceDiagnosticCard, type ScinceMetric, type ScincePrepared } from '@/types/inegiCuration';
import { curateSourceBatch } from './sourceCurationPipeline';
import { contractError } from './collectionCaptureContract';

const rules: { codes: string[]; words: RegExp }[] = [
  { codes: ['ALUMPUB_C'], words: /ilumin|alumbr|noche|nocturn/ },
  { codes: ['PASOPEAT_C', 'BANQUETA_C', 'RAMPAS_C', 'SEMAFOROPEAT_C', 'ACESOPER_C', 'ACESOAUT_C'], words: /peaton|movilidad|cruce|acceso|accesib|escolar/ },
  { codes: ['P_0A2', 'P_3A5', 'P_6A11', 'P_12A14'], words: /infancia|infantil|menores|ninos|escolar|preescolar/ },
  { codes: ['P_60YMAS', 'RAMPAS_C'], words: /adultos mayores|envejec|accesib/ },
  { codes: ['VIVPAR_DES', 'VIVPAR_HAB', 'VIVTOT'], words: /vivienda|habitacion|deshabit/ },
  { codes: ['POBTOT'], words: /poblacion|demograf/ },
];
/** No filler/default vulnerability index. One code is one metric even when categorical. */
export function selectScinceMetricCodes(t: IntelligenceTasking, metrics: ScinceMetric[]): string[] {
  const objective = [t.payload.question, t.payload.decision_to_support, ...t.payload.scope_tags, ...t.payload.event_keywords].join(' ').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  return [...new Set(rules.filter(r => r.words.test(objective)).flatMap(r => r.codes))].filter(code => metrics.some(m => m.code === code && (m.value !== null || m.categories !== null && m.coverage.available > 0))).slice(0, 6);
}
export function buildScinceDiagnosticCard(prepared: ScincePrepared, pipeline: PipelineResult): ScinceDiagnosticCard {
  if (inegiDigest(curateSourceBatch(prepared.batch)) !== inegiDigest(pipeline)) contractError();
  const admitted = new Set(pipeline.admitted.map(r => r.source_record_ref));
  const metrics = prepared.metrics.filter(m => admitted.has('scince-indicator:' + m.code));
  if (metrics.length > 6 || new Set(metrics.map(m => m.code)).size !== metrics.length || metrics.length !== pipeline.admitted.length) contractError();
  return { schema: 'SCINCE_DIAGNOSTIC_CARD_V1', year: 2020, counting_unit: 'INDICATORS', acquired: pipeline.acquired, admitted: pipeline.admitted.length, excluded: pipeline.acquired - pipeline.admitted.length, metrics: structuredClone(metrics),
    units: { counting_basis: 'MANZANAS', full: prepared.snapshot.territorialUnits.filter(u => u.geographicLevel === 'MANZANA' && u.intersectionType === 'FULL_UNIT').length, partial: prepared.snapshot.territorialUnits.filter(u => u.geographicLevel === 'MANZANA' && u.intersectionType === 'PARTIAL_UNIT').length, touched: prepared.snapshot.territorialUnits.filter(u => u.geographicLevel === 'MANZANA' && u.intersectionType === 'TOUCHED_UNIT').length, observations: prepared.snapshot.observations.length }, spatial_scope: 'CONTEXTUAL',
    limitations: ['Referencia 2020 de unidades completas; no población exacta del círculo ni condición actual.', 'Datos suprimidos, ausentes, no especificados y no aplicables no son cero.', 'El entorno urbano disponible solo cubre claves oficiales incluidas en el paquete local.', 'Los conteos de curación corresponden a indicadores; la cobertura territorial se informa por separado.'] };
}
