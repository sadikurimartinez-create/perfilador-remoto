import {diagnosticId,diagnosticGangTotal,diagnosticTemporalCoverage,type PolygonDiagnostic} from './polygonDiagnostic';
import {safeSupplementUrl} from './polygonDiagnosticSupplements';
export const FOLLOWUP_METRICS=['INCIDENCE','RINAS','REGISTERED_GANGS'] as const;
export type FollowupMetric=typeof FOLLOWUP_METRICS[number];
export const FOLLOWUP_METRIC_LABELS:Record<FollowupMetric,string>={INCIDENCE:'Incidencia registrada',RINAS:'Riñas registradas',REGISTERED_GANGS:'Pandillas con vinculación registrada'};
export interface FollowupMetricChange {metric:FollowupMetric;colonyId:string|null;status:'COMPARABLE'|'NOT_COMPARABLE'|'SNAPSHOT_ONLY';baseline:number|null;followup:number|null;difference:number|null;percent:number|null;reasons:string[]}
export interface DiagnosticFollowupSummary {id:string;name:string;from:string;to:string;createdAt:string;colonies:{cvegeo:string;name:string;geometryFingerprint:string}[];sourceFingerprint:string;supplementFingerprint:string|null;sourceCoverage:{source:string;ready:number;partial:number;unavailable:number}[];counts:Record<FollowupMetric,number|null>}
export interface DiagnosticComparison {version:'POLYGON_DIAGNOSTIC_COMPARISON_V1';id:string;projectId:string;baselineId:string;createdAt:string;baseline:DiagnosticFollowupSummary;followups:{report:DiagnosticFollowupSummary;changes:FollowupMetricChange[]}[];limitations:string[]}
export interface FollowupActionFields {title:string;description:string;responsibleArea:string;colonyIds:string[];startDate:string;endDate:string|null;status:'PLANNED'|'IN_PROGRESS'|'COMPLETED'|'CANCELLED';metric:FollowupMetric;objective:string;followupId:string|null;outcomeNote:string;evidence:{label:string;url:string}[]}
export interface DiagnosticFollowupAction extends FollowupActionFields {id:string;baselineId:string;projectId:string;version:number;createdAt:string;updatedAt:string;actorId:string;evaluation:{status:'NOT_EVALUATED'|'DESCRIPTIVE';temporalAlignment:'BEFORE_AFTER'|'DURING_OR_UNALIGNED'|'NOT_EVALUATED';changes:FollowupMetricChange[];limitations:string[]};sourceBindings:{id:string;fingerprint:string}[]}
export interface DiagnosticFollowupWorkspace {version:'POLYGON_DIAGNOSTIC_FOLLOWUP_V1';baselineId:string;catalog:{id:string;name:string;createdAt:string}[];comparisons:{id:string;createdAt:string;followupNames:string[]}[];actions:DiagnosticFollowupAction[];selectedComparison:DiagnosticComparison|null;limitations:string[]}
export type FollowupCommand={action:'compare';projectId:string;baselineId:string;followupIds:string[];requestId:string}|({action:'saveAction';projectId:string;baselineId:string;actionId:string|null;requestId:string;expectedVersion:number}&FollowupActionFields);
const day=(v:unknown):v is string=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v+'T00:00:00Z'))&&new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v;
const text=(v:unknown,max:number,min=1)=>typeof v==='string'&&v.trim().length>=min&&v.length<=max&&!/[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(v);
export function parseFollowupCommand(input:unknown):FollowupCommand {
 const v=input as FollowupCommand;
 if(!v||!diagnosticId(v.projectId)||!diagnosticId(v.baselineId)||!diagnosticId(v.requestId))throw Error('POLYGON_DIAGNOSTIC_INVALID');
 if(v.action==='compare'){
  if(Object.keys(v).sort().join()!=='action,baselineId,followupIds,projectId,requestId'||!Array.isArray(v.followupIds)||!v.followupIds.length||v.followupIds.length>5||v.followupIds.some(id=>!diagnosticId(id)||id===v.baselineId)||new Set(v.followupIds).size!==v.followupIds.length)throw Error('POLYGON_DIAGNOSTIC_INVALID');
  return {...v,followupIds:[...v.followupIds].sort()};
 }
 if(v.action!=='saveAction'||Object.keys(v).sort().join()!=='action,actionId,baselineId,colonyIds,description,endDate,evidence,expectedVersion,followupId,metric,objective,outcomeNote,projectId,requestId,responsibleArea,startDate,status,title'||v.actionId!==null&&!diagnosticId(v.actionId)||!Number.isSafeInteger(v.expectedVersion)||v.expectedVersion<0||v.actionId===null&&v.expectedVersion!==0||!text(v.title,160)||!text(v.description,2000,10)||!text(v.responsibleArea,160)||!text(v.objective,1000,10)||!Array.isArray(v.colonyIds)||!v.colonyIds.length||v.colonyIds.length>8||v.colonyIds.some(id=>typeof id!=='string'||!/^01\d{2,20}$/.test(id))||new Set(v.colonyIds).size!==v.colonyIds.length||!day(v.startDate)||v.endDate!==null&&(!day(v.endDate)||v.endDate<v.startDate)||!['PLANNED','IN_PROGRESS','COMPLETED','CANCELLED'].includes(v.status)||!FOLLOWUP_METRICS.includes(v.metric)||v.followupId!==null&&(!diagnosticId(v.followupId)||v.followupId===v.baselineId)||!text(v.outcomeNote,2000,0)||!Array.isArray(v.evidence)||v.evidence.length>10||v.evidence.some(e=>!e||Object.keys(e).sort().join()!=='label,url'||!text(e.label,160)||typeof e.url!=='string'||e.url.length>2048||!safeSupplementUrl(e.url))||v.status==='COMPLETED'&&(!v.endDate||!v.evidence.length&&!text(v.outcomeNote,2000,20)))throw Error('POLYGON_DIAGNOSTIC_INVALID');
 return {...v,title:v.title.trim(),description:v.description.trim(),responsibleArea:v.responsibleArea.trim(),objective:v.objective.trim(),outcomeNote:v.outcomeNote.trim(),colonyIds:[...v.colonyIds].sort(),evidence:v.evidence.map(e=>({label:e.label.trim(),url:safeSupplementUrl(e.url)!}))};
}
export function diagnosticMetricCount(report:PolygonDiagnostic,metric:FollowupMetric,colonyId:string|null=null){
 if(metric==='REGISTERED_GANGS')return report.gangCatalogStatus==='READY'?(colonyId?report.colonies.find(c=>c.cvegeo===colonyId)?.gangs.length??null:diagnosticGangTotal(report.colonies)):null;
 const source=metric==='INCIDENCE'?report.incidence:report.rinas;
 return source.status==='READY'?(colonyId?source.data.byTarget.find(t=>t.key===colonyId)?.records??null:source.data.total):null;
}
export function compareDiagnosticMetric(baseline:PolygonDiagnostic,followup:PolygonDiagnostic,metric:FollowupMetric,colonyId:string|null=null):FollowupMetricChange {
 const before=diagnosticMetricCount(baseline,metric,colonyId),after=diagnosticMetricCount(followup,metric,colonyId),reasons:string[]=[];
 const territory=(r:PolygonDiagnostic)=>JSON.stringify(r.colonies.map(c=>[c.cvegeo,c.municipalityCode,c.geometryFingerprint,c.sourcePackageSha256]).sort((a,b)=>String(a[0]).localeCompare(String(b[0]))));
 if(territory(baseline)!==territory(followup))reasons.push('Cambió la selección de colonias, el paquete cartográfico o sus límites.');
 if(before===null||after===null)reasons.push('Falta una fuente o el conteo de la colonia en alguno de los diagnósticos.');
 if(metric==='REGISTERED_GANGS'){
  if(followup.createdAt<=baseline.createdAt)reasons.push('La fotografía de seguimiento no es posterior a la fotografía base.');
  return {metric,colonyId,status:reasons.length?'NOT_COMPARABLE':'SNAPSHOT_ONLY',baseline:before,followup:after,difference:reasons.length?null:after!-before!,percent:null,reasons:[...reasons,'Cambios de registro entre fotografías; no acreditan cambios de presencia o control territorial.']};
 }
 const a=metric==='INCIDENCE'?baseline.incidence:baseline.rinas,b=metric==='INCIDENCE'?followup.incidence:followup.rinas;
 if(Date.parse(baseline.request.to)-Date.parse(baseline.request.from)!==Date.parse(followup.request.to)-Date.parse(followup.request.from))reasons.push('Los periodos tienen distinta duración.');
 if(followup.request.from<=baseline.request.to)reasons.push('El periodo de seguimiento es anterior o se superpone al periodo base.');
 if(metric==='RINAS'&&JSON.stringify([...baseline.request.rinaLabels].sort())!==JSON.stringify([...followup.request.rinaLabels].sort()))reasons.push('Cambió la selección de etiquetas de riñas.');
 if(a.status==='READY'&&b.status==='READY'){
  if(!diagnosticTemporalCoverage(baseline.request.from,baseline.request.to,a.data.datasets)||!diagnosticTemporalCoverage(followup.request.from,followup.request.to,b.data.datasets))reasons.push('La cobertura temporal declarada no cubre íntegramente ambos periodos.');
  const identities=(datasets:typeof a.data.datasets)=>JSON.stringify([...new Set(datasets.map(d=>JSON.stringify([d.name,d.version])))].sort());
  if(identities(a.data.datasets)!==identities(b.data.datasets))reasons.push('Cambió la identidad o versión de los datasets; requiere revisar comparabilidad.');
 }
 return {metric,colonyId,status:reasons.length?'NOT_COMPARABLE':'COMPARABLE',baseline:before,followup:after,difference:reasons.length?null:after!-before!,percent:!reasons.length&&before!>0?100*(after!-before!)/before!:null,reasons:!reasons.length&&before===0?['No se calcula porcentaje con una base de cero registros.']:reasons};
}
export function summarizeFollowupDiagnostic(r:PolygonDiagnostic,fingerprint:string):DiagnosticFollowupSummary {
 const coverage=r.supplements?.items??[];
 return {id:r.id,name:r.name,from:r.request.from,to:r.request.to,createdAt:r.createdAt,colonies:r.colonies.map(c=>({cvegeo:c.cvegeo,name:c.name,geometryFingerprint:c.geometryFingerprint})),sourceFingerprint:fingerprint,supplementFingerprint:r.supplements?.fingerprint??null,
  sourceCoverage:['DENUE','RSS','GOOGLE','STREETVIEW'].map(source=>({source,ready:coverage.filter(i=>i.source===source&&i.status==='READY').length,partial:coverage.filter(i=>i.source===source&&i.status==='PARTIAL').length,unavailable:coverage.filter(i=>i.source===source&&['UNAVAILABLE','UNCONFIRMED','RUNNING'].includes(i.status)).length})),
  counts:{INCIDENCE:diagnosticMetricCount(r,'INCIDENCE'),RINAS:diagnosticMetricCount(r,'RINAS'),REGISTERED_GANGS:diagnosticMetricCount(r,'REGISTERED_GANGS')}};
}
export function evaluateFollowupAction(fields:FollowupActionFields,baseline:PolygonDiagnostic,followup:PolygonDiagnostic|null):DiagnosticFollowupAction['evaluation']{
 const limitations=['La variación observada no demuestra un efecto causal de la acción. No hay grupo de control ni ajuste por exposición o cambios en denuncia/registro.','La ejecución, las notas y los enlaces son declaraciones del usuario; no se verificaron automáticamente.','Se muestran conteos por colonia, sin sumarlos cuando puedan compartir registros.'];
 if(!followup)return {status:'NOT_EVALUATED',temporalAlignment:'NOT_EVALUATED',changes:[],limitations};
 const beforeAfter=baseline.request.to<fields.startDate&&!!fields.endDate&&fields.endDate<followup.request.from;
 if(!beforeAfter)limitations.push('Los periodos no forman un antes/después completo de la acción; el seguimiento puede ocurrir durante ella o no estar alineado.');
 return {status:'DESCRIPTIVE',temporalAlignment:beforeAfter?'BEFORE_AFTER':'DURING_OR_UNALIGNED',changes:fields.colonyIds.map(id=>compareDiagnosticMetric(baseline,followup,fields.metric,id)),limitations};
}
