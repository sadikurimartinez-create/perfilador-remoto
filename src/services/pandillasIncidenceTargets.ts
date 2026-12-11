import {memberDomiciles,memberForPrimaryMap} from '@/modules/pandillas/memberDomiciles';
import type {GangEntity} from '@/modules/pandillas/pandillas.mapper';
import type {IncidenceCrossTarget} from '@/modules/pandillas/incidenceCross';
import {GangGISAnalysisLayer} from '@/lib/providers/gangGISAnalysisLayer';
const point=(v:any):v is {lat:number;lng:number}=>v&&typeof v.lat==='number'&&Number.isFinite(v.lat)&&v.lat>=21&&v.lat<=22.8&&typeof v.lng==='number'&&Number.isFinite(v.lng)&&v.lng>=-103.2&&v.lng<=-101.5;
const rejected=(status:unknown)=>typeof status==='string'&&/jitter|fallback|invalid|colonia|city/i.test(status);
export function buildPandillasIncidenceTargets(gangs:GangEntity[],radius:number,domicileScope:'PRIMARY'|'ALL'='PRIMARY'){
 const targets:IncidenceCrossTarget[]=[];const omitted={members:0,shapes:0};
 for(const gang of gangs){
  const base={gangId:gang.id!,gangName:gang.nombre};
  (gang.integrantes??[]).forEach((m,index)=>{
   const addresses=memberDomiciles(m).filter(row=>domicileScope==='ALL'||row.principal);let used=false;
   for(const address of addresses){const geo=address.georreferencia;
    if(!point(geo)||rejected(geo.status)||!address.domicilio?.trim())continue;used=true;
    targets.push({...base,key:address.principal?`${gang.id}:member:${index}`:`${gang.id}:member:${index}:address:${address.id}`,label:`${m.alias||m.nombre||`Integrante ${index+1}`} · ${address.principal?'principal':'adicional'}`,kind:'DOMICILE',mode:'RADIUS',geometry:{type:'Point',coordinates:[geo.lng,geo.lat]},radiusMeters:radius,precision:'REGISTERED_COORDINATES'});
   }
   if(!used)omitted.members++;
  });
  const addPolygon=(key:string,label:string,points:any[],kind:'DECLARED_ZONE'|'INFERRED_ZONE')=>{if(!Array.isArray(points)||points.length<3||points.length>500||!points.every(point)||new Set(points.map(p=>`${p.lng},${p.lat}`)).size<3){omitted.shapes++;return;}const ring=points.map(p=>[p.lng,p.lat]);if(JSON.stringify(ring[0])!==JSON.stringify(ring[ring.length-1]))ring.push([...ring[0]]);targets.push({...base,key,label,kind,mode:'GEOMETRY',geometry:{type:'Polygon',coordinates:[ring]},radiusMeters:0,precision:kind==='INFERRED_ZONE'?'CALCULATED_HYPOTHESIS':'DECLARED_GEOMETRY'});};
  if(gang.poligono?.length)addPolygon(`${gang.id}:legacy-zone`,'Polígono registrado',gang.poligono,'DECLARED_ZONE');
  for(const shape of gang.geometrias??[]){
   if(shape.tipo==='poligono')addPolygon(`${gang.id}:shape:${shape.id}`,shape.nombre||'Zona registrada',shape.puntos,'DECLARED_ZONE');
   else if(['buffer','zona_riesgo'].includes(shape.tipo)&&point(shape.puntos?.[0])&&typeof shape.radio==='number'&&shape.radio>=1&&shape.radio<=10000)targets.push({...base,key:`${gang.id}:shape:${shape.id}`,label:shape.nombre||'Radio registrado',kind:'DECLARED_ZONE',mode:'RADIUS',geometry:{type:'Point',coordinates:[shape.puntos[0].lng,shape.puntos[0].lat]},radiusMeters:shape.radio,precision:'DECLARED_GEOMETRY'});
   else if(shape.tipo==='corredor'&&shape.puntos?.length>=2&&shape.puntos.length<=500&&shape.puntos.every(point)&&typeof shape.radio==='number'&&shape.radio>=1&&shape.radio<=2000)targets.push({...base,key:`${gang.id}:shape:${shape.id}`,label:shape.nombre||'Corredor registrado',kind:'CORRIDOR',mode:'RADIUS',geometry:{type:'LineString',coordinates:shape.puntos.map(p=>[p.lng,p.lat])},radiusMeters:shape.radio,precision:'DECLARED_GEOMETRY'});
   else omitted.shapes++;
  }
  // Same clustering as the existing map, explicitly distinguished from recorded zones.
  const located={...gang,integrantes:(gang.integrantes??[]).map(memberForPrimaryMap).filter(m=>point(m.georreferencia)&&!rejected(m.georreferencia.status)&&typeof m.domicilioConocido==='string'&&m.domicilioConocido.trim().length>=3)};
  for(const zone of GangGISAnalysisLayer.processGISData([located]).zones)addPolygon(`${gang.id}:inferred:${zone.zone_id}`,'Zona calculada DBSCAN (hipótesis)',zone.points,'INFERRED_ZONE');
 }
 if(targets.length>500)throw Error('INCIDENCE_CROSS_CAPACITY');
 if(new Set(targets.map(t=>t.key)).size!==targets.length)throw Error('INCIDENCE_CROSS_GEOMETRY_CONFLICT');
 return {targets,omitted};
}
