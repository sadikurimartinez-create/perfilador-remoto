import 'server-only';
import type { MaterializedScinceContext, ScinceCompactSnapshotV2 } from '@/types/scinceCompactSnapshot';
import type { IntelligenceTasking } from '@/types/intelligenceTasking';
import type { CurationBatch, CurationRecord, SourceEvaluation } from '@/types/sourceCuration';
import { inegiBinding, inegiCapture, inegiDigest, type ScinceMetric, type ScincePrepared, type UnitCoverage } from '@/types/inegiCuration';
import { catalog } from '@/lib/scinceCatalogCore.cjs';
import urban from '@/data/inegi/urban-environment-2020-ags.json';
import { projectUrbanEnvironment2020 } from './inegiUrbanEnvironment2020Projection';
import { isScinceCompactSnapshotV2 } from './scinceCompactSnapshot';
import { assertCurationBatch } from './sourceCurationPipeline';
import { contractError, exact, text } from './collectionCaptureContract';
import { selectScinceMetricCodes } from './scinceDiagnosticCard';

export const scinceMetricRef = (code: string) => 'scince-indicator:' + code;
const emptyCoverage = (total: number): UnitCoverage => ({ total, available: 0, suppressed: 0, missing: 0, not_available: 0, not_applicable: 0, not_specified: 0, invalid: 0 });
export function scinceUrbanSourceProof(snapshot: ScinceCompactSnapshotV2): ScincePrepared['urban'] {
  const units = snapshot.territorialUnits.map(u => ({ unitType: u.geographicLevel, inegiCode: u.geographicCode, relation: u.coverageRelation, intersectionType: u.intersectionType, coverageMetric: u.coverageMetrics, sourceReference: u.geographyId, name: u.geographicName }));
  const evidence = projectUrbanEnvironment2020(units).evidence;
  return { source_url: urban.sourceUrl, package_sha256: urban.packageSha256, dictionary_sha256: urban.dictionarySha256, csv_sha256: urban.csvSha256,
    selected_keys: [...new Set(units.filter(u => u.unitType === 'MANZANA' && u.relation !== 'TOUCHES_ONLY').map(u => u.inegiCode))].sort(),
    matched_rows: evidence.rows.filter(r => r.cvegeo.startsWith('01')).map(r => ({ key: r.cvegeo, values: [...r.values] })), columns: [...urban.columns] };
}
export function assertScinceMetric(value: unknown): asserts value is ScinceMetric {
  exact(value, ['code', 'label', 'source', 'year', 'unit', 'level', 'universe', 'value', 'categories', 'numerator', 'denominator', 'method', 'coverage', 'rationale']);
  if (!/^[A-Z][A-Z0-9_]{0,49}$/.test(value.code) || !['CPV2020', 'CEU2020'].includes(value.source) || value.year !== 2020 || !['MANZANA', 'AGEB', 'MIXED'].includes(value.level)) contractError();
  ['label', 'unit', 'universe', 'method', 'rationale'].forEach(k => text(value[k], 4000));
  for (const k of ['value', 'numerator', 'denominator']) if (value[k] !== null && (typeof value[k] !== 'number' || !Number.isFinite(value[k]) || value[k] < 0)) contractError();
  exact(value.coverage, ['total', 'available', 'suppressed', 'missing', 'not_available', 'not_applicable', 'not_specified', 'invalid']);
  for (const n of Object.values(value.coverage)) if (!Number.isSafeInteger(n) || Number(n) < 0 || Number(n) > 2000) contractError();
  if (value.coverage.total !== Object.entries(value.coverage).filter(([k]) => k !== 'total').reduce((n, [, v]) => n + Number(v), 0)) contractError();
  if (value.categories !== null) { exact(value.categories, ['all', 'some', 'none', 'notSpecified', 'notApplicable']); for (const n of Object.values(value.categories)) if (!Number.isSafeInteger(n) || Number(n) < 0) contractError(); if (Object.values(value.categories).reduce((n, v) => n + Number(v), 0) !== value.coverage.total - value.coverage.missing) contractError(); }
  if (value.source === 'CEU2020' && (value.value !== null || value.unit !== 'MANZANAS' || value.level !== 'MANZANA' || value.method !== 'OFFICIAL_CATEGORY_COUNTS') || value.source === 'CPV2020' && value.categories !== null) contractError();
}
/** Only copies derived typed indicators, compact snapshot and CEU proof. Never clones/serializes the transient context. */
export function deriveScinceMetrics(snapshot: ScinceCompactSnapshotV2, context: MaterializedScinceContext): Pick<ScincePrepared, 'metrics' | 'urban'> {
  if (!isScinceCompactSnapshotV2(snapshot) || context.purpose !== 'REPORT' || context.verification.contentFingerprint !== snapshot.audit.contentFingerprint || context.verification.profileFingerprint !== snapshot.officialBaseProfile2020.profileFingerprint || context.verification.selectedObservationSetFingerprint !== snapshot.selectedObservationSetFingerprint) contractError();
  const selected = context.partitionEvidence.selectedObservationIndexes.map(i => context.observations[i]);
  if (selected.some(o => !o || o.usage === 'ENUMERATION_ONLY') || selected.length > 2000) contractError();
  const levels = new Set(selected.map(o => o.geographicLevel)), level = levels.size === 1 ? selected[0].geographicLevel : 'MIXED';
  const metrics: ScinceMetric[] = catalog.variables.filter(v => v.statisticalType !== 'IDENTIFIER').map(variable => {
    const coverage = emptyCoverage(selected.length);
    for (const observation of selected) {
      const cell = observation.normalizedValues?.find(v => v.variableCode === variable.variableCode);
      const status = cell?.valueStatus;
      if ((status === 'VALUE' || status === 'ZERO') && typeof cell?.typedValue === 'number' && Number.isFinite(cell.typedValue) && cell.typedValue >= 0) coverage.available++;
      else if (status === 'SUPPRESSED') coverage.suppressed++;
      else if (status === 'NOT_AVAILABLE') coverage.not_available++;
      else if (status === 'NOT_APPLICABLE') coverage.not_applicable++;
      else if (status === 'INVALID_SOURCE_VALUE') coverage.invalid++;
      else coverage.missing++;
    }
    const aggregate = context.indicators.find(v => v.variableCode === variable.variableCode);
    const usable = level !== 'MIXED' && selected.length > 0 && coverage.available === selected.length && aggregate?.status === 'ADMISSIBLE' && context.partitionEvidence.sameLevel && context.partitionEvidence.disjointInteriors;
    return { code: variable.variableCode, label: variable.officialName, source: 'CPV2020', year: 2020, unit: variable.unit, level, universe: variable.universe, value: usable && typeof aggregate!.value === 'number' ? aggregate!.value : null, categories: null, numerator: null, denominator: null, method: usable ? aggregate!.method : 'UNAVAILABLE', coverage, rationale: 'Referencia censal por unidades completas; no representa población exacta del área ni condiciones actuales.' };
  });
  const proof = scinceUrbanSourceProof(snapshot), keys = proof.selected_keys;
  // The bundled package is Aguascalientes only; no name/centroid fallback outside exact official keys.
  const rows = proof.matched_rows;
  for (const [index, code] of urban.columns.entries()) {
    const coverage = emptyCoverage(keys.length), categories = { all: 0, some: 0, none: 0, notSpecified: 0, notApplicable: 0 };
    const byKey = new Map(rows.map(r => [r.key, r.values[index]]));
    for (const key of keys) { const v = byKey.get(key); if (v === undefined) coverage.missing++; else if (v === 8) { coverage.not_applicable++; categories.notApplicable++; } else if (v === 9) { coverage.not_specified++; categories.notSpecified++; } else if ([1, 2, 3].includes(v)) { coverage.available++; categories[v === 1 ? 'all' : v === 2 ? 'some' : 'none']++; } else contractError(); }
    metrics.push({ code, label: (urban.definitions as Record<string, string>)[code], source: 'CEU2020', year: 2020, unit: 'MANZANAS', level: 'MANZANA', universe: 'Manzanas oficiales con vialidades circundantes, referencia 2020', value: null, categories: byKey.size ? categories : null, numerator: null, denominator: null, method: 'OFFICIAL_CATEGORY_COUNTS', coverage, rationale: 'Clasificación de la manzana completa, incluidas parciales; no describe frentes exactos ni situación actual.' });
  }
  metrics.forEach(assertScinceMetric);
  return { metrics, urban: proof };
}
export function prepareScinceCuration(input: { snapshot: ScinceCompactSnapshotV2; metrics: ScinceMetric[]; urban: ScincePrepared['urban']; custodian: string; acquiredAt: string }, t: IntelligenceTasking, evaluations: ReadonlyMap<string, SourceEvaluation | null>, now = new Date()): ScincePrepared {
  if (!isScinceCompactSnapshotV2(input.snapshot) || input.snapshot.projectBinding.projectId !== t.project_id || input.snapshot.geographyBinding.geographyId !== t.bindings.geography_id) contractError();
  input.metrics.forEach(assertScinceMetric); if (input.metrics.length > 5000 || new Set(input.metrics.map(m => m.code)).size !== input.metrics.length) contractError();
  const selected = selectScinceMetricCodes(t, input.metrics), original = { snapshot: input.snapshot, urban: input.urban }, originalHash = inegiDigest(original);
  const records: CurationRecord[] = input.metrics.map(metric => {
    const ref = scinceMetricRef(metric.code), hasValue = metric.value !== null || metric.categories !== null && metric.coverage.available > 0;
    return { id: ref, source_class: 'INDICADOR_CENSAL_CONTEXTO_2020', source_record_ref: ref, original_ref: 'original:' + ref, original_sha256: inegiDigest({ metric, source: originalHash }),
      observation: { summary: metric.label + ' · referencia estadística 2020, no observación actual.', category: metric.source, place_label: null, occurred_on: null }, evaluation: structuredClone(evaluations.get(ref) ?? null),
      eligibility: { temporal: t.payload.cutoff_date >= '2020-12-31' ? 'IN_SCOPE' : 'OUT_OF_SCOPE', spatial: hasValue && metric.level !== 'MIXED' ? 'IN_SCOPE' : 'UNKNOWN', thematic: selected.includes(metric.code) ? 'IN_SCOPE' : 'OUT_OF_SCOPE', requires_coordinates: false, coordinates_verified: false },
      relevance: { level: 'MEDIA', rationale: 'Selección determinista de indicador pertinente al tasking; requiere evaluación humana independiente.', relevant: selected.includes(metric.code) }, family: null };
  });
  const batch: CurationBatch = { capture: inegiCapture(t, 'SCINCE', input.custodian, original, input.acquiredAt, records.length > 0), records, date_policy: { basis: 'NOT_APPLICABLE', required: false, minimum: null, cutoff: null, rationale: 'Año censal/entorno 2020, separado de fecha del hecho y corte operativo C5i.' } };
  assertCurationBatch(batch, now); return { source: 'SCINCE', snapshot: structuredClone(input.snapshot), urban: structuredClone(input.urban), binding: inegiBinding(t), batch, metrics: structuredClone(input.metrics), selected_codes: selected };
}
