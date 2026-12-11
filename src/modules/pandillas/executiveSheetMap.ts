import type {GangEntity} from './pandillas.mapper';
import {MEETING_PIN,INFLUENCE_PIN,pinInsideColony,influenceCircle} from './executivePins';
export interface ExecutiveMapArea {label:string;kind:'COLONY'|'ZONE'|'MEETING';rings:number[][][];pinned?:boolean}
export interface ExecutiveMapData {areas:ExecutiveMapArea[];lines:{label:string;points:number[][]}[];meetings:{label:string;lat:number;lng:number}[];influences?:{lat:number;lng:number}[];reference?:{lat:number;lng:number};contextUnavailable:boolean;roads?:{name:string;lines:number[][][]}[]}
const valid=(p:any):p is {lat:number;lng:number}=>!!p&&Number.isFinite(p.lat)&&Number.isFinite(p.lng)&&p.lat>=21&&p.lat<=22.8&&p.lng>=-103.2&&p.lng<=-101.5;
export function executiveMapData(gang:GangEntity,colonies:{label:string;geometry:{type:string;coordinates:any}}[]=[],contextUnavailable=false):ExecutiveMapData{
 const result:ExecutiveMapData={areas:[],lines:[],meetings:[],contextUnavailable};
 for(const colony of colonies){const parts=colony.geometry.type==='Polygon'?[colony.geometry.coordinates]:colony.geometry.type==='MultiPolygon'?colony.geometry.coordinates:[];
  for(const rings of parts)if(Array.isArray(rings)&&rings.length&&rings.every((r:any)=>Array.isArray(r)&&r.length>=4&&r.every((p:any)=>Array.isArray(p)&&valid({lng:p[0],lat:p[1]}))))result.areas.push({label:colony.label,kind:'COLONY',rings});
 }
 const polygon=(points:{lat:number;lng:number}[],label:string)=>{if(points.length>=3&&points.every(valid))result.areas.push({label,kind:'ZONE',rings:[points.map(p=>[p.lng,p.lat])]});};
 if(gang.poligono?.length)polygon(gang.poligono,'Polígono registrado');
 for(const s of gang.geometrias??[]){
  if(s.id===MEETING_PIN||s.id===INFLUENCE_PIN){
   const p=s.puntos?.[0];if(!valid(p)||s.puntos.length!==1||!colonies.some(c=>pinInsideColony(p,c.geometry)))throw Error('EXECUTIVE_PIN_OUTSIDE_COLONY');
   if(s.id===MEETING_PIN){if(s.radio!==250)throw Error('EXECUTIVE_INFLUENCE_RADIUS_INVALID');result.meetings.push({label:'Lugar de reunión · radio 250 m',...p});result.areas.push({label:'Zona de reunión · radio 250 m',kind:'MEETING',pinned:true,rings:influenceCircle(p).geometry.coordinates});}
   else{if(s.radio!==250)throw Error('EXECUTIVE_INFLUENCE_RADIUS_INVALID');result.areas.push({label:'Zona de influencia · radio 250 m',kind:'ZONE',pinned:true,rings:influenceCircle(p).geometry.coordinates});(result.influences??=[]).push(p);}
   continue;
  }
  if(s.tipo==='poligono')polygon(s.puntos,s.nombre||'Zona registrada');
  if(s.tipo==='corredor'&&s.puntos.length>=2&&s.puntos.every(valid))result.lines.push({label:s.nombre||'Corredor registrado',points:s.puntos.map(p=>[p.lng,p.lat])});
  if(['buffer','zona_riesgo'].includes(s.tipo)&&valid(s.puntos[0])&&Number.isFinite(s.radio)&&s.radio! > 0&&s.radio! <= 10000){const p=s.puntos[0],radius=s.radio!;polygon(Array.from({length:65},(_,i)=>{const a=i*Math.PI/32;return {lat:p.lat+radius/111320*Math.sin(a),lng:p.lng+radius/(111320*Math.cos(p.lat*Math.PI/180))*Math.cos(a)};}),s.nombre||'Radio registrado');}
  if(!gang.geometrias?.some(shape=>shape.id===MEETING_PIN)&&/reuni[oó]n/i.test(s.nombre)&&valid(s.puntos?.[0])&&['buffer','zona_riesgo'].includes(s.tipo))result.meetings.push({label:s.nombre,...s.puntos[0]});
 }
 if(valid(gang.coordenadas))result.reference=gang.coordenadas;return result;
}
export const mapMercator=(lat:number,lng:number)=>({x:(lng+180)/360,y:(1-Math.log(Math.tan(Math.PI/4+lat*Math.PI/360))/Math.PI)/2});
/** Screen offsets affect labels only; circle centers retain their true coordinates. */
export function executiveMapPinLayout(data:ExecutiveMapData,project:(point:number[])=>{x:number;y:number}){
 const r=data.meetings[0],z=data.influences?.[0];
 const pins=[r&&{letter:'R',color:'#7c3aed',center:project([r.lng,r.lat])},z&&{letter:'Z',color:'#b45309',center:project([z.lng,z.lat])}].filter((p):p is NonNullable<typeof p>=>!!p);
 const separate=pins.length===2&&Math.hypot(pins[0].center.x-pins[1].center.x,pins[0].center.y-pins[1].center.y)<36;
 const common=!!r&&!!z&&Math.abs(r.lat-z.lat)<1e-8&&Math.abs(r.lng-z.lng)<1e-8;
 return {common:common?pins[0].center:null,pins:pins.map((p,i)=>({...p,label:separate?{x:Math.max(18,Math.min(622,p.center.x+(i===0?-34:34))),y:Math.max(18,p.center.y-34)}:p.center,displaced:separate}))};
}
export function executiveMapViewport(data:ExecutiveMapData,height=400){
 const focused=!!data.influences?.length;
 const coordinates:number[][]=[];data.areas.filter(a=>!focused||a.pinned).forEach(a=>a.rings.forEach(r=>coordinates.push(...r)));if(!focused)data.lines.forEach(l=>coordinates.push(...l.points));data.meetings.forEach(p=>coordinates.push([p.lng,p.lat]));data.influences?.forEach(p=>coordinates.push([p.lng,p.lat]));
 if(!coordinates.length&&data.reference)coordinates.push([data.reference.lng,data.reference.lat]);
 if(!coordinates.length)return null;
 let minX=1,minY=1,maxX=0,maxY=0;for(const [lng,lat] of coordinates){const p=mapMercator(lat,lng);minX=Math.min(minX,p.x);maxX=Math.max(maxX,p.x);minY=Math.min(minY,p.y);maxY=Math.max(maxY,p.y);}
 const x=(minX+maxX)/2,y=(minY+maxY)/2,zoom=Math.max(6,Math.min(17,Math.floor(Math.min(Math.log2(540/(256*Math.max(maxX-minX,.000001))),Math.log2((height-100)/(256*Math.max(maxY-minY,.000001)))))));
 return {center:{lng:x*360-180,lat:Math.atan(Math.sinh(Math.PI*(1-2*y)))*180/Math.PI},zoom};
}
