/** Exact source labels; never infer synonyms or expand a natural-language query. */
export function parseReportIncidenceOffences(value:unknown):string[]{
 if(typeof value!=='string'||value.length>2000||/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(value))throw Error('REPORT_INCIDENCE_CRITERIA_INVALID');
 const labels=value.replace(/\r\n?/g,'\n').split(/[,;\n]/).map(s=>s.trim());
 if(!labels.length||labels.length>20||labels.some(s=>!s||s.length>120||/[\u0000-\u001f\u007f]/.test(s))||new Set(labels).size!==labels.length)throw Error('REPORT_INCIDENCE_CRITERIA_INVALID');
 return labels;
}
export const REPORT_SOURCE_CATALOG = [
  {id:'google',label:'Google',description:'Riñas, reuniones y antecedentes publicados.'},
  {id:'rss',label:'Prensa RSS',description:'Noticias con fecha, medio y referencia.'},
  {id:'streetview',label:'Street View',description:'Graffitis y elementos urbanos visibles, con fecha de imagen.'},
  {id:'graffiti',label:'Referencias de graffitis',description:'Comparación de imágenes aportadas e históricas disponibles.'},
  {id:'scince',label:'INEGI SCINCE',description:'Contexto sociodemográfico e indicadores agregados.'},
  {id:'denue',label:'INEGI DENUE',description:'Actividades económicas y equipamientos del entorno.'},
  {id:'places',label:'Google Places',description:'Reseñas como testimonios pendientes de corroboración.'},
  {id:'incidence',label:'Minería y Análisis de la Información',description:'Delitos seleccionados dentro del periodo del informe.'},
  {id:'dossier',label:'Dossier de Pandillas',description:'Antecedentes y relaciones expresamente documentadas.'},
  {id:'documents',label:'Carpetas documentales',description:'Extracción de texto y evidencias por archivo y página.'},
  {id:'x',label:'X',description:'Publicaciones públicas accesibles.',pending:true},
  {id:'telegram',label:'Telegram',description:'Mensajes entregados al bot en fuentes autorizadas.',pending:true},
] as const;
export type ReportSourceId = typeof REPORT_SOURCE_CATALOG[number]['id'];
export const REPORT_MAP_CATALOG = [
  {id:'territory',label:'Colonias y perímetros de barrido'},
  {id:'events',label:'Concentración de hechos documentados'},
  {id:'incidence',label:'Incidencia por delito y periodo'},
  {id:'graffiti',label:'Graffitis con fecha de observación'},
  {id:'osint',label:'Resultados geolocalizados de fuentes abiertas'},
  {id:'context',label:'Contexto sociodemográfico y establecimientos'},
  {id:'coverage',label:'Cobertura y vacíos de los barridos'},
  {id:'members',label:'Domicilios documentados · anexo restringido'},
] as const;
export type ReportMapId = typeof REPORT_MAP_CATALOG[number]['id'];
export const REPORT_AREA_CLASSES=[{id:'influence',label:'Área de influencia'},{id:'recreation',label:'Área de diversión'},
 {id:'meeting',label:'Área de reunión'},{id:'other',label:'Otra área de interés'}] as const;
export type ReportAreaClass=typeof REPORT_AREA_CLASSES[number]['id'];
export interface PandillasReportPlan {
  version:'PANDILLAS_REPORT_PLAN_V1'; objective:string; initialHypothesis:string;
  startDate:string; endDate:string; selectedSources:ReportSourceId[];
  sourceInstructions:Partial<Record<ReportSourceId,string>>; selectedMaps:ReportMapId[];
  incidenceOffences:string; allowAdditionalFactors:boolean;
  areaClassifications?:Record<string,ReportAreaClass[]>;
  mapInstructions?:Partial<Record<ReportMapId,string>>;
}
export function emptyPandillasReportPlan():PandillasReportPlan {
  return {version:'PANDILLAS_REPORT_PLAN_V1',objective:'',initialHypothesis:'',startDate:'',endDate:'',
    selectedSources:['google','rss','streetview','scince','denue','places'],sourceInstructions:{},
    selectedMaps:['territory','events','coverage'],incidenceOffences:'',allowAdditionalFactors:true};
}
const validDate=(value:string)=>/^\d{4}-\d{2}-\d{2}$/.test(value)&&Number.isFinite(Date.parse(value+'T00:00:00Z'))
  &&new Date(value+'T00:00:00Z').toISOString().slice(0,10)===value;
export function reportPlanIssues(plan:PandillasReportPlan):string[] {
  const issues:string[]=[];
  if(plan.objective.trim().length<20||plan.objective.length>3000)issues.push('Describa el objetivo del informe entre 20 y 3000 caracteres.');
  if(plan.initialHypothesis.trim().length<10||plan.initialHypothesis.length>3000)issues.push('Registre una hipótesis inicial de al menos 10 caracteres.');
  if(!validDate(plan.startDate)||!validDate(plan.endDate)||plan.startDate>plan.endDate)issues.push('Seleccione un periodo válido con fecha inicial y final.');
  if(!plan.selectedSources.length||new Set(plan.selectedSources).size!==plan.selectedSources.length
    ||plan.selectedSources.some(id=>!REPORT_SOURCE_CATALOG.some(source=>source.id===id)))issues.push('Seleccione fuentes válidas sin duplicados.');
  if(plan.selectedMaps.some(id=>!REPORT_MAP_CATALOG.some(map=>map.id===id))||new Set(plan.selectedMaps).size!==plan.selectedMaps.length)issues.push('Revise la selección de mapas.');
  if(plan.selectedSources.includes('incidence')&&!plan.incidenceOffences.trim())issues.push('Indique los delitos que se consultarán.');
  else if(plan.selectedSources.includes('incidence'))try{parseReportIncidenceOffences(plan.incidenceOffences);}catch{issues.push('Indique hasta 20 delitos con sus nombres exactos, separados por coma, punto y coma o salto de línea, sin duplicados.');}
  if(plan.incidenceOffences.length>2000)issues.push('La selección de delitos admite hasta 2000 caracteres.');
  if(Object.values(plan.sourceInstructions).some(value=>typeof value!=='string'||value.length>2000))issues.push('Las instrucciones por fuente admiten hasta 2000 caracteres.');
  return issues;
}
/** Validate a serialized draft before it can be used by a future server consumer.
 * This never authorizes projects, gang custody or external acquisition. */
export function parsePandillasReportPlan(value:unknown,options:{allowIncomplete?:boolean}={}):PandillasReportPlan {
  const fail=():never=>{throw new Error('PANDILLAS_REPORT_PLAN_INVALID');};
  if(!value||typeof value!=='object'||Array.isArray(value))return fail();
  const record=value as Record<string,unknown>;
  const fields=['version','objective','initialHypothesis','startDate','endDate','selectedSources',
    'sourceInstructions','selectedMaps','incidenceOffences','allowAdditionalFactors'];
  if(Object.keys(record).some(key=>!fields.includes(key)&&!['areaClassifications','mapInstructions'].includes(key))||!fields.every(key=>Object.hasOwn(record,key))
    ||record.version!=='PANDILLAS_REPORT_PLAN_V1'||typeof record.allowAdditionalFactors!=='boolean'
    ||!['objective','initialHypothesis','startDate','endDate','incidenceOffences'].every(key=>typeof record[key]==='string')
    ||!Array.isArray(record.selectedSources)||!record.selectedSources.every(id=>typeof id==='string')
    ||!Array.isArray(record.selectedMaps)||!record.selectedMaps.every(id=>typeof id==='string')
    ||!record.sourceInstructions||typeof record.sourceInstructions!=='object'||Array.isArray(record.sourceInstructions))return fail();
  if(Object.entries(record.sourceInstructions).some(([id,instruction])=>
    !REPORT_SOURCE_CATALOG.some(source=>source.id===id)||typeof instruction!=='string'))return fail();
  const plan=record as unknown as PandillasReportPlan;
  if(Object.hasOwn(record,'mapInstructions')){
   const requests=record.mapInstructions;if(!requests||typeof requests!=='object'||Array.isArray(requests)||Object.keys(requests).length>REPORT_MAP_CATALOG.length
    ||Object.entries(requests).some(([id,text])=>!REPORT_MAP_CATALOG.some(m=>m.id===id)||typeof text!=='string'||text.length>1500||/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(text)))return fail();
  }
  if(Object.hasOwn(record,'areaClassifications')){
    const areas=record.areaClassifications;
    if(!areas||typeof areas!=='object'||Array.isArray(areas)||Object.keys(areas).length>100
      ||Object.entries(areas).some(([id,kinds])=>!/^[A-Za-z0-9_-]{1,1500}$/.test(id)||!Array.isArray(kinds)||!kinds.length||kinds.length>REPORT_AREA_CLASSES.length
        ||new Set(kinds).size!==kinds.length||kinds.some(kind=>!REPORT_AREA_CLASSES.some(c=>c.id===kind))))return fail();
  }
  // Persisted criteria must also be accepted by the Google/RSS transports.
  // Newlines and tabs remain usable; non-printing controls cannot be query data.
  if([plan.objective,plan.initialHypothesis,plan.startDate,plan.endDate,plan.incidenceOffences,
    ...Object.values(plan.sourceInstructions)].some(text=>/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(text!)))return fail();
  if(options.allowIncomplete) {
    if(plan.objective.length>3000||plan.initialHypothesis.length>3000||plan.incidenceOffences.length>2000
      ||plan.selectedSources.some(id=>!REPORT_SOURCE_CATALOG.some(source=>source.id===id))
      ||new Set(plan.selectedSources).size!==plan.selectedSources.length
      ||plan.selectedMaps.some(id=>!REPORT_MAP_CATALOG.some(map=>map.id===id))
      ||new Set(plan.selectedMaps).size!==plan.selectedMaps.length
      ||Object.values(plan.sourceInstructions).some(text=>text!.length>2000)
      ||plan.startDate!==''&&!validDate(plan.startDate)||plan.endDate!==''&&!validDate(plan.endDate)
      ||plan.startDate!==''&&plan.endDate!==''&&plan.startDate>plan.endDate)return fail();
  } else if(reportPlanIssues(plan).length)return fail();
  return {...plan,selectedSources:[...plan.selectedSources],selectedMaps:[...plan.selectedMaps],
    sourceInstructions:{...plan.sourceInstructions},...(plan.areaClassifications?{areaClassifications:Object.fromEntries(Object.entries(plan.areaClassifications).map(([id,kinds])=>[id,[...kinds].sort()]))}:{}),...(plan.mapInstructions?{mapInstructions:{...plan.mapInstructions}}:{})};
}
/** Palette assignments use all catalogue IDs, so toggling a selection never recolours it. */
export function buildReportGangPalette(gangs:readonly {id?:string;nombre:string}[]) {
  const result:Record<string,string>={};
  [...gangs].filter(g=>g.id).sort((a,b)=>a.id!.localeCompare(b.id!)).forEach((gang,index)=>{
    const hue=((index*137.508)%360)/60,chroma=.672,offset=.144;
    const x=chroma*(1-Math.abs(hue%2-1));
    const channels=hue<1?[chroma,x,0]:hue<2?[x,chroma,0]:hue<3?[0,chroma,x]:hue<4?[0,x,chroma]:hue<5?[x,0,chroma]:[chroma,0,x];
    result[gang.id!]=`#${channels.map(channel=>Math.round((channel+offset)*255).toString(16).padStart(2,'0')).join('')}`;
  });
  return result;
}
