import {sweepMetricFacts} from './selectiveSweepMetrics';
import {parseIncidenceCrossRequest,type IncidenceCrossRequest,type IncidenceCrossResult,type IncidenceCrossTarget,type IncidenceCrossStatistics} from './incidenceCross';
export const SELECTIVE_SWEEP_TITLE='Barrido Selectivo de Narcomenudeo y Violencia Familiar';
export const SWEEP_GRID_METERS=500;
export const SWEEP_MINIMUM_RECORDS=3;
export const SWEEP_OFFENCES=[
 'NARCOMENUDEO','VIOLENCIA DE PAREJA','VIOLENCIA FAMILIAR','VIOLENCIA CONTRA LAS MUJERES',
 'ACOSO SEXUAL','ABUSO SEXUAL','AGRESION SEXUAL','HOSTIGAMIENTO SEXUAL','ATENTADOS AL PUDOR',
 'VIOLACION','VIOLACION EQUIPARADA','FEMINICIDIO','SEXTORSION','ACOSO CIBERNETICO','CIBERACOSO SEXUAL',
 'VIOLENCIA DE PAREJA (CIBER)','HOSTIGAMIENTO SEXUAL (CIBER)','HOSTIGAMIENTO SEXUAL (PAREJA)',
 'SEXTING','ACTOS SEXUALES INDEBIDOS','ESTUPRO','CORRUPCION DE MENORES O INCAPACES',
 'MALTRATO INCAPACES','MALTRATO ADULTO MAYOR','OMISION CUIDADOS (MENORES)','OMISION CUIDADOS (ADULTO MAYOR)',
 'OMISION CUIDADO (ADULTO MAYOR)','OMISION CUIDADOS (ENFERMO MENTAL)','ABANDONO DE PERSONA ADULTA (ENFERMO MENTAL)',
 'VIOLENCIA FAMILIAR (DESAPARECIDA)','DELITOS SEXUALES','EXTORSION','PORNOGRAFIA INFANTIL','TRASLADO'
] as const;
export type SweepOffence=typeof SWEEP_OFFENCES[number];
const LABELS:Partial<Record<SweepOffence,string>>={'NARCOMENUDEO':'Narcomenudeo','VIOLENCIA DE PAREJA':'Violencia de pareja','VIOLENCIA FAMILIAR':'Violencia familiar','VIOLENCIA CONTRA LAS MUJERES':'Violencia contra las mujeres','TRASLADO':'Traslado (categoría administrativa de la fuente)'};
export const sweepOffenceLabel=(v:string)=>LABELS[v as SweepOffence]??v.charAt(0)+v.slice(1).toLocaleLowerCase('es');
export interface SelectiveSweepInput {request:IncidenceCrossRequest;domicileGangIds?:string[];domicileGangId?:string|null;zoneGangIds:string[]}
export interface SweepCell {id:string;cellId:string;offence:string;records:number;lat:number;lng:number}
export interface SweepArea {key:string;geometry:{type:'Polygon'|'MultiPolygon';coordinates:number[][][]|number[][][][]}}
export interface SweepCrosses {byTargetOffence:{key:string;offence:string;records:number}[];byOffenceMonth:{offence:string;month:string;records:number}[];byOffenceHour:{offence:string;hour:number|null;records:number}[]}
export interface SweepRepositoryStatistics extends IncidenceCrossStatistics,SweepCrosses {mapCells:SweepCell[];mapAreas:SweepArea[];mapCellCount:number;mapEligibleRecords:number;mapRepresentedRecords:number}
export interface SelectiveSweepResult extends IncidenceCrossResult {
 contextAreas?:{key:string;label:string;geometry:SweepArea['geometry']}[];
 contextMapUnavailable?:boolean;
 version:'SELECTIVE_EMERGENCY_SWEEP_V1';input:SelectiveSweepInput;fingerprint:string;crosses:SweepCrosses;
 map:{cells:SweepCell[];areas:SweepArea[];gridMeters:500;minimumRecords:3;eligibleCells:number;representedRecords:number;suppressedRecords:number;limitedRecords:number;truncated:boolean};
}
export interface SweepFact {id:string;text:string}
export interface SweepAnalysis {version:'SELECTIVE_SWEEP_ANALYSIS_V1';status:'PENDING_HUMAN_REVIEW';fingerprint:string;model:string;createdAt:string;findings:{title:string;interpretation:string;limitations:string;evidence:SweepFact[]}[]}
export interface SweepPrintMap {fingerprint:string;center:{lat:number;lng:number};zoom:number;width:640;height:480;backgroundDataUrl:string|null;backgroundStatus:'AVAILABLE'|'UNAVAILABLE';createdAt:string}
/** Preserve the single-selection wire shape for older tabs while supporting new arrays. */
export const sweepDomicileGangIds=(input:SelectiveSweepInput):string[]=>input.domicileGangIds??(input.domicileGangId?[input.domicileGangId]:[]);
export function parseSelectiveSweepInput(input:unknown):SelectiveSweepInput {
 const v=input as SelectiveSweepInput;
 if(!v||typeof v!=='object'||Array.isArray(v)||!['domicileGangId,request,zoneGangIds','domicileGangIds,request,zoneGangIds'].includes(Object.keys(v).sort().join()))throw Error('SELECTIVE_SWEEP_INVALID');
 const request=parseIncidenceCrossRequest(v.request),plural=Object.hasOwn(v,'domicileGangIds');
 if(plural&&!Array.isArray(v.domicileGangIds)||!plural&&v.domicileGangId!==null&&(typeof v.domicileGangId!=='string'||!request.gangIds.includes(v.domicileGangId)))throw Error('SELECTIVE_SWEEP_INVALID');
 const domiciles=sweepDomicileGangIds(v);
 if(!request.offences.length||request.offences.some(x=>!(SWEEP_OFFENCES as readonly string[]).includes(x))||request.domicileScope!==undefined&&request.domicileScope!=='ALL'||domiciles.some(id=>typeof id!=='string'||!request.gangIds.includes(id))||new Set(domiciles).size!==domiciles.length||!Array.isArray(v.zoneGangIds)||v.zoneGangIds.some(id=>!request.gangIds.includes(id))||new Set(v.zoneGangIds).size!==v.zoneGangIds.length||!domiciles.length&&!v.zoneGangIds.length)throw Error('SELECTIVE_SWEEP_INVALID');
 const union=[...new Set([...domiciles,...v.zoneGangIds])].sort();
 if(JSON.stringify(union)!==JSON.stringify(request.gangIds))throw Error('SELECTIVE_SWEEP_INVALID');
 return {request:{...request,domicileScope:'ALL'},...(plural?{domicileGangIds:[...domiciles].sort()}:{domicileGangId:v.domicileGangId!}),zoneGangIds:[...v.zoneGangIds].sort()};
}
export const sweepTargetSelected=(t:IncidenceCrossTarget,input:SelectiveSweepInput)=>t.kind==='DOMICILE'?sweepDomicileGangIds(input).includes(t.gangId):t.kind!=='INFERRED_ZONE'&&input.zoneGangIds.includes(t.gangId);
const validCoordinate=(lat:number,lng:number)=>Number.isFinite(lat)&&Number.isFinite(lng)&&lat>=21&&lat<=22.8&&lng>=-103.2&&lng<=-101.5;
export function validateSelectiveSweepResult(value:unknown,input:SelectiveSweepInput):SelectiveSweepResult {
 const v=value as SelectiveSweepResult;
 if(!v||v.version!=='SELECTIVE_EMERGENCY_SWEEP_V1'||!['SUCCESS','EMPTY','NO_GEOGRAPHY','UNAVAILABLE'].includes(v.status)||JSON.stringify(parseSelectiveSweepInput(v.input))!==JSON.stringify(parseSelectiveSweepInput(input))||!/^[a-f0-9]{64}$/.test(v.fingerprint)||v.attribution!=='NOT_PERFORMED'||!Array.isArray(v.targets)||v.targets.length>500||v.targets.some(t=>!sweepTargetSelected(t,input))||!Array.isArray(v.limitations)||!v.map||v.map.gridMeters!==500||v.map.minimumRecords!==3||!Array.isArray(v.map.cells)||v.map.cells.length>1000||!Array.isArray(v.map.areas)||v.map.areas.length>500)throw Error('SELECTIVE_SWEEP_RESPONSE_INVALID');
 const total=v.statistics?.total??0;
 if(v.statistics&&(!Number.isSafeInteger(total)||total<0||v.statistics.points?.length!==0||v.statistics.grid?.length!==0||!Array.isArray(v.statistics.byOffence)||v.statistics.byOffence.reduce((n,r)=>n+r.records,0)!==total))throw Error('SELECTIVE_SWEEP_RESPONSE_INVALID');
 if(v.map.cells.some(c=>!validCoordinate(c.lat,c.lng)||!Number.isSafeInteger(c.records)||c.records<3||!input.request.offences.includes(c.offence)||typeof c.id!=='string'||typeof c.cellId!=='string')||new Set(v.map.cells.map(c=>c.id)).size!==v.map.cells.length||v.map.cells.reduce((n,c)=>n+c.records,0)!==v.map.representedRecords||![v.map.representedRecords,v.map.suppressedRecords,v.map.limitedRecords,v.map.eligibleCells].every(n=>Number.isSafeInteger(n)&&n>=0)||v.map.representedRecords+v.map.suppressedRecords+v.map.limitedRecords!==total)throw Error('SELECTIVE_SWEEP_RESPONSE_INVALID');
 if(v.contextAreas!==undefined&&(!Array.isArray(v.contextAreas)||v.contextAreas.length>100||v.contextAreas.some(a=>typeof a.key!=='string'||typeof a.label!=='string'||a.label.length>500)))throw Error('SELECTIVE_SWEEP_RESPONSE_INVALID');
 const keys=new Set(v.targets.map(t=>t.key));let positions=0;
 for(const a of [...v.map.areas,...(v.contextAreas??[])]){
  if(v.map.areas.includes(a)&&!keys.has(a.key)||!['Polygon','MultiPolygon'].includes(a.geometry?.type))throw Error('SELECTIVE_SWEEP_RESPONSE_INVALID');
  const scan=(x:any):boolean=>Array.isArray(x)&&(typeof x[0]==='number'?(++positions<150000&&x.length===2&&validCoordinate(x[1],x[0])):x.length>0&&x.every(scan));
  if(!scan(a.geometry.coordinates))throw Error('SELECTIVE_SWEEP_RESPONSE_INVALID');
 }
 if(!v.crosses||!Array.isArray(v.crosses.byTargetOffence)||v.crosses.byTargetOffence.length>15000||v.crosses.byTargetOffence.some(r=>!keys.has(r.key)||!input.request.offences.includes(r.offence)||!Number.isSafeInteger(r.records)||r.records<1))throw Error('SELECTIVE_SWEEP_RESPONSE_INVALID');
 return v;
}
export function sweepGangAbbreviations(result:Pick<SelectiveSweepResult,'targets'>){
 const names=new Map(result.targets.map(t=>[t.gangId,t.gangName])),groups=new Map<string,string[]>();
 for(const [id,name] of [...names].sort(([a],[b])=>a.localeCompare(b))){const words=String(name??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase().match(/[A-Z0-9]+/g)??[];const base=(words.map(w=>/^\d+$/.test(w)?w:w[0]).join('').slice(0,8)||'P');groups.set(base,[...(groups.get(base)??[]),id]);}
 const labels=new Map<string,string>(),used=new Set<string>();for(const [base,ids] of groups)for(const [i,id] of ids.entries()){let label=ids.length>1?base+(i+1):base;while(used.has(label))label+='X';used.add(label);labels.set(id,label);}return labels;
}
export function sweepReferenceId(result:Pick<SelectiveSweepResult,'targets'>,key:string){
 const target=result.targets.find(t=>t.key===key);if(!target)return 'Referencia';
 return sweepGangAbbreviations(result).get(target.gangId)+'-'+(result.targets.filter(t=>t.gangId===target.gangId).sort((a,b)=>Number(a.kind!=='DOMICILE')-Number(b.kind!=='DOMICILE')||a.key.localeCompare(b.key)).map(t=>t.key).indexOf(key)+1);
}
/** Translate anonymous model references only for display; names/initials never enter model facts. */
export function sweepDisplayText(result:SelectiveSweepResult,text:string){const keys=result.targets.map(t=>t.key).sort();return text.replace(/\bR([1-9]\d*)\b/g,(match,index)=>keys[Number(index)-1]?sweepReferenceId(result,keys[Number(index)-1]):match);}
export function sweepPairedCategoryCells(result:SelectiveSweepResult){const family=new Set(result.map.cells.filter(c=>c.offence==='VIOLENCIA FAMILIAR').map(c=>c.cellId));return new Set(result.map.cells.filter(c=>c.offence==='VIOLENCIA DE PAREJA'&&family.has(c.cellId)).map(c=>c.cellId)).size;}

export const sweepCellReferenceId=(result:SelectiveSweepResult,cellId:string)=>'C'+([...new Set(result.map.cells.map(c=>c.cellId))].indexOf(cellId)+1);
export function sweepFacts(result:SelectiveSweepResult):SweepFact[] {
 const s=result.statistics;if(!s)return [];
 const facts:SweepFact[]=[];const add=(text:string)=>facts.push({id:'F'+(facts.length+1),text});
 add('Periodo de reportes: '+result.request.from+' a '+result.request.to+'. Total de registros únicos en la unión de áreas: '+s.total+'. Los registros son llamadas, no delitos corroborados.');
 for(const text of sweepMetricFacts(result))add(text);
 for(const row of s.byOffence)add(sweepOffenceLabel(row.value??'Sin categoría')+': '+row.records+' registros.');
 for(const row of result.crosses.byOffenceMonth)add(sweepOffenceLabel(row.offence)+' en '+row.month+': '+row.records+' registros observados conjuntamente.');
 for(const row of result.crosses.byOffenceHour)add(sweepOffenceLabel(row.offence)+' a la hora de recepción '+(row.hour===null?'no informada':row.hour+':00')+': '+row.records+' registros.');
 const usableZones=new Set(result.targets.filter(t=>t.kind!=='DOMICILE').map(t=>t.gangId));
 add('Cobertura de referencias: '+result.input.zoneGangIds.length+' pandillas seleccionadas para zonas; '+result.input.zoneGangIds.filter(id=>usableZones.has(id)).length+' con geometría de zona o corredor utilizable. Domicilios utilizables: '+result.targets.filter(t=>t.kind==='DOMICILE').length+'. Una selección sin geometría no se incorpora al cruce.');
 const ordered=[...result.targets].sort((a,b)=>a.key<b.key?-1:a.key>b.key?1:0);
 for(const [index,t] of ordered.entries()){
  const rows=result.crosses.byTargetOffence.filter(r=>r.key===t.key);
  add('Referencia anónima R'+(index+1)+' ('+(t.kind==='DOMICILE'?'radio de domicilio registrado':'zona o corredor registrado')+'): '+(s.byTarget.find(r=>r.key===t.key)?.records??0)+' coincidencias. Desglose: '+rows.map(r=>sweepOffenceLabel(r.offence)+' '+r.records).join('; ')+'. No sumar referencias solapadas ni atribuir hechos a sus residentes.');
 }
 const cells=new Map<string,SweepCell[]>();for(const cell of result.map.cells){const rows=cells.get(cell.cellId)??[];rows.push(cell);cells.set(cell.cellId,rows);}
 let index=0;for(const rows of cells.values()){if(index>=80)break;add('Celda agregada anónima C'+(++index)+' de 500 m: '+rows.map(c=>sweepOffenceLabel(c.offence)+' '+c.records).join('; ')+'. Coincidencia en celda no equivale al mismo evento.');}
 add('Mapa: '+result.map.representedRecords+' registros representados, '+result.map.suppressedRecords+' sin símbolo por grupos menores de tres y '+result.map.limitedRecords+' omitidos por límite cartográfico. No se entregan puntos exactos de reportes.');
 add('Solo se cruzaron referencias georreferenciadas utilizables. Se omitieron '+result.omitted.members+' integrantes sin domicilio utilizable y '+result.omitted.shapes+' geometrías no utilizables. Los canales 911 y 089 tienen igual peso. Sin denominador poblacional, comparación histórica equivalente ni prueba de asociación causal.');
 return facts;
}
