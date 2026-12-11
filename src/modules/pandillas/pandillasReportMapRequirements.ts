import {REPORT_MAP_CATALOG,REPORT_SOURCE_CATALOG,parsePandillasReportPlan,type PandillasReportPlan,type ReportMapId,type ReportSourceId} from './pandillasReportPlan';
type Requirement={sourceOptions:readonly ReportSourceId[];needs:string[];limitations:string[];restricted:boolean};
const requirements:Record<ReportMapId,Requirement>={
 territory:{sourceOptions:[],needs:['Vínculos pandilla–colonia revisados y versionados.','Geometrías admitidas, todos sus componentes y huecos, centro y radio documentados.'],limitations:['El radio incluye áreas externas a la colonia. El sombreado no acredita control territorial.'],restricted:false},
 events:{sourceOptions:['google','rss','incidence','documents'],needs:['Hechos revisados, deduplicados y geolocalizados con precisión y fecha del hecho.','Método de concentración, ventana temporal y sesgos de cobertura documentados.'],limitations:['Número de noticias o URLs no equivale a número de hechos. Concentración no es probabilidad delictiva.'],restricted:false},
 incidence:{sourceOptions:['incidence'],needs:['Delitos y periodo explícitos, registros autorizados, fecha y geolocalización revisadas.'],limitations:['Cobertura y clasificación de la fuente limitan la comparación entre zonas y periodos.'],restricted:false},
 graffiti:{sourceOptions:['graffiti','streetview'],needs:['Imágenes con procedencia, fecha de observación y ubicación verificables.','Revisión de coincidencias visuales y disponibilidad histórica real.'],limitations:['Una coincidencia visual no acredita autoría, pertenencia o antigüedad fuera de las imágenes disponibles.'],restricted:false},
 osint:{sourceOptions:['google','rss','places','x','telegram'],needs:['Referencias revisadas y geolocalización sustentada, con precisión y fechas separadas.'],limitations:['Una mención de colonia no es una coordenada exacta. Reseñas y publicaciones requieren corroboración.'],restricted:false},
 context:{sourceOptions:['scince','denue'],needs:['Indicadores agregables, año y unidad geográfica documentados.','Establecimientos con identidad y coordenadas verificadas cuando corresponda.'],limitations:['No se infiere peligrosidad de indicadores demográficos o actividad económica. No se inventan porcentajes ni se mezclan años sin advertirlo.'],restricted:false},
 coverage:{sourceOptions:[],needs:['Recibos de ejecución con área solicitada, muestras efectivas, fallos y pendientes.'],limitations:['Ausencia de resultados no demuestra ausencia de actividad. Plan o radio solicitado no acredita cobertura efectiva.'],restricted:false},
 members:{sourceOptions:['dossier'],needs:['Domicilios documentados, coordenadas revisadas y autorización vigente de cada custodia.','Autorización específica para incluir datos personales en el anexo restringido.'],limitations:['El rol es el registrado; el domicilio no prueba participación en hechos. No incluir automáticamente en anexos públicos.'],restricted:true},
};
/** Planning only: selected sources never imply acquired, admitted or rendered data. */
export function plannedReportMaps(input:PandillasReportPlan){
 const plan=parsePandillasReportPlan(input,{allowIncomplete:true});
 return plan.selectedMaps.map(id=>{const r=requirements[id],selectedSourceOptions=r.sourceOptions.filter(s=>plan.selectedSources.includes(s));
  return {id,label:REPORT_MAP_CATALOG.find(m=>m.id===id)!.label,status:'NOT_GENERATED' as const,artifactAvailable:false as const,
   sourceOptions:[...r.sourceOptions],selectedSourceOptions,sourceSelectionMissing:r.sourceOptions.length>0&&!selectedSourceOptions.length,
   pendingSources:selectedSourceOptions.filter(s=>s==='x'||s==='telegram'),requirements:[...r.needs],limitations:[...r.limitations],
   restrictedAnnex:r.restricted,canInclude:false as const};
 });
}
export function renderPlannedReportMapRequirements(plan:PandillasReportPlan){
 const maps=plannedReportMaps(plan);if(!maps.length)return 'MAPAS: el usuario no seleccionó mapas para este borrador.';
 const sourceName=(id:ReportSourceId)=>REPORT_SOURCE_CATALOG.find(s=>s.id===id)!.label;
 return ['MAPAS SOLICITADOS · NO GENERADOS NI INCORPORADOS',
  'Seleccionar un mapa no autoriza generarlo ni acredita datos georreferenciados. El visor de candidatos no es una lámina admitida del informe.',
  ...maps.map(m=>[m.label+' | Estado: NO GENERADO. Sin archivo cartográfico disponible.',
   m.sourceSelectionMissing?'Falta seleccionar alguna fuente compatible: '+m.sourceOptions.map(sourceName).join(', ')+'.':'La selección de fuentes no acredita disponibilidad de datos.',
   m.pendingSources.length?'Fuentes seleccionadas pendientes: '+m.pendingSources.map(sourceName).join(', ')+'.':'',
   ...(plan.mapInstructions?.[m.id]?[`Solicitud del usuario para este mapa (no ejecutada): ${plan.mapInstructions[m.id]}`]:[]),
   ...m.requirements.map(s=>'Requisito no acreditado por este plan: '+s),...m.limitations.map(s=>'Limitación: '+s),
   m.restrictedAnnex?'Inclusión solo en anexo restringido y con autorización independiente.':''].filter(Boolean).join('\n'))].join('\n\n');
}
