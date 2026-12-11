import type {GangEntity,GeointeligenciaShape} from './pandillas.mapper';
export const MEETING_PIN='executive-meeting-pin';
export const INFLUENCE_PIN='executive-influence-pin';
export const INFLUENCE_RADIUS_METERS=250;
export type ExecutivePinKind='meeting'|'influence';
export function executivePin(gang:GangEntity,kind:ExecutivePinKind){return gang.geometrias?.find(s=>s.id===(kind==='meeting'?MEETING_PIN:INFLUENCE_PIN))?.puntos[0];}
export function setExecutivePin(gang:GangEntity,kind:ExecutivePinKind,p:{lat:number;lng:number}|null,cvegeo:string):GangEntity{
 const id=kind==='meeting'?MEETING_PIN:INFLUENCE_PIN;
 const shapes=(gang.geometrias??[]).filter(s=>s.id!==id);
 if(p){if(!Number.isFinite(p.lat)||!Number.isFinite(p.lng)||Math.abs(p.lat)>90||Math.abs(p.lng)>180)throw Error('EXECUTIVE_PIN_INVALID');
 shapes.push({id,nombre:(kind==='meeting'?'Lugar de reunión':'Zona de influencia')+' · '+cvegeo,tipo:'buffer',puntos:[{...p}],radio:250,fechaActualizacion:new Date().toISOString()} satisfies GeointeligenciaShape);}
 return {...gang,geometrias:shapes};
}
export function pinInsideColony(p:{lat:number;lng:number},geometry:any){
 const ringContains=(ring:number[][])=>{let inside=false;for(let i=0,j=ring.length-1;i<ring.length;j=i++){const a=ring[j],b=ring[i],cross=(p.lng-a[0])*(b[1]-a[1])-(p.lat-a[1])*(b[0]-a[0]);if(Math.abs(cross)<1e-12&&p.lng>=Math.min(a[0],b[0])-1e-12&&p.lng<=Math.max(a[0],b[0])+1e-12&&p.lat>=Math.min(a[1],b[1])-1e-12&&p.lat<=Math.max(a[1],b[1])+1e-12)return true;if((b[1]>p.lat)!==(a[1]>p.lat)&&p.lng<(a[0]-b[0])*(p.lat-b[1])/(a[1]-b[1])+b[0])inside=!inside;}return inside;};
 const polygons=geometry?.type==='Polygon'?[geometry.coordinates]:geometry?.type==='MultiPolygon'?geometry.coordinates:[];
 return polygons.some((rings:number[][][])=>rings.length&&ringContains(rings[0])&&!rings.slice(1).some(ringContains));
}
export function influenceCircle(p:{lat:number;lng:number}){const lat=p.lat*Math.PI/180,lng=p.lng*Math.PI/180,angle=250/6371000,ring=Array.from({length:97},(_,i)=>{const bearing=i%96*Math.PI/48,phi=Math.asin(Math.sin(lat)*Math.cos(angle)+Math.cos(lat)*Math.sin(angle)*Math.cos(bearing)),lambda=lng+Math.atan2(Math.sin(bearing)*Math.sin(angle)*Math.cos(lat),Math.cos(angle)-Math.sin(lat)*Math.sin(phi));return [lambda*180/Math.PI,phi*180/Math.PI];});return {type:'Feature' as const,properties:{},geometry:{type:'Polygon' as const,coordinates:[ring]}};}
export function validateExecutivePins(shapes:unknown,geometry:any){
 if(!Array.isArray(shapes))return;
 const pins=shapes.filter(s=>s&&[MEETING_PIN,INFLUENCE_PIN].includes(s.id));
 if(new Set(pins.map(s=>s.id)).size!==pins.length)throw Error('GANG_EXECUTIVE_PIN_INVALID');
 for(const s of pins){const p=s.puntos?.[0];if(s.tipo!=='buffer'||!Array.isArray(s.puntos)||s.puntos.length!==1||!p||!Number.isFinite(p.lat)||!Number.isFinite(p.lng)||Math.abs(p.lat)>90||Math.abs(p.lng)>180||s.radio!==250)throw Error('GANG_EXECUTIVE_PIN_INVALID');if(!pinInsideColony(p,geometry))throw Error('GANG_EXECUTIVE_PIN_OUTSIDE_COLONY');}
}

/** Reinterpret only the two managed legacy pins; retain centers and unrelated geometry. */
export function normalizeExecutivePinRadii<T extends Record<string,any>>(gang:T):T {if(!Array.isArray(gang.geometrias))return gang;return {...gang,geometrias:gang.geometrias.map((s:any)=>s&&[MEETING_PIN,INFLUENCE_PIN].includes(s.id)&&s.radio===500?{...s,radio:INFLUENCE_RADIUS_METERS}:s)};}
