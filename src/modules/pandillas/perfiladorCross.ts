import {perfiladorAnalysisArea, PERFILADOR_AREA_POLICY} from '@/utils/perfiladorAnalysisArea';
import type {GangEntity} from '@/modules/pandillas/pandillas.mapper';
import {memberDomiciles} from '@/modules/pandillas/memberDomiciles';
import {hasValidCoordinates,isGeocodingReliable,haversineMeters} from '@/utils/geoActorValidation';
import {resolveCanonicalAcquisitionGeography,type CanonicalGeometry} from '@/utils/canonicalProjectGeography';

export interface PandillasCrossRequest {projectId:string;query:string;radiusMeters:number}
export interface CrossReference {key:string;kind:'MEMBER_ADDRESS'|'REGISTERED_POINT'|'REGISTERED_SHAPE';label:string;geometry:CanonicalGeometry;radiusMeters:number}
export interface CrossMatch {gangId:string;name:string;zone:string;reasons:string[];memberMatches:number;distanceMeters:number|null;references:CrossReference[]}
export interface PandillasContextReference {referenceId:string;gangId:string;groupName:string;declaredZone:string;addressText:string|null;neighborhood:string|null;reason:'NO_USABLE_COORDINATES'|'DECLARED_CATALOG_ZONE';association:'QUERY_TEXT_MATCH'|'CATALOG_CONTEXT_ONLY';geometry:null;influenceEstablished:false;reviewStatus:'PENDING_ANALYST_REVIEW'}
export interface PerfiladorPandillasCross {
 catalogSnapshotHash?:string;
 contextualReferences?:PandillasContextReference[];
 schema:'PERFILADOR_PANDILLAS_CROSS_V1';projectId:string;request:PandillasCrossRequest;
 queryArea?:{center:{lat:number;lng:number};radiusMeters:number;policy:string};
 status:'SUCCESS'|'EMPTY';queriedAt:string;fingerprint:string;geographyId:string|null;
 scannedGangs:number;scannedMembers:number;usableReferences:number;omittedReferences:number;
 matches:CrossMatch[];totalMatches:number;truncated:boolean;
 contextAreas:Array<{gangId:string;label:string;geometry:CanonicalGeometry}>;
 contextUnavailable:boolean;summary:string;limitations:string[];
}
export function parsePandillasCrossRequest(raw:unknown):PandillasCrossRequest{
 const r=raw as Record<string,unknown>;
 if(!r||typeof r!=='object'||Array.isArray(r)||Object.keys(r).some(k=>!['projectId','query','radiusMeters'].includes(k))
 ||typeof r.projectId!=='string'||!/^[A-Za-z0-9_-]{1,150}$/.test(r.projectId)
 ||typeof r.query!=='string'||r.query.trim().length<3||r.query.length>4000||/[\x00-\x08]/.test(r.query)
 ||!Number.isInteger(r.radiusMeters)||Number(r.radiusMeters)<1||!Number.isSafeInteger(r.radiusMeters))throw Error('PANDILLAS_CROSS_INVALID');
 return {projectId:r.projectId,query:r.query.trim(),radiusMeters:Number(r.radiusMeters)};
}
const normalize=(v:unknown)=>typeof v==='string'?v.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim():'';
function contains(query:string,value:unknown){const text=normalize(value);return text.length>=3&&(' '+query+' ').includes(' '+text+' ');}
type P=[number,number];
const valid=(p:any):p is P=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite)&&Math.abs(p[0])<=180&&Math.abs(p[1])<=90;
export function crossGeometryValid(g:any):g is CanonicalGeometry{
 if(!g||typeof g!=='object')return false;
 const line=(r:any,min:number)=>Array.isArray(r)&&r.length>=min&&r.length<=1000&&r.every(valid);
 if(g.type==='Point')return valid(g.coordinates);
 if(g.type==='LineString')return line(g.coordinates,2);
 if(g.type==='Polygon')return Array.isArray(g.coordinates)&&g.coordinates.length>0&&g.coordinates.length<=20&&g.coordinates.every((r:any)=>line(r,4)&&JSON.stringify(r[0])===JSON.stringify(r[r.length-1]));
 if(g.type==='MultiPolygon')return Array.isArray(g.coordinates)&&g.coordinates.length>0&&g.coordinates.length<=20&&g.coordinates.every((c:any)=>crossGeometryValid({type:'Polygon',coordinates:c}));
 return false;
}
function points(g:CanonicalGeometry):P[]{return g.type==='Point'?[g.coordinates]:g.type==='LineString'?g.coordinates:g.type==='Polygon'?g.coordinates.flat():g.coordinates.flat(2);}
function lines(g:CanonicalGeometry):P[][]{return g.type==='Point'?[]:g.type==='LineString'?[g.coordinates]:g.type==='Polygon'?g.coordinates:g.coordinates.flat();}
const distance=(a:P,b:P)=>haversineMeters(a[1],a[0],b[1],b[0]);
function pointSegment(p:P,a:P,b:P){const x=Math.cos(p[1]*Math.PI/180),dx=(b[0]-a[0])*x,dy=b[1]-a[1],den=dx*dx+dy*dy,t=den?Math.max(0,Math.min(1,(((p[0]-a[0])*x)*dx+(p[1]-a[1])*dy)/den)):0;return distance(p,[a[0]+t*(b[0]-a[0]),a[1]+t*(b[1]-a[1])]);}
function ringContains(p:P,ring:P[]){let inside=false;for(let i=0,j=ring.length-1;i<ring.length;j=i++){const a=ring[i],b=ring[j];if(pointSegment(p,a,b)<0.01)return true;if((a[1]>p[1])!==(b[1]>p[1])&&p[0]<(b[0]-a[0])*(p[1]-a[1])/(b[1]-a[1])+a[0])inside=!inside;}return inside;}
function inside(p:P,g:CanonicalGeometry):boolean{if(g.type==='MultiPolygon')return g.coordinates.some(c=>inside(p,{type:'Polygon',coordinates:c}));return g.type==='Polygon'&&ringContains(p,g.coordinates[0])&&!g.coordinates.slice(1).some(r=>ringContains(p,r));}
function intersects(a:P,b:P,c:P,d:P){const cross=(p:P,q:P,r:P)=>(q[0]-p[0])*(r[1]-p[1])-(q[1]-p[1])*(r[0]-p[0]);const x=cross(a,b,c),y=cross(a,b,d),z=cross(c,d,a),w=cross(c,d,b);return x*y<0&&z*w<0;}
export function crossGeometryDistance(a:CanonicalGeometry,b:CanonicalGeometry):number{
 if(!crossGeometryValid(a)||!crossGeometryValid(b))throw Error('PANDILLAS_CROSS_GEOMETRY_INVALID');
 const ap=points(a),bp=points(b),al=lines(a),bl=lines(b);
 if(ap.some(p=>inside(p,b))||bp.some(p=>inside(p,a)))return 0;
 for(const l of al)for(let i=1;i<l.length;i++)for(const r of bl)for(let j=1;j<r.length;j++)if(intersects(l[i-1],l[i],r[j-1],r[j]))return 0;
 let min=Infinity;
 for(const p of ap){for(const q of bp)min=Math.min(min,distance(p,q));for(const l of bl)for(let i=1;i<l.length;i++)min=Math.min(min,pointSegment(p,l[i-1],l[i]));}
 for(const p of bp)for(const l of al)for(let i=1;i<l.length;i++)min=Math.min(min,pointSegment(p,l[i-1],l[i]));
 return min;
}
export function registeredCrossReferences(gang:GangEntity){
 const references:CrossReference[]=[];let omitted=0;
 const add=(key:string,kind:CrossReference['kind'],label:string,geometry:any,radiusMeters=0)=>{
  if(!crossGeometryValid(geometry)){omitted++;return;}references.push({key,kind,label,geometry,radiusMeters});
 };
 for(const [i,m]of(gang.integrantes??[]).entries())for(const a of memberDomiciles(m)){
  const geo=a.georreferencia;if(!geo||!hasValidCoordinates(geo)||!isGeocodingReliable(geo)){omitted++;continue;}
  add(gang.id+':member:'+i+':'+a.id,'MEMBER_ADDRESS','Domicilio registrado · '+(a.principal?'principal':'adicional'),{type:'Point',coordinates:[geo.lng,geo.lat]});
 }
 if(gang.coordenadas&&hasValidCoordinates(gang.coordenadas))add(gang.id+':point','REGISTERED_POINT','Punto registrado',{type:'Point',coordinates:[gang.coordenadas.lng,gang.coordenadas.lat]});
 const polygon=(p:any[])=>{const c=p.map(v=>[v.lng,v.lat]);if(c.length&&JSON.stringify(c[0])!==JSON.stringify(c[c.length-1]))c.push(c[0]);return {type:'Polygon',coordinates:[c]};};
 if(gang.poligono?.length)add(gang.id+':polygon','REGISTERED_SHAPE','Polígono registrado',polygon(gang.poligono));
 for(const shape of gang.geometrias??[]){
  if(shape.tipo==='poligono')add(gang.id+':shape:'+shape.id,'REGISTERED_SHAPE',shape.nombre,polygon(shape.puntos??[]));
  else if(['buffer','zona_riesgo','corredor'].includes(shape.tipo)&&typeof shape.radio==='number'&&shape.radio>0&&shape.radio<=10000){
   const p=shape.puntos??[],geometry=shape.tipo==='corredor'?{type:'LineString',coordinates:p.map(v=>[v.lng,v.lat])}:{type:'Point',coordinates:[p[0]?.lng,p[0]?.lat]};
   add(gang.id+':shape:'+shape.id,'REGISTERED_SHAPE',shape.nombre,geometry,shape.radio);
  }else omitted++;
 }
 if(references.length>1000)throw Error('PANDILLAS_CROSS_CAPACITY');
 return {references,omitted};
}
/** Documentary inventory is separate from all spatial matches and map layers. */
export function pandillasContextReferences(gang:GangEntity,query:string):PandillasContextReference[]{
 if(!gang.id)return [];
 const text=normalize(query),declaredZone=gang.zonaInfluencia||'',base={gangId:gang.id,groupName:gang.nombre,declaredZone,geometry:null,influenceEstablished:false as const,reviewStatus:'PENDING_ANALYST_REVIEW' as const};
 const rows:PandillasContextReference[]=[];
 for(const [i,m]of(gang.integrantes??[]).entries())for(const a of memberDomiciles(m)){
  const g=a.georreferencia;if(g&&hasValidCoordinates(g)&&isGeocodingReliable(g))continue;
  const neighborhood=a.capturedAddress?.neighborhood||null;
  rows.push({...base,referenceId:gang.id+':member:'+i+':'+a.id,addressText:a.domicilio||null,neighborhood,reason:'NO_USABLE_COORDINATES',association:contains(text,neighborhood)||contains(text,declaredZone)?'QUERY_TEXT_MATCH':'CATALOG_CONTEXT_ONLY'});
 }
 for(const [i,zone]of [...new Set([declaredZone,...gang.coloniasAsociadas??[]].filter(Boolean))].entries())rows.push({...base,referenceId:gang.id+':catalog-zone:'+i,addressText:null,neighborhood:zone,reason:'DECLARED_CATALOG_ZONE',association:contains(text,zone)?'QUERY_TEXT_MATCH':'CATALOG_CONTEXT_ONLY'});
 return rows;
}
export function buildPerfiladorPandillasCross(request:PandillasCrossRequest,project:Record<string,any>,gangs:GangEntity[],now:string):Omit<PerfiladorPandillasCross,'fingerprint'>{
 const geography=resolveCanonicalAcquisitionGeography({...project,id:request.projectId}),area=perfiladorAnalysisArea({canonicalGeography:geography?{...geography,type:geography.geographyType,validationStatus:"VALID"}:null}),geometry:CanonicalGeometry|undefined=area?{type:"Point",coordinates:[area.center.lng,area.center.lat]}:undefined;
 if(area)request={...request,radiusMeters:area.radiusMeters};
 if(geometry&&!crossGeometryValid(geometry))throw Error('PANDILLAS_CROSS_GEOMETRY_INVALID');
 const text=normalize(request.query),matches:CrossMatch[]=[],contextualReferences:PandillasContextReference[]=[];let usableReferences=0,omittedReferences=0,scannedMembers=0;
 for(const gang of gangs){
  if(!gang.id||gang.id.startsWith('static-gang-'))continue;
  contextualReferences.push(...pandillasContextReferences(gang,request.query));
  const built=registeredCrossReferences(gang);usableReferences+=built.references.length;omittedReferences+=built.omitted;scannedMembers+=(gang.integrantes??[]).length;
  const reasons:string[]=[];
  if(contains(text,gang.nombre))reasons.push('Nombre de pandilla');
  if((gang.aliasConocidos??'').split(/[,;|/]/).some(alias=>contains(text,alias)))reasons.push('Alias de pandilla');
  if([gang.zonaInfluencia,...gang.coloniasAsociadas??[]].some(zone=>contains(text,zone)))reasons.push('Zona mencionada en el catálogo');
  const memberMatches=(gang.integrantes??[]).filter(m=>contains(text,m.nombre)||contains(text,m.alias)).length;
  if(memberMatches)reasons.push('Nombre o alias de integrante');
  let minimum=Infinity;const nearby:CrossReference[]=[];
  if(geometry)for(const ref of built.references){const d=Math.max(0,crossGeometryDistance(geometry,ref.geometry)-ref.radiusMeters);minimum=Math.min(minimum,d);if(d<=request.radiusMeters)nearby.push(ref);}
  if(nearby.length)reasons.push('Referencia registrada dentro del área de consulta');
  if(reasons.length)matches.push({gangId:gang.id,name:gang.nombre,zone:gang.zonaInfluencia||'',reasons,memberMatches,distanceMeters:Number.isFinite(minimum)?Math.round(minimum):null,references:nearby.length?nearby:built.references});
 }
 if(usableReferences>10000||contextualReferences.length>10000)throw Error('PANDILLAS_CROSS_CAPACITY');
 matches.sort((a,b)=>(b.memberMatches>0?1:0)-(a.memberMatches>0?1:0)||(a.distanceMeters??Infinity)-(b.distanceMeters??Infinity)||a.name.localeCompare(b.name));
 const selected=matches.slice(0,50),totalMatches=matches.length,truncated=totalMatches>selected.length;
 return {schema:'PERFILADOR_PANDILLAS_CROSS_V1',contextualReferences,projectId:request.projectId,request,...(area?{queryArea:{center:area.center,radiusMeters:area.radiusMeters,policy:PERFILADOR_AREA_POLICY}}:{}),status:totalMatches?'SUCCESS':'EMPTY',queriedAt:now,geographyId:geography?.geographyId??null,scannedGangs:gangs.length,scannedMembers,usableReferences,omittedReferences,matches:selected,totalMatches,truncated,contextAreas:[],contextUnavailable:false,summary:'',limitations:[
  'Las coincidencias describen registros del catálogo consultado y proximidad geográfica; no acreditan por sí mismas participación en un evento.',
  ...(geography?[]:['El expediente no tiene geografía utilizable: esta consulta conserva únicamente coincidencias documentales.']),
  ...(omittedReferences?['Se excluyeron del cruce espacial '+omittedReferences+' referencias sin coordenadas utilizables; sus textos disponibles se conservan separadamente para revisión. No acreditan presencia o influencia.']:[]),
  ...(truncated?['Se muestran las primeras 50 coincidencias de '+totalMatches+'. Precisa la consulta para acotar el resultado.']:[])
 ]};
}
export function pandillasCrossSummary(c:Pick<PerfiladorPandillasCross,'totalMatches'|'scannedGangs'|'scannedMembers'|'matches'|'request'|'queriedAt'|'truncated'>){
 return 'Consulta al módulo de Pandillas del '+c.queriedAt.slice(0,10)+': se revisaron '+c.scannedGangs+' pandillas y '+c.scannedMembers+' integrantes. '+(c.totalMatches?'Se encontraron '+c.totalMatches+' coincidencias'+(c.truncated?' (se muestran 50)':'')+'. '+c.matches.slice(0,6).map(m=>m.name+': '+m.reasons.join(', ')+(m.distanceMeters!==null?' · distancia mínima '+m.distanceMeters+' m':'')+'.').join(' ')+(c.matches.length>6?' El detalle de las demás coincidencias se conserva en el expediente.':''):'No se encontraron coincidencias dentro del alcance de esta consulta.')+' La proximidad se evaluó hasta '+c.request.radiusMeters+' metros del área del expediente; las coincidencias nominales se identifican por separado.';
}
