import {diagnosticId} from './polygonDiagnostic';
import type {ReportTerritoryGeometry,TerritoryPosition} from './pandillasTerritoryGeometry';
export const DIAGNOSTIC_SUPPLEMENT_SOURCES=['DENUE','RSS','GOOGLE','STREETVIEW'] as const;
export type DiagnosticSupplementSource=typeof DIAGNOSTIC_SUPPLEMENT_SOURCES[number];
export const SUPPLEMENT_LABELS:Record<DiagnosticSupplementSource,string>={DENUE:'DENUE y equipamientos',RSS:'Prensa RSS',GOOGLE:'Búsqueda web',STREETVIEW:'Street View'};
export interface SupplementArticle {id:string;title:string;url:string;publisher:string;publishedAt:string|null;period:'WITHIN_PUBLICATION_PERIOD'|'OUTSIDE_PUBLICATION_PERIOD'|'UNKNOWN';citations:string[]}
export interface SupplementEstablishment {id:string;name:string;activity:string;equipment:string;lat:number;lng:number}
export interface SupplementPanorama {sampleId:string;status:'ANALYZED'|'IMAGE_AVAILABLE'|'NO_IMAGERY'|'OUTSIDE_AREA'|'DUPLICATE'|'FAILED';lat:number;lng:number;panoId:string|null;captureDate:string|null;copyright:string|null;link:string|null;observations:string[]}
export interface SupplementData {
 acquisitionVersion?:string;acquiredAt:string;limitations:string[];articles:SupplementArticle[];establishments:SupplementEstablishment[];panoramas:SupplementPanorama[];
 statistics:{label:string;value:number}[];omitted:number;partial:boolean;
 viewLimits?:{establishments:number;statistics:number;citationsPerArticle:number;citationCharacters:number;omittedStatistics:number};
 streetPlan?:{points:{id:string;roadId:string;lat:number;lng:number}[];cursor:number;availableSamples:number;seenPanoramas:string[];roadSourceSha256:string;roadReferenceYear:number;initialSampleCount?:number;retryRound?:number};
}
export interface DiagnosticSupplement {cvegeo:string;source:DiagnosticSupplementSource;revision:number;status:'RUNNING'|'READY'|'PARTIAL'|'UNAVAILABLE'|'UNCONFIRMED';reason:string|null;fingerprint:string|null;data:SupplementData|null;startedAt?:string|null}
export interface DuplicateCandidate {id:string;reason:'SAME_PUBLICATION_URL'|'SIMILAR_TITLE';left:SupplementArticle&{colony:string;cvegeo:string;source:string};right:SupplementArticle&{colony:string;cvegeo:string;source:string}}
export type DuplicateDecision='SAME_PUBLICATION'|'POSSIBLE_SAME_EVENT'|'DISTINCT';
export interface DuplicateReview {candidateId:string;decision:DuplicateDecision;note:string;version:number;reviewedAt:string;actorId:string;candidateFingerprint:string}
export interface DiagnosticSupplements {version:'POLYGON_DIAGNOSTIC_SUPPLEMENTS_V1';items:DiagnosticSupplement[];candidates:DuplicateCandidate[];candidateFingerprints:Record<string,string>;reviews:DuplicateReview[];duplicateScanOmitted:number;fingerprint:string;selection?:{sources:DiagnosticSupplementSource[];version:number}}
export type SupplementCommand={action:'select';projectId:string;diagnosticId:string;sources:DiagnosticSupplementSource[];expectedVersion:number}|{action:'acquire';projectId:string;diagnosticId:string;cvegeo:string;source:DiagnosticSupplementSource;expectedRevision:number;retry:boolean}|{action:'reconcile';projectId:string;diagnosticId:string;cvegeo:string;source:DiagnosticSupplementSource;expectedRevision:number}|{action:'review';projectId:string;diagnosticId:string;candidateId:string;candidateFingerprint:string;expectedVersion:number;decision:DuplicateDecision;note:string};
export function parseSupplementCommand(value:unknown):SupplementCommand {
 const v=value as SupplementCommand;
 if(!v||!diagnosticId(v.projectId)||!diagnosticId(v.diagnosticId))throw Error('POLYGON_DIAGNOSTIC_INVALID');
 if(v.action==='select'){
  if(Object.keys(v).sort().join()!=='action,diagnosticId,expectedVersion,projectId,sources'||!Array.isArray(v.sources)||v.sources.some(s=>!DIAGNOSTIC_SUPPLEMENT_SOURCES.includes(s))||new Set(v.sources).size!==v.sources.length||!Number.isSafeInteger(v.expectedVersion)||v.expectedVersion<0)throw Error('POLYGON_DIAGNOSTIC_INVALID');
 }else if(v.action==='acquire'||v.action==='reconcile'){
  const keys=v.action==='acquire'?'action,cvegeo,diagnosticId,expectedRevision,projectId,retry,source':'action,cvegeo,diagnosticId,expectedRevision,projectId,source';
  if(Object.keys(v).sort().join()!==keys||!/^01\d{2,20}$/.test(v.cvegeo)||!DIAGNOSTIC_SUPPLEMENT_SOURCES.includes(v.source)||!Number.isSafeInteger(v.expectedRevision)||v.expectedRevision<0||v.action==='acquire'&&typeof v.retry!=='boolean')throw Error('POLYGON_DIAGNOSTIC_INVALID');
 }else if(v.action==='review'){
  if(Object.keys(v).sort().join()!=='action,candidateFingerprint,candidateId,decision,diagnosticId,expectedVersion,note,projectId'||!diagnosticId(v.candidateId)||!/^[a-f0-9]{64}$/.test(v.candidateFingerprint)||!Number.isSafeInteger(v.expectedVersion)||v.expectedVersion<0||!['SAME_PUBLICATION','POSSIBLE_SAME_EVENT','DISTINCT'].includes(v.decision)||typeof v.note!=='string'||!v.note.trim()||v.note.length>1000||/[\x00-\x1f]/.test(v.note))throw Error('POLYGON_DIAGNOSTIC_INVALID');
 }else throw Error('POLYGON_DIAGNOSTIC_INVALID');
 return v;
}
function ringContains(p:{lat:number;lng:number},ring:TerritoryPosition[]){
 let inside=false;
 for(let i=0,j=ring.length-1;i<ring.length;j=i++){
  const a=ring[j],b=ring[i],cross=(p.lng-a[0])*(b[1]-a[1])-(p.lat-a[1])*(b[0]-a[0]);
  if(Math.abs(cross)<1e-12&&p.lng>=Math.min(a[0],b[0])-1e-12&&p.lng<=Math.max(a[0],b[0])+1e-12&&p.lat>=Math.min(a[1],b[1])-1e-12&&p.lat<=Math.max(a[1],b[1])+1e-12)return 'BOUNDARY';
  if((a[1]>p.lat)!==(b[1]>p.lat)&&p.lng<(b[0]-a[0])*(p.lat-a[1])/(b[1]-a[1])+a[0])inside=!inside;
 }
 return inside?'INSIDE':'OUTSIDE';
}
/** Matches covers semantics: outer and hole boundaries included, hole interiors excluded. */
export function pointInDiagnosticPolygon(geometry:ReportTerritoryGeometry,p:{lat:number;lng:number}){
 if(!Number.isFinite(p.lat)||!Number.isFinite(p.lng))return false;
 const polygons=geometry.type==='Polygon'?[geometry.coordinates]:geometry.coordinates;
 return polygons.some(rings=>{const outer=ringContains(p,rings[0]);if(outer==='OUTSIDE')return false;if(outer==='BOUNDARY')return true;
  for(const hole of rings.slice(1)){const r=ringContains(p,hole);if(r==='BOUNDARY')return true;if(r==='INSIDE')return false;}return true;});
}
export function safeSupplementUrl(value:string){try{const u=new URL(value);if(!['https:','http:'].includes(u.protocol)||u.username||u.password)return null;u.hash='';for(const k of [...u.searchParams.keys()])if(/^utm_|^(fbclid|gclid)$/i.test(k))u.searchParams.delete(k);u.searchParams.sort();return u.href;}catch{return null;}}
export function supplementPublicationPeriod(date:string|null,from:string,to:string):SupplementArticle['period']{
 const t=date?Date.parse(date):NaN;if(!Number.isFinite(t))return 'UNKNOWN';const day=new Date(t).toISOString().slice(0,10);return day>=from&&day<=to?'WITHIN_PUBLICATION_PERIOD':'OUTSIDE_PUBLICATION_PERIOD';
}
const normalize=(s:string)=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9 ]/g,' ').replace(/\s+/g,' ').trim();
/** Candidate pairs only. Never removes a publication or changes incidence/event totals. */
export function findDiagnosticDuplicates(items:DiagnosticSupplement[],colonies:{cvegeo:string;name:string}[]){
 const all=items.filter(i=>i.data&&['READY','PARTIAL'].includes(i.status)).flatMap(i=>i.data!.articles.map(a=>({...a,colony:colonies.find(c=>c.cvegeo===i.cvegeo)?.name??i.cvegeo,cvegeo:i.cvegeo,source:i.source,identity:i.cvegeo+'-'+i.source+'-'+a.id}))).sort((a,b)=>a.identity.localeCompare(b.identity));
 const articles=all.slice(0,400),candidates:DuplicateCandidate[]=[];let omitted=Math.max(0,all.length-articles.length);
 for(let i=0;i<articles.length;i++)for(let j=i+1;j<articles.length;j++){
  const a=articles[i],b=articles[j],ua=safeSupplementUrl(a.url),ub=safeSupplementUrl(b.url);let reason:DuplicateCandidate['reason']|null=ua&&ua===ub?'SAME_PUBLICATION_URL':null;
  if(!reason){const ta=new Set(normalize(a.title).split(' ').filter(t=>t.length>2)),tb=new Set(normalize(b.title).split(' ').filter(t=>t.length>2)),overlap=[...ta].filter(t=>tb.has(t)).length;
   const dates=a.publishedAt&&b.publishedAt?Math.abs(Date.parse(a.publishedAt)-Date.parse(b.publishedAt)):null;
   if(ta.size>=7&&tb.size>=7&&overlap/(ta.size+tb.size-overlap)>=0.8&&(dates===null||dates<=2*86400000))reason='SIMILAR_TITLE';}
  if(reason){if(candidates.length>=100){omitted++;continue;}candidates.push({id:'dup-'+i+'-'+j,reason,left:a,right:b});}
 }
 return {candidates,omitted};
}
