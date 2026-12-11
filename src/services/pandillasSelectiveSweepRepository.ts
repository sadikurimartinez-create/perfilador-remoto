import 'server-only';
import {getPool} from '@/lib/db';
import {INCIDENCE_CROSS_SQL} from './pandillasIncidenceCrossRepository';
import type {IncidenceCrossRequest,IncidenceCrossTarget} from '@/modules/pandillas/incidenceCross';
import type {SweepRepositoryStatistics} from '@/modules/pandillas/selectiveSweep';
const normalized="CASE WHEN upper(btrim(i.incidente))='DA - NARCOMENUDEO' THEN 'NARCOMENUDEO' ELSE upper(btrim(i.incidente)) END";
const cells=[
"), cells AS MATERIALIZED (",
" SELECT floor(ST_X(ST_Transform(geometria::geometry,32613))/$5)::integer x,",
" floor(ST_Y(ST_Transform(geometria::geometry,32613))/$5)::integer y,offence,count(*)::integer records",
" FROM matched GROUP BY 1,2,3",
"), display_cells AS MATERIALIZED (",
" SELECT * FROM cells WHERE records>=3 ORDER BY records DESC,offence,x,y LIMIT 1000",
")"
].join('\n');
let sql=INCIDENCE_CROSS_SQL.replaceAll('public.incidencia_estadistica','public.pandillas_emergency_records').replaceAll('public.crime_incidence_datasets','public.pandillas_emergency_datasets')
 .replace('i.incidente AS offence',normalized+' AS offence')
 .replace('i.incidente=ANY($4::text[])','('+normalized+')=ANY($4::text[])');
const start=sql.indexOf('), cells AS ('),end=sql.indexOf('\nSELECT jsonb_build_object(');
if(start<0||end<start)throw Error('SELECTIVE_SWEEP_SQL_CONTRACT_INVALID');
sql=sql.slice(0,start)+cells+sql.slice(end);
sql=sql.replace(/^ 'points',.*$/m," 'points','[]'::jsonb,").replace(/^ 'grid',.*$/m," 'grid','[]'::jsonb,").replace(/^ 'gridCells',.*$/m," 'gridCells',0,");
const extra=[
" 'mapCells',COALESCE((SELECT jsonb_agg(jsonb_build_object('id',md5(x::text||':'||y::text||':'||offence),'cellId',x::text||':'||y::text,'offence',offence,'records',records,'lat',ST_Y(ST_Transform(ST_SetSRID(ST_MakePoint((x+0.5)*$5,(y+0.5)*$5),32613),4326)),'lng',ST_X(ST_Transform(ST_SetSRID(ST_MakePoint((x+0.5)*$5,(y+0.5)*$5),32613),4326))) ORDER BY records DESC,offence,x,y) FROM display_cells),'[]'::jsonb),",
" 'mapCellCount',(SELECT count(*)::integer FROM cells WHERE records>=3),",
" 'mapEligibleRecords',COALESCE((SELECT sum(records)::integer FROM cells WHERE records>=3),0),",
" 'mapRepresentedRecords',COALESCE((SELECT sum(records)::integer FROM display_cells),0),",
" 'mapAreas',COALESCE((SELECT jsonb_agg(jsonb_build_object('key',key,'geometry',ST_AsGeoJSON(CASE WHEN mode='RADIUS' THEN ST_Buffer(geom::geography,radius)::geometry ELSE geom END)::jsonb) ORDER BY key) FROM targets),'[]'::jsonb),",
" 'byTargetOffence',COALESCE((SELECT jsonb_agg(jsonb_build_object('key',key,'offence',offence,'records',n) ORDER BY key,offence) FROM (SELECT key,offence,count(DISTINCT id)::integer n FROM hits GROUP BY key,offence) b),'[]'::jsonb),",
" 'byOffenceMonth',COALESCE((SELECT jsonb_agg(jsonb_build_object('offence',offence,'month',period,'records',n) ORDER BY period,offence) FROM (SELECT offence,to_char(day,'YYYY-MM') AS period,count(*)::integer n FROM matched GROUP BY 1,2) b),'[]'::jsonb),",
" 'byOffenceHour',COALESCE((SELECT jsonb_agg(jsonb_build_object('offence',offence,'hour',hour,'records',n) ORDER BY offence,hour NULLS LAST) FROM (SELECT offence,hour,count(*)::integer n FROM matched GROUP BY offence,hour) b),'[]'::jsonb)"
].join('\n');
export const SELECTIVE_SWEEP_SQL=sql.replace('\n) AS statistics','\n'+extra+'\n) AS statistics');
export async function querySelectiveSweep(request:IncidenceCrossRequest,targets:IncidenceCrossTarget[],pool=getPool()):Promise<SweepRepositoryStatistics>{
 const client=await pool.connect();
 try{
  await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
  await client.query("SET LOCAL statement_timeout='25s'");
  const registry=await client.query("SELECT id,dataset_name AS name,dataset_version AS version,temporal_start::text AS start,temporal_end::text AS end FROM public.pandillas_emergency_datasets WHERE provenance_status='VERIFIED' AND temporal_start<=$2::date AND temporal_end>=$1::date ORDER BY id LIMIT 101",[request.from,request.to]);
  if(!registry.rows.length||registry.rows.length>100)throw Error('SELECTIVE_SWEEP_SOURCE_UNAVAILABLE');
  const values=JSON.stringify(targets.map(t=>({key:t.key,mode:t.mode,radiusMeters:t.radiusMeters,geometry:t.geometry})));
  const invalid=await client.query("SELECT 1 FROM jsonb_array_elements($1::jsonb) x WHERE NOT ST_IsValid(ST_SetSRID(ST_GeomFromGeoJSON((x->'geometry')::text),4326)) OR ST_IsEmpty(ST_GeomFromGeoJSON((x->'geometry')::text)) LIMIT 1",[values]);
  if(invalid.rows.length)throw Error('INCIDENCE_CROSS_GEOMETRY_INVALID');
  const result=await client.query(SELECTIVE_SWEEP_SQL,[values,request.from,request.to,request.offences,500]);
  const statistics=result.rows[0]?.statistics as SweepRepositoryStatistics;
  if(!statistics||!Number.isSafeInteger(statistics.total)||statistics.total<0||!Array.isArray(statistics.mapCells)||statistics.mapCells.length>1000||statistics.points?.length!==0||statistics.grid?.length!==0)throw Error('SELECTIVE_SWEEP_RESPONSE_INVALID');
  await client.query('COMMIT');return {...statistics,datasets:registry.rows};
 }catch(error){try{await client.query('ROLLBACK');}catch{}throw error;}finally{client.release();}
}
