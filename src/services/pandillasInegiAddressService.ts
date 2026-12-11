import 'server-only';
import {getPool,getInstitutionalAccessPool} from '@/lib/db';
import {createPandillasDcahCandidateReader,DCAH_CANDIDATE_RELEASE} from './pandillasDcahCandidateReader';
import type {ReportTerritoryGeometry} from '@/modules/pandillas/pandillasTerritoryGeometry';
import {resolveInstitutionalSessionIdentity} from './institutionalSessionIdentityService';
import {authorizePandillasGangAccess} from './pandillasCatalogReadAccess';
import {authorizeInstitutionalProjectAccess} from './institutionalProjectAccessService';
import {resolveDossierAddressSettlement} from './pandillasDossierAddressCatalog';
import {INEGI_MUNICIPALITY_OPTIONS} from '@/modules/pandillas/pandillasInfluenceSelection';
import {readInegiRoadPackage,type InegiRoad as Road} from './inegiRoadPackage';
import type {DossierLookupContext,DossierLookupResult,DossierPointAddressResult,DossierLookupError} from './pandillasDossierGeocodingService';
import type {GoogleAddressInput,GoogleAddressCandidate} from '@/lib/providers/googleProvider';

type Bounds=[number,number,number,number];
const reference=(c:DossierLookupContext,id:string)=>{const [localityCode,streetCode]=id.split('-');return {source:'INEGI' as const,municipalityCode:c.municipalityCode,colonyCode:c.cvegeo,localityCode,streetCode};};
const norm=(value:string)=>value.normalize('NFD').replace(/\p{M}/gu,'').toLocaleUpperCase('es').trim();
const bounds=(road:Road):Bounds=>{const result:Bounds=[Infinity,Infinity,-Infinity,-Infinity];for(const line of road.geometry.coordinates)for(const xy of line){result[0]=Math.min(result[0],xy[0]);result[1]=Math.min(result[1],xy[1]);result[2]=Math.max(result[2],xy[0]);result[3]=Math.max(result[3],xy[1]);}return result;};
const overlaps=(a:Bounds,b:Bounds)=>a[0]<=b[2]&&a[2]>=b[0]&&a[1]<=b[3]&&a[3]>=b[1];
const failure=(error:unknown,phase:string):DossierLookupError=>{
 const message=error instanceof Error?error.message:'';
 const code:DossierLookupError['code']=message.startsWith('PROJECT_ACCESS_UNAUTHENTICATED')||message==='PROJECT_ACCESS_IDENTITY_NOT_FOUND'?'SESSION_INVALID':(['ACCESS_DENIED','TERRITORY_INVALID','RATE_LIMITED','INVALID_ADDRESS'] as const).find(code=>code===message)||'PROVIDER_UNAVAILABLE';
 if(code==='PROVIDER_UNAVAILABLE')console.warn('[INEGI_ADDRESS_LOOKUP]',JSON.stringify({phase,code:typeof (error as any)?.code==='string'&&/^[A-Z0-9_]{1,30}$/.test((error as any).code)?(error as any).code:/^INEGI_[A-Z_]+$/.test(message)?message:'LOOKUP_UNAVAILABLE'}));
 return {status:'ERROR',code,candidates:[]};
};
/** The versioned reader supplies the selected polygon; SQL never reads the legacy DCAH table. */
async function readAddressBoundary(c:DossierLookupContext):Promise<ReportTerritoryGeometry>{
 const reader=createPandillasDcahCandidateReader({query:async(_sql,values)=>getInstitutionalAccessPool().query('SELECT * FROM public.ceipol_dcah_candidate_read($1,$2)',values)});
 const result=await reader.readBaseCartographyGeometry({datasetVersionId:DCAH_CANDIDATE_RELEASE,cvegeo:c.cvegeo,municipalityCode:c.municipalityCode});
 if(result.status!=='BASE_CARTOGRAPHY_RESOLVED')throw Error('INEGI_BOUNDARY_UNAVAILABLE');
 return result.value.geometry;
}
/** Road axes may sit outside settlement polygons. This tolerance selects candidates,
 * never expands the permitted address pin or proves postal membership. */
export const INEGI_ADDRESS_PERIMETER_METERS=30;
type AddressRoad=Road&{matchScope?:'INTERIOR'|'PERIMETER';anchor?:number[]};
export const INEGI_COLONY_BOUNDS_SQL=`SELECT ST_XMin(search_geom) xmin,ST_YMin(search_geom) ymin,ST_XMax(search_geom) xmax,ST_YMax(search_geom) ymax FROM (SELECT ST_Buffer(ST_SetSRID(ST_GeomFromGeoJSON($1::text),4326)::geography,${INEGI_ADDRESS_PERIMETER_METERS})::geometry search_geom) b WHERE ST_IsValid(search_geom)`;
export const INEGI_COLONY_ROADS_SQL=`WITH roads AS (
 SELECT value->>'id' id,value->>'name' name,ST_SetSRID(ST_GeomFromGeoJSON((value->'geometry')::text),4326) geom FROM jsonb_array_elements($2::jsonb)
), boundary AS (SELECT ST_SetSRID(ST_GeomFromGeoJSON($1::text),4326) geom), matches AS (
 SELECT r.id,r.name,b.geom boundary_geom,ST_Intersection(r.geom,b.geom) interior_geom,
 ST_Intersection(r.geom,ST_Buffer(b.geom::geography,${INEGI_ADDRESS_PERIMETER_METERS})::geometry) nearby_geom
 FROM roads r CROSS JOIN boundary b WHERE ST_IsValid(b.geom) AND ST_DWithin(r.geom::geography,b.geom::geography,${INEGI_ADDRESS_PERIMETER_METERS})
) SELECT id,name,
 CASE WHEN ST_Length(interior_geom::geography)>0.1 THEN 'INTERIOR' ELSE 'PERIMETER' END match_scope,
 ST_AsGeoJSON(ST_PointOnSurface(boundary_geom)) anchor,
 ST_AsGeoJSON(ST_Multi(ST_CollectionExtract(CASE WHEN ST_Length(interior_geom::geography)>0.1 THEN interior_geom ELSE nearby_geom END,2))) geometry
 FROM matches WHERE ST_Length(nearby_geom::geography)>0.1`;
export const INEGI_PIN_ADDRESS_SQL=`WITH p AS (SELECT ST_SetSRID(ST_MakePoint($1,$2),4326) geom), boundary AS (SELECT $6::text cvegeo,$7::text nom_asen,$3::text cve_mun,ST_SetSRID(ST_GeomFromGeoJSON($5::text),4326) geom_operativa), roads AS (SELECT value->>'id' id,value->>'name' name,ST_SetSRID(ST_GeomFromGeoJSON((value->'geometry')::text),4326) geom FROM jsonb_array_elements($4::jsonb)) SELECT b.cvegeo,b.nom_asen,b.cve_mun,r.id,r.name,ST_Distance(r.geom::geography,p.geom::geography) distance FROM boundary b CROSS JOIN roads r CROSS JOIN p WHERE ST_IsValid(b.geom_operativa) AND ST_Covers(b.geom_operativa,p.geom) AND ST_DWithin(r.geom::geography,b.geom_operativa::geography,${INEGI_ADDRESS_PERIMETER_METERS}) AND ST_DWithin(r.geom::geography,p.geom::geography,100) AND ($8::text IS NULL OR r.id=$8::text) ORDER BY distance,b.cvegeo,r.name LIMIT 1`;
export function createInegiDossierAddressService(overrides:Partial<{identity:typeof resolveInstitutionalSessionIdentity;authorize:typeof authorizePandillasGangAccess;request:typeof fetch;packagedRoads:(code:string)=>Promise<Road[]|null>;boundary:typeof readAddressBoundary;query:(sql:string,values:unknown[])=>Promise<{rows:any[]}>;now:()=>number}>={}) {
 const d={identity:resolveInstitutionalSessionIdentity,authorize:authorizePandillasGangAccess,request:fetch,packagedRoads:overrides.request?async()=>null:readInegiRoadPackage,query:async(sql:string,values:unknown[])=>getPool().query(sql,values),now:Date.now,boundary:readAddressBoundary,...overrides};
 const limits=new Map<string,{at:number;count:number}>(),cache=new Map<string,{at:number;roads:Road[];bounds:Bounds[]}>(),colonies=new Map<string,{at:number;roads:AddressRoad[]}>();
 const inFlight=new Map<string,Promise<Road[]>>(),colonyInFlight=new Map<string,Promise<AddressRoad[]>>();
 async function context(token:unknown,c:DossierLookupContext){
  const actor=await d.identity(token);
  for(const [key,value] of limits)if(d.now()-value.at>=60000)limits.delete(key);
  const bucket=limits.get(actor.institutionalUserId)||{at:d.now(),count:0};if(limits.size>=1000&&!limits.has(actor.institutionalUserId))throw Error('RATE_LIMITED');if(++bucket.count>120)throw Error('RATE_LIMITED');limits.set(actor.institutionalUserId,bucket);
  if(!c||!/^00[1-9]$|^01[01]$/.test(c.municipalityCode)||!/^01\d{11}$/.test(c.cvegeo)||c.cvegeo.slice(2,5)!==c.municipalityCode||c.streetId!==undefined&&!/^\d{4}-\d{1,12}$/.test(c.streetId))throw Error('TERRITORY_INVALID');
  const access=await (c.gangId?d.authorize({sessionToken:token,projectId:c.projectId,gangId:c.gangId,action:'READ'}):authorizeInstitutionalProjectAccess({sessionToken:token,projectId:c.projectId,action:'READ'}));
  if(!access.allowed||access.actor.institutionalUserId!==actor.institutionalUserId)throw Error('ACCESS_DENIED');
  const colony=await resolveDossierAddressSettlement(c);if(colony.status!=='RESOLVED')throw Error('TERRITORY_INVALID');
  return {municipality:INEGI_MUNICIPALITY_OPTIONS.find(row=>row.code===c.municipalityCode)!.name,neighborhood:colony.value.name};
 }
 async function roads(code:string):Promise<Road[]>{const hit=cache.get(code);if(hit&&d.now()-hit.at<3600000)return hit.roads;const pending=inFlight.get(code);if(pending)return pending;
  const work=(async()=>{let values=await d.packagedRoads(code);
   if(!values){const response=await d.request(`https://gaia.inegi.org.mx/wscatgeo/v2/geo/vialidades/01/${code}`,{cache:'no-store',redirect:'error',signal:AbortSignal.timeout(45000)});if(!response.ok)throw Error('INEGI_UNAVAILABLE');const payload=await response.json();if(!Array.isArray(payload.features)||payload.features.length>100000)throw Error('INEGI_RESPONSE_INVALID');
    values=payload.features.flatMap((feature:any)=>{const p=feature?.properties,g=feature?.geometry;if(!p||typeof p.nomvial!=='string'||!/^\d{4}$/.test(String(p.cve_loc))||!/^\d{1,12}$/.test(String(p.cvevial))||!g)return [];const lines=g.type==='LineString'?[g.coordinates]:g.type==='MultiLineString'?g.coordinates:[];if(!lines.length||!lines.every((line:any)=>Array.isArray(line)&&line.length>1&&line.every((xy:any)=>Array.isArray(xy)&&xy.length>=2&&Number.isFinite(xy[0])&&Number.isFinite(xy[1]))))return [];return [{id:`${p.cve_loc}-${p.cvevial}`,name:p.nomvial,geometry:{type:'MultiLineString' as const,coordinates:lines}}];});
   }
   cache.set(code,{at:d.now(),roads:values!,bounds:values!.map(bounds)});return values!;
  })();inFlight.set(code,work);try{return await work;}finally{inFlight.delete(code);}
 }
 function nearby(code:string,all:Road[],area:Bounds){const boxes=cache.get(code)!.bounds;return all.filter((_,index)=>overlaps(boxes[index],area));}
 async function colonyRoads(c:DossierLookupContext):Promise<AddressRoad[]>{const hit=colonies.get(c.cvegeo);if(hit&&d.now()-hit.at<3600000)return hit.roads;const pending=colonyInFlight.get(c.cvegeo);if(pending)return pending;
  const work=(async()=>{const geometry=JSON.stringify(await d.boundary(c));const [all,boundary]=await Promise.all([roads(c.municipalityCode),d.query(INEGI_COLONY_BOUNDS_SQL,[geometry])]);const b=boundary.rows[0],area:Bounds=[Number(b?.xmin),Number(b?.ymin),Number(b?.xmax),Number(b?.ymax)];if(!area.every(Number.isFinite)||area[0]>area[2]||area[1]>area[3])throw Error('INEGI_BOUNDARY_UNAVAILABLE');const candidates=nearby(c.municipalityCode,all,area);
   const result=candidates.length?await d.query(INEGI_COLONY_ROADS_SQL,[geometry,JSON.stringify(candidates)]):{rows:[]};const values:AddressRoad[]=result.rows.map(row=>({id:row.id,name:row.name,matchScope:row.match_scope,anchor:row.anchor?(typeof row.anchor==='string'?JSON.parse(row.anchor):row.anchor).coordinates:undefined,geometry:typeof row.geometry==='string'?JSON.parse(row.geometry):row.geometry})).filter(row=>row.geometry?.type==='MultiLineString'&&row.geometry.coordinates.length);if(colonies.size>=200)colonies.clear();colonies.set(c.cvegeo,{at:d.now(),roads:values});return values;
  })();colonyInFlight.set(c.cvegeo,work);try{return await work;}finally{colonyInFlight.delete(c.cvegeo);}
 }
 return {
  async suggest(token:unknown,query:string,c:DossierLookupContext){try{await context(token,c);const values=await colonyRoads(c);return {status:'RESOLVED' as const,items:[...new Map(values.filter(row=>!query||norm(row.name).includes(norm(query))).map(row=>[row.id,{placeId:row.id,name:row.name,description:row.matchScope==='PERIMETER'?`${row.name} · vía del perímetro; valide el domicilio en el mapa`:row.name,source:'INEGI' as const}])).values()].sort((a,b)=>a.name.localeCompare(b.name,'es')||a.placeId.localeCompare(b.placeId))};}catch(error){return failure(error,'STREETS');}},
  async convert(token:unknown,address:GoogleAddressInput,c:DossierLookupContext):Promise<DossierLookupResult>{try{const territory=await context(token,c);if(!address||typeof address.street!=='string'||typeof address.exteriorNumber!=='string'||!address.exteriorNumber.trim()||address.exteriorNumber.length>80)throw Error('INVALID_ADDRESS');const values=(await colonyRoads(c)).filter(row=>c.streetId?row.id===c.streetId:norm(row.name)===norm(address.street));
   const unique=[...new Map(values.map(row=>[row.id,row])).values()];const candidates:GoogleAddressCandidate[]=unique.map(row=>{const line=row.geometry.coordinates.reduce((best,next)=>next.length>best.length?next:best,[] as number[][]),point=row.matchScope==='PERIMETER'&&row.anchor?row.anchor:line[Math.floor(line.length/2)];return {placeId:row.id,inegiReference:reference(c,row.id),formattedAddress:`${row.name} ${address.exteriorNumber}, ${territory.neighborhood}, ${territory.municipality}`,latitude:point[1],longitude:point[0],precision:'APPROXIMATE',matchType:'APPROXIMATE',partialMatch:true,types:['route'],addressComponents:[],positionSource:'OPERATOR_MAP_PIN'};});return {status:candidates.length>1?'AMBIGUOUS':candidates.length?'APPROXIMATE':'NOT_FOUND',candidates,requiresHumanReview:true};}catch(error){return failure(error,'FORWARD');}},
  async reverse(token:unknown,p:{latitude:number;longitude:number},c:DossierLookupContext):Promise<DossierPointAddressResult>{try{const territory=await context(token,c);if(!p||!Number.isFinite(p.latitude)||!Number.isFinite(p.longitude)||p.latitude<21||p.latitude>22.8||p.longitude< -103.2||p.longitude> -101.5)throw Error('INVALID_ADDRESS');const geometry=JSON.stringify(await d.boundary(c)),all=await roads(c.municipalityCode),candidates=nearby(c.municipalityCode,all,[p.longitude-.0025,p.latitude-.0025,p.longitude+.0025,p.latitude+.0025]),result=await d.query(INEGI_PIN_ADDRESS_SQL,[p.longitude,p.latitude,c.municipalityCode,JSON.stringify(candidates),geometry,c.cvegeo,territory.neighborhood,c.streetId??null]),row=result.rows[0];if(!row||!row.name||!row.cvegeo)throw Error('INEGI_PIN_UNRESOLVED');const address={municipality:territory.municipality,neighborhood:row.nom_asen,street:row.name,exteriorNumber:''};return {status:'RESOLVED',address,formattedAddress:`${row.name}, ${row.nom_asen}, ${territory.municipality}`,municipalityCode:c.municipalityCode,cvegeo:row.cvegeo,numberConfirmed:false,inegiReference:reference({...c,cvegeo:row.cvegeo},row.id)};}catch(error){return failure(error,'REVERSE');}}
 };
}
