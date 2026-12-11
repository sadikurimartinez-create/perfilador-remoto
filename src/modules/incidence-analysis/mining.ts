import {nominalPandillasCross,nominalPandillasLimitation} from './pandillasCross';
import {forecastsFor} from './forecastSelection';
import {adaptiveForecast,adaptiveTemporalAnomalies} from './adaptiveForecast';
import {relationshipSources,temporalRelationships,spatialRelationships} from './relationships';
import {AnalysisError} from './model';
import type {Dimension,EventRow,ExecutionSpec,GeneratedArtifact,PreparedAnalysis,SourceSnapshot} from './executionTypes';
import {chartSvg,mapSvg} from './visuals';

export function csv(rows:(string|number|null)[][]){
  const cell=(value:string|number|null)=>{
    if(typeof value==='number')return Number.isFinite(value)?String(value):'';
    let text=value??'';if(/^[\s]*[=+@\-\t\r]/.test(text))text="'"+text;
    return `"${text.replace(/"/g,'""')}"`;
  };
  return '\ufeff'+rows.map(r=>r.map(cell).join(',')).join('\r\n');
}
export function distribution(rows:EventRow[],dimension:Dimension){
  const grouped=new Map<string,number>();
  for(const r of rows){const key=dimension==='month'?r.date.slice(0,7):dimension==='hour'?(r.hour===null?'Sin hora':String(r.hour).padStart(2,'0')):dimension==='area'?(r.area||'Sin área'):r.offence;grouped.set(key,(grouped.get(key)||0)+1);}
  return [...grouped].sort(([a],[b])=>a.localeCompare(b)).map(([label,count])=>({label,count}));
}
export const monthIndex=(s:string)=>Number(s.slice(0,4))*12+Number(s.slice(5,7))-1;
export const monthName=(index:number)=>`${Math.floor(index/12)}-${String(index%12+1).padStart(2,'0')}`;
const monthEnd=(s:string)=>new Date(Date.UTC(Number(s.slice(0,4)),Number(s.slice(5,7)),0)).toISOString().slice(0,10);
const average=(a:number[])=>a.reduce((s,n)=>s+n,0)/a.length;
const median=(values:number[])=>{const a=[...values].sort((x,y)=>x-y),m=Math.floor(a.length/2);return a.length%2?a[m]:(a[m-1]+a[m])/2;};
export function temporalAnomalies(source:SourceSnapshot,from:string,to:string){
  const length=monthIndex(to)-monthIndex(from)+1;
  if(length<13||length>240||source.rows.length<24||source.rows.some(r=>r.date<from||r.date>to)||!source.coverage||source.coverage.from>from||source.coverage.to<to||!from.endsWith('-01')||monthEnd(to.slice(0,7))!==to)throw new AnalysisError('MINING_HISTORY_REQUIRED',409);
  const counts=Array.from({length},()=>0);for(const row of source.rows)counts[monthIndex(row.date)-monthIndex(from)]++;
  return counts.slice(12).map((observed,i)=>{const previous=counts.slice(i,i+12),baseline=median(previous),mad=median(previous.map(n=>Math.abs(n-baseline))),score=(observed-baseline)/Math.max(1,1.4826*mad,Math.sqrt(average(previous)));
    return {month:monthName(monthIndex(from)+i+12),observed,baseline,mad,score,flag:Math.abs(score)>3?'CAMBIO_ATIPICO_DESCRIPTIVO':'SIN_ALERTA_DESCRIPTIVA'};});
}
export function spatialConcentration(source:SourceSnapshot,cellMeters=500){
  const rows=source.rows.filter(r=>r.lat!==null&&r.lng!==null);
  if(!rows.length)throw new AnalysisError('MAP_COORDINATES_REQUIRED',409);
  const latitude=average(rows.map(r=>r.lat!)),cos=Math.cos(latitude*Math.PI/180),cells=new Map<string,{x:number;y:number;count:number}>();
  for(const row of rows){const x=Math.floor(row.lng!*111320*cos/cellMeters),y=Math.floor(row.lat!*111320/cellMeters),key=`${x}:${y}`;if(!cells.has(key))cells.set(key,{x,y,count:0});cells.get(key)!.count++;}
  return [...cells].sort(([ka,a],[kb,b])=>b.count-a.count||ka.localeCompare(kb)).map(([key,c])=>({key,lat:(c.y*cellMeters+cellMeters/2)/111320,lng:(c.x*cellMeters+cellMeters/2)/(111320*cos),count:c.count,share:c.count/rows.length}));
}
export function forecastMonthly(source:SourceSnapshot,rows:EventRow[],from:string,to:string,start:string,months:number){
  if(rows.some(r=>r.date<from||r.date>to))throw new AnalysisError('FORECAST_HISTORY_INVALID',409);
  if(!source.coverage||source.coverage.from>from||source.coverage.to<to||!from.endsWith('-01')||monthEnd(to.slice(0,7))!==to)throw new AnalysisError('FORECAST_COVERAGE_REQUIRED',409);
  const first=monthIndex(from),last=monthIndex(to),target=monthIndex(start),count=last-first+1;
  if(count<24||count>240||target<=last||target+months-1>last+12||months<1||months>12||rows.length<24)throw new AnalysisError('FORECAST_HISTORY_INSUFFICIENT',409);
  const values=Array.from({length:count},()=>0);for(const row of rows)values[monthIndex(row.date)-first]++;
  const seasonal:number[]=[],moving:number[]=[];
  for(let t=count-6;t<count;t++){seasonal.push(values[t]-values[t-12]);moving.push(values[t]-average(values.slice(t-6,t)));}
  const seasonalMae=average(seasonal.map(Math.abs)),movingMae=average(moving.map(Math.abs));
  const model=seasonalMae<=movingMae?'SEASONAL_NAIVE_12':'MOVING_MEAN_6';
  const residuals=(model==='SEASONAL_NAIVE_12'?seasonal:moving).map(Math.abs).sort((a,b)=>a-b);
  const error=residuals[Math.ceil(residuals.length*0.9)-1];
  const result=[];
  for(let m=0;m<months;m++){
    const index=target+m,lead=index-last,estimate=model==='SEASONAL_NAIVE_12'?values[index-first-12]:average(values.slice(-6));
    const radius=error*Math.sqrt(lead);
    result.push({month:monthName(index),estimate:Math.round(estimate*100)/100,lower:Math.max(0,Math.floor(estimate-radius)),upper:Math.ceil(estimate+radius),lead});
  }
  return {model,seasonalMae,movingMae,holdoutMonths:6,trainingMonths:count-6,rows:result,
    limitation:'Banda orientativa basada en seis errores retrospectivos y escalada por raíz del horizonte; no es probabilidad calibrada ni incorpora cambios estructurales. Ceros mensuales solo dentro de la cobertura declarada.'};
}
export function analysisForecast(prepared:PreparedAnalysis,source:SourceSnapshot,forecast:NonNullable<ExecutionSpec['forecast']>){return prepared.preparationVersion==='MINING_INFORMATION_V2'?adaptiveForecast(source,source.rows,prepared.from,prepared.to,forecast.start,forecast.months):forecastMonthly(source,source.rows,prepared.from,prepared.to,forecast.start,forecast.months);}
export function filteredSources(prepared:PreparedAnalysis,spec:ExecutionSpec){
  return prepared.sources.map(s=>{const local=spec.sourceFilters?.find(f=>f.sourceId===s.id),offences=local?local.offences:spec.offences,areas=local?local.areas:spec.areas;return {...s,rows:s.rows.filter(r=>(!offences.length||offences.includes(r.offence))&&(!areas.length||areas.includes(r.area))&&(!local?.topics?.length||local.topics.includes(r.topic||r.offence))&&(!local?.municipalities.length||local.municipalities.includes(r.municipality||'')))};});
}
export function assertExecutionFeasible(prepared:PreparedAnalysis,spec:ExecutionSpec){
  if(spec.blockers.length)throw new AnalysisError('EXECUTION_BLOCKED',409);
  const sources=filteredSources(prepared,spec);
  for(const p of spec.products)for(const id of p.sourceIds){
    const source=sources.find(s=>s.id===id&&s.role==='EVENTS');if(!source)throw new AnalysisError('AI_SPEC_INVALID',409);
    if(['heatmap','points','areas'].includes(p.kind)){
      const located=source.rows.filter(r=>r.lat!==null&&r.lng!==null).length;
      if(!located)throw new AnalysisError('MAP_COORDINATES_REQUIRED',409);
      if(p.kind==='points'&&located>(prepared.preparationVersion==='MINING_INFORMATION_V2'?100000:10000))throw new AnalysisError('POINT_MAP_LIMIT',409);
      const rows=source.rows.filter(r=>r.lat!==null&&r.lng!==null),lats=rows.map(r=>r.lat!),lngs=rows.map(r=>r.lng!);
      if(lats.some(lat=>Math.abs(lat)>80)||Math.max(...lats)-Math.min(...lats)>5||Math.max(...lngs)-Math.min(...lngs)>5)throw new AnalysisError('MAP_SCOPE_TOO_LARGE',409);
    }
  }
  for(const request of forecastsFor(spec)){const source=sources.find(s=>s.id===request.sourceId)!;analysisForecast(prepared,source,request);}
  for(const operation of spec.mining||[]){const source=sources.find(s=>s.id===operation.sourceId&&s.role==='EVENTS');if(!source)throw new AnalysisError('AI_SPEC_INVALID',409);
    if(operation.kind==='TEMPORAL_ANOMALIES'){if(prepared.preparationVersion==='MINING_INFORMATION_V2')adaptiveTemporalAnomalies(source);else temporalAnomalies(source,prepared.from,prepared.to);}
    else {const rows=source.rows.filter(r=>r.lat!==null&&r.lng!==null);if(!rows.length)throw new AnalysisError('MAP_COORDINATES_REQUIRED',409);
      if(rows.some(r=>Math.abs(r.lat!)>80)||Math.max(...rows.map(r=>r.lat!))-Math.min(...rows.map(r=>r.lat!))>5||Math.max(...rows.map(r=>r.lng!))-Math.min(...rows.map(r=>r.lng!))>5)throw new AnalysisError('MAP_SCOPE_TOO_LARGE',409);
    }
  }
}
export function executeMining(prepared:PreparedAnalysis,spec:ExecutionSpec,registration:string):GeneratedArtifact[]{
  assertExecutionFeasible(prepared,spec);
  const artifacts:GeneratedArtifact[]=[],sources=filteredSources(prepared,spec);
  const add=(key:string,name:string,rows:(string|number|null)[][])=>artifacts.push({key,name:`${name}.csv`,mime:'text/csv; charset=utf-8',content:csv(rows)});
  if(sources.some(s=>s.contextReading))add('context-batches','lecturas_documentales_por_lotes',[['fuente_id','version','huella_lectura_completa','lotes_totales','bloques_originales','caracteres_originales','lote','caracteres_lote','sintesis_ia_no_corrobora_veracidad'],...sources.flatMap(s=>s.contextReading?s.contextReading.batches.map(b=>[s.id,s.version,s.contextReading!.readingFingerprint,s.contextReading!.batchCount,s.contextReading!.blocks,s.contextReading!.characters,b.id,b.characters,b.summary]):[])]);
  add('records','registros',[['fuente_id','fuente','version','registro','fecha_fuente','tipo_incidente','hora','area','latitud','longitud','localizador','huella_registro_fuente','latitud_reportada_no_utilizada','longitud_reportada_no_utilizada','control_espacial'],
    ...sources.flatMap(s=>s.rows.map(r=>[s.id,s.name,s.version,r.id,r.date,r.offence,r.hour,r.area,r.lat,r.lng,r.locator,r.sourceFingerprint||null,r.reportedLat??null,r.reportedLng??null,r.spatialExclusion||null]))]);
  add('distributions','distribuciones',[['fuente_id','dimension','valor','registros'],...sources.flatMap(s=>(['offence','month','hour','area'] as Dimension[]).flatMap(d=>distribution(s.rows,d).map(b=>[s.id,d,b.label,b.count])))]);
  add('quality','fuentes_y_calidad',[['registro_analisis','fuente_id','nombre','version','huella_sha256','alcance_huella','origen','rol','cobertura_desde','cobertura_hasta','cobertura_declarada_por','recibidos','aceptados','duplicados_id','fuera_periodo','tras_filtros','sin_coordenadas','columnas','limitaciones'],
    ...sources.map(s=>[registration,s.id,s.name,s.version,s.sha256,s.hashScope||(s.origin==='CORPUS'?'NORMALIZED_QUERY_ROWS':'ORIGINAL_BYTES'),s.origin,s.role,s.coverage?.from||null,s.coverage?.to||null,s.coverage?.declaredBy||null,s.profile.received,s.profile.accepted,s.profile.duplicates,s.profile.excludedByPeriod,s.rows.length,s.rows.filter(r=>r.lat===null).length,JSON.stringify(s.profile.columns),s.limitations.join(' ')])]);
  if(spec.contextSelections.length)add('citations','citas_documentales',[['fuente_id','version','localizador','cita_literal','lectura_propuesta_ia','estado'],...spec.contextSelections.map(c=>[c.sourceId,sources.find(s=>s.id===c.sourceId)!.version,c.locator,c.quote,c.interpretation,'Lectura validada en plan; veracidad documental no corroborada'])]);
  if(spec.crossing==='MONTH_OFFENCE'){
    const numeric=relationshipSources(sources,spec),groups=new Map<string,Map<string,number>>(),catalogs=new Map(numeric.map(s=>[s.id,new Set(s.rows.map(r=>r.offence))]));
    for(const s of numeric)for(const r of s.rows){const key=JSON.stringify([r.date.slice(0,7),r.offence]);if(!groups.has(key))groups.set(key,new Map());const counts=groups.get(key)!;counts.set(s.id,(counts.get(s.id)||0)+1);}
    add('cross','cruce_mes_tipo',[['mes','tipo_incidente',...numeric.map(s=>s.id)],...Array.from(groups).sort(([a],[b])=>a.localeCompare(b)).map(([key,counts])=>{
      const [month,offence]=JSON.parse(key) as string[];
      return [month,offence,...numeric.map(s=>counts.get(s.id)??(prepared.preparationVersion!=='MINING_INFORMATION_V2'&&s.coverage&&s.coverage.from<=`${month}-01`&&s.coverage.to>=monthEnd(month)&&catalogs.get(s.id)!.has(offence)?0:null))];
    })]);
  }
  let forecastIndex=0;for(const request of forecastsFor(spec)){
    const source=sources.find(s=>s.id===request.sourceId)!,f=analysisForecast(prepared,source,request),suffix=forecastIndex++?'-'+forecastIndex:'';
    add('forecast'+suffix,'pronostico'+suffix,[['fuente_id','mes','estimacion_registros','limite_inferior_orientativo','limite_superior_orientativo','modelo','meses_horizonte','limitacion'],...f.rows.map(r=>[source.id,r.month,r.estimate,r.lower,r.upper,f.model,r.lead,f.limitation])]);
    const scores='models'in f?f.models:[{model:'SEASONAL_NAIVE_12',mae:f.seasonalMae},{model:'MOVING_MEAN_6',mae:f.movingMae}];
    add('evaluation'+suffix,'evaluacion_predictiva'+suffix,[['modelo','mae_prueba','meses_prueba','meses_entrenamiento_inicial','seleccionado'],...scores.map(r=>[r.model,r.mae,f.holdoutMonths,f.trainingMonths,r.model===f.model?'SI':'NO'])]);
  }

  let operationIndex=0;
  for(const operation of spec.mining||[]){const source=sources.find(s=>s.id===operation.sourceId)!;const key=`mining-${++operationIndex}`;
    if(operation.kind==='TEMPORAL_ANOMALIES')add(key,`anomalias_temporales-${operationIndex}`,[['fuente_id','mes','observado','mediana_historia_disponible','mad_previa','score_descriptivo','marca'],...(prepared.preparationVersion==='MINING_INFORMATION_V2'?adaptiveTemporalAnomalies(source):temporalAnomalies(source,prepared.from,prepared.to)).map(r=>[source.id,r.month,r.observed,r.baseline,r.mad,r.score,r.flag])]);
    else add(key,`concentracion_espacial-${operationIndex}`,[['fuente_id','celda_analitica_aproximada','latitud_centro','longitud_centro','registros_georreferenciados','proporcion_georreferenciados'],...spatialConcentration(source,spec.cellMeters||500).map(c=>[source.id,c.key,c.lat,c.lng,c.count,c.share])]);
  }
  let index=0;const exportedGrids=new Set<string>();
  for(const p of spec.products)for(const sourceId of p.sourceIds){
    const source=sources.find(s=>s.id===sourceId)!,isMap=['points','heatmap','areas'].includes(p.kind),key=`visual-${++index}`;
    const request=forecastsFor(spec).find(f=>f.sourceId===sourceId),forecast=request&&p.kind==='trend'&&p.dimension==='month'?analysisForecast(prepared,source,request).rows:undefined;
    artifacts.push({key,name:`${p.kind}-${index}.svg`,mime:'image/svg+xml; charset=utf-8',content:isMap?mapSvg(source,p.kind,prepared.from,prepared.to,spec.cellMeters||500):chartSvg(source,p.kind,p.dimension,prepared.from,prepared.to,forecast,prepared.preparationVersion==='MINING_INFORMATION_V2'?'Proyección o escenario y banda condicional; consultar evaluación en informe':undefined)});
    if(['heatmap','areas'].includes(p.kind)&&!exportedGrids.has(sourceId)){
      add(`map-grid-${index}`,`datos_cuadricula-${index}`,[['fuente_id','celda_analitica_aproximada','latitud_centro','longitud_centro','registros','proporcion_georreferenciados'],...spatialConcentration(source,spec.cellMeters||500).map(c=>[source.id,c.key,c.lat,c.lng,c.count,c.share])]);exportedGrids.add(sourceId);
    }
  }
  if(prepared.preparationVersion==='MINING_INFORMATION_V2'){
    add('attributes','variables_explotadas',[['fuente_id','registro','municipio','clasificacion','zona','tema','sustancias_reportadas','actividades_mencionadas'],...sources.filter(s=>!s.duplicateOf).flatMap(s=>s.rows.map(r=>[s.id,r.id,r.municipality||null,r.classification||null,r.zone||null,r.topic||null,(r.substances||[]).join('; '),(r.reportedActivities||[]).join('; ')]))]);
    const related=relationshipSources(sources,spec);
    if(spec.crossing==='MONTH_OFFENCE'){const result=temporalRelationships(related);add('relationships','relaciones_temporales',[['fuente_a','fuente_b','meses_compartidos','desde','hasta','correlacion','limite_inferior_orientativo','limite_superior_orientativo','lectura','limitacion'],...result.pairs.map(r=>[r.sourceA,r.sourceB,r.months,r.from,r.to,r.correlation,r.lower,r.upper,r.interpretation,result.limitation])]);add('spatial-relationships','convergencia_espacial',[['fuente_a','fuente_b','celda_metros','latitud_referencia','celdas_compartidas','celdas_union','jaccard'],...spatialRelationships(related,spec.cellMeters||1000).map(r=>[r.sourceA,r.sourceB,r.cellMeters,r.referenceLatitude,r.sharedCells,r.unionCells,r.jaccard])]);}
  }
  if(prepared.pandillas){const matched=nominalPandillasCross(prepared.pandillas,sources);add('pandillas-nominal','cruce_nominal_pandillas',[['fuente_id','area_normalizada','reportes_coincidentes','grupos_que_declaran_area','verificacion_municipal','limitacion'],...matched.map(r=>[r.sourceId,r.area,r.events,r.groups,r.municipalityCheck,nominalPandillasLimitation])]);}
  if(artifacts.reduce((sum,a)=>sum+new TextEncoder().encode(a.content).length,0)>40*1024*1024)throw new AnalysisError('PRODUCT_SIZE_LIMIT',413);
  return artifacts;
}
