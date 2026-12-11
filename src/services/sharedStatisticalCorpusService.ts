import 'server-only';
import {readCorpusPages} from '@/modules/incidence-analysis/corpusReadPages';
import { createHash, randomUUID } from 'crypto';
import { getPool } from '@/lib/db';
import { evaluateCrimeDatasetAdmission } from '@/utils/crimeDatasetAdmissionGate';
import { resolveCrimeDatasetCorpusMembership } from '@/utils/crimeDatasetCorpusMembership';
import { normalizeCrimeDatasetCorpusIdentity, type CrimeDatasetCorpusIdentity, type CrimeCorpusInterval } from '@/types/crimeDatasetCorpusIdentity';
import type { CrimeDatasetIdentity } from '@/types/crimeDatasetIdentity';
import { assertDataPeriod, describeTemporalSelection, intersectDataPeriod } from '@/modules/incidence-analysis/temporalSelection';
import { MAX_CORPUS_SOURCES } from '@/modules/incidence-analysis/corpusSelection';
import { AnalysisError } from '@/modules/incidence-analysis/model';
import type { SourceSnapshot } from '@/modules/incidence-analysis/executionTypes';

export type StatisticalConsumer = 'PERFILADOR' | 'PANDILLAS' | 'INCIDENCIA' | 'INUNDACIONES' | 'GEOINT_8';
export type StatisticalSpatialFilter={geometry:unknown;radiusMeters:number};
export type StatisticalCorpusScope={datasetIds:string[];from:string;to:string;geographicReference:string;spatial?:StatisticalSpatialFilter};
export type CorpusBinding = { id: string; name: string; version: string; organization: string; from: string; to: string;
  provenanceStatus: string; coverageStatus?: string; identity: CrimeDatasetIdentity; functionalScope: string; geographicReferences: string[]; incidentTypes: string[] | null; modules: string[] };
const registrySql = `SELECT d.id::text,d.dataset_name AS name,d.dataset_version AS version,d.source_organization AS organization,
  d.temporal_start::text AS "from",d.temporal_end::text AS "to",d.provenance_status AS "provenanceStatus",to_jsonb(d)->>'coverage_status' AS "coverageStatus",
  b.identity,b.functional_scope AS "functionalScope",b.geographic_references AS "geographicReferences",
  b.incident_types AS "incidentTypes",b.modules FROM public.crime_incidence_datasets d
  JOIN public.shared_statistical_bindings b ON b.dataset_id=d.id`;
export function unionIntervals(intervals: CrimeCorpusInterval[]) {
  const merged: CrimeCorpusInterval[] = [];
  for (const i of [...intervals].sort((a,b)=>a.start.localeCompare(b.start)||a.end.localeCompare(b.end))) {
    const last = merged.at(-1);
    if (last && Date.parse(i.start)-Date.parse(last.end)<=86400000) last.end = last.end>i.end?last.end:i.end;
    else merged.push({start:i.start,end:i.end});
  }
  return merged;
}
export function admitSharedCorpus(bindings: CorpusBinding[], scope: {from:string;to:string;geographicReference:string}, queryReference: string): CrimeDatasetCorpusIdentity {
  assertDataPeriod(scope);
  const queryScope = {functionalScope:'INCIDENCIA_DELICTIVA',temporalFilters:{start:scope.from,end:scope.to},incidentTypes:[],geographicReference:scope.geographicReference};
  const resolution = resolveCrimeDatasetCorpusMembership(bindings.map(b=>({datasetId:b.id,datasetName:b.name,datasetVersion:b.version,
    sourceOrganization:b.organization,provenanceStatus:b.provenanceStatus,institutionalRegistryReference:`public.crime_incidence_datasets:${b.id}`,
    temporalStart:b.from,temporalEnd:b.to,functionalScope:b.functionalScope,geographicReferences:b.geographicReferences,incidentTypes:b.incidentTypes})),{...queryScope,temporalFilters:{start:null,end:null}});
  if (resolution.status!=='RESOLVED' || resolution.componentCount!==bindings.length) throw new AnalysisError('CORPUS_NOT_ADMITTED',409);
  for (const b of bindings) {
    const i = b.identity;
    if (!i || i.datasetId!==b.id || i.datasetName!==b.name || i.datasetVersion!==b.version || i.sourceOrganization!==b.organization
      || i.reference!==`public.crime_incidence_datasets:${b.id}` || i.temporalCoverage?.start!==b.from || i.temporalCoverage.end!==b.to
      || i.geographicCoverage?.scopeCompatibility!=='IN_SCOPE' || i.geographicCoverage.status!=='IN_COVERAGE'
      || i.geographicCoverage.geometryReference!==scope.geographicReference
      || !b.geographicReferences.includes(scope.geographicReference) || !evaluateCrimeDatasetAdmission(i).accepted) throw new AnalysisError('CORPUS_NOT_ADMITTED',409);
  }
  const intervals = resolution.eligibleComponents.map(c=>({...c.temporalCoverage,datasetId:c.datasetId}));
  const covered = unionIntervals(intervals);
  return normalizeCrimeDatasetCorpusIdentity({schemaVersion:'ADR02231_CORPUS_V1',components:resolution.eligibleComponents,componentCount:bindings.length,
    sourceType:'POSTGIS',sourceName:'Acervo estadístico institucional compartido',queryScope,
    geographicCoverage:{status:'IN_COVERAGE',scopeCompatibility:'IN_SCOPE',geometryReference:scope.geographicReference},
    temporalCoverage:{componentIntervals:intervals,coveredIntervals:covered,coverageEnvelope:{start:covered[0].start,end:covered.at(-1)!.end},
      coverageContinuity:covered.length===1?'CONTINUOUS':'DISCONTINUOUS',effectiveQueryIntervals:unionIntervals(resolution.eligibleComponents.flatMap(component=>{const interval=intersectDataPeriod(scope,{from:component.temporalCoverage.start,to:component.temporalCoverage.end});return interval?[{start:interval.from,end:interval.to}]:[];}))},
    validationSummary:{status:'VALID',structuralValidationOnly:true,codes:[]},
    lineage:{queryReference,componentReferences:resolution.eligibleComponents.map(c=>({datasetId:c.datasetId,institutionalRegistryReference:c.institutionalRegistryReference}))}});
}
export async function listSharedStatisticalSources(consumer: StatisticalConsumer) {
  const result = await getPool().query(`${registrySql} WHERE $1=ANY(b.modules) ORDER BY d.imported_at DESC LIMIT 101`,[consumer]);
  if (result.rows.length>100) throw new AnalysisError('CORPUS_CATALOG_LIMIT');
  return (result.rows as CorpusBinding[]).map(b=>({id:b.id,name:b.name,version:b.version,from:b.from,to:b.to,geographicReferences:b.geographicReferences,provenanceStatus:b.provenanceStatus}));
}
/** Common read contract for all five modules. Membership/admission precede rows and limits. */
export async function readSharedStatisticalCorpus(consumer: StatisticalConsumer, scope: StatisticalCorpusScope) {
  if (!scope.datasetIds.length || scope.datasetIds.length>MAX_CORPUS_SOURCES || new Set(scope.datasetIds).size!==scope.datasetIds.length || !scope.geographicReference) throw new AnalysisError('CORPUS_SELECTION_REQUIRED');
  assertDataPeriod(scope);
  // Shared sources are admitted by their verified registry identities, not a legacy single-dataset envelope.
  const client = await getPool().connect();
  try {
    await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
    await client.query('SET LOCAL statement_timeout=25000');
    const registry = await client.query(`${registrySql} WHERE d.id=ANY($1::uuid[]) AND $2=ANY(b.modules) ORDER BY d.id`,[scope.datasetIds,consumer]);
    if (registry.rows.length!==scope.datasetIds.length) throw new AnalysisError('CORPUS_NOT_ADMITTED',409);
    const bindings = registry.rows as CorpusBinding[], corpus = admitSharedCorpus(bindings,scope,randomUUID());
    let spatial:string|null=null;
    if(scope.spatial){
      spatial=JSON.stringify(scope.spatial.geometry);
      if(!spatial||spatial.length>200000||!Number.isInteger(scope.spatial.radiusMeters)||scope.spatial.radiusMeters<1||scope.spatial.radiusMeters>10000)throw new AnalysisError('STATISTICAL_GEOMETRY_INVALID');
      const checked=await client.query(`WITH shape AS (SELECT ST_SetSRID(ST_GeomFromGeoJSON($1::jsonb),4326) AS g)
        SELECT ST_IsValid(g) AND NOT ST_IsEmpty(g) AND ST_GeometryType(g)=ANY(ARRAY['ST_Point','ST_LineString','ST_Polygon','ST_MultiPolygon'])
        AND ST_NPoints(g)<=10000 AND ST_XMin(g)>=-180 AND ST_XMax(g)<=180 AND ST_YMin(g)>=-80 AND ST_YMax(g)<=80 AS valid FROM shape`,[spatial]);
      if(checked.rows[0]?.valid!==true)throw new AnalysisError('STATISTICAL_GEOMETRY_INVALID');
    }
    const physicalMembership=(await client.query("SELECT to_regclass('public.crime_incidence_dataset_records') IS NOT NULL AS available")).rows[0]?.available===true;
    // Preserve physical lineage when installed; otherwise disclose canonical assignment only.
    const rowQuery = `WITH membership AS (
      ${physicalMembership?'SELECT dataset_id,incidence_id,source_fingerprint AS linked_fingerprint FROM public.crime_incidence_dataset_records WHERE dataset_id=ANY($1::uuid[]) UNION ':''}SELECT dataset_id,id AS incidence_id,source_fingerprint AS linked_fingerprint FROM public.incidencia_estadistica WHERE dataset_id=ANY($1::uuid[])
    ), target_geometry AS (SELECT CASE WHEN $4::jsonb IS NULL THEN NULL::geometry ELSE ST_SetSRID(ST_GeomFromGeoJSON($4::jsonb),4326) END AS g)
      SELECT m.dataset_id::text AS source,i.id::text,i.fecha::date::text AS date,i.incidente AS offence,
      EXTRACT(HOUR FROM i.hora)::integer AS hour,COALESCE(i.nom_asen,'') AS area,
      ST_Y(i.geometria::geometry) AS lat,ST_X(i.geometria::geometry) AS lng,i.source_fingerprint AS fingerprint,m.linked_fingerprint AS "linkedFingerprint"
      FROM membership m JOIN public.incidencia_estadistica i ON i.id=m.incidence_id CROSS JOIN target_geometry target
      JOIN public.crime_incidence_datasets d ON d.id=m.dataset_id
      WHERE i.fecha::date BETWEEN $2::date AND $3::date
      AND ($4::jsonb IS NULL OR CASE WHEN ST_GeometryType(target.g)=ANY(ARRAY['ST_Point','ST_LineString'])
        THEN ST_DWithin(i.geometria,target.g::geography,$5::float8) ELSE ST_Covers(target.g,i.geometria::geometry) END)
      AND ($6::text IS NULL OR (m.dataset_id::text,i.id::text)>($6::text,$7::text))
      ORDER BY m.dataset_id::text,i.id::text LIMIT 5000`;
    const sources: SourceSnapshot[] = bindings.map(b=>({id:`corpus:${b.id}`,name:b.name,version:b.version,origin:'CORPUS',role:'EVENTS',sha256:'',hashScope:'NORMALIZED_QUERY_ROWS',
      coverage:null,rows:[],blocks:[],limitations:['Registros de la fuente; no equivalen automáticamente a delitos confirmados o eventos independientes.', 'Cobertura '+(b.coverageStatus||'NO_ACREDITADA')+': '+b.from+' a '+b.to+' son extremos registrados, no una declaración de meses completos. No se imputan ceros ni se habilita pronóstico a partir de esos extremos.',...(physicalMembership?[]:['Asignación canónica: no reconstruye todas las filas o variantes del archivo original. Cero asignaciones no acredita ausencia de reportes en el archivo.'])],
      profile:{received:0,accepted:0,duplicates:0,excludedByPeriod:0,missingCoordinates:0,columns:{date:'fecha',offence:'incidente',hour:'hora',area:'nom_asen',lat:'geometria',lng:'geometria'}}}));
    for await (const row of corpus.temporalCoverage.effectiveQueryIntervals.length?readCorpusPages(client,rowQuery,[scope.datasetIds,scope.from,scope.to,spatial,scope.spatial?.radiusMeters||1]):[]) {
      if (!/^[a-f0-9]{64}$/.test(row.fingerprint||'') || row.linkedFingerprint!==row.fingerprint || !row.offence?.trim()) throw new AnalysisError('CORPUS_ROW_INVALID',409);
      const source = sources.find(s=>s.id===`corpus:${row.source}`)!;
      const binding=bindings.find(b=>'corpus:'+b.id===source.id)!;
      if(row.date<binding.from||row.date>binding.to)throw new AnalysisError('CORPUS_ROW_INVALID',409);
      const hasGeo = row.lat!==null && row.lng!==null && Number.isFinite(row.lat) && Number.isFinite(row.lng) && Math.abs(row.lat)<=90 && Math.abs(row.lng)<=180;
      source.rows.push({id:row.id,date:row.date,offence:row.offence,hour:row.hour,area:row.area,lat:hasGeo?row.lat:null,lng:hasGeo?row.lng:null,locator:`incidencia_estadistica:${row.id}`,sourceFingerprint:row.fingerprint});
      source.profile.received++; source.profile.accepted++; if (!hasGeo) source.profile.missingCoordinates++;
    }
    for (const source of sources) {
      const binding=bindings.find(b=>'corpus:'+b.id===source.id)!;
      describeTemporalSelection(source,{from:scope.from,to:scope.to},{from:binding.from,to:binding.to},'REGISTRY');
      source.sha256=createHash('sha256').update(JSON.stringify(source.rows)).digest('hex');
    }
    if(scope.spatial)for(const source of sources)source.limitations.push('Subconjunto espacial: excluye registros sin coordenadas asignables. No acredita cobertura completa del área solicitada ni ausencia de hechos.');
    await client.query('COMMIT');
    return {corpus,sources};
  } catch(e) {await client.query('ROLLBACK');throw e;} finally {client.release();}
}
