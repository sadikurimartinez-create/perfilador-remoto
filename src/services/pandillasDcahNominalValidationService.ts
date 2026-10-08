import 'server-only';
import { createPandillasDcahCatalogService } from './pandillasDcahCatalogService';
import { prepareNominalTerritoryRevision } from './institutionalGangBoundary';
import { assertPendingNominalAssociations } from '@/types/pandillasInfluenceZones';

type PreparationInput = Parameters<typeof prepareNominalTerritoryRevision>[0];
type Catalog = Pick<ReturnType<typeof createPandillasDcahCatalogService>, 'resolveSettlement'>;
export type NominalCanonicalValidationError = 'INVALID_REQUEST' | 'IDENTITY_CONFLICT' | 'NOT_FOUND'
  | 'AMBIGUOUS' | 'VERSION_CONFLICT' | 'HISTORY_CONFLICT' | 'UNACCREDITED_SOURCE_REQUIRED' | 'CATALOG_UNAVAILABLE';
export type NominalCanonicalValidationResult =
  | { status: 'VALIDATED'; preparation: ReturnType<typeof prepareNominalTerritoryRevision> }
  | { status: NominalCanonicalValidationError };
/** Internal, isolated and not connected to any route/writer.
 * previous, actor/time/version context MUST come from an authorized server read.
 * This adapter grants no access and performs no writes. Names/types from proposed
 * data are never authoritative. SQL release accreditation remains unavailable.
 */
export async function validateCanonicalNominalTerritory(
  input: PreparationInput, catalog?: Catalog,
): Promise<NominalCanonicalValidationResult> {
  try {
    assertPendingNominalAssociations(input.previous,input.masterGangId);
    assertPendingNominalAssociations(input.proposed,input.masterGangId);
  } catch { return {status:'INVALID_REQUEST'}; }
  if (input.expectedUpdatedAt !== input.actualUpdatedAt
    || input.expectedContentRevision !== (input.previous?.contentRevision ?? 0)) return {status:'VERSION_CONFLICT'};
  const previous = input.previous?.items ?? [];
  if (previous.some(old => !input.proposed.items.some(item => item.associationId === old.associationId))) return {status:'HISTORY_CONFLICT'};
  // Never turn caller versions or fingerprints into an accredited SQL release.
  if (input.proposed.items.some(item => item.datasetVersionId !== undefined || item.sourceFingerprint !== undefined
    || item.categoryCatalogVersion !== undefined || item.provenance.datasetAccreditationStatus !== 'UNACCREDITED'
    || item.provenance.transformationProvenanceStatus !== 'UNKNOWN')) return {status:'UNACCREDITED_SOURCE_REQUIRED'};
  const reader = catalog ?? createPandillasDcahCatalogService();
  const cache = new Map<string, Awaited<ReturnType<Catalog['resolveSettlement']>>>();
  const proposed = structuredClone(input.proposed);
  for (const item of proposed.items) {
    const old = previous.find(value => value.associationId === item.associationId);
    // Retirements reference the canonical historical association, not a new
    // territorial selection. Never erase/rewrite its snapshot from today's catalog.
    if (item.lifecycleStatus === 'RETIRED') {
      if (!old || item.cvegeo !== old.cvegeo || item.municipalityCode !== old.municipalityCode
        || item.settlementName !== old.settlementName || item.originalSettlementType !== old.originalSettlementType
        || item.categoryCode !== old.categoryCode || item.operatorDocumentaryBasis !== old.operatorDocumentaryBasis
        || JSON.stringify(item.documentaryReference) !== JSON.stringify(old.documentaryReference)) return {status:'HISTORY_CONFLICT'};
      item.provenance = structuredClone(old.provenance);
      item.declaredSource = structuredClone(old.declaredSource);
      continue;
    }
    const key = item.cvegeo;
    let result = cache.get(key);
    if (!result) {
      try { result = await reader.resolveSettlement({cvegeo:item.cvegeo,municipalityCode:item.municipalityCode}); }
      catch { return {status:'CATALOG_UNAVAILABLE'}; }
      cache.set(key,result);
    }
    if (result.status !== 'RESOLVED') {
      return {status:result.status === 'NOT_FOUND' ? 'NOT_FOUND' : result.status === 'AMBIGUOUS' ? 'AMBIGUOUS'
        : result.status === 'INVALID_REFERENCE' ? 'IDENTITY_CONFLICT'
        : result.status === 'VERSION_CONFLICT' ? 'VERSION_CONFLICT' : 'CATALOG_UNAVAILABLE'};
    }
    const row = result.value;
    if (row.cvegeo !== item.cvegeo || row.municipalityCode !== item.municipalityCode) return {status:'IDENTITY_CONFLICT'};
    if (row.provenance.status !== 'UNACCREDITED' || row.provenance.datasetVersionId !== null || row.provenance.packageSha256 !== null
      || row.analysisEligibility !== 'BLOCKED' || row.visualizationEligibility !== 'BLOCKED') return {status:'UNACCREDITED_SOURCE_REQUIRED'};
    if (old && JSON.stringify(old) === JSON.stringify(item)) {
      // An unchanged historical snapshot is retained; current nominal resolution
      // verifies identity, not permission to silently refresh the stored snapshot.
      continue;
    }
    item.settlementName = row.name;
    item.originalSettlementType = row.originalSettlementType;
    item.declaredSource = {product:'DCAH',relation:row.provenance.relation};
    item.provenance = {
      datasetAccreditationStatus:'UNACCREDITED',transformationProvenanceStatus:'UNKNOWN',
      nominalEvidence:'Resolved by server from public.dcah_asentamientos_2025_ags',
      limitations:'SQL release not cryptographically bound to source ZIP; no institutional spatial or report eligibility',
    };
  }
  try {
    const preparation = prepareNominalTerritoryRevision({...input,proposed});
    return {status:'VALIDATED',preparation};
  } catch { return {status:'INVALID_REQUEST'}; }
}
