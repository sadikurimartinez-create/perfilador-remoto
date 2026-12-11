import 'server-only';
import {validIncidenceDay,validSelectedIncidenceTemporal} from '@/utils/selectedIncidenceTemporal';
import {getPool} from '@/lib/db';
import {PERFILADOR_CRIME_CATEGORIES,PERFILADOR_CRIME_RULES,validPerfiladorCrimeSelection,type PerfiladorCrimeCategory} from '@/utils/perfiladorCrimeSelection';
import type {IncidenceCrossTarget,IncidenceCrossStatistics} from '@/modules/pandillas/incidenceCross';
const normalized=(expression:string)=>`translate(lower(${expression}),'áéíóúüñ','aeiouun')`;
const categoryCase=(expression:string)=>`CASE ${PERFILADOR_CRIME_RULES.map(r=>`WHEN ${normalized(expression)} ~ '${r.pattern}' THEN '${r.id}'`).join(' ')} ELSE 'otros' END`;
/** Complete verified archive, one canonical circle, aggregate-only. No dates
 * supplied by the client, individual points, household grids or time series. */
export const PERFILADOR_ALL_TIME_CRIMES_SQL=`
WITH targets AS (
 SELECT ST_SetSRID(ST_GeomFromGeoJSON((x->'geometry')::text),4326)::geography AS geom,(x->>'radiusMeters')::float8 AS radius
 FROM jsonb_array_elements($1::jsonb) x
), labelled AS MATERIALIZED (
 SELECT DISTINCT ON (i.id) i.id,${categoryCase('i.incidente')} AS category,
 i.fecha::date AS source_date, EXTRACT(HOUR FROM i.hora)::integer AS hour,
 (i.hora::time = '00:00:00'::time) AS midnight
 FROM public.incidencia_estadistica i
 JOIN public.crime_incidence_datasets d ON d.id=i.dataset_id AND d.provenance_status='VERIFIED'
 JOIN targets t ON ST_DWithin(i.geometria,t.geom,t.radius)
 WHERE i.fecha::date BETWEEN d.temporal_start AND d.temporal_end
 AND i.source_fingerprint ~ '^[a-f0-9]{64}$'
 ORDER BY i.id
), matched AS (SELECT * FROM labelled WHERE category=ANY($2::text[])),
 dated AS (SELECT * FROM matched WHERE source_date BETWEEN '2016-01-01'::date AND $3::date)
SELECT jsonb_build_object('total',(SELECT count(*) FROM matched),
 'byCategory',COALESCE((SELECT jsonb_agg(jsonb_build_object('id',category,'records',n) ORDER BY category) FROM (SELECT category,count(*) n FROM matched GROUP BY category) b),'[]'::jsonb),
 'selectedTemporal',jsonb_build_object('version','SELECTED_TEMPORAL_AGGREGATES_V2','cutoffDate',$3::text,'earliestAcceptedDate','2016-01-01',
 'validDates',(SELECT count(*) FROM dated),'anomalousDates',(SELECT count(*) FROM matched WHERE source_date IS NULL OR source_date<'2016-01-01'::date OR source_date>$3::date),
 'futureDates',(SELECT count(*) FROM matched WHERE source_date>$3::date),'beforeAcceptedPeriod',(SELECT count(*) FROM matched WHERE source_date<'2016-01-01'::date),
 'selectedRange',jsonb_build_object('start',(SELECT min(source_date)::text FROM dated),'end',(SELECT max(source_date)::text FROM dated)),
 'byYear',COALESCE((SELECT jsonb_agg(jsonb_build_object('value',y,'records',n) ORDER BY y) FROM (SELECT EXTRACT(YEAR FROM source_date)::integer::text y,count(*) n FROM dated GROUP BY y) b),'[]'::jsonb),
 'byWeekday',COALESCE((SELECT jsonb_agg(jsonb_build_object('value',w,'records',n) ORDER BY w) FROM (SELECT EXTRACT(ISODOW FROM source_date)::integer::text w,count(*) n FROM dated GROUP BY w) b),'[]'::jsonb),
 'byHour',COALESCE((SELECT jsonb_agg(jsonb_build_object('value',hour::text,'records',n) ORDER BY hour NULLS LAST) FROM (SELECT hour,count(*) n FROM dated GROUP BY hour) b),'[]'::jsonb),
 'missingHours',(SELECT count(*) FROM dated WHERE hour IS NULL),'midnightHours',(SELECT count(*) FROM dated WHERE midnight),
 'interestWindow',jsonb_build_object('startHour',13,'endHourExclusive',19,'records',(SELECT count(*) FROM dated WHERE hour>=13 AND hour<19),'status','REFERENCE_NOT_CONFIRMED_OPERATIONAL_WINDOW'))) AS statistics`;

export async function queryPerfiladorAllTimeCrimes(categories:PerfiladorCrimeCategory[],targets:IncidenceCrossTarget[],pool?:ReturnType<typeof getPool>,cutoffDate=new Date().toLocaleDateString('en-CA',{timeZone:'America/Mexico_City'})):Promise<IncidenceCrossStatistics>{
 if(!validIncidenceDay(cutoffDate))throw Error('SHARED_INCIDENCE_INVALID');
 if(!validPerfiladorCrimeSelection(categories)||targets.length!==1||targets[0].mode!=='RADIUS'||targets[0].geometry.type!=='Point'||!Number.isSafeInteger(targets[0].radiusMeters)||targets[0].radiusMeters<1)throw Error('SHARED_INCIDENCE_INVALID');
 const client=await (pool??getPool()).connect();try{
  await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');await client.query("SET LOCAL statement_timeout='25s'");
  const registry=await client.query(`SELECT id,dataset_name AS name,dataset_version AS version,to_jsonb(d)->>'source_organization' AS "sourceOrganization",temporal_start::text AS start,temporal_end::text AS end,to_jsonb(d)->>'coverage_status' AS "coverageStatus" FROM public.crime_incidence_datasets d WHERE provenance_status='VERIFIED' ORDER BY id LIMIT 101`);
  if(!registry.rows.length||registry.rows.length>100)throw Error('INCIDENCE_CROSS_DATASET_UNAVAILABLE');
  const result=await client.query(PERFILADOR_ALL_TIME_CRIMES_SQL,[JSON.stringify(targets.map(t=>({geometry:t.geometry,radiusMeters:t.radiusMeters}))),categories,cutoffDate]),value=result.rows[0]?.statistics;
  if(!value||!Number.isSafeInteger(value.total)||value.total<0||!Array.isArray(value.byCategory)||value.byCategory.length>10||new Set(value.byCategory.map((r:any)=>r.id)).size!==value.byCategory.length||value.byCategory.some((r:any)=>!categories.includes(r.id)||!Number.isSafeInteger(r.records)||r.records<0)||value.byCategory.reduce((n:number,r:any)=>n+r.records,0)!==value.total)throw Error('INCIDENCE_CROSS_RESPONSE_INVALID');
  const byOffence=value.byCategory.map((r:any)=>({value:PERFILADOR_CRIME_CATEGORIES.find(c=>c.id===r.id)!.label,records:r.records}));
  if(!validSelectedIncidenceTemporal(value.selectedTemporal,value.total)||value.selectedTemporal.cutoffDate!==cutoffDate)throw Error('INCIDENCE_CROSS_RESPONSE_INVALID');
  await client.query('COMMIT');return {total:value.total,byOffence,byDate:[],byHour:[],byWeekday:[],byNeighborhood:[],byTarget:[],points:[],grid:[],gridCells:0,datasets:registry.rows,selectedTemporal:value.selectedTemporal};
 }catch(error){try{await client.query('ROLLBACK');}catch{}throw error;}finally{client.release();}
}
