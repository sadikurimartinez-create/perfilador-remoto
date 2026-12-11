import 'server-only';
import {getPool} from '@/lib/db';
import type {IncidenceCrossTarget} from '@/modules/pandillas/incidenceCross';
import {territorialCategoryGroup,territorialCategoryLabel,type TerritorialCategory,type TerritorialDataset,type TerritorialColony,type TerritorialStatistics,type TerritorialSweepInput} from '@/modules/pandillas/territorialSweep';
const norm=(column:string)=>`CASE WHEN upper(btrim(regexp_replace(${column},'\\s+',' ','g')))='DA - NARCOMENUDEO' THEN 'NARCOMENUDEO' ELSE translate(upper(btrim(regexp_replace(${column},'\\s+',' ','g'))),'ÁÉÍÓÚÜÑ','AEIOUUN') END`;
const sources=[['INCIDENCE','public.incidencia_estadistica','public.crime_incidence_datasets'],['EMERGENCY','public.pandillas_emergency_records','public.pandillas_emergency_datasets']] as const;
export const TERRITORIAL_CATALOG_SQL=sources.map(([source,records,datasets])=>`SELECT DISTINCT '${source}'::text AS source,${norm('i.incidente')} AS category FROM ${records} i JOIN ${datasets} d ON d.id=i.dataset_id AND d.provenance_status='VERIFIED' WHERE i.source_fingerprint ~ '^[a-f0-9]{64}$' AND i.incidente IS NOT NULL AND length(${norm('i.incidente')}) BETWEEN 1 AND 160`).join('\nUNION ALL\n')+'\nLIMIT 2001';
export const TERRITORIAL_DATASETS_SQL=sources.map(([source,,datasets])=>`SELECT id::text,'${source}'::text AS source,dataset_name AS name,dataset_version AS version,temporal_start::text AS start,temporal_end::text AS end FROM ${datasets} WHERE provenance_status='VERIFIED'`).join('\nUNION ALL\n')+'\nLIMIT 201';
const sourceRecords=sources.map(([source,records,datasets])=>`SELECT '${source}'::text AS source,i.id::text AS id,${norm('i.incidente')} AS category,i.fecha::date AS day,EXTRACT(HOUR FROM i.hora)::integer AS hour,EXTRACT(ISODOW FROM i.fecha)::integer AS weekday,i.geometria,i.source_fingerprint FROM ${records} i JOIN ${datasets} d ON d.id=i.dataset_id AND d.provenance_status='VERIFIED' WHERE i.fecha::date BETWEEN $2::date AND $3::date AND i.fecha::date BETWEEN d.temporal_start AND d.temporal_end AND i.source_fingerprint ~ '^[a-f0-9]{64}$' AND ${norm('i.incidente')}=ANY($4::text[])`).join('\nUNION ALL\n');
export const TERRITORIAL_SWEEP_SQL=`WITH targets AS (
 SELECT x->>'key' AS key,ST_SetSRID(ST_GeomFromGeoJSON((x->'geometry')::text),4326) AS geom FROM jsonb_array_elements($1::jsonb) x
), homes AS (SELECT ST_SetSRID(ST_GeomFromGeoJSON((x->'geometry')::text),4326) AS geom,(x->>'radiusMeters')::float8 AS radius FROM jsonb_array_elements($6::jsonb) x),
raw AS NOT MATERIALIZED (${sourceRecords}),
hits AS MATERIALIZED (
 SELECT t.key,r.* FROM raw r JOIN targets t ON r.geometria::geometry && t.geom AND ST_Covers(t.geom,r.geometria::geometry)
 WHERE $5::text='COLONIES' OR EXISTS(SELECT 1 FROM homes h WHERE ST_DWithin(r.geometria,h.geom::geography,h.radius))
), matched AS MATERIALIZED (SELECT DISTINCT ON(source,id) * FROM hits ORDER BY source,id,key),
cells AS MATERIALIZED (SELECT source,category,floor(ST_X(ST_Transform(geometria::geometry,32613))/500)::integer AS x,floor(ST_Y(ST_Transform(geometria::geometry,32613))/500)::integer AS y,count(*)::integer AS records FROM matched GROUP BY 1,2,3,4),
display_cells AS MATERIALIZED (SELECT * FROM cells WHERE records>=3 ORDER BY records DESC,source,category,x,y LIMIT 1000)
SELECT jsonb_build_object(
 'total',(SELECT count(*)::integer FROM matched),
 'bySource',COALESCE((SELECT jsonb_agg(jsonb_build_object('source',source,'records',n) ORDER BY source) FROM (SELECT source,count(*)::integer n FROM matched GROUP BY source) b),'[]'::jsonb),
 'byCategory',COALESCE((SELECT jsonb_agg(jsonb_build_object('category',category,'records',n) ORDER BY n DESC,category) FROM (SELECT category,count(*)::integer n FROM matched GROUP BY category) b),'[]'::jsonb),
 'byMonth',COALESCE((SELECT jsonb_agg(jsonb_build_object('month',month,'records',n) ORDER BY month) FROM (SELECT to_char(day,'YYYY-MM') AS month,count(*)::integer n FROM matched GROUP BY 1) b),'[]'::jsonb),
 'byHour',COALESCE((SELECT jsonb_agg(jsonb_build_object('hour',hour,'records',n) ORDER BY hour NULLS LAST) FROM (SELECT hour,count(*)::integer n FROM matched GROUP BY hour) b),'[]'::jsonb),
 'byWeekday',COALESCE((SELECT jsonb_agg(jsonb_build_object('weekday',weekday,'records',n) ORDER BY weekday NULLS LAST) FROM (SELECT weekday,count(*)::integer n FROM matched GROUP BY weekday) b),'[]'::jsonb),
 'byColony',COALESCE((SELECT jsonb_agg(jsonb_build_object('key',t.key,'records',(SELECT count(*)::integer FROM (SELECT DISTINCT source,id FROM hits WHERE key=t.key) u)) ORDER BY t.key) FROM targets t),'[]'::jsonb),
 'bySourceCategory',COALESCE((SELECT jsonb_agg(jsonb_build_object('source',source,'category',category,'records',n) ORDER BY source,category) FROM (SELECT source,category,count(*)::integer n FROM matched GROUP BY source,category) b),'[]'::jsonb),
 'bySourceMonth',COALESCE((SELECT jsonb_agg(jsonb_build_object('source',source,'month',month,'records',n) ORDER BY source,month) FROM (SELECT source,to_char(day,'YYYY-MM') AS month,count(*)::integer n FROM matched GROUP BY 1,2) b),'[]'::jsonb),
 'potentialDuplicateGroups',(SELECT count(*)::integer FROM (SELECT source_fingerprint FROM matched GROUP BY source_fingerprint HAVING count(DISTINCT source)>1) d),
 'heatCells',COALESCE((SELECT jsonb_agg(jsonb_build_object('id',source||':'||x::text||':'||y::text||':'||category,'cellId',x::text||':'||y::text,'source',source,'category',category,'records',records,'lat',ST_Y(ST_Transform(ST_SetSRID(ST_MakePoint((x+.5)*500,(y+.5)*500),32613),4326)),'lng',ST_X(ST_Transform(ST_SetSRID(ST_MakePoint((x+.5)*500,(y+.5)*500),32613),4326))) ORDER BY records DESC,source,category,x,y) FROM display_cells),'[]'::jsonb),
 'eligibleCells',(SELECT count(*)::integer FROM cells WHERE records>=3),
 'representedRecords',COALESCE((SELECT sum(records)::integer FROM display_cells),0),
 'suppressedRecords',COALESCE((SELECT sum(records)::integer FROM cells WHERE records<3),0),
 'limitedRecords',COALESCE((SELECT sum(records)::integer FROM cells WHERE records>=3),0)-COALESCE((SELECT sum(records)::integer FROM display_cells),0)
) AS statistics`;
export async function readTerritorialCatalog(pool=getPool()):Promise<{categories:TerritorialCategory[];datasets:TerritorialDataset[]}>{
 const c=await pool.connect();try{await c.query('BEGIN READ ONLY');await c.query("SET LOCAL statement_timeout='25s'");const rows=await c.query(TERRITORIAL_CATALOG_SQL),d=await c.query(TERRITORIAL_DATASETS_SQL);if(rows.rows.length>2000||d.rows.length>200)throw Error('TERRITORIAL_SWEEP_CAPACITY');
  const groups=new Map<string,TerritorialCategory>();for(const row of rows.rows){const entry:TerritorialCategory=groups.get(row.category)??{id:row.category,label:territorialCategoryLabel(row.category),group:territorialCategoryGroup(row.category),sources:[]};if(!entry.sources.includes(row.source))entry.sources.push(row.source);groups.set(row.category,entry);}
  await c.query('COMMIT');return {categories:[...groups.values()].sort((a,b)=>a.label.localeCompare(b.label,'es')),datasets:d.rows};
 }catch(e){try{await c.query('ROLLBACK');}catch{}throw e;}finally{c.release();}
}
export async function queryTerritorialSweep(input:TerritorialSweepInput,colonies:TerritorialColony[],homes:IncidenceCrossTarget[],pool=getPool()):Promise<TerritorialStatistics>{
 const c=await pool.connect();try{await c.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');await c.query("SET LOCAL statement_timeout='30s'");const r=await c.query(TERRITORIAL_SWEEP_SQL,[JSON.stringify(colonies.map(t=>({key:t.key,geometry:t.geometry}))),input.from,input.to,input.categories,input.mode,JSON.stringify(homes.map(h=>({geometry:h.geometry,radiusMeters:h.radiusMeters})))]);await c.query('COMMIT');return r.rows[0].statistics;
 }catch(e){try{await c.query('ROLLBACK');}catch{}throw e;}finally{c.release();}
}
