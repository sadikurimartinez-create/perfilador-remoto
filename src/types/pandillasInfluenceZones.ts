/** Provisional ADR-027.3 structural contract. No authorization, catalog lookup or spatial admission. */
export const INFLUENCE_ZONES_SCHEMA_VERSION = 'PANDILLAS_INFLUENCE_ZONES_V1' as const;
export type InfluenceCategoryCode = 'ORIGEN' | 'RINA_CONFLICTO_DOCUMENTADO' | 'DIVERSION_CONVIVENCIA' | 'REUNION' | 'OTRA_APROBADA';
export type InfluenceReviewStatus = 'PENDING' | 'VALIDATED' | 'REJECTED' | 'RETIRED';
/** UNVERIFIED is the R4-E structural vocabulary, corresponding to ADR NOT_VERIFIED. */
export type InfluenceGeometryStatus = 'VALID' | 'QUARANTINED' | 'UNVERIFIED';
export const DCAH_2025_PACKAGE_SHA256 = 'f97573fe50a02254aa2ac781bfeba875ac6309cf4e89c4c1933e1a21e8b969a6';
/** Evidence for this artifact only; never use this list to infer eligibility of other records/versions. */
export const DCAH_2025_QUARANTINED_CVEGEOS: readonly string[] = Object.freeze(['0100502450001', '0100700010003']);
export interface InfluenceDocumentaryBasis {
  documentId: string;
  documentVersion: string;
  locator: string;
  rationale: string;
}
export interface InfluenceValidation {
  institutionalUserId: string;
  validatedAt: number;
  decisionReference: string;
}
export interface InfluenceRadiusConfigurationRef {
  configurationId: string;
  version: string;
  approvalReference: string;
}
export interface DocumentedInfluenceZone {
  zoneReferenceId: string;
  masterGangId: string;
  cvegeo: string;
  municipalityCode: string;
  datasetVersionId: string;
  originalSettlementType: string;
  categoryCode: InfluenceCategoryCode;
  categoryCatalogVersion: string;
  documentaryBasis: InfluenceDocumentaryBasis;
  registeredAt: number;
  reviewStatus: InfluenceReviewStatus;
  validation?: InfluenceValidation;
  radiusConfigurationRef?: InfluenceRadiusConfigurationRef;
}
export interface DocumentedInfluenceZones {
  schemaVersion: typeof INFLUENCE_ZONES_SCHEMA_VERSION;
  contentRevision: number;
  items: DocumentedInfluenceZone[];
}
/** Optional proposed projection only; deliberately not integrated into GangEntity. */
export interface PandillasInfluenceZonesProjection {
  zonasInfluenciaDocumentadas?: DocumentedInfluenceZones;
}
/** Catalog metadata is representable but is not trusted client authority. */
export interface InfluenceGeometryRestriction {
  cvegeo: string;
  datasetVersionId: string;
  geometryStatus: InfluenceGeometryStatus;
  reason?: string;
}
const object = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const text = (v: unknown): v is string => typeof v === 'string' && v.length > 0 && v.trim() === v;
const timestamp = (v: unknown): v is number => Number.isSafeInteger(v) && (v as number) >= 0;
function keys(v: Record<string, unknown>, allowed: string[]): boolean {
  return Object.keys(v).every(k => allowed.includes(k));
}
function requireContract(ok: boolean, code: string): asserts ok {
  if (!ok) throw new Error(code);
}
/** Structural composition only: does NOT establish existence, uniqueness in DCAH or permission. */
export function isStructurallyValidDcahIdentity(cvegeo: unknown, municipalityCode: unknown): boolean {
  return typeof cvegeo === 'string' && /^01\d{11}$/.test(cvegeo)
    && typeof municipalityCode === 'string' && /^(00[1-9]|01[01])$/.test(municipalityCode)
    && cvegeo.slice(2, 5) === municipalityCode;
}
export function assertDocumentedInfluenceZone(value: unknown, masterGangId: string): asserts value is DocumentedInfluenceZone {
  requireContract(object(value), 'INFLUENCE_ZONE_INVALID');
  requireContract(keys(value, ['zoneReferenceId','masterGangId','cvegeo','municipalityCode','datasetVersionId','originalSettlementType','categoryCode','categoryCatalogVersion','documentaryBasis','registeredAt','reviewStatus','validation','radiusConfigurationRef']), 'INFLUENCE_ZONE_UNKNOWN_FIELD');
  requireContract(text(masterGangId) && value.masterGangId === masterGangId && text(value.zoneReferenceId), 'INFLUENCE_ZONE_MASTER_ID_INVALID');
  requireContract(isStructurallyValidDcahIdentity(value.cvegeo, value.municipalityCode), 'INFLUENCE_ZONE_DCAH_ID_INVALID');
  requireContract(text(value.datasetVersionId) && text(value.categoryCatalogVersion) && text(value.originalSettlementType), 'INFLUENCE_ZONE_VERSION_OR_TYPE_MISSING');
  requireContract(['ORIGEN','RINA_CONFLICTO_DOCUMENTADO','DIVERSION_CONVIVENCIA','REUNION','OTRA_APROBADA'].includes(value.categoryCode as string), 'INFLUENCE_ZONE_CATEGORY_INVALID');
  const b = value.documentaryBasis;
  requireContract(object(b) && keys(b, ['documentId','documentVersion','locator','rationale']) && ['documentId','documentVersion','locator','rationale'].every(k => text(b[k])), 'INFLUENCE_ZONE_BASIS_INVALID');
  requireContract(timestamp(value.registeredAt) && ['PENDING','VALIDATED','REJECTED','RETIRED'].includes(value.reviewStatus as string), 'INFLUENCE_ZONE_REVIEW_INVALID');
  if (value.reviewStatus === 'PENDING') {
    requireContract(!Object.hasOwn(value, 'validation'), 'INFLUENCE_ZONE_PREMATURE_VALIDATION');
  } else {
    const v = value.validation;
    requireContract(object(v) && keys(v, ['institutionalUserId','validatedAt','decisionReference']) && text(v.institutionalUserId) && timestamp(v.validatedAt) && v.validatedAt >= value.registeredAt && text(v.decisionReference), 'INFLUENCE_ZONE_DECISION_METADATA_REQUIRED');
  }
  if (Object.hasOwn(value, 'radiusConfigurationRef')) {
    const r = value.radiusConfigurationRef;
    requireContract(object(r) && keys(r, ['configurationId','version','approvalReference']) && ['configurationId','version','approvalReference'].every(k => text(r[k])), 'INFLUENCE_ZONE_RADIUS_REFERENCE_INVALID');
  }
}
/** Version/localizer identify the canonical documentary basis; rationale is not its identity. */
function activeKey(z: DocumentedInfluenceZone): string {
  return JSON.stringify([z.masterGangId,z.datasetVersionId,z.cvegeo,z.categoryCode,z.categoryCatalogVersion,z.documentaryBasis.documentId,z.documentaryBasis.documentVersion,z.documentaryBasis.locator]);
}
export function assertDocumentedInfluenceZones(value: unknown, masterGangId: string): asserts value is DocumentedInfluenceZones | undefined {
  if (value === undefined) return;
  requireContract(object(value) && keys(value, ['schemaVersion','contentRevision','items']), 'INFLUENCE_ZONES_INVALID');
  requireContract(value.schemaVersion === INFLUENCE_ZONES_SCHEMA_VERSION && timestamp(value.contentRevision) && Array.isArray(value.items), 'INFLUENCE_ZONES_VERSION_INVALID');
  const ids = new Set<string>(); const active = new Set<string>();
  for (const item of value.items) {
    assertDocumentedInfluenceZone(item, masterGangId);
    requireContract(!ids.has(item.zoneReferenceId), 'INFLUENCE_ZONE_REFERENCE_DUPLICATE'); ids.add(item.zoneReferenceId);
    if (item.reviewStatus === 'PENDING' || item.reviewStatus === 'VALIDATED') {
      const key = activeKey(item);
      requireContract(!active.has(key), 'INFLUENCE_ZONE_ACTIVE_DUPLICATE'); active.add(key);
    }
  }
}
/** Does not trust VALID as a grant or compute geometryEligible. Server must reconstruct it. */
export function assertInfluenceGeometryRestriction(value: unknown): asserts value is InfluenceGeometryRestriction {
  requireContract(object(value) && keys(value, ['cvegeo','datasetVersionId','geometryStatus','reason']), 'INFLUENCE_GEOMETRY_METADATA_INVALID');
  requireContract(typeof value.cvegeo === 'string' && isStructurallyValidDcahIdentity(value.cvegeo, value.cvegeo.slice(2,5)) && text(value.datasetVersionId), 'INFLUENCE_GEOMETRY_ID_INVALID');
  requireContract(['VALID','QUARANTINED','UNVERIFIED'].includes(value.geometryStatus as string), 'INFLUENCE_GEOMETRY_STATUS_INVALID');
  requireContract(!Object.hasOwn(value, 'reason') || text(value.reason), 'INFLUENCE_GEOMETRY_REASON_INVALID');
  requireContract(value.geometryStatus !== 'QUARANTINED' || text(value.reason), 'INFLUENCE_GEOMETRY_REASON_REQUIRED');
}

/** Separate pending nominal contract. Structural validation never proves accreditation,
 * catalog existence, server authorship, authorization or eligibility. No persistence.
 */
export const NOMINAL_ASSOCIATIONS_SCHEMA_VERSION = 'PANDILLAS_NOMINAL_ASSOCIATIONS_V1' as const;
export interface PendingNominalAssociation {
  associationId: string;
  masterGangId: string;
  municipalityCode: string;
  cvegeo: string;
  settlementName: string;
  originalSettlementType: string | null;
  categoryCode: InfluenceCategoryCode;
  categoryCatalogVersion?: string;
  operatorDocumentaryBasis: string;
  documentaryReference?: { documentId: string; documentVersion: string; locator: string };
  reviewStatus: 'PENDING';
  declaredSource: { product: 'DCAH'; relation: 'public.dcah_asentamientos_2025_ags' };
  datasetVersionId?: string;
  sourceFingerprint?: { algorithm: 'SHA-256'; value: string; scope: string };
  createdAt: number;
  createdBy: string;
  updatedAt: number;
  updatedBy: string;
  contentRevision: number;
  lifecycleStatus: 'ACTIVE' | 'RETIRED';
  retirement?: { retiredAt: number; retiredBy: string; reason: string };
  provenance: {
    datasetAccreditationStatus: 'UNACCREDITED' | 'ACCREDITED';
    transformationProvenanceStatus: 'UNKNOWN' | 'DOCUMENTED' | 'VERIFIED' | 'NOT_APPLICABLE';
    nominalEvidence: string;
    limitations: string;
  };
  visualizationEligibility: 'BLOCKED';
  analysisEligibility: 'BLOCKED';
  reportEligibility: 'BLOCKED';
}
export interface PendingNominalAssociations {
  schemaVersion: typeof NOMINAL_ASSOCIATIONS_SCHEMA_VERSION;
  contentRevision: number;
  items: PendingNominalAssociation[];
}
export interface PandillasPendingNominalAssociationsProjection {
  asociacionesTerritorialesNominalesPendientes?: PendingNominalAssociations;
}
export interface NominalAssociationRevisionRecord {
  previous: PendingNominalAssociation;
  actorInstitutionalUserId: string;
  recordedAt: number;
  reason: string;
  auditCorrelationId: string;
}
export interface NominalAssociationPromotionReference {
  associationId: string;
  sourceContentRevision: number;
  zoneReferenceId: string;
  decisionReference: string;
}
const nominalFields = ['associationId','masterGangId','municipalityCode','cvegeo','settlementName',
  'originalSettlementType','categoryCode','categoryCatalogVersion','operatorDocumentaryBasis',
  'documentaryReference','reviewStatus','declaredSource','datasetVersionId','sourceFingerprint',
  'createdAt','createdBy','updatedAt','updatedBy','contentRevision','lifecycleStatus','retirement',
  'provenance','visualizationEligibility','analysisEligibility','reportEligibility'];
export function assertPendingNominalAssociation(value: unknown, masterGangId: string): asserts value is PendingNominalAssociation {
  requireContract(object(value) && keys(value,nominalFields), 'NOMINAL_ASSOCIATION_FIELDS_INVALID');
  requireContract(text(masterGangId) && value.masterGangId === masterGangId && text(value.associationId), 'NOMINAL_ASSOCIATION_ID_INVALID');
  requireContract(isStructurallyValidDcahIdentity(value.cvegeo,value.municipalityCode), 'NOMINAL_ASSOCIATION_TERRITORY_INVALID');
  requireContract(text(value.settlementName) && (value.originalSettlementType === null || text(value.originalSettlementType)), 'NOMINAL_ASSOCIATION_SNAPSHOT_INVALID');
  requireContract(['ORIGEN','RINA_CONFLICTO_DOCUMENTADO','DIVERSION_CONVIVENCIA','REUNION','OTRA_APROBADA'].includes(value.categoryCode as string), 'NOMINAL_ASSOCIATION_CATEGORY_INVALID');
  requireContract(typeof value.operatorDocumentaryBasis === 'string' && value.operatorDocumentaryBasis.trim().length > 0, 'NOMINAL_ASSOCIATION_BASIS_INVALID');
  for (const field of ['categoryCatalogVersion','datasetVersionId']) {
    requireContract(!Object.hasOwn(value,field) || text(value[field]), 'NOMINAL_ASSOCIATION_OPTIONAL_VERSION_INVALID');
  }
  if (Object.hasOwn(value,'documentaryReference')) {
    const d = value.documentaryReference;
    requireContract(object(d) && keys(d,['documentId','documentVersion','locator'])
      && text(d.documentId) && text(d.documentVersion) && text(d.locator), 'NOMINAL_ASSOCIATION_DOCUMENT_INVALID');
  }
  requireContract(value.reviewStatus === 'PENDING' && ['ACTIVE','RETIRED'].includes(value.lifecycleStatus as string), 'NOMINAL_ASSOCIATION_STATE_INVALID');
  const source = value.declaredSource;
  requireContract(object(source) && keys(source,['product','relation']) && source.product === 'DCAH'
    && source.relation === 'public.dcah_asentamientos_2025_ags', 'NOMINAL_ASSOCIATION_SOURCE_INVALID');
  requireContract(timestamp(value.createdAt) && timestamp(value.updatedAt) && value.updatedAt >= value.createdAt
    && text(value.createdBy) && text(value.updatedBy) && timestamp(value.contentRevision), 'NOMINAL_ASSOCIATION_AUDIT_INVALID');
  const p = value.provenance;
  requireContract(object(p) && keys(p,['datasetAccreditationStatus','transformationProvenanceStatus','nominalEvidence','limitations'])
    && ['UNACCREDITED','ACCREDITED'].includes(p.datasetAccreditationStatus as string)
    && ['UNKNOWN','DOCUMENTED','VERIFIED','NOT_APPLICABLE'].includes(p.transformationProvenanceStatus as string)
    && text(p.nominalEvidence) && text(p.limitations), 'NOMINAL_ASSOCIATION_PROVENANCE_INVALID');
  requireContract(p.datasetAccreditationStatus !== 'UNACCREDITED'
    || !Object.hasOwn(value,'datasetVersionId') && !Object.hasOwn(value,'sourceFingerprint'), 'NOMINAL_ASSOCIATION_UNACCREDITED_VERSION');
  requireContract(p.datasetAccreditationStatus !== 'ACCREDITED' || text(value.datasetVersionId), 'NOMINAL_ASSOCIATION_ACCREDITED_VERSION_REQUIRED');
  if (Object.hasOwn(value,'sourceFingerprint')) {
    const f = value.sourceFingerprint;
    requireContract(object(f) && keys(f,['algorithm','value','scope']) && f.algorithm === 'SHA-256'
      && typeof f.value === 'string' && /^[a-f0-9]{64}$/.test(f.value) && text(f.scope), 'NOMINAL_ASSOCIATION_FINGERPRINT_INVALID');
  }
  if (value.lifecycleStatus === 'RETIRED') {
    const r = value.retirement;
    requireContract(object(r) && keys(r,['retiredAt','retiredBy','reason']) && timestamp(r.retiredAt)
      && r.retiredAt >= value.createdAt && r.retiredAt <= value.updatedAt
      && text(r.retiredBy) && text(r.reason), 'NOMINAL_ASSOCIATION_RETIREMENT_REQUIRED');
  } else requireContract(!Object.hasOwn(value,'retirement'), 'NOMINAL_ASSOCIATION_PREMATURE_RETIREMENT');
  requireContract(value.visualizationEligibility === 'BLOCKED' && value.analysisEligibility === 'BLOCKED'
    && value.reportEligibility === 'BLOCKED', 'NOMINAL_ASSOCIATION_ELIGIBILITY_FORBIDDEN');
}
/** Names are snapshots, not identity. Do not treat missing versions as invented releases. */
function nominalActiveKey(item: PendingNominalAssociation): string {
  const d = item.documentaryReference;
  const basis = d ? ['DOCUMENT',d.documentId,d.documentVersion,d.locator]
    : ['DECLARED_TEXT',item.operatorDocumentaryBasis.normalize('NFC').trim()];
  return JSON.stringify([item.masterGangId,item.declaredSource.product,item.declaredSource.relation,
    item.datasetVersionId ?? null,item.municipalityCode,item.cvegeo,item.categoryCode,
    item.categoryCatalogVersion ?? null,basis]);
}
export function assertPendingNominalAssociations(value: unknown, masterGangId: string): asserts value is PendingNominalAssociations | undefined {
  if (value === undefined) return;
  requireContract(object(value) && keys(value,['schemaVersion','contentRevision','items'])
    && value.schemaVersion === NOMINAL_ASSOCIATIONS_SCHEMA_VERSION && timestamp(value.contentRevision)
    && Array.isArray(value.items), 'NOMINAL_ASSOCIATIONS_INVALID');
  const ids = new Set<string>(), active = new Set<string>();
  for (const item of value.items) {
    assertPendingNominalAssociation(item,masterGangId);
    requireContract(!ids.has(item.associationId), 'NOMINAL_ASSOCIATION_ID_DUPLICATE'); ids.add(item.associationId);
    if (item.lifecycleStatus === 'ACTIVE') {
      const key = nominalActiveKey(item);
      requireContract(!active.has(key), 'NOMINAL_ASSOCIATION_ACTIVE_DUPLICATE'); active.add(key);
    }
  }
}
/** Pure revision check, never an authorization or transaction substitute. */
export function assertNominalAssociationRevision(previous: unknown, next: unknown, record: unknown, masterGangId: string): void {
  assertPendingNominalAssociation(previous,masterGangId);
  assertPendingNominalAssociation(next,masterGangId);
  requireContract(next.associationId === previous.associationId && next.createdAt === previous.createdAt
    && next.createdBy === previous.createdBy && next.contentRevision === previous.contentRevision + 1
    && next.updatedAt >= previous.updatedAt, 'NOMINAL_ASSOCIATION_REVISION_CONFLICT');
  requireContract(object(record) && keys(record,['previous','actorInstitutionalUserId','recordedAt','reason','auditCorrelationId'])
    && text(record.actorInstitutionalUserId) && record.actorInstitutionalUserId === next.updatedBy
    && timestamp(record.recordedAt) && record.recordedAt === next.updatedAt
    && text(record.reason) && text(record.auditCorrelationId), 'NOMINAL_ASSOCIATION_HISTORY_REQUIRED');
  // Property ordering must not change structural equality of the historical snapshot.
  const canonical = (v: unknown): string => {
    if (Array.isArray(v)) return '[' + v.map(canonical).join(',') + ']';
    if (object(v)) return '{' + Object.keys(v).sort().map(k => JSON.stringify(k)+':'+canonical(v[k])).join(',') + '}';
    return JSON.stringify(v);
  };
  requireContract(canonical(record.previous) === canonical(previous), 'NOMINAL_ASSOCIATION_HISTORY_MISMATCH');
}
