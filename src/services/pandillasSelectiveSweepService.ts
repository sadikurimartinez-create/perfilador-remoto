import 'server-only';
import {createHash} from 'crypto';
import {InstitutionalPandillasRepository} from './institutionalPandillasRepository';
import {resolveInstitutionalSessionIdentity} from './institutionalSessionIdentityService';
import {authorizePandillasGangAccess} from './pandillasCatalogReadAccess';
import {authorizeInstitutionalProjectAccess} from './institutionalProjectAccessService';
import {buildPandillasIncidenceTargets} from './pandillasIncidenceTargets';
import {querySelectiveSweep} from './pandillasSelectiveSweepRepository';
import {createPandillasSelectedBaseMapService} from './pandillasSelectedBaseMapService';
import {parseSelectiveSweepInput,sweepDomicileGangIds,sweepTargetSelected,validateSelectiveSweepResult,type SelectiveSweepResult,type SweepCrosses} from '@/modules/pandillas/selectiveSweep';
import type {GangEntity} from '@/modules/pandillas/pandillas.mapper';
const canonical=(v:any):string=>Array.isArray(v)?'['+v.map(canonical).join(',')+']':v&&typeof v==='object'?'{'+Object.keys(v).filter(k=>v[k]!==undefined).sort().map(k=>JSON.stringify(k)+':'+canonical(v[k])).join(',')+'}':JSON.stringify(v);
export const selectiveSweepHash=(value:unknown)=>createHash('sha256').update(canonical(value)).digest('hex');
export function createSelectiveSweepService(overrides:Partial<{
 identity:typeof resolveInstitutionalSessionIdentity;authorize:typeof authorizePandillasGangAccess;authorizeAnalysis:typeof authorizeInstitutionalProjectAccess;
 list:()=>Promise<GangEntity[]>;query:typeof querySelectiveSweep;now:()=>Date; contextMap:(token:unknown,ids:string[])=>Promise<SelectiveSweepResult['contextAreas']>;
}>={}){
 const d={identity:resolveInstitutionalSessionIdentity,authorize:authorizePandillasGangAccess,authorizeAnalysis:authorizeInstitutionalProjectAccess,list:async()=>{
  const rows=await new InstitutionalPandillasRepository().listMasterGangs();return rows.map(({scope,custody,...gang})=>({...gang,projectId:custody.custodyProjectId}));
 },query:querySelectiveSweep,now:()=>new Date(),contextMap:async(token:unknown,ids:string[])=>{
  const map=await createPandillasSelectedBaseMapService().read(token,ids);
  return map.gangs.flatMap(g=>g.items?.flatMap((item:any)=>item.value?.visualizationEligibility==='BASE_CARTOGRAPHY_ONLY'?[{key:g.gangId+':'+item.referenceId,label:item.value.name,geometry:item.value.geometry}]:[])??[]);
 },...overrides};
 async function scope(token:unknown,raw:unknown,analysis=false){
  const input=parseSelectiveSweepInput(raw),actor=await d.identity(token);
  const resolve=async()=>{
   const fresh=await d.identity(token);if(fresh.institutionalUserId!==actor.institutionalUserId||fresh.username!==actor.username||fresh.role!==actor.role)throw Error('SELECTIVE_SWEEP_DENIED');
   const rows=await d.list(),gangs=input.request.gangIds.map(id=>{const matches=rows.filter(g=>g.id===id);if(matches.length!==1||!matches[0].projectId)throw Error('SELECTIVE_SWEEP_DENIED');return matches[0];});
   for(const gang of gangs){const access=await d.authorize({sessionToken:token,gangId:gang.id,projectId:gang.projectId,action:'READ'});if(!access.allowed||access.actor.institutionalUserId!==actor.institutionalUserId)throw Error('SELECTIVE_SWEEP_DENIED');}
   if(analysis)for(const projectId of new Set(gangs.map(g=>g.projectId!))){const access=await d.authorizeAnalysis({sessionToken:token,projectId,action:'GENERATE_REPORT'});if(!access.allowed||access.actor.institutionalUserId!==actor.institutionalUserId)throw Error('SELECTIVE_SWEEP_ANALYSIS_DENIED');}
   return gangs;
  };
  const gangs=await resolve(),snapshot=selectiveSweepHash(gangs);
  const checkpoint=async()=>{if(selectiveSweepHash(await resolve())!==snapshot)throw Error('SELECTIVE_SWEEP_CONTEXT_CHANGED');};
  return {input,gangs,checkpoint,actor};
 }
 async function query(token:unknown,raw:unknown):Promise<SelectiveSweepResult>{
  const s=await scope(token,raw),input=s.input;
  const built=buildPandillasIncidenceTargets(s.gangs.map(g=>({...g,integrantes:sweepDomicileGangIds(input).includes(g.id!)?g.integrantes:[],poligono:input.zoneGangIds.includes(g.id!)?g.poligono:[],geometrias:input.zoneGangIds.includes(g.id!)?g.geometrias:[]})),input.request.memberRadiusMeters,'ALL');
  const targets=built.targets.filter(t=>sweepTargetSelected(t,input));
  // Cartographic context is never passed to the spatial query or counted as a target.
  let contextAreas:SelectiveSweepResult['contextAreas']=[],contextMapUnavailable=false;
  try{contextAreas=await d.contextMap(token,input.request.gangIds);}catch{contextMapUnavailable=true;}
  await s.checkpoint();
  const emptyCrosses:SweepCrosses={byTargetOffence:[],byOffenceMonth:[],byOffenceHour:[]};
  const base={version:'SELECTIVE_EMERGENCY_SWEEP_V1' as const,input,request:input.request,targets,omitted:built.omitted,source:'POSTGIS_VERIFIED_DATASETS' as const,sampleLimit:0,gridLimit:1000,gridMeters:500,pointsTruncated:false,gridTruncated:false,attribution:'NOT_PERFORMED' as const,queriedAt:d.now().toISOString(),limitations:[
   'Reportes 911/089 con igual peso analítico; no son delitos corroborados ni eventos independientes acreditados.',
   'El total cuenta cada registro una vez en la unión de áreas. Los conteos de referencias solapadas no se suman.',
   'Los símbolos de reportes son centros de celdas de 500 m con al menos tres registros por categoría; no son domicilios ni puntos exactos de los reportes.',
   'La inclusión espacial se calcula con las coordenadas originales en el servidor; el centro agregado mostrado puede caer fuera de un radio o de un polígono.',
   'Solo se usan domicilios registrados utilizables, polígonos, radios y corredores guardados; no se reconstruyen colonias ni se usan hipótesis DBSCAN como influencia acreditada.',
   'Una coincidencia territorial no demuestra pertenencia, autoría, causalidad, control territorial ni riesgo individual. Sin denominadores comparables no se estiman tasas de criminalidad.',
   'Las fechas y horas son de los campos de la fuente. La categoría de violencia contra las mujeres conserva ese alcance y no representa todas las formas de violencia de género.',
   'DA - NARCOMENUDEO y NARCOMENUDEO se agrupan como Narcomenudeo; las diferencias de mayúsculas se normalizan. Se conservan categorías separadas de violencia familiar, pareja y otras.'
  ]};
  const blankMap={cells:[],areas:[],gridMeters:500 as const,minimumRecords:3 as const,eligibleCells:0,representedRecords:0,suppressedRecords:0,limitedRecords:0,truncated:false};
  const finish=(status:SelectiveSweepResult['status'],statistics:SelectiveSweepResult['statistics'],crosses=emptyCrosses,map:SelectiveSweepResult['map']=blankMap,reason?:string)=>{
   const fingerprint=selectiveSweepHash({input,targets,statistics,crosses,map,contextAreas});
   return validateSelectiveSweepResult({...base,status,statistics,crosses,map,contextAreas,contextMapUnavailable,fingerprint,...(reason?{reason}:{})},input);
  };
  if(!targets.length){await s.checkpoint();return finish('NO_GEOGRAPHY',null);}
  let rawStats;try{rawStats=await d.query(input.request,targets);}catch(error){
   await s.checkpoint();if(error instanceof Error&&['INCIDENCE_CROSS_GEOMETRY_INVALID','SELECTIVE_SWEEP_RESPONSE_INVALID'].includes(error.message))throw error;
   return finish('UNAVAILABLE',null,emptyCrosses,blankMap,'No se pudo consultar la fuente verificada; no confirma ausencia de reportes.');
  }
  await s.checkpoint();
  const {mapCells,mapAreas,mapCellCount,mapEligibleRecords,mapRepresentedRecords,byTargetOffence,byOffenceMonth,byOffenceHour,...statistics}=rawStats;
  const map={cells:mapCells,areas:mapAreas,gridMeters:500 as const,minimumRecords:3 as const,eligibleCells:mapCellCount,representedRecords:mapRepresentedRecords,suppressedRecords:statistics.total-mapEligibleRecords,limitedRecords:mapEligibleRecords-mapRepresentedRecords,truncated:mapCellCount>mapCells.length};
  return finish(statistics.total?'SUCCESS':'EMPTY',statistics,{byTargetOffence,byOffenceMonth,byOffenceHour},map);
 }
 return {query,scope};
}
