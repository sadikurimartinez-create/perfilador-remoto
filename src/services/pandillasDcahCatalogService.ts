import 'server-only';
import { getPool } from '@/lib/db';
import { resolveInegiGaiaAguascalientesMunicipalityCode } from '@/lib/incidenceMunicipalityBoundaryProvider';
import { DCAH_2025_PACKAGE_SHA256, DCAH_2025_QUARANTINED_CVEGEOS, isStructurallyValidDcahIdentity } from '@/types/pandillasInfluenceZones';

/** Internal diagnostic reader. Callers must enforce institutional authorization separately.
 * No persisted version/hash exists in this table: this service cannot admit production geometry.
 */
export type DcahCatalogError = 'INVALID_REFERENCE' | 'NOT_FOUND' | 'NO_COVERAGE' | 'VERSION_CONFLICT' | 'AMBIGUOUS' | 'GEOMETRY_QUARANTINED' | 'INVALID_GEOMETRY' | 'PROVENANCE_UNACCREDITED' | 'TECHNICAL_PREVIEW_BLOCKED' | 'TECHNICAL_FAILURE';
export type DcahTopologyStatus = 'UNVERIFIED' | 'VALID' | 'INVALID';
/** Observations, not grants. No accredited release or institutional approval is configured. */
export interface DcahEligibilityStates {
  topologyStatus: { original: DcahTopologyStatus; operational: DcahTopologyStatus };
  datasetAccreditationStatus: 'UNACCREDITED';
  transformationProvenanceStatus: 'UNKNOWN';
  visualizationEligibility: 'BLOCKED';
  analysisEligibility: 'BLOCKED';
  institutionalReviewStatus: 'PENDING';
}
export type DcahReadResult<T> = { status: 'RESOLVED'; value: T } | { status: DcahCatalogError };
export interface DcahReadQuery {
  query(text: string, values: unknown[]): Promise<{ rows: Record<string, unknown>[] }>;
}
export interface DcahSettlement extends DcahEligibilityStates {
  cvegeo: string;
  municipalityCode: string;
  name: string;
  originalSettlementType: string | null;
  updatedAtSource: string | null;
  institution: string | null;
  provenance: {
    status: 'UNACCREDITED';
    relation: 'public.dcah_asentamientos_2025_ags';
    datasetVersionId: null;
    packageSha256: null;
  };
  /** Compatibility fields only; use the independent states for decisions. */
  geometryEligible: false;
  geometryStatus: 'UNVERIFIED';
  /** A warning about another artifact, NOT a version attribution to this row. */
  knownPackageException?: { packageSha256: string; cause: 'Ring Self-intersection'; tableVersionMatch: 'NOT_VERIFIED' };
}
export interface DcahPage { items: DcahSettlement[]; nextAfterCvegeo: string | null }
const municipalityNames = ['Aguascalientes','Asientos','Calvillo','Cosío','Jesús María','Pabellón de Arteaga','Rincón de Romos','San José de Gracia','Tepezalá','El Llano','San Francisco de los Romo'];
/** Reuses the existing municipality resolver; no network call or coverage assertion. */
export function listPandillasDcahMunicipalities(): { code: string; name: string }[] {
  return municipalityNames.map(name => {
    const code = resolveInegiGaiaAguascalientesMunicipalityCode(name);
    if (!code) throw new Error('DCAH_MUNICIPALITY_CATALOG_UNAVAILABLE');
    return { code, name };
  });
}
const validMunicipality = (v: unknown): v is string => typeof v === 'string' && /^(00[1-9]|01[01])$/.test(v);
const object = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const exact = (v: Record<string, unknown>, allowed: string[]) => Object.keys(v).every(k => allowed.includes(k));
const nullableText = (v: unknown) => v === null ? null : typeof v === 'string' ? v : undefined;
function topology(row: Record<string, unknown>, prefix: 'original' | 'operational'): DcahTopologyStatus {
  const valid = row[`${prefix}_valid`];
  const empty = row[`${prefix}_empty`];
  const srid = row[`${prefix}_srid`];
  const type = row[`${prefix}_type`];
  if (valid === false || empty === true || srid !== undefined && srid !== null && srid !== 4326
    || type !== undefined && type !== null && !['ST_Polygon', 'ST_MultiPolygon'].includes(String(type))) return 'INVALID';
  return valid === true && empty === false && srid === 4326 && ['ST_Polygon', 'ST_MultiPolygon'].includes(String(type)) ? 'VALID' : 'UNVERIFIED';
}
function projectRow(row: Record<string, unknown>): DcahSettlement | null {
  if (!isStructurallyValidDcahIdentity(row.cvegeo,row.cve_mun) || row.cve_ent !== '01' || typeof row.nom_asen !== 'string' || !row.nom_asen.trim()
    || nullableText(row.tipo) === undefined || nullableText(row.fecha_act) === undefined || nullableText(row.institucio) === undefined) return null;
  const cvegeo = row.cvegeo as string;
  return {
    cvegeo, municipalityCode: row.cve_mun as string, name: row.nom_asen,
    originalSettlementType: row.tipo as string | null, updatedAtSource: row.fecha_act as string | null, institution: row.institucio as string | null,
    provenance: { status: 'UNACCREDITED', relation: 'public.dcah_asentamientos_2025_ags', datasetVersionId: null, packageSha256: null },
    geometryEligible: false, geometryStatus: 'UNVERIFIED',
    topologyStatus: { original: topology(row, 'original'), operational: topology(row, 'operational') },
    datasetAccreditationStatus: 'UNACCREDITED', transformationProvenanceStatus: 'UNKNOWN',
    visualizationEligibility: 'BLOCKED', analysisEligibility: 'BLOCKED', institutionalReviewStatus: 'PENDING',
    ...(DCAH_2025_QUARANTINED_CVEGEOS.includes(cvegeo) ? {knownPackageException:{packageSha256:DCAH_2025_PACKAGE_SHA256,cause:'Ring Self-intersection' as const,tableVersionMatch:'NOT_VERIFIED' as const}} : {}),
  };
}
const columns = 'cvegeo, cve_ent, cve_mun, nom_asen, tipo, fecha_act, institucio';
/** SQL identifiers are fixed; all caller input is bound. No writes or implicit repairs. */
export const DCAH_LIST_SQL = `SELECT ${columns}, count(*) OVER (PARTITION BY cvegeo) AS identity_count
FROM public.dcah_asentamientos_2025_ags
WHERE cve_mun = $1 AND ($2::text IS NULL OR cvegeo > $2)
ORDER BY cvegeo ASC LIMIT $3`;
export const DCAH_RESOLVE_SQL = `SELECT ${columns}, ST_SRID(geom) AS original_srid,
ST_SRID(geom_operativa) AS operational_srid, ST_IsValid(geom) AS original_valid,
ST_IsValid(geom_operativa) AS operational_valid, ST_IsEmpty(geom) AS original_empty,
ST_IsEmpty(geom_operativa) AS operational_empty,
ST_GeometryType(geom) AS original_type, ST_GeometryType(geom_operativa) AS operational_type
FROM public.dcah_asentamientos_2025_ags WHERE cvegeo = $1 LIMIT 2`;
/** Fixed full-geometry serialization prepared for a future accredited reader; not executed here.
 * Original and operational geometries remain separate. Never substitute repaired operational data.
 */
export const DCAH_FULL_GEOMETRY_SQL = `SELECT ST_AsGeoJSON(geom, 15) AS original_geometry,
ST_AsGeoJSON(geom_operativa, 15) AS operational_geometry
FROM public.dcah_asentamientos_2025_ags WHERE cvegeo = $1 LIMIT 2`;

export function createPandillasDcahCatalogService(query?: DcahReadQuery) {
  const read = (sql: string, values: unknown[]) => (query ?? getPool()).query(sql,values);
  async function listSettlements(input: unknown): Promise<DcahReadResult<DcahPage>> {
    if (!object(input) || !exact(input,['municipalityCode','limit','afterCvegeo','datasetVersionId']) || !validMunicipality(input.municipalityCode)
      || !Number.isSafeInteger(input.limit) || (input.limit as number)<1 || (input.limit as number)>100
      || input.afterCvegeo !== undefined && !isStructurallyValidDcahIdentity(input.afterCvegeo,input.municipalityCode)) return {status:'INVALID_REFERENCE'};
    if (Object.hasOwn(input,'datasetVersionId')) return {status:'VERSION_CONFLICT'};
    try {
      const result = await read(DCAH_LIST_SQL,[input.municipalityCode,input.afterCvegeo ?? null,(input.limit as number)+1]);
      if (!result.rows.length) {
        // Empty later pages do not imply absence of municipal coverage.
        if (input.afterCvegeo !== undefined) return {status:'RESOLVED',value:{items:[],nextAfterCvegeo:null}};
        return {status:'NO_COVERAGE'};
      }
      const items: DcahSettlement[]=[]; const seen=new Set<string>();
      for (const row of result.rows) {
        if (Number(row.identity_count)!==1) return {status:'AMBIGUOUS'};
        const item=projectRow(row);
        if (!item || item.municipalityCode!==input.municipalityCode || input.afterCvegeo !== undefined && item.cvegeo <= (input.afterCvegeo as string)
          || items.length && item.cvegeo <= items[items.length-1].cvegeo) return {status:'TECHNICAL_FAILURE'};
        if (seen.has(item.cvegeo)) return {status:'AMBIGUOUS'};
        seen.add(item.cvegeo);items.push(item);
      }
      const more=items.length>(input.limit as number); const page=items.slice(0,input.limit as number);
      return {status:'RESOLVED',value:{items:page,nextAfterCvegeo:more ? page[page.length-1].cvegeo : null}};
    } catch { return {status:'TECHNICAL_FAILURE'}; }
  }
  async function resolveSettlement(input: unknown): Promise<DcahReadResult<DcahSettlement>> {
    if (!object(input) || !exact(input,['cvegeo','municipalityCode','datasetVersionId']) || !isStructurallyValidDcahIdentity(input.cvegeo,input.municipalityCode)) return {status:'INVALID_REFERENCE'};
    if (Object.hasOwn(input,'datasetVersionId')) return {status:'VERSION_CONFLICT'};
    try {
      const {rows}=await read(DCAH_RESOLVE_SQL,[input.cvegeo]);
      if (!rows.length) return {status:'NOT_FOUND'};
      if (rows.length!==1) return {status:'AMBIGUOUS'};
      const item=projectRow(rows[0]);
      return item && item.cvegeo===input.cvegeo && item.municipalityCode===input.municipalityCode ? {status:'RESOLVED',value:item} : {status:'TECHNICAL_FAILURE'};
    } catch { return {status:'TECHNICAL_FAILURE'}; }
  }
  /** Reserved internal diagnostic operation. Fail closed: this service has no
   * authorized, isolated preview consumer. Never serialize or return geometries.
   * Client flags cannot enable it; a future institutional integration is required.
   */
  async function getTechnicalPreview(input: unknown): Promise<DcahReadResult<never>> {
    const resolved=await resolveSettlement(input);
    if (resolved.status!=='RESOLVED') return resolved;
    if (resolved.value.topologyStatus.operational === 'INVALID') return {status:'INVALID_GEOMETRY'};
    return {status:'TECHNICAL_PREVIEW_BLOCKED'};
  }
  async function getEligibleGeometry(input: unknown): Promise<DcahReadResult<never>> {
    const resolved=await resolveSettlement(input);
    if (resolved.status!=='RESOLVED') return resolved;
    // Original validity and historical transformation are separate observations.
    // Even a valid operational shape cannot bypass version/review/access gates.
    if (resolved.value.topologyStatus.operational === 'INVALID') return {status:'INVALID_GEOMETRY'};
    return {status:'PROVENANCE_UNACCREDITED'};
  }
  return {listMunicipalities:listPandillasDcahMunicipalities,listSettlements,resolveSettlement,getEligibleGeometry,getTechnicalPreview};
}
