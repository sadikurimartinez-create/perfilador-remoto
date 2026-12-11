import 'server-only';
import {getPool} from '@/lib/db';
import type {IncidenceCrossRequest,IncidenceCrossTarget,IncidenceCrossStatistics} from '@/modules/pandillas/incidenceCross';
import {withRinasReportedContext} from './pandillasRinasContextSql';
import {validRinasReportedContext} from '@/modules/pandillas/rinasReportedContext';
import {EMERGENCY_GROUPS,type EmergencyGroup} from '@/modules/pandillas/emergencyContext';
export {EMERGENCY_GROUPS,type EmergencyGroup} from '@/modules/pandillas/emergencyContext';

// Totals and distributions are calculated over the complete spatial match.
// LIMIT applies only to map details / grid cells, never to statistical counts.
export const INCIDENCE_CROSS_SQL=`
WITH targets AS (
 SELECT x->>'key' AS key,x->>'mode' AS mode,(x->>'radiusMeters')::float8 AS radius,
 ST_SetSRID(ST_GeomFromGeoJSON((x->'geometry')::text),4326) AS geom
 FROM jsonb_array_elements($1::jsonb) x
), hits AS MATERIALIZED (
 SELECT t.key,i.id,i.incidente AS offence,i.fecha::date AS day,
 EXTRACT(HOUR FROM i.hora)::integer AS hour,EXTRACT(ISODOW FROM i.fecha)::integer AS weekday,
 NULLIF(btrim(i.nom_asen),'') AS neighborhood,i.geometria,d.id AS dataset_id
 FROM public.incidencia_estadistica i
 JOIN public.crime_incidence_datasets d ON d.id=i.dataset_id AND d.provenance_status='VERIFIED'
 JOIN targets t ON (t.mode='RADIUS' AND ST_DWithin(i.geometria,t.geom::geography,t.radius))
 OR (t.mode='GEOMETRY' AND i.geometria::geometry && t.geom AND ST_Covers(t.geom,i.geometria::geometry))
 WHERE i.fecha::date BETWEEN $2::date AND $3::date
 AND i.fecha::date BETWEEN d.temporal_start AND d.temporal_end
 AND i.source_fingerprint ~ '^[a-f0-9]{64}$'
 AND (cardinality($4::text[])=0 OR i.incidente=ANY($4::text[]))
), matched AS MATERIALIZED (
 SELECT DISTINCT ON (id) * FROM hits ORDER BY id,key
), cells AS (
 SELECT floor(ST_X(ST_Transform(geometria::geometry,32613))/$5)::integer AS x,
 floor(ST_Y(ST_Transform(geometria::geometry,32613))/$5)::integer AS y,count(*)::integer AS records
 FROM matched GROUP BY 1,2
)
SELECT jsonb_build_object(
 'total',(SELECT count(*)::integer FROM matched),
 'byOffence',COALESCE((SELECT jsonb_agg(jsonb_build_object('value',offence,'records',n) ORDER BY n DESC,offence) FROM (SELECT offence,count(*)::integer n FROM matched GROUP BY offence) b),'[]'::jsonb),
 'byDate',COALESCE((SELECT jsonb_agg(jsonb_build_object('value',day::text,'records',n) ORDER BY day) FROM (SELECT day,count(*)::integer n FROM matched GROUP BY day) b),'[]'::jsonb),
 'byWeekdayHour',COALESCE((SELECT jsonb_agg(jsonb_build_object('weekday',weekday,'hour',hour,'records',n) ORDER BY weekday,hour) FROM (SELECT weekday,hour,count(*)::integer n FROM matched GROUP BY weekday,hour) b),'[]'::jsonb),
 'byHour',COALESCE((SELECT jsonb_agg(jsonb_build_object('value',hour::text,'records',n) ORDER BY hour NULLS LAST) FROM (SELECT hour,count(*)::integer n FROM matched GROUP BY hour) b),'[]'::jsonb),
 'byWeekday',COALESCE((SELECT jsonb_agg(jsonb_build_object('value',weekday::text,'records',n) ORDER BY weekday) FROM (SELECT weekday,count(*)::integer n FROM matched GROUP BY weekday) b),'[]'::jsonb),
 'byNeighborhood',COALESCE((SELECT jsonb_agg(jsonb_build_object('value',neighborhood,'records',n) ORDER BY n DESC,neighborhood) FROM (SELECT neighborhood,count(*)::integer n FROM matched GROUP BY neighborhood) b),'[]'::jsonb),
 'byTarget',COALESCE((SELECT jsonb_agg(jsonb_build_object('key',t.key,'records',(SELECT count(DISTINCT h.id)::integer FROM hits h WHERE h.key=t.key)) ORDER BY t.key) FROM targets t),'[]'::jsonb),
 'points',COALESCE((SELECT jsonb_agg(jsonb_build_object('id',id,'offence',offence,'date',day::text,'hour',hour,'lat',ST_Y(geometria::geometry),'lng',ST_X(geometria::geometry)) ORDER BY day DESC,id) FROM (SELECT * FROM matched ORDER BY day DESC,id LIMIT 1000) p),'[]'::jsonb),
 'grid',COALESCE((SELECT jsonb_agg(jsonb_build_object('id',x::text||':'||y::text,'records',records,'lat',ST_Y(center),'lng',ST_X(center)) ORDER BY records DESC,x,y) FROM (SELECT x,y,records,ST_Transform(ST_SetSRID(ST_MakePoint((x+0.5)*$5,(y+0.5)*$5),32613),4326) center FROM cells ORDER BY records DESC,x,y LIMIT 2000) g),'[]'::jsonb),
 'gridCells',(SELECT count(*)::integer FROM cells)
) AS statistics`;

export async function queryPandillasIncidenceCross(request:IncidenceCrossRequest,targets:IncidenceCrossTarget[],pool=getPool(),source:'INCIDENCE'|'C5I_RINAS'|'EMERGENCY_CONTEXT'='INCIDENCE',group:EmergencyGroup='ALL'):Promise<IncidenceCrossStatistics>{
 const emergency=source==='EMERGENCY_CONTEXT';
 if(!EMERGENCY_GROUPS.includes(group))throw Error('INCIDENCE_CROSS_INVALID');
 const datasets=emergency?'public.pandillas_emergency_datasets':source==='C5I_RINAS'?'public.pandillas_rinas_datasets':'public.crime_incidence_datasets';
 const records=emergency?'public.pandillas_emergency_records':source==='C5I_RINAS'?'public.pandillas_rinas_records':'public.incidencia_estadistica';
 let sql=INCIDENCE_CROSS_SQL.replaceAll('public.incidencia_estadistica',records).replaceAll('public.crime_incidence_datasets',datasets);
 if(emergency){
  // Group is a fixed allowlisted constant, never arbitrary SQL or a source label.
  if(group!=='ALL')sql=sql.replace('AND (cardinality($4::text[])=0',`AND i.categoria_analitica='${group}'\n AND (cardinality($4::text[])=0`);
  // The emergency endpoint is aggregate-only, including narcomenudeo. Source
  // coordinates and household cells never leave this repository.
  sql=sql.replace(/^ 'points',.*$/m," 'points','[]'::jsonb,").replace(/^ 'grid',.*$/m," 'grid','[]'::jsonb,").replace(/^ 'gridCells',.*$/m," 'gridCells',0");
 }
 const client=await pool.connect();
 try{
  await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
  await client.query("SET LOCAL statement_timeout='25s'");
  if(source==='C5I_RINAS'){
   const available=await client.query("SELECT to_regclass('public.pandillas_rinas_care') IS NOT NULL AND to_regclass('public.pandillas_rinas_context') IS NOT NULL AS available");
   if(available.rows[0]?.available===true)sql=withRinasReportedContext(sql);
  }
  const registry=await client.query(`SELECT id,dataset_name AS name,dataset_version AS version,to_jsonb(d)->>'source_organization' AS "sourceOrganization",temporal_start::text AS start,temporal_end::text AS end,to_jsonb(d)->>'coverage_status' AS "coverageStatus" FROM ${datasets} d WHERE provenance_status='VERIFIED' AND temporal_start<=$2::date AND temporal_end>=$1::date ORDER BY id LIMIT 101`,[request.from,request.to]);
  if(!registry.rows.length||registry.rows.length>100)throw Error('INCIDENCE_CROSS_DATASET_UNAVAILABLE');
  const values=JSON.stringify(targets.map(t=>({key:t.key,mode:t.mode,radiusMeters:t.radiusMeters,geometry:t.geometry})));
  const invalid=await client.query(`SELECT x->>'key' AS key FROM jsonb_array_elements($1::jsonb) x WHERE NOT ST_IsValid(ST_SetSRID(ST_GeomFromGeoJSON((x->'geometry')::text),4326)) OR ST_IsEmpty(ST_GeomFromGeoJSON((x->'geometry')::text)) LIMIT 1`,[values]);
  if(invalid.rows.length)throw Error('INCIDENCE_CROSS_GEOMETRY_INVALID');
  const result=await client.query(sql,[values,request.from,request.to,request.offences,200]);
  const stats=result.rows[0]?.statistics as IncidenceCrossStatistics|undefined;
  if(!stats||!Number.isSafeInteger(stats.total)||stats.total<0||!Array.isArray(stats.points)||stats.points.length>1000||!Array.isArray(stats.grid)||stats.grid.length>2000)throw Error('INCIDENCE_CROSS_RESPONSE_INVALID');
  if(stats.byWeekdayHour&&(!Array.isArray(stats.byWeekdayHour)||stats.byWeekdayHour.length>200||stats.byWeekdayHour.some(r=>!Number.isSafeInteger(r.records)||r.records<0||r.weekday!==null&&(!Number.isInteger(r.weekday)||r.weekday<1||r.weekday>7)||r.hour!==null&&(!Number.isInteger(r.hour)||r.hour<0||r.hour>23))||stats.byWeekdayHour.reduce((n,r)=>n+r.records,0)!==stats.total))throw Error('INCIDENCE_CROSS_RESPONSE_INVALID');
  if(stats.reportedContext&&!validRinasReportedContext(stats.reportedContext,stats.total))throw Error('INCIDENCE_CROSS_RESPONSE_INVALID');
  await client.query('COMMIT');return {...stats,datasets:registry.rows};
 }catch(error){try{await client.query('ROLLBACK');}catch{}throw error;}finally{client.release();}
}
export const queryPandillasRinasCross=(request:IncidenceCrossRequest,targets:IncidenceCrossTarget[])=>queryPandillasIncidenceCross(request,targets,getPool(),'C5I_RINAS');
export const queryPandillasEmergencyCross=(request:IncidenceCrossRequest,targets:IncidenceCrossTarget[],group:EmergencyGroup='ALL')=>queryPandillasIncidenceCross(request,targets,getPool(),'EMERGENCY_CONTEXT',group);

// Shared entry point: no module owns or copies the statistical source records.
export const queryInstitutionalIncidenceCross = queryPandillasIncidenceCross;
