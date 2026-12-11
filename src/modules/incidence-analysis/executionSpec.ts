import {MAX_CORPUS_SOURCES} from './corpusSelection';
import {AnalysisError,type AnalysisInput} from './model';
import type {ExecutionSpec,PreparedAnalysis,Dimension} from './executionTypes';
const dimensions:Dimension[]=['offence','month','hour','area'];
export function parseExecutionSpec(value:unknown,input:AnalysisInput,prepared:PreparedAnalysis):ExecutionSpec{
  if(!value||typeof value!=='object')throw new AnalysisError('AI_SPEC_INVALID',502);
  const v=value as ExecutionSpec;
  const stringList=(a:unknown,max:number):a is string[]=>Array.isArray(a)&&a.length<=max&&a.every(s=>typeof s==='string'&&s.length>0&&s.length<=500)&&new Set(a).size===a.length;
  if(v.schemaVersion!=='INCIDENCE_EXECUTION_V1'||!stringList(v.offences,100)||!stringList(v.areas,100)
    ||!['SEPARATE_SOURCES','MONTH_OFFENCE'].includes(v.crossing)||!Array.isArray(v.products)||v.products.length>input.products.length
    ||!stringList(v.blockers,20)||(v.limitations!==undefined&&!stringList(v.limitations,100))||!Array.isArray(v.contextSelections)||v.contextSelections.length>30)throw new AnalysisError('AI_SPEC_INVALID',502);
  const eventSources=prepared.sources.filter(s=>s.role==='EVENTS'&&!s.duplicateOf);
  if(v.cellMeters!==undefined&&(![250,500,1000,2000].includes(v.cellMeters)||v.cellMeters!==(input.analysisSettings?.cellMeters||1000)))throw new AnalysisError('AI_SPEC_INVALID',502);
  if(v.sourceFilters!==undefined){if(!Array.isArray(v.sourceFilters)||v.sourceFilters.length>130||new Set(v.sourceFilters.map(f=>f.sourceId)).size!==v.sourceFilters.length)throw new AnalysisError('AI_SPEC_INVALID',502);for(const f of v.sourceFilters){const source=eventSources.find(s=>s.id===f?.sourceId);if(!source||!stringList(f.offences,100)||!stringList(f.areas,100)||!stringList(f.municipalities,100)||(f.topics!==undefined&&!stringList(f.topics,100))||f.topics?.some(x=>!source.rows.some(r=>(r.topic||r.offence)===x))||f.offences.some(x=>!source.rows.some(r=>r.offence===x))||f.areas.some(x=>!source.rows.some(r=>r.area===x))||f.municipalities.some(x=>!source.rows.some(r=>r.municipality===x)))throw new AnalysisError('AI_SPEC_INVALID',502);}}
  if(v.relationshipSourceIds!==undefined&&(!stringList(v.relationshipSourceIds,40)||v.relationshipSourceIds.some(id=>!eventSources.some(s=>s.id===id))))throw new AnalysisError('AI_SPEC_INVALID',502);
  const mining=v.mining??[];
  if(!Array.isArray(mining)||mining.length>MAX_CORPUS_SOURCES+30||mining.some(m=>!m||!['TEMPORAL_ANOMALIES','SPATIAL_CONCENTRATION'].includes(m.kind)||!eventSources.some(s=>s.id===m.sourceId))
    ||new Set(mining.map(m=>`${m.kind}:${m.sourceId}`)).size!==mining.length)throw new AnalysisError('AI_SPEC_INVALID',502);
  const offences=new Set(eventSources.flatMap(s=>s.rows.map(r=>r.offence))),areas=new Set(eventSources.flatMap(s=>s.rows.map(r=>r.area)));
  if(v.offences.some(x=>!offences.has(x))||v.areas.some(x=>!areas.has(x)))throw new AnalysisError('AI_SPEC_INVALID',502);
  const kinds=new Set<string>();
  for(const p of v.products){
    if(!p||!input.products.some(x=>x.kind===p.kind)||kinds.has(p.kind)||!dimensions.includes(p.dimension)||!stringList(p.sourceIds,MAX_CORPUS_SOURCES+30)||!p.sourceIds.length
      ||p.sourceIds.some(id=>!eventSources.some(s=>s.id===id)))throw new AnalysisError('AI_SPEC_INVALID',502);
    kinds.add(p.kind);
  }
  const omitted=v.omittedProducts??[];
  if(!Array.isArray(omitted)||omitted.length>input.products.length||new Set(omitted.map(p=>p.kind)).size!==omitted.length||omitted.some(p=>!p||!input.products.some(x=>x.kind===p.kind)||kinds.has(p.kind)||typeof p.reason!=='string'||!p.reason.trim()||p.reason.length>4000))throw new AnalysisError('AI_SPEC_INVALID',502);
  if(!v.blockers.length&&kinds.size+omitted.length!==input.products.length)throw new AnalysisError('AI_SPEC_INVALID',502);
  if(v.forecasts!==undefined){if(!Array.isArray(v.forecasts)||v.forecasts.length>40||new Set(v.forecasts.map(f=>f.sourceId)).size!==v.forecasts.length)throw new AnalysisError('AI_SPEC_INVALID',502);for(const f of v.forecasts)if(!f||!eventSources.some(s=>s.id===f.sourceId)||!/^\d{4}-(0[1-9]|1[0-2])$/.test(f.start)||!Number.isSafeInteger(f.months)||f.months<1||f.months>12)throw new AnalysisError('AI_SPEC_INVALID',502);}
  if(input.analysisSettings?.forecast===false&&(v.forecast||v.forecasts?.length))throw new AnalysisError('AI_SPEC_INVALID',502);
  if(v.forecast!==null){
    const f=v.forecast;
    if(!f||!eventSources.some(s=>s.id===f.sourceId)||!/^\d{4}-(0[1-9]|1[0-2])$/.test(f.start)||!Number.isSafeInteger(f.months)||f.months<1||f.months>12)throw new AnalysisError('AI_SPEC_INVALID',502);
  }
  for(const c of v.contextSelections){
    const source=prepared.sources.find(s=>s.id===c?.sourceId&&s.role==='CONTEXT'),block=source?.blocks.find(b=>b.locator===c.locator);
    if(!block||typeof c.quote!=='string'||!c.quote.trim()||c.quote.length>1200||!block.text.includes(c.quote)
      ||typeof c.interpretation!=='string'||!c.interpretation.trim()||c.interpretation.length>1500)throw new AnalysisError('AI_CITATION_INVALID',502);
  }
  if(prepared.sources.some(s=>s.role==='CONTEXT'&&s.blocks.length>0&&!v.contextSelections.some(c=>c.sourceId===s.id))&&!v.blockers.length)throw new AnalysisError('AI_CITATION_REQUIRED',502);
  return {schemaVersion:v.schemaVersion,...(v.forecasts?{forecasts:v.forecasts.map(f=>({...f}))}:{}),...(prepared.preparationVersion==='MINING_INFORMATION_V2'?{cellMeters:input.analysisSettings?.cellMeters||1000}:v.cellMeters?{cellMeters:v.cellMeters}:{}),...(v.sourceFilters?{sourceFilters:v.sourceFilters.map(f=>({...f,offences:[...f.offences],areas:[...f.areas],municipalities:[...f.municipalities],...(f.topics?{topics:[...f.topics]}:{})}))}:{}),...(v.relationshipSourceIds?{relationshipSourceIds:[...v.relationshipSourceIds]}:{}),offences:[...v.offences],areas:[...v.areas],crossing:v.crossing,forecast:v.forecast?{...v.forecast}:null,
    products:v.products.map(p=>({kind:p.kind,dimension:p.dimension,sourceIds:[...p.sourceIds]})),blockers:[...v.blockers],contextSelections:v.contextSelections.map(c=>({...c})),mining:mining.map(m=>({...m})),...(v.limitations?.length?{limitations:[...v.limitations]}:{}),...(omitted.length?{omittedProducts:omitted.map(p=>({...p}))}:{})};
}
export function describeExecution(spec:ExecutionSpec,prepared:PreparedAnalysis,input:AnalysisInput){
  const dimensions:{[k in Dimension]:string}={offence:'tipo de incidente',month:'mes',hour:'hora',area:'área registrada'};
  const sources=prepared.sources.map(s=>`• ${s.name} (${s.id}); versión ${s.version}; ${s.role==='EVENTS'?`${s.rows.length} registros utilizables de ${s.profile.received}; ${s.profile.excludedByPeriod} fuera del periodo; ${s.profile.duplicates} duplicados por identificador; ${s.profile.missingCoordinates} sin coordenadas. Columnas: ${JSON.stringify(s.profile.columns)}`:`${s.blocks.length} bloques documentales`}. ${s.coverage?`Cobertura ${s.coverage.from} a ${s.coverage.to}, declarada por ${s.coverage.declaredBy}.`:'Cobertura no acreditada para predicción.'}\n${s.limitations.join(' ')}`);
  return `\n\nESPECIFICACIÓN QUE SE EJECUTARÁ\nPeriodo de datos: ${prepared.from} a ${prepared.to}.\n${sources.join('\n')}\nFiltros: incidentes ${spec.offences.join('; ')||'todos'}; áreas ${spec.areas.join('; ')||'todas las de las fuentes seleccionadas'}.\nCruce: ${spec.crossing==='MONTH_OFFENCE'?'comparación por mes y tipo de incidente, conservando una columna por fuente sin sumar reportes entre fuentes':'distribuciones independientes por fuente'}.\n${spec.forecast?`Predicción: ${spec.forecast.months} meses desde ${spec.forecast.start}, fuente ${spec.forecast.sourceId}; comparación retrospectiva de media móvil y modelo estacional, con intervalos aproximados.`:'Sin predicción numérica.'}\nProductos:\n${spec.products.map(p=>`• ${p.kind}, dimensión ${dimensions[p.dimension]}, fuentes ${p.sourceIds.join(', ')}. Propósito: ${input.products.find(x=>x.kind===p.kind)?.purpose}`).join('\n')}\nCSV: registros filtrados, distribuciones, trazabilidad y calidad; ${spec.crossing==='MONTH_OFFENCE'?'cruce mensual; ':''}${spec.contextSelections.length?'citas documentales con localizador y lectura propuesta; ':''}${spec.forecast?'pronóstico y evaluación retrospectiva; ':''}cada fuente conserva su identidad.\nLos mapas usan coordenadas y cuadrículas de aproximadamente 500 m; no contienen un mapa vial ni límites oficiales de colonias.\n${spec.contextSelections.map(c=>`Cita ${c.sourceId} / ${c.locator}: «${c.quote}». Lectura propuesta: ${c.interpretation}`).join('\n')}\n${spec.blockers.length?`IMPEDIMENTOS: ${spec.blockers.join('; ')}`:'La ejecución quedará habilitada al validar esta versión.'}`;
}
