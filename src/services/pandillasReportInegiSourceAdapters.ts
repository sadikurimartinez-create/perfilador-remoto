import 'server-only';
import {queryDenue,validateDenueQuery} from '@/lib/denueClient';
import {queryScincePrivateReportCircle} from '@/lib/scinceReportCircleQuery';
import type {ReportSourceAdapter,ReportAdapterArea} from './pandillasReportTextSourceAdapters';
function area(value:ReportAdapterArea|undefined){
 const c=value?.coverage;if(!value?.projectId||!c||!Number.isFinite(c.center?.lat)||!Number.isFinite(c.center?.lng)
  ||Math.abs(c.center.lat)>80||Math.abs(c.center.lng)>180||!Number.isFinite(c.radiusMeters)||c.radiusMeters<1||c.radiusMeters>100000)throw Error('REPORT_INEGI_COVERAGE_REQUIRED');
 return {...c,projectId:value.projectId};
}
/** JSON transport projection. Optional absent fields become null, never zero. */
const json=(value:unknown)=>JSON.parse(JSON.stringify(value,(_key,v)=>{if(typeof v==='number'&&!Number.isFinite(v))throw Error('REPORT_INEGI_RESPONSE_INVALID');return v===undefined?null:v;}));
export const reportInegiSourceAdapters:Partial<Record<'denue'|'scince',ReportSourceAdapter>>={
 async denue(request,_colonyName,checkpoint,context){
  if(request.source!=='denue'||request.binding!=='INEGI_DENUE_CIRCLE_V1')throw Error('REPORT_SOURCE_BINDING_INVALID');
  const c=area(context);validateDenueQuery(c.center.lat,c.center.lng,c.radiusMeters);await checkpoint();
  const result=await queryDenue(c.center.lat,c.center.lng,c.radiusMeters,'todos');await checkpoint();
  return {status:result.coverage.invalid>0?'PARTIAL':result.unidades.length?'ACQUIRED':'EMPTY',payload:json({
   source:'INEGI_DENUE',acquiredAt:new Date().toISOString(),units:result.unidades,query:result.query,coverage:result.coverage,
   requestedCriteria:request.criteria,interpretationStatus:'NOT_PERFORMED',queryCondition:'ALL_ACTIVITIES',
   dataReferenceYear:null,coverageCompleteness:'NOT_ESTABLISHED',rawRecordsIncluded:false,
   reviewStatus:'PENDING_REVIEW',limitations:['El periodo del informe no filtra históricamente el directorio.',
    'No se ha evaluado vulnerabilidad, venta de sustancias o armas ni relación con pandillas.']})};
 },
 async scince(request,_colonyName,checkpoint,context){
  if(request.source!=='scince'||request.binding!=='INEGI_SCINCE_CIRCLE_V1')throw Error('REPORT_SOURCE_BINDING_INVALID');
  const c=area(context);await checkpoint();const result=await queryScincePrivateReportCircle(c.center.lat,c.center.lng,c.radiusMeters,c.projectId);await checkpoint();
  if(!result.exito||!result.circle||result.officialSnapshotArchive?.schemaVersion!=='SCINCE_PRIVATE_REPORT_ARCHIVE_V1'
   ||result.epistemicIntegrity?.isSimulated!==false||['INVALID','MISSING'].includes(result.circle.freshness))return {status:'FAILED',payload:{source:'INEGI_SCINCE',status:'FAILED',error:'SCINCE_CONTEXT_UNAVAILABLE',reviewStatus:'PENDING_REVIEW'}};
  return {status:!result.circle.unitCount?'EMPTY':result.circle.aggregateIndicators.some(i=>i.status!=='ADMISSIBLE')?'PARTIAL':'ACQUIRED',
   payload:json({source:'INEGI_SCINCE',result,requestedCriteria:request.criteria,dataReferenceYear:2020,
    requestedIndicatorInterpretation:'NOT_PERFORMED',periodAppliedAs:'DATASET_REFERENCE_YEAR_NOT_EVENT_FILTER',reviewStatus:'PENDING_REVIEW'})};
 },
};
