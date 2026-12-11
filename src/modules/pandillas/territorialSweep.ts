import type {IncidenceCrossTarget} from './incidenceCross';
import type {ReportTerritoryGeometry} from './pandillasTerritoryGeometry';
export const TERRITORIAL_SWEEP_TITLE='Barrido Territorial Unificado';
export const TERRITORIAL_SOURCES=['INCIDENCE','EMERGENCY'] as const;
export type TerritorialSource=typeof TERRITORIAL_SOURCES[number];
export const territorialSourceLabel=(s:TerritorialSource)=>s==='INCIDENCE'?'Incidencia registrada':'Reportes 911/089';
export const canonicalTerritorialCategory=(s:string)=>{const n=s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().replace(/\s+/g,' ').toUpperCase();return n==='DA - NARCOMENUDEO'?'NARCOMENUDEO':n;};
export const territorialCategoryLabel=(s:string)=>s.charAt(0)+s.slice(1).toLocaleLowerCase('es');
export function territorialCategoryGroup(s:string){return /NARCOMENUDEO|DROGA|ESTUPEFACIENTE/.test(s)?'Narcomenudeo y drogas':/SEXUAL|VIOLACION|ESTUPRO|PORNOGRAF|PUDOR/.test(s)?'Delitos sexuales':/VIOLENCIA|FEMINICIDIO|MALTRATO|CUIDADO|ABANDONO/.test(s)?'Violencia y protección':/ROBO|FRAUDE|EXTORSION|DANO|DESPOJO/.test(s)?'Patrimonio':/HOMICIDIO|LESION|RINA|ARMA/.test(s)?'Integridad y seguridad':'Otras categorías';}
export interface TerritorialSweepInput {gangIds:string[];from:string;to:string;categories:string[];mode:'COLONIES'|'DOMICILES';radiusMeters:number}
export function parseTerritorialSweepInput(v:any):TerritorialSweepInput{
 if(!v||typeof v!=='object'||Array.isArray(v)||Object.keys(v).sort().join()!=='categories,from,gangIds,mode,radiusMeters,to'||!Array.isArray(v.gangIds)||!v.gangIds.length||v.gangIds.length>20||v.gangIds.some((s:any)=>typeof s!=='string'||!/^[-A-Za-z0-9_]{1,1500}$/.test(s)||s.startsWith('static-gang-'))||new Set(v.gangIds).size!==v.gangIds.length||!Array.isArray(v.categories)||!v.categories.length||v.categories.length>200||v.categories.some((s:any)=>typeof s!=='string'||!s||s.length>160||/[\x00-\x1f]/.test(s)||canonicalTerritorialCategory(s)!==s)||new Set(v.categories).size!==v.categories.length||!['COLONIES','DOMICILES'].includes(v.mode)||!Number.isSafeInteger(v.radiusMeters)||v.radiusMeters<25||v.radiusMeters>2000)throw Error('TERRITORIAL_SWEEP_INVALID');
 for(const d of [v.from,v.to])if(typeof d!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(d)||!Number.isFinite(Date.parse(d+'T00:00:00Z'))||new Date(d+'T00:00:00Z').toISOString().slice(0,10)!==d)throw Error('TERRITORIAL_SWEEP_INVALID');
 if(v.from>v.to||Date.parse(v.to)-Date.parse(v.from)>3660*86400000)throw Error('TERRITORIAL_SWEEP_INVALID');
 return {...v,gangIds:[...v.gangIds].sort(),categories:[...v.categories].sort()};
}
export interface TerritorialCategory {id:string;label:string;sources:TerritorialSource[];group:string}
export interface TerritorialDataset {id:string;source:TerritorialSource;name:string;version:string;start:string;end:string}
export interface TerritorialColony {key:string;cvegeo:string;name:string;datasetVersionId:string;geometryFingerprint:string;gangIds:string[];geometry:ReportTerritoryGeometry}
export interface TerritorialHeatCell {id:string;cellId:string;source:TerritorialSource;category:string;records:number;lat:number;lng:number}
export interface TerritorialStatistics {
 total:number;bySource:{source:TerritorialSource;records:number}[];byCategory:{category:string;records:number}[];
 byMonth:{month:string;records:number}[];byHour:{hour:number|null;records:number}[];byWeekday:{weekday:number|null;records:number}[];
 byColony:{key:string;records:number}[];bySourceCategory:{source:TerritorialSource;category:string;records:number}[];
 bySourceMonth:{source:TerritorialSource;month:string;records:number}[];
 potentialDuplicateGroups:number;heatCells:TerritorialHeatCell[];eligibleCells:number;representedRecords:number;suppressedRecords:number;limitedRecords:number;
 }
export interface TerritorialSweepResult {version:'TERRITORIAL_SWEEP_V1';fingerprint:string;input:TerritorialSweepInput;queriedAt:string;status:'SUCCESS'|'EMPTY'|'NO_GEOGRAPHY';gangs:{id:string;name:string}[];colonies:TerritorialColony[];missingGangIds:string[];homes:IncidenceCrossTarget[];statistics:TerritorialStatistics|null;datasets:TerritorialDataset[];limitations:string[]}
export interface TerritorialAnalysis {fingerprint:string;status:'PENDING_HUMAN_REVIEW';model:string;createdAt:string;findings:{title:string;interpretation:string;limitations:string;evidence:{id:string;text:string}[]}[]}
export function validateTerritorialSweepResult(value:unknown,input:TerritorialSweepInput):TerritorialSweepResult{
 const r=value as TerritorialSweepResult;
 if(!r||r.version!=='TERRITORIAL_SWEEP_V1'||!['SUCCESS','EMPTY','NO_GEOGRAPHY'].includes(r.status)||!/^[a-f0-9]{64}$/.test(r.fingerprint)||JSON.stringify(parseTerritorialSweepInput(r.input))!==JSON.stringify(parseTerritorialSweepInput(input))||!Array.isArray(r.colonies)||r.colonies.length>100||!Array.isArray(r.gangs)||JSON.stringify(r.gangs.map(g=>g.id).sort())!==JSON.stringify(input.gangIds.slice().sort())||!Array.isArray(r.homes)||r.homes.length>500||r.homes.some(h=>h.kind!=='DOMICILE'||!input.gangIds.includes(h.gangId)))throw Error('TERRITORIAL_SWEEP_RESPONSE_INVALID');
 let positions=0;for(const colony of r.colonies){if(!colony.gangIds.length||colony.gangIds.some(id=>!input.gangIds.includes(id))||!['Polygon','MultiPolygon'].includes(colony.geometry?.type))throw Error('TERRITORIAL_SWEEP_RESPONSE_INVALID');const scan=(v:any):boolean=>Array.isArray(v)&&(typeof v[0]==='number'?(++positions<=200000&&v.length===2&&Number.isFinite(v[0])&&Number.isFinite(v[1])&&v[0]>=-103.2&&v[0]<=-101.5&&v[1]>=21&&v[1]<=22.8):v.length>0&&v.every(scan));if(!scan(colony.geometry.coordinates))throw Error('TERRITORIAL_SWEEP_RESPONSE_INVALID');}
 const s=r.statistics;if(s){if(!Number.isSafeInteger(s.total)||s.total<0||!Array.isArray(s.heatCells)||s.heatCells.length>1000||s.heatCells.some(c=>!TERRITORIAL_SOURCES.includes(c.source)||!input.categories.includes(c.category)||!Number.isSafeInteger(c.records)||c.records<3||!Number.isFinite(c.lat)||!Number.isFinite(c.lng)||c.lat<21||c.lat>22.8||c.lng<-103.2||c.lng>-101.5)||s.heatCells.reduce((n,c)=>n+c.records,0)!==s.representedRecords||![s.representedRecords,s.suppressedRecords,s.limitedRecords,s.potentialDuplicateGroups,s.eligibleCells].every(n=>Number.isSafeInteger(n)&&n>=0)||s.representedRecords+s.suppressedRecords+s.limitedRecords!==s.total||s.bySource.reduce((n,c)=>n+c.records,0)!==s.total||s.byCategory.reduce((n,c)=>n+c.records,0)!==s.total)throw Error('TERRITORIAL_SWEEP_RESPONSE_INVALID');}
 return r;
}
export function territorialCoverage(datasets:TerritorialDataset[],source:TerritorialSource,from:string,to:string){
 const windows=datasets.filter(d=>d.source===source&&d.start<=to&&d.end>=from).map(d=>({start:d.start<from?from:d.start,end:d.end>to?to:d.end})).sort((a,b)=>a.start.localeCompare(b.start));
 let cursor=from;for(const w of windows){if(w.start>cursor)return 'PARTIAL' as const;if(w.end>=to)return 'COMPLETE' as const;if(w.end>=cursor)cursor=new Date(Date.parse(w.end+'T00:00:00Z')+86400000).toISOString().slice(0,10);}
 return windows.length?'PARTIAL' as const:'NONE' as const;
}
