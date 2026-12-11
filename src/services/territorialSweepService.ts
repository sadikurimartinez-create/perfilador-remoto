import 'server-only';
import {createHash} from 'crypto';
import {InstitutionalPandillasRepository} from './institutionalPandillasRepository';
import {resolveInstitutionalSessionIdentity} from './institutionalSessionIdentityService';
import {authorizePandillasGangAccess} from './pandillasCatalogReadAccess';
import {authorizeInstitutionalProjectAccess} from './institutionalProjectAccessService';
import {createPandillasSelectedBaseMapService} from './pandillasSelectedBaseMapService';
import {influenceGeometryReader} from './pandillasInfluenceSelectionService';
import {buildPandillasIncidenceTargets} from './pandillasIncidenceTargets';
import {parseTerritorialSweepInput,validateTerritorialSweepResult,type TerritorialColony,type TerritorialSweepResult} from '@/modules/pandillas/territorialSweep';
import {readTerritorialCatalog,queryTerritorialSweep} from './territorialSweepRepository';
import type {GangEntity} from '@/modules/pandillas/pandillas.mapper';
const canonical=(v:any):string=>Array.isArray(v)?'['+v.map(canonical).join(',')+']':v&&typeof v==='object'?'{'+Object.keys(v).filter(k=>v[k]!==undefined).sort().map(k=>JSON.stringify(k)+':'+canonical(v[k])).join(',')+'}':JSON.stringify(v);
export const territorialSweepHash=(v:unknown)=>createHash('sha256').update(canonical(v)).digest('hex');
export function createTerritorialSweepService(overrides:Partial<{
 identity:typeof resolveInstitutionalSessionIdentity;authorize:typeof authorizePandillasGangAccess;authorizeAnalysis:typeof authorizeInstitutionalProjectAccess;
 list:()=>Promise<GangEntity[]>;baseMap:(token:unknown,ids:string[])=>ReturnType<ReturnType<typeof createPandillasSelectedBaseMapService>['read']>;
 geometry:ReturnType<typeof influenceGeometryReader>['readTerritorialSweepGeometry'];catalog:typeof readTerritorialCatalog;query:typeof queryTerritorialSweep;now:()=>Date;
}>={}){
 const d={identity:resolveInstitutionalSessionIdentity,authorize:authorizePandillasGangAccess,authorizeAnalysis:authorizeInstitutionalProjectAccess,
  list:async()=>{const rows=await new InstitutionalPandillasRepository().listMasterGangs();return rows.map(({scope,custody,...g})=>({...g,projectId:custody.custodyProjectId}));},
  baseMap:(token:unknown,ids:string[])=>createPandillasSelectedBaseMapService().read(token,ids),geometry:(input:Parameters<ReturnType<typeof influenceGeometryReader>['readTerritorialSweepGeometry']>[0])=>influenceGeometryReader().readTerritorialSweepGeometry(input),catalog:readTerritorialCatalog,query:queryTerritorialSweep,now:()=>new Date(),...overrides};
 async function scope(token:unknown,ids:unknown,analysis=false){
  if(!Array.isArray(ids)||!ids.length||ids.length>20||ids.some(id=>typeof id!=='string'||!/^[-A-Za-z0-9_]{1,1500}$/.test(id)||id.startsWith('static-gang-'))||new Set(ids).size!==ids.length)throw Error('TERRITORIAL_SWEEP_INVALID');
  const actor=await d.identity(token),selected=[...ids].sort() as string[];
  const resolve=async()=>{const fresh=await d.identity(token);if(fresh.institutionalUserId!==actor.institutionalUserId||fresh.role!==actor.role||fresh.username!==actor.username)throw Error('TERRITORIAL_SWEEP_DENIED');const all=await d.list();
   const gangs=selected.map(id=>{const matches=all.filter(g=>g.id===id);if(matches.length!==1||!matches[0].projectId)throw Error('TERRITORIAL_SWEEP_DENIED');return matches[0];});
   for(const g of gangs){const access=await d.authorize({sessionToken:token,gangId:g.id!,projectId:g.projectId!,action:'READ'});if(!access.allowed||access.actor.institutionalUserId!==actor.institutionalUserId)throw Error('TERRITORIAL_SWEEP_DENIED');}
   if(analysis)for(const projectId of new Set(gangs.map(g=>g.projectId!))){const access=await d.authorizeAnalysis({sessionToken:token,projectId,action:'GENERATE_REPORT'});if(!access.allowed||access.actor.institutionalUserId!==actor.institutionalUserId)throw Error('TERRITORIAL_SWEEP_ANALYSIS_DENIED');}return gangs;
  };
  const gangs=await resolve(),snapshot=territorialSweepHash(gangs),checkpoint=async()=>{if(territorialSweepHash(await resolve())!==snapshot)throw Error('TERRITORIAL_SWEEP_CONTEXT_CHANGED');};return {gangs,checkpoint,actor};
 }
 async function catalog(token:unknown,ids:unknown){const s=await scope(token,ids);const value=await d.catalog();await s.checkpoint();return value;}
 async function query(token:unknown,raw:unknown,analysis=false):Promise<TerritorialSweepResult>{
  const input=parseTerritorialSweepInput(raw),s=await scope(token,input.gangIds,analysis),catalog=await d.catalog();
  if(input.categories.some(id=>!catalog.categories.some(c=>c.id===id)))throw Error('TERRITORIAL_SWEEP_INVALID');await s.checkpoint();
  const map=await d.baseMap(token,input.gangIds),colonies:TerritorialColony[]=[],seen=new Map<string,TerritorialColony>();
  for(const g of map.gangs)for(const item of g.items??[]){if(!item.value||item.value.visualizationEligibility!=='BASE_CARTOGRAPHY_ONLY')continue;
   const v=item.value as typeof item.value & {geometryFingerprint?:string;sourcePackageSha256?:string},r=await d.geometry({cvegeo:v.cvegeo,municipalityCode:v.municipalityCode,datasetVersionId:v.datasetVersionId});await s.checkpoint();
   if(r.status!=='TERRITORIAL_SWEEP_GEOMETRY_RESOLVED')throw Error('TERRITORIAL_SWEEP_GEOMETRY_UNAVAILABLE');
   if(v.geometryFingerprint!==undefined&&r.value.geometryFingerprint!==v.geometryFingerprint||v.sourcePackageSha256!==undefined&&r.value.sourcePackageSha256!==v.sourcePackageSha256||r.value.name!==v.name||r.value.cvegeo!==v.cvegeo||r.value.datasetVersionId!==v.datasetVersionId||territorialSweepHash(r.value.geometry)!==territorialSweepHash(v.geometry))throw Error('TERRITORIAL_SWEEP_CONTEXT_CHANGED');
   const key=v.datasetVersionId+':'+v.cvegeo,existing=seen.get(key);if(existing){if(existing.geometryFingerprint!==r.value.geometryFingerprint)throw Error('TERRITORIAL_SWEEP_CONTEXT_CHANGED');if(!existing.gangIds.includes(g.gangId))existing.gangIds.push(g.gangId);}
   else{const colony={key,cvegeo:v.cvegeo,name:v.name,datasetVersionId:v.datasetVersionId,geometryFingerprint:r.value.geometryFingerprint,gangIds:[g.gangId],geometry:r.value.geometry};seen.set(key,colony);colonies.push(colony);}
  }
  if(colonies.length>100)throw Error('TERRITORIAL_SWEEP_CAPACITY');colonies.sort((a,b)=>a.key.localeCompare(b.key));colonies.forEach(c=>c.gangIds.sort());
  const missingGangIds=input.gangIds.filter(id=>!colonies.some(c=>c.gangIds.includes(id)));
  const homes=buildPandillasIncidenceTargets(s.gangs.filter(g=>!missingGangIds.includes(g.id!)).map(g=>({...g,poligono:[],geometrias:[]})),input.radiusMeters,'ALL').targets.filter(t=>t.kind==='DOMICILE');
  const statistics=colonies.length&&(input.mode==='COLONIES'||homes.length)?await d.query(input,colonies,homes):null;await s.checkpoint();
  // Revalidate the selected cartographic bindings as well as current custody grants.
  const after=await d.baseMap(token,input.gangIds);if(territorialSweepHash(map)!==territorialSweepHash(after))throw Error('TERRITORIAL_SWEEP_CONTEXT_CHANGED');await s.checkpoint();
  const limitations=['Cada registro se cuenta una vez por fuente en la unión de colonias; los conteos de colonias solapadas no se suman.',
   'Incidencia registrada y reportes 911/089 conservan su procedencia. El total no equivale a delitos corroborados ni a eventos independientes conciliados entre fuentes.',
   'El mapa por círculos utiliza celdas de 500 m con al menos tres registros de una misma categoría y fuente. No se entregan coordenadas exactas de reportes.',
   'Los círculos distinguen categorías y fuentes en centros agregados de las celdas consultadas. Su tamaño facilita la lectura y no representa un radio de riesgo.',
   'Las colonias se resuelven por clave y versión verificadas. El nombre nominal no se convierte en geometría y no se exige dibujar manualmente un polígono.',
   'Las ventanas declaradas de cobertura no acreditan captura exhaustiva. Los periodos sin cobertura no equivalen a cero.',
   'La selección de una pandilla establece referencias de consulta; no atribuye hechos, pertenencia ni control territorial.'];
  const body={version:'TERRITORIAL_SWEEP_V1' as const,input,gangs:s.gangs.map(g=>({id:g.id!,name:g.nombre})),colonies,missingGangIds,homes,statistics,datasets:catalog.datasets,limitations};
  return validateTerritorialSweepResult({...body,fingerprint:territorialSweepHash(body),queriedAt:d.now().toISOString(),status:!statistics?'NO_GEOGRAPHY':statistics.total?'SUCCESS':'EMPTY'},input);
 }
 return {scope,catalog,query};
}
