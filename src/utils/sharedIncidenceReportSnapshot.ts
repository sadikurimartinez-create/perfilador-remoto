import {perfiladorAnalysisArea} from './perfiladorAnalysisArea';
import {validSelectedIncidenceTemporal,selectedIncidenceTemporalText} from './selectedIncidenceTemporal';
import {PERFILADOR_ALL_TIME_CRIMES_POLICY,PERFILADOR_CRIME_CATEGORIES,validPerfiladorCrimeSelection} from './perfiladorCrimeSelection';
import {INSTITUTIONAL_INCIDENCE_CHANNELS,type PerfiladorInstitutionalIncidenceResult} from '@/types/perfiladorInstitutionalIncidence';
import type {CanonicalProjectGeography} from './canonicalProjectGeography';
export const SHARED_INCIDENCE_REPORT_SCHEMA='SHARED_INCIDENCE_REPORT_V1';
export const SHARED_INCIDENCE_REPORT_SCHEMA_V2='SHARED_INCIDENCE_REPORT_V2';
export const isSharedIncidenceReportSchema=(v:unknown)=>v===SHARED_INCIDENCE_REPORT_SCHEMA||v===SHARED_INCIDENCE_REPORT_SCHEMA_V2;
export function canonicalSharedIncidenceValue(v:any):string {
  return Array.isArray(v)?'['+v.map(canonicalSharedIncidenceValue).join(',')+']':v&&typeof v==='object'?'{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+canonicalSharedIncidenceValue(v[k])).join(',')+'}':JSON.stringify(v);
}
const same=(a:unknown,b:unknown)=>canonicalSharedIncidenceValue(a)===canonicalSharedIncidenceValue(b);
const text=(v:unknown):v is string=>typeof v==='string'&&!!v.trim();
const day=(v:unknown):v is string=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v+'T00:00:00Z'))&&new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v;
const integer=(v:unknown):v is number=>Number.isSafeInteger(v)&&Number(v)>=0;
export function validSharedIncidenceReportResult(value:unknown):value is PerfiladorInstitutionalIncidenceResult {
  const v=value as PerfiladorInstitutionalIncidenceResult;
  const allTime=v?.acquisitionPolicy===PERFILADOR_ALL_TIME_CRIMES_POLICY;
  if(v?.acquisitionPolicy!==undefined&&!allTime)return false;
  const selected=v?.temporalDistribution==='SELECTED_TEMPORAL_AGGREGATES_V2';
  if(allTime&&(v.temporalScope!=='ALL_AVAILABLE'||!['NOT_PROJECTED_ALL_TIME','SELECTED_TEMPORAL_AGGREGATES_V2'].includes(v.temporalDistribution??'')||!validPerfiladorCrimeSelection(v.selectedCategories)))return false;
  if(selected&&!allTime)return false;
  if(!v||v.version!=='SHARED_INSTITUTIONAL_INCIDENCE_V1'||!text(v.projectId)||!text(v.geographyId)
    ||!text(v.geographyFingerprint)||!/^[a-f0-9]{64}$/.test(v.geographyFingerprint)||!day(v.from)||!day(v.to)||v.from>v.to
    ||!Number.isInteger(v.radiusMeters)||v.radiusMeters<1||v.radiusMeters>100000
    ||!text(v.queriedAt)||!Number.isFinite(Date.parse(v.queriedAt))||v.detail!=='AGGREGATE_ONLY'||v.attribution!=='NOT_PERFORMED'
    ||!Array.isArray(v.channels)||v.channels.length!==(allTime?1:3))return false;
  const a=v.analysisArea;if(a&&(!text(a.policy)||!a.center||!Number.isFinite(a.center.lat)||!Number.isFinite(a.center.lng)||Math.abs(a.center.lat)>90||Math.abs(a.center.lng)>180||a.radiusMeters!==v.radiusMeters||a.sourceGeographyId!==v.geographyId||!['INDIVIDUAL','CORRIDOR','POLYGON'].includes(a.sourceGeographyType)))return false;
  return (allTime?['INCIDENCE'] as const:INSTITUTIONAL_INCIDENCE_CHANNELS).every(channel=>{
    const matches=v.channels.filter(c=>c.channel===channel);if(matches.length!==1)return false;const c=matches[0];
    if(!['SUCCESS','EMPTY'].includes(c.status)||!integer(c.total)||(c.status==='EMPTY')!==(c.total===0)
      ||!text(c.sourceRevision)||!/^[a-f0-9]{64}$/.test(c.sourceRevision)||!Array.isArray(c.datasets)||!c.datasets.length
      ||new Set(c.datasets.map(d=>d.id)).size!==c.datasets.length||c.datasets.some(d=>![d.id,d.name,d.version,d.sourceOrganization].every(text)||!day(d.start)||!day(d.end)||d.start>d.end||!selected&&(d.start>v.to||d.end<v.from)))return false;
    const buckets=(rows:any[],dates:boolean)=>Array.isArray(rows)&&new Set(rows.map(b=>b.value)).size===rows.length
      &&rows.every(b=>integer(b.records)&&(dates?day(b.value)&&b.value>=v.from&&b.value<=v.to:text(b.value)))
      &&rows.reduce((n,b)=>n+b.records,0)===c.total;
    if(selected){if(!validSelectedIncidenceTemporal(c.selectedTemporal,c.total!)||c.selectedTemporal.cutoffDate!==new Date(v.queriedAt).toLocaleDateString('en-CA',{timeZone:'America/Mexico_City'}))return false;const r=c.selectedTemporal.selectedRange;if(r.start&&(v.from!==r.start||v.to!==r.end))return false;}else if(c.selectedTemporal!==undefined)return false;
    if(allTime){const labels=PERFILADOR_CRIME_CATEGORIES.filter(c=>v.selectedCategories!.includes(c.id)).map(c=>c.label as string);if(!Array.isArray(c.byOffence)||c.byOffence.some(b=>!labels.includes(String(b.value)))||!selected&&(v.from!==c.datasets.map(d=>d.start).sort()[0]||v.to!==c.datasets.map(d=>d.end).sort().at(-1)))return false;}
    return buckets(c.byOffence,false)&&(allTime?Array.isArray(c.byDate)&&c.byDate.length===0:buckets(c.byDate,true));
  });
}
/** Old snapshots remain readable as historical records, but cannot attest the current scope. */
export function sharedIncidenceScopeMatches(result:PerfiladorInstitutionalIncidenceResult,geography:CanonicalProjectGeography|null|undefined){const area=perfiladorAnalysisArea({canonicalGeography:geography});return !!area&&result?.geographyId===area.geography.geographyId&&result.radiusMeters===area.radiusMeters&&same(result.analysisArea,{policy:area.policy,center:area.center,radiusMeters:area.radiusMeters,sourceGeographyId:area.geography.geographyId,sourceGeographyType:area.geography.type});}
/** Compact descriptive snapshot; never manufactures raw incidents or scan counts. */
export function buildSharedIncidenceReportSnapshot(result:PerfiladorInstitutionalIncidenceResult,geography:CanonicalProjectGeography,exportId:string){
  if(!validSharedIncidenceReportResult(result)||result.geographyId!==geography.geographyId||geography.validationStatus!=='VALID'||!text(exportId))throw Error('SHARED_INCIDENCE_REPORT_INVALID');
  const incidence=result.channels.find(c=>c.channel==='INCIDENCE')!,total=incidence.total!;
  const allTime=result.acquisitionPolicy===PERFILADOR_ALL_TIME_CRIMES_POLICY;
  const byIncidentType=incidence.byOffence.map(b=>({value:b.value,count:b.records}));
  const sourceReference=[...new Set(result.channels.flatMap(c=>c.datasets.map(d=>d.sourceOrganization)))].join('; ')+' — corpus institucional compuesto, reportes de fuente';
  const datasetId='shared-incidence-corpus:'+exportId;
  const selected=incidence.selectedTemporal;
  const selectedRange=selected?.selectedRange??{start:null,end:null};
  return {schemaVersion:selected?SHARED_INCIDENCE_REPORT_SCHEMA_V2:SHARED_INCIDENCE_REPORT_SCHEMA,exportId,expedienteId:result.projectId,
    productClassification:'DESCRIPTIVE_ANALYTICAL_PRODUCT',analyticalLevel:'DESCRIPTIVE',createdAtReference:result.queriedAt,
    datasetReference:{datasetId,sourceReference,coverage:{temporal:{start:null,end:null,status:'TEMPORAL_COVERAGE_UNKNOWN'}}},
    queryReference:{status:'EXECUTED',admission:{accepted:true,policy:allTime?'VERIFIED_ALL_TIME_CRIME_AGGREGATES_V1':'VERIFIED_SHARED_AGGREGATES_V1'},
      request:{temporalFilters:{start:selected?null:result.from,end:selected?null:result.to,...(allTime?{scope:'ALL_AVAILABLE'}:{})},crimeFilters:{incidentTypes:allTime?PERFILADOR_CRIME_CATEGORIES.filter(c=>result.selectedCategories!.includes(c.id)).map(c=>c.label):[]},
        requestProvenance:{sourceReference},datasetIdentity:{datasetId,sourceName:sourceReference,components:result.channels.map(c=>({channel:c.channel,datasets:c.datasets}))}}},
    geographicReference:{expediente:{expedienteId:result.projectId,geographyId:geography.geographyId},canonicalGeometryJson:JSON.stringify(geography.geometry)},
    projectionReference:{...(selected?{selectedTemporal:selected}:{}),metrics:{frequency:{totalRecords:total,byIncidentType},
      percentage:{basis:total,byIncidentType:byIncidentType.map(b=>({...b,percentage:total?b.count*100/total:0}))},
      distribution:{byOccurredDate:incidence.byDate.map(b=>({value:b.value,count:b.records}))}},temporalReference:{query:{start:selected?null:result.from,end:selected?null:result.to},...(selected?{scope:'ALL_AVAILABLE',selected:selectedRange,corpusEnvelope:{start:incidence.datasets.map(d=>d.start).sort()[0],end:incidence.datasets.map(d=>d.end).sort().at(-1),status:'COMPONENT_ENVELOPE_NOT_CONTINUOUS'}}:{})}},
    lineage:{dataset:sourceReference,querySource:'POSTGIS',filters:{start:selected?null:result.from,end:selected?null:result.to,radiusMeters:result.radiusMeters,registryPolicy:'VERIFIED_ONLY'},
      timeRange:selected?{...selectedRange,status:selected.validDates?'SELECTED_VALID_SOURCE_DATES':'NO_VALID_SELECTED_DATES'}:{start:result.from,end:result.to,status:'KNOWN'},
      geographicFilter:{geographyId:geography.geographyId,canonicalGeometryJson:JSON.stringify(geography.geometry),radiusMeters:result.radiusMeters,...(result.analysisArea?{analysisArea:result.analysisArea}:{})},
      recordSubset:{matched:total,returnedRecords:0,totalScanned:null,excluded:null,duplicates:null,detail:'AGGREGATE_ONLY',scope:'MATCHED_SOURCE_RECORDS'}},
    sharedInstitutionalSources:JSON.parse(JSON.stringify(result)) as PerfiladorInstitutionalIncidenceResult,
    limitations:['Producto descriptivo; no constituye evidencia, prueba ni atribución individual.',
      allTime?'Delitos: se consulta todo el tiempo disponible del acervo verificado, sin filtro temporal del usuario.':'Las tres fuentes se presentan separadas; no se suman registros que podrían solaparse.',
      allTime?'Los rubros agrupan etiquetas de la fuente; no equivalen a delitos confirmados. No se agregan los bancos de emergencia.':'Reportes de fuente, incluidos 911/089; no equivalen a delitos confirmados.',
      'La cobertura corresponde a cada archivo; sus extremos no acreditan continuidad ni cobertura completa.',
      'La fecha corresponde al campo de la fuente; no se corrobora como fecha del hecho.',
      'No se reconstruye el resumen histórico ni se inventan conteos de filas exploradas, excluidas o duplicadas.',
      ...(allTime?['Se eliminan repeticiones por identificador de registro; esto no acredita que dos reportes distintos correspondan al mismo hecho.',selected?selectedIncidenceTemporalText(selected):'No se proyecta una serie diaria en este resumen de todo tiempo; el análisis utiliza los conteos completos por rubro y conserva las referencias versionadas de fuente.']:[])]};
}
export type SharedIncidenceReportSnapshot=ReturnType<typeof buildSharedIncidenceReportSnapshot>;
/** Recheck persisted metrics, source components, period and canonical geography. */
export function assertSharedIncidenceReportSnapshot(value:unknown,geography?:CanonicalProjectGeography|null):asserts value is SharedIncidenceReportSnapshot {
  const v=value as SharedIncidenceReportSnapshot;
  if(!v||!isSharedIncidenceReportSchema(v.schemaVersion)||!validSharedIncidenceReportResult(v.sharedInstitutionalSources))throw Error('SHARED_INCIDENCE_REPORT_INVALID');
  const result=v.sharedInstitutionalSources;
  let geometry:CanonicalProjectGeography['geometry'];try{geometry=JSON.parse(v.geographicReference.canonicalGeometryJson);}catch{throw Error('SHARED_INCIDENCE_REPORT_INVALID');}
  const basis={geographyId:result.geographyId,geometry,validationStatus:'VALID'} as CanonicalProjectGeography;
  if(!same(v,buildSharedIncidenceReportSnapshot(result,basis,v.exportId)))throw Error('SHARED_INCIDENCE_REPORT_INVALID');
  if(geography&&(geography.geographyId!==result.geographyId||!same(geography.geometry,geometry)||geography.validationStatus!=='VALID'))throw Error('SHARED_INCIDENCE_REPORT_GEOGRAPHY_MISMATCH');
}
export function sharedIncidenceDocumentText(value:unknown):string {
  assertSharedIncidenceReportSnapshot(value);const result=value.sharedInstitutionalSources;
  if(result.acquisitionPolicy===PERFILADOR_ALL_TIME_CRIMES_POLICY){const c=result.channels[0];return `Delitos — todo el tiempo disponible: ${c.total} registro(s) de fuente. ${c.byOffence.map(b=>`${b.value}: ${b.records}`).join('; ')}. ${c.selectedTemporal?selectedIncidenceTemporalText(c.selectedTemporal):'Snapshot histórico sin periodo seleccionado calculado; los extremos del catálogo no se utilizan como periodo analítico.'} Consulta: ${result.queriedAt}. Rubros descriptivos; no acreditan delitos confirmados. No se añaden bancos de emergencia ni se presume continuidad o exhaustividad.`;}
  return result.channels.map(c=>`${c.channel==='INCIDENCE'?'Incidencia':c.channel==='NARCOMENUDEO'?'Narcomenudeo':'Violencia familiar o de pareja'}: ${c.total} registro(s) de fuente; ${c.datasets.length} conjunto(s) versionado(s)`).join('. ')
    +`. Periodo de consulta: ${result.from} a ${result.to}. Consulta realizada: ${result.queriedAt}. Las fuentes se presentan separadas y no se suman. Son reportes, no delitos confirmados. Cobertura según cada archivo; no se presume continuidad.`;
}
