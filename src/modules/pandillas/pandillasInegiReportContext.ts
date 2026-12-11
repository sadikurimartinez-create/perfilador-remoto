import type {ScinceCircleResult} from '@/lib/scinceCircleQuery';

/** Presentation of already acquired inputs only. No new grants, observations,
 * percentages, spatial allocation or criminal/vulnerability classification. */
export function buildScinceReportContext(data:ScinceCircleResult){
  const view=data.circle;
  if(!data.exito||data.epistemicIntegrity?.acquisitionStatus!=='ACQUIRED'
    ||data.epistemicIntegrity?.isSimulated!==false||!view||view.version!=='SCINCE_REVIEW_VIEW_V1')
    return {source:'INEGI_SCINCE',status:'UNAVAILABLE',limitation:'Insumo oficial no adquirido; no acredita ausencia de población o viviendas.'};
  const indicators=view.aggregateIndicators.map(row=>({code:row.code,name:row.name,dimension:row.dimension,
    value:row.status==='ADMISSIBLE'&&typeof row.value==='number'&&Number.isFinite(row.value)?row.value:null,
    status:row.status,method:row.method,reason:row.reasonCode}));
  const derivedIndicators=view.derivedIndicators.flatMap(row=>{
    const numerator=indicators[row.numeratorIndex],denominator=indicators[row.denominatorIndex];
    if(row.formula!=='100 * numerator / denominator'||row.version!=='SCINCE_COMPACT_DERIVATIONS_V1'
      ||!numerator||!denominator||numerator.value===null||denominator.value===null||denominator.value<=0
      ||numerator.value<0||numerator.value>denominator.value||!Number.isFinite(row.value)
      ||Math.abs(row.value-100*numerator.value/denominator.value)>1e-8)return [];
    return [{name:row.name,value:row.value,numeratorCode:numerator.code,denominatorCode:denominator.code,
      formula:row.formula,version:row.version}];
  });
  const units=data.contextUnits??[];
  const contextUnitSample=units.slice(0,20).map(row=>({level:row.level,sourceRowKey:row.sourceRowKey,
    relationToAnalysis:row.relationToAnalysis,population:row.population,housing:row.housing,sourceReference:row.sourceReference}));
  return {source:'INEGI_SCINCE',status:'ACQUIRED_PENDING_REVIEW',dataset:view.dataset,release:view.release,
    catalog:view.catalog,referenceYear:view.dataset.referenceYear,freshness:view.freshness,
    analysisArea:view.analysisArea,unitCount:view.unitCount,coverage:view.coverageSummary,
    indicators,derivedIndicators,omittedIndicators:0,rejectedDerivedIndicators:view.derivedIndicators.length-derivedIndicators.length,
    contextUnitSample,contextUnitSampleLimit:20,omittedContextUnits:Math.max(0,units.length-contextUnitSample.length),
    sourceReference:data.epistemicIntegrity.sourceReference,snapshotFingerprint:view.snapshotFingerprint,
    limitations:[...view.limitations,'El año de referencia no cambia con el periodo del informe. No es una estimación al año actual.',
      'Las unidades completas agregables no equivalen a población exacta dentro del círculo. No prorratear fragmentos.',
      'Las cifras de la muestra por unidad corresponden a la unidad oficial completa, no al fragmento intersectado; no sumarlas si el agregado no es admisible.',
      'Una variable no agregable o no disponible no vale cero. No crear porcentajes sin universo y denominador admisibles.',
      'Estos indicadores agregados no acreditan conducta, afiliación ni riesgo individual.']};
}

/** Call only with the canonical POIs retained by the existing identity/provenance
 * checks. This summary does not upgrade a raw query descriptor into evidence. */
export function buildDenueReportContext(pois:readonly Record<string,unknown>[],acquired:boolean){
  if(!acquired)return {source:'INEGI_DENUE',status:'UNAVAILABLE',limitation:'Sin adquisición admitida; no acredita ausencia de establecimientos.'};
  const byActivity=new Map<string,number>();
  let unspecifiedActivity=0;
  for(const poi of pois){
    const activity=typeof poi.Clase_actividad==='string'?poi.Clase_actividad.trim():'';
    if(!activity){unspecifiedActivity++;continue;}
    byActivity.set(activity,(byActivity.get(activity)??0)+1);
  }
  const sample=pois.slice(0,8).map(poi=>({sourceEvidenceId:poi.sourceEvidenceId,name:poi.Nombre,
    activity:poi.Clase_actividad,sourceReference:poi.sourceReference,acquiredAt:(poi.epistemicIntegrity as {acquiredAt?:string})?.acquiredAt??null}));
  return {source:'INEGI_DENUE',status:'ACQUIRED_PENDING_REVIEW',acceptedRecords:pois.length,
    activities:[...byActivity].sort(([a],[b])=>a.localeCompare(b)).map(([activity,count])=>({activity,count})),
    unspecifiedActivity,sample,sampleLimit:8,omittedFromSample:Math.max(0,pois.length-sample.length),
    referenceYear:null,referenceYearStatus:'NOT_ESTABLISHED_BY_THIS_ACQUISITION',
    limitations:['Conteos de registros admitidos, no inventario exhaustivo de negocios actuales.',
      'Fecha de adquisición no equivale a fecha de apertura, actualización o actividad comercial vigente.',
      'La actividad comercial no acredita vulnerabilidad, venta de sustancias, disponibilidad de armas ni conducta delictiva.',
      'La muestra no sustituye el conjunto admitido; no atribuir hallazgos de una muestra a todos los establecimientos.']};
}
