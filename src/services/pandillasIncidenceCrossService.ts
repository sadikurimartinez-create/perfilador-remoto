import 'server-only';
import {createHash} from 'crypto';
import {InstitutionalPandillasRepository} from './institutionalPandillasRepository';
import {authorizePandillasGangAccess} from './pandillasCatalogReadAccess';
import {resolveInstitutionalSessionIdentity} from './institutionalSessionIdentityService';
import {buildPandillasIncidenceTargets} from './pandillasIncidenceTargets';
import {queryPandillasIncidenceCross} from './pandillasIncidenceCrossRepository';
import {parseIncidenceCrossRequest,type IncidenceCrossResult} from '@/modules/pandillas/incidenceCross';
import type {GangEntity} from '@/modules/pandillas/pandillas.mapper';
const canonical=(v:any):string=>Array.isArray(v)?'['+v.map(canonical).join(',')+']':v&&typeof v==='object'?'{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+canonical(v[k])).join(',')+'}':JSON.stringify(v);
const hash=(v:unknown)=>createHash('sha256').update(canonical(v)).digest('hex');
export function createPandillasIncidenceCrossService(overrides:Partial<{
 identity:typeof resolveInstitutionalSessionIdentity;authorize:typeof authorizePandillasGangAccess;
 list:()=>Promise<GangEntity[]>;query:typeof queryPandillasIncidenceCross;now:()=>Date;
}>={}){
 const d={identity:resolveInstitutionalSessionIdentity,authorize:authorizePandillasGangAccess,list:async()=>{
  const rows=await new InstitutionalPandillasRepository().listMasterGangs();return rows.map(({scope,custody,...g})=>({...g,projectId:custody.custodyProjectId}));
 },query:queryPandillasIncidenceCross,now:()=>new Date(),...overrides};
 return {async query(token:unknown,input:unknown):Promise<IncidenceCrossResult>{
  const request=parseIncidenceCrossRequest(input),actor=await d.identity(token);
  const select=async()=>{const current=await d.identity(token);if(current.institutionalUserId!==actor.institutionalUserId||current.role!==actor.role||current.username!==actor.username)throw Error('INCIDENCE_CROSS_DENIED');
   const rows=await d.list();const gangs=request.gangIds.map(id=>{const matches=rows.filter(g=>g.id===id);if(matches.length!==1||!matches[0].projectId)throw Error('INCIDENCE_CROSS_DENIED');return matches[0];});
   for(const gang of gangs){const access=await d.authorize({sessionToken:token,gangId:gang.id,projectId:gang.projectId,action:'READ'});if(!access.allowed||access.actor.institutionalUserId!==actor.institutionalUserId)throw Error('INCIDENCE_CROSS_DENIED');}return gangs;
  };
  const gangs=await select(),snapshot=hash(gangs),{targets,omitted}=buildPandillasIncidenceTargets(gangs,request.memberRadiusMeters,request.domicileScope??'PRIMARY');
  const base={request,targets,omitted,source:'POSTGIS_VERIFIED_DATASETS' as const,sampleLimit:1000,gridLimit:2000,gridMeters:200,pointsTruncated:false,gridTruncated:false,attribution:'NOT_PERFORMED' as const,queriedAt:d.now().toISOString(),limitations:[
   'Conteos de registros de fuente; no equivalen a hechos independientes ni acreditan autoría.',
   'Los cruces pueden solaparse: sus conteos no deben sumarse. El total general cuenta cada registro una vez.',
   'Solo fuentes registradas VERIFIED, con huella, geometría y fecha dentro de su ventana declarada.',
   'La fecha y hora corresponden a los campos de la fuente; no se corrobora su significado como fecha del hecho.',
   'La precisión de los domicilios registrados requiere revisión. Se excluyen coordenadas de relleno y domicilios sin georreferencia.',
   'Las zonas DBSCAN son hipótesis calculadas; no acreditan control territorial. No se usan colonias nominales como polígonos ejecutables.'
  ]};
  if(!targets.length)return {...base,status:'NO_GEOGRAPHY',statistics:null};
  let statistics;try{statistics=await d.query(request,targets);}catch(error){if(hash(await select())!==snapshot)throw Error('INCIDENCE_CROSS_CONTEXT_CHANGED');const code=error instanceof Error?error.message:'';if(code==='INCIDENCE_CROSS_GEOMETRY_INVALID')throw error;return {...base,status:'UNAVAILABLE',statistics:null,reason:'No se pudo consultar el corpus PostGIS verificado. No acredita ausencia de incidentes.'};}
  if(hash(await select())!==snapshot)throw Error('INCIDENCE_CROSS_CONTEXT_CHANGED');
  return {...base,status:statistics.total?'SUCCESS':'EMPTY',statistics,pointsTruncated:statistics.total>statistics.points.length,gridTruncated:statistics.gridCells>statistics.grid.length};
 }};
}
