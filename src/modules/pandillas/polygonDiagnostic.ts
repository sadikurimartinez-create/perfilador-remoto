import type {ReportTerritoryGeometry} from './pandillasTerritoryGeometry';
import type {IncidenceCrossStatistics} from './incidenceCross';
export const POLYGON_DIAGNOSTIC_VERSION='PANDILLAS_POLYGON_DIAGNOSTIC_V1' as const;
export const MAX_DIAGNOSTIC_COLONIES=8;
export interface DiagnosticSelection {cvegeo:string;municipalityCode:string}
export interface PolygonDiagnosticRequest {projectId:string;requestId:string;name:string;context?:string;initials?:string;colonies:DiagnosticSelection[];from:string;to:string;rinaLabels:string[]}
export type DiagnosticSource<T>={status:'READY';data:T}|{status:'UNAVAILABLE'|'NOT_CONFIGURED';reason:string};
export interface DiagnosticUrbanEnvironment {year:2020;sourceUrl:string;packageSha256:string;requestedManzanas:number;matchedManzanas:number;partiallyIntersectedManzanas:number;features:{code:string;label:string;all:number;some:number;none:number;notSpecified:number;notApplicable:number}[];limitations:string[]}
export interface DiagnosticCensus {year:2020;datasetId:string;datasetVersion:string;fingerprint:string;selectedUnits:number;partialUnits:number;sourceLevel:string|null;
 referenceUnitGeometry?:ReportTerritoryGeometry;
 referenceUnitFootprints?:Array<{code:string;geometry:ReportTerritoryGeometry}>;
 urbanEnvironment?:DiagnosticSource<DiagnosticUrbanEnvironment>;
 indicators:{code:string;label:string;section?:string;total:number|null;unitSum?:number|null;median:number|null;availableUnits:number}[];limitations:string[]}
export interface DiagnosticColony extends DiagnosticSelection {name:string;geometry:ReportTerritoryGeometry;requestedGeometry?:ReportTerritoryGeometry;analyticalGeometryFingerprint?:string;geometryFingerprint:string;sourcePackageSha256:string;
 census:DiagnosticSource<DiagnosticCensus>;gangs:{id:string;name:string;status:string;registeredAt:string|null;structure?:{memberFiles:number|null;declaredRivalries:number|null;declaredAssociations:number|null;reportedOffences:string[];informationReserved:boolean;reservationNote:string}}[]}
export interface RecentMunicipalCensusContext {cvegeo:string;name:string;scope:'MUNICIPIO';referenceYear:2025;sourceUrl:string;retrievedAt:string;responseSha256:string;metadataSha256:string;indicators:{label:string;value:number;unit:string}[];note:string}
export interface PolygonDiagnostic {schemaVersion:typeof POLYGON_DIAGNOSTIC_VERSION;id:string;projectId:string;name:string;createdAt:string;request:PolygonDiagnosticRequest;
 analysis?:import('./polygonDiagnosticAnalysis').DiagnosticAnalysis;
 dossiers?:import('./polygonGangDossier').DiagnosticGangDossier[];
 programSelection?:import('./diagnosticPrograms').DiagnosticProgramSelection;
 recentMunicipalContexts?:RecentMunicipalCensusContext[];
 identity?:import('./pandillasReportIdentity').ReportIdentity;
 previousPeriod:{from:string;to:string};colonies:DiagnosticColony[];gangCatalogStatus:'READY'|'UNAVAILABLE';
 incidence:DiagnosticSource<IncidenceCrossStatistics>;previousIncidence:DiagnosticSource<IncidenceCrossStatistics>;rinas:DiagnosticSource<IncidenceCrossStatistics>;rinasSource?:'C5I_REPORTED_EVENTS_V1';
 limitations:string[];reviewStatus:'PENDING_REVIEW';supplements?:import('./polygonDiagnosticSupplements').DiagnosticSupplements;followup?:import('./polygonDiagnosticFollowup').DiagnosticFollowupWorkspace}
const validDay=(v:unknown):v is string=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v+'T00:00:00Z'))&&new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v;
export function diagnosticId(v:unknown):v is string{return typeof v==='string'&&/^[A-Za-z0-9_-]{1,150}$/.test(v);}
export function parsePolygonDiagnosticRequest(value:unknown):PolygonDiagnosticRequest {
 const v=value as PolygonDiagnosticRequest;
 if(!v||Object.keys(v).filter(k=>!['context','initials'].includes(k)).sort().join()!=='colonies,from,name,projectId,requestId,rinaLabels,to'||v.initials!==undefined&&(typeof v.initials!=='string'||!/^[A-Z]{2,8}$/.test(v.initials))||v.context!==undefined&&(typeof v.context!=='string'||v.context.length>4000||/[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(v.context))||!diagnosticId(v.projectId)||!diagnosticId(v.requestId)||
 typeof v.name!=='string'||!v.name.trim()||v.name.length>160||/[\x00-\x1f]/.test(v.name)||!validDay(v.from)||!validDay(v.to)||v.from>v.to||Date.parse(v.to)-Date.parse(v.from)>3660*86400000||
 !Array.isArray(v.colonies)||!v.colonies.length||v.colonies.length>MAX_DIAGNOSTIC_COLONIES||v.colonies.some(c=>!c||Object.keys(c).sort().join()!=='cvegeo,municipalityCode'||typeof c.cvegeo!=='string'||!/^01\d{2,20}$/.test(c.cvegeo)||!/^00[1-9]$|^01[01]$/.test(c.municipalityCode))||
 new Set(v.colonies.map(c=>c.cvegeo)).size!==v.colonies.length||!Array.isArray(v.rinaLabels)||v.rinaLabels.length>30||v.rinaLabels.some(x=>typeof x!=='string'||!x.trim()||x!==x.trim()||x.length>120||/[\x00-\x1f]/.test(x))||new Set(v.rinaLabels).size!==v.rinaLabels.length)throw Error('POLYGON_DIAGNOSTIC_INVALID');
 return {...v,name:v.name.trim(),colonies:[...v.colonies].sort((a,b)=>a.cvegeo.localeCompare(b.cvegeo)),rinaLabels:[...v.rinaLabels].sort()};
}
export function diagnosticPreviousPeriod(from:string,to:string){
 if(!validDay(from)||!validDay(to)||from>to)throw Error('POLYGON_DIAGNOSTIC_INVALID');
 const start=Date.parse(from+'T00:00:00Z'),duration=Date.parse(to+'T00:00:00Z')-start+86400000;
 return {from:new Date(start-duration).toISOString().slice(0,10),to:new Date(start-86400000).toISOString().slice(0,10)};
}
export function diagnosticVariation(current:number,previous:number){return {difference:current-previous,percent:previous>0?100*(current-previous)/previous:null};}
/** Registry dates describe temporal availability, never completeness of reporting. */
export function diagnosticTemporalCoverage(from:string,to:string,datasets:{start:string;end:string;coverageStatus?:string|null}[]){
 if(datasets.some(d=>d.coverageStatus==='OBSERVED_PARTIAL'))return false;
 let cursor=Date.parse(from+'T00:00:00Z'),end=Date.parse(to+'T00:00:00Z');
 for(const d of [...datasets].sort((a,b)=>a.start.localeCompare(b.start))){
  const start=Date.parse(d.start.slice(0,10)+'T00:00:00Z'),finish=Date.parse(d.end.slice(0,10)+'T00:00:00Z');
  if(!Number.isFinite(start)||!Number.isFinite(finish)||finish<cursor)continue;
  if(start>cursor)return false;cursor=Math.max(cursor,finish+86400000);if(cursor>end)return true;
 }
 return false;
}
export function diagnosticGangTotal(colonies:Pick<DiagnosticColony,'gangs'>[]){return new Set(colonies.flatMap(c=>c.gangs.map(g=>g.id))).size;}
export function diagnosticMonths(rows:{value:string|null;records:number}[]){const groups=new Map<string,number>();for(const r of rows){const month=r.value?.slice(0,7);if(month)groups.set(month,(groups.get(month)??0)+r.records);}return [...groups].sort(([a],[b])=>a.localeCompare(b)).map(([value,records])=>({value,records}));}
