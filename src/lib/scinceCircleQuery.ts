import 'server-only';
import { buildCanonicalProjectGeography } from '@/utils/canonicalProjectGeography';
import { buildScinceReviewView, decodeScinceCompactObservation } from '@/utils/scinceCompactSnapshot';
import { resolveInegiMultiunit } from './inegiMultiunitResolver';
import { INEGI_TERRITORIAL_SOURCE_ID, type InegiTerritorialResult } from './inegiTerritorialResolver';
import type { ScinceReviewView, ScinceCompactSnapshotV2 } from '@/types/scinceCompactSnapshot';

export type ScinceCircleResult = InegiTerritorialResult & {
  circle?: ScinceReviewView;
  officialSnapshot?: ScinceCompactSnapshotV2;
  contextUnits?: Array<{ level: 'AGEB' | 'MANZANA'; sourceRowKey: string; relationToAnalysis: string;
    population: number | null; housing: number | null; sourceReference: string }>;
};

/** Official census context for an explicit coverage circle; never silently use a point or default radius. */
export async function queryScinceCircle(lat: number, lng: number, radiusMeters: number, projectId = 'public-territorial-query', source?: Parameters<typeof resolveInegiMultiunit>[2]): Promise<ScinceCircleResult> {
  const acquiredAt = new Date().toISOString();
  const query = `${lat},${lng},${radiusMeters}`;
  const integrity: InegiTerritorialResult['epistemicIntegrity'] = {
    sourceId: INEGI_TERRITORIAL_SOURCE_ID, providerId: 'INEGI', providerName: 'INEGI Censo 2020', sourceType: 'INEGI_TERRITORIAL_CPV2020',
    acquisitionMode: 'OBSERVED', acquisitionStatus: 'FAILED', semanticRole: 'OBSERVATION', validationStatus: 'UNREVIEWED',
    isSimulated: false, isDerived: false, isConnectivityOnly: false, observedAt: null, acquiredAt,
    generatedAt: null, sourceReference: 'local-postgis:inegi-territorial:circle', sourceUrl: null,
    rawSourceReference: null, query, resultCount: 0, geolocationSource: 'EXPLICIT_COLONY_CENTROID_AND_RADIUS', traceabilityId: null, lineage: [],
  };
  const failed = (error: string): ScinceCircleResult => ({ exito: false, status: 'FAILED', error, coordenadas: query, epistemicIntegrity: integrity });
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 80 || Math.abs(lng) > 180 ||
      !Number.isFinite(radiusMeters) || radiusMeters <= 0 || radiusMeters > 100000 || !projectId.trim()) return failed('SCINCE_CIRCLE_INVALID');
  const geography = buildCanonicalProjectGeography({ projectId, type: 'INDIVIDUAL', points: [{ lat, lng }], now: 1 });
  if (!geography) return failed('SCINCE_CIRCLE_INVALID');
  const result = await resolveInegiMultiunit(projectId, geography, source, {
    version: 'SCINCE_RADIUS_CONFIG_V1', governanceReference: 'EXPLICIT_COLONY_COVERAGE_V1',
    individualBaseRadiusMeters: radiusMeters, lineContextExpansionMeters: 0, polygonContextExpansionMeters: 0,
  });
  if (!result.success) return failed(result.code);
  if (result.observation.schemaVersion !== 'SCINCE_COMPACT_SNAPSHOT_V2') return failed('SCINCE_CIRCLE_CONTRACT_INVALID');
  const snapshot = result.observation;
  const circle = buildScinceReviewView(snapshot);
  const contextUnits = snapshot.observations.filter(row => row.usage !== 'ENUMERATION_ONLY').map(row => {
    const observations = decodeScinceCompactObservation(row);
    const population = observations.find(value => value.variableCode === 'POBTOT');
    const housing = observations.find(value => value.variableCode === 'VIVTOT');
    return { level: row.geographicLevel, sourceRowKey: row.sourceRowKey, relationToAnalysis: row.relationToAnalysis,
      population: typeof population?.typedValue === 'number' ? population.typedValue : null,
      housing: typeof housing?.typedValue === 'number' ? housing.typedValue : null,
      sourceReference: `dataset:${snapshot.datasetIdentity.datasetId};unit:${row.sourceRowKey}` };
  });
  const value = (code: string) => {
    const indicator = circle.aggregateIndicators.find(item => item.code === code);
    return indicator?.status === 'ADMISSIBLE' && indicator.value !== null ? String(indicator.value) : 'No agregable';
  };
  return {
    exito: true, status: 'OBSERVED', coordenadas: query, circle, officialSnapshot: snapshot, contextUnits,
    poblacionTotal: value('POBTOT'), viviendasTotales: value('VIVTOT'), viviendasHabitadas: value('VIVPAR_HAB'), viviendasDeshabitadas: value('VIVPAR_DES'),
    gradoMarginacion: 'No disponible en esta fuente',
    epistemicIntegrity: { ...integrity, acquisitionStatus: 'ACQUIRED', resultCount: circle.unitCount,
      sourceReference: `dataset:${snapshot.datasetIdentity.datasetId};year:2020;release:${snapshot.releaseIdentity.releaseId}`,
      sourceUrl: circle.provenanceSummary.censusSourceUrl, rawSourceReference: snapshot.audit.contentFingerprint },
  };
}
