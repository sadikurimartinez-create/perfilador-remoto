import {createHash} from 'crypto';
import type {GangReference,PandillasReference} from './pandillasTypes';
import {normalizeLabel} from './eventAttributes';
const digest=(v:unknown)=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
const strings=(v:unknown)=>Array.isArray(v)?[...new Set(v.filter((x):x is string=>typeof x==='string'&&!!x.trim()).map(x=>x.trim()))]:[];
const coordinate=(v:unknown)=>{const p=v as {lat?:unknown;lng?:unknown}|null;if(!p||typeof p.lat!=='number'||typeof p.lng!=='number'||!Number.isFinite(p.lat)||!Number.isFinite(p.lng)||Math.abs(p.lat)>80||Math.abs(p.lng)>180||(!p.lat&&!p.lng))return null;return {lat:p.lat,lng:p.lng};};
function eventDate(v:unknown){if(typeof v!=='string')return null;let value=v.trim();const european=/^(\d{2})\/(\d{2})\/(\d{4})$/.exec(value);if(european)value=european[3]+'-'+european[2]+'-'+european[1];if(/^\d{4}-\d{2}-\d{2}T/.test(value))value=value.slice(0,10);return /^\d{4}-\d{2}-\d{2}$/.test(value)&&Number.isFinite(Date.parse(value))&&new Date(value).toISOString().slice(0,10)===value?value:null;}
/** Group-level projection only. No members, home addresses, contacts or personal scores. */
export function projectPandillas(rows:Record<string,unknown>[],capturedAt:string):PandillasReference{
 const quality={invalidDates:0,missingDates:0,invalidGeometry:0,unresolvedRelations:0},groups:GangReference[]=[],events:PandillasReference['events']=[],relations:PandillasReference['relations']=[];
 for(const row of rows){if(typeof row.id!=='string'||typeof row.nombre!=='string'||!row.nombre.trim())continue;
  const polygons:{lat:number;lng:number}[][]=[];
  const candidates:unknown[]=[row.poligono,...(Array.isArray(row.geometrias)?row.geometrias.filter((g:any)=>['poligono','zona_riesgo'].includes(g?.tipo)).map((g:any)=>g?.puntos):[])];
  for(const candidate of candidates){if(candidate===undefined)continue;if(!Array.isArray(candidate)||candidate.length<3||candidate.length>500){quality.invalidGeometry++;continue;}const points=candidate.map(coordinate);if(points.some(p=>!p)){quality.invalidGeometry++;continue;}polygons.push(points as {lat:number;lng:number}[]);}
  const group:GangReference={key:row.id,name:row.nombre.trim(),status:typeof row.estatus==='string'?row.estatus:'Sin determinar',municipalities:strings(row.municipiosAsociados),areas:strings(row.coloniasAsociadas),substances:strings(row.drogasConsumidas),point:coordinate(row.coordenadas),polygons,version:typeof row.__version==='string'?row.__version:''};groups.push(group);
  const timeline=Array.isArray(row.cronologiaEventos)?row.cronologiaEventos:[];
  for(let i=0;i<timeline.length;i++){const event=timeline[i] as any;if(!event?.fecha){quality.missingDates++;continue;}const date=eventDate(event.fecha);if(!date){quality.invalidDates++;continue;}const category=['enfrentamiento','detencion','grafiti','expansion','otro'].includes(event.categoria)?event.categoria:'otro',area=typeof event.lugar==='string'?group.areas.find(a=>normalizeLabel(a)===normalizeLabel(event.lugar))||'':'';
   events.push({id:digest([group.key,i,date,category]),groupKey:group.key,date,category,area});}
 }
 const byId=new Set(groups.map(g=>g.key)),byName=new Map<string,string[]>();for(const g of groups){const name=normalizeLabel(g.name);byName.set(name,[...(byName.get(name)||[]),g.key]);}
 for(const row of rows)if(byId.has(String(row.id)))for(const relation of Array.isArray(row.relaciones)?row.relaciones:[]){const r=relation as any,target=byId.has(r?.pandillaId)?r.pandillaId:(byName.get(normalizeLabel(typeof r?.pandillaNombre==='string'?r.pandillaNombre:''))||[]);const id=typeof target==='string'?target:Array.isArray(target)&&target.length===1?target[0]:null;if(!id||!['rival','asociado'].includes(r?.tipo)){quality.unresolvedRelations++;continue;}relations.push({source:String(row.id),target:id,kind:r.tipo});}
 const data={schemaVersion:'PANDILLAS_MINING_REFERENCE_V1' as const,capturedAt,groups,events,relations,quality};return {...data,sha256:digest(data)};
}
