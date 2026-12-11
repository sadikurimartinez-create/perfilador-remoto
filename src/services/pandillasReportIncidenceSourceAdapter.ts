import 'server-only';
import {createHash} from 'crypto';
import {queryCrimeIncidence} from '@/lib/crimeIncidenceRepository';
import {evaluateCrimeDatasetAdmission} from '@/utils/crimeDatasetAdmissionGate';
import {parseReportIncidenceOffences} from '@/modules/pandillas/pandillasReportPlan';
import type {ReportSourceAdapter} from './pandillasReportTextSourceAdapters';
const day=(v:unknown):string|null=>{const s=v instanceof Date&&!Number.isNaN(v.getTime())?v.toISOString().slice(0,10):typeof v==='string'?v:null;return s&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s+'T00:00:00Z'))&&new Date(s+'T00:00:00Z').toISOString().slice(0,10)===s?s:null;};
const text=(v:unknown,max=300)=>typeof v==='string'&&v.trim()&&v.length<=max&&!/[\u0000-\u001f\u007f]/.test(v)?v:null;
/** Internal aggregate-only adapter; checkpoint is supplied by the admitted
 * acquisition coordinator. No HTTP scope, CSV fallback, raw records or AI call. */
export function createReportIncidenceAdapter(overrides:Partial<{query:typeof queryCrimeIncidence}>={}):ReportSourceAdapter{
 const query=overrides.query??queryCrimeIncidence;
 return async(request,_colonyName,checkpoint,area)=>{
  if(request.source!=='incidence'||request.binding!=='CRIME_INCIDENCE_POSTGIS_CIRCLE_V1')throw Error('REPORT_SOURCE_BINDING_INVALID');
  const criteria=request.criteria,c=area?.coverage;
  if(!area?.projectId||!c||!Number.isFinite(c.center?.lat)||!Number.isFinite(c.center?.lng)||Math.abs(c.center.lat)>80||Math.abs(c.center.lng)>180||!Number.isFinite(c.radiusMeters)||c.radiusMeters<1||c.radiusMeters>100000)throw Error('REPORT_INCIDENCE_COVERAGE_REQUIRED');
  if(!day(criteria.from)||!day(criteria.to)||criteria.from>criteria.to||!Array.isArray(criteria.offences)||JSON.stringify(parseReportIncidenceOffences(criteria.offences.join(';')))!==JSON.stringify(criteria.offences)||criteria.periodMeaning!=='SOURCE_RECORD_DATE')throw Error('REPORT_INCIDENCE_CRITERIA_INVALID');
  await checkpoint();let result;
  try{result=await query({lat:c.center.lat,lng:c.center.lng,radiusMeters:c.radiusMeters,spatialFilter:{type:'RADIUS',lat:c.center.lat,lng:c.center.lng,radiusMeters:c.radiusMeters},startDate:criteria.from,endDate:criteria.to,incidentTypes:[...criteria.offences],allowLegacyFallback:false});}
  catch{await checkpoint();return{status:'FAILED',payload:{source:'CRIME_INCIDENCE',reason:'SOURCE_UNAVAILABLE',reviewStatus:'PENDING_REVIEW'}};}
  await checkpoint();
  const stopped=(reason:string)=>({status:'UNVERIFIED' as const,payload:{source:'CRIME_INCIDENCE',reason,reviewStatus:'PENDING_REVIEW',rawRecordsIncluded:false}});
  if(!result.success||result.querySource!=='POSTGIS'||result.sourceStatus!=='POSTGIS_AVAILABLE'||result.coverageStatus!=='IN_COVERAGE')return stopped('POSTGIS_COVERAGE_NOT_VERIFIED');
  if(!result.datasetIdentity)return stopped('DATASET_IDENTITY_REQUIRED');
  const admission=evaluateCrimeDatasetAdmission(result.datasetIdentity);if(!admission.accepted)return stopped('DATASET_NOT_ADMITTED');
  const identity=result.datasetIdentity,start=day(identity.temporalCoverage?.start),end=day(identity.temporalCoverage?.end);
  if(!start||!end||start>end||!text(identity.datasetId)||!text(identity.datasetName)||!text(identity.datasetVersion)||!text(identity.sourceOrganization)||!Array.isArray(result.data)||result.data.length>500)return stopped('DATASET_RESPONSE_INVALID');
  const unique=new Map<string,{signature:string;date:string;offence:string}>(),conflicts=new Set<string>();let excluded=0,duplicates=0,conflictingRows=0;
  for(const row of result.data){
   const date=day(row?.FECHA),offence=text(row?.INCIDENTE,120),key=row?.sourceFingerprint;
   if(!date||date<criteria.from||date>criteria.to||date<start||date>end||!offence||!criteria.offences.includes(offence)
    ||typeof row?.lat!=='number'||!Number.isFinite(row.lat)||Math.abs(row.lat)>80||typeof row?.lng!=='number'||!Number.isFinite(row.lng)||Math.abs(row.lng)>180
    ||row.geoValidationStatus!=='VALID_GEOLOCATION'||typeof row.distancia_m!=='number'||!Number.isFinite(row.distancia_m)||row.distancia_m<0||row.distancia_m>c.radiusMeters
    ||typeof key!=='string'||!/^[a-f0-9]{64}$/.test(key)||row.datasetVersion!==identity.datasetVersion){excluded++;continue;}
   const signature=JSON.stringify([date,offence,row.lat,row.lng]),prior=unique.get(key);
   if(conflicts.has(key)){conflictingRows++;continue;}
   if(prior){if(prior.signature===signature){duplicates++;continue;}unique.delete(key);conflicts.add(key);conflictingRows+=2;continue;}
   unique.set(key,{signature,date,offence});
  }
  const byOffence=new Map<string,number>(),byDate=new Map<string,number>();for(const r of unique.values()){byOffence.set(r.offence,(byOffence.get(r.offence)??0)+1);byDate.set(r.date,(byDate.get(r.date)??0)+1);}
  const payload={source:'CRIME_INCIDENCE',querySource:'POSTGIS',reviewStatus:'PENDING_REVIEW',rawRecordsIncluded:false,coordinatesIncluded:false,
   requestedPeriod:{from:criteria.from,to:criteria.to},requestedOffences:criteria.offences,dateMeaning:'SOURCE_FIELD_FECHA_NOT_EVENT_DATE_CORROBORATION',
   dataset:{id:identity.datasetId,name:identity.datasetName,version:identity.datasetVersion,organization:identity.sourceOrganization,temporalStart:start,temporalEnd:end,admissionStatus:admission.status},
   counts:{received:result.data.length,uniqueValidatedRecords:unique.size,excluded,duplicateRows:duplicates,conflictingRows},
   byOffence:[...byOffence].sort(([a],[b])=>a.localeCompare(b)).map(([offence,records])=>({offence,records})),byDate:[...byDate].sort(([a],[b])=>a.localeCompare(b)).map(([date,records])=>({date,records})),
   subsetFingerprint:createHash('sha256').update(JSON.stringify([...unique].sort(([a],[b])=>a.localeCompare(b)).map(([key,r])=>[key,r.signature]))).digest('hex'),fingerprintScope:'VALIDATED_RETURNED_SUBSET_NOT_FULL_DATASET',offenceCatalogValidation:'NOT_PERFORMED',recordLimit:500,recordLimitReached:result.data.length===500,
   coverageCompleteness:'NOT_ESTABLISHED',periodFullyCoveredByDataset:criteria.from>=start&&criteria.to<=end,independentEvents:null,gangAttribution:'NOT_PERFORMED',
   limitations:['Conteos del subconjunto recibido y validado, no eventos independientes ni totales delictivos.','La consulta usa un radio que puede incluir áreas externas a la colonia.','Hasta 500 filas; ausencia de coincidencias no acredita ausencia de delitos ni valida nombres del catálogo.','El campo FECHA es la fecha de la fuente, sin corroborar si corresponde al hecho o al registro.','Deduplicación solo por huella de registro; no relaciona hechos entre fuentes.','Objetos Date se expresan por día UTC; no se reconstruyen horas o fechas locales.']};
  return {status:result.data.length?'PARTIAL':'EMPTY',payload};
 };
}
export const reportIncidenceSourceAdapter=createReportIncidenceAdapter();
