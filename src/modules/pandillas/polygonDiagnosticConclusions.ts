import type {PolygonDiagnostic} from './polygonDiagnostic';
import {diagnosticSourceMessage} from './diagnosticSourceStatus';
import {safeSupplementUrl} from './polygonDiagnosticSupplements';
import {CARE_COUNTER_LABELS,MENTION_LABELS} from './rinasReportedContext';
export function polygonDiagnosticConclusions(report:PolygonDiagnostic){
 const findings:string[]=[],recommendations:string[]=[],items=(report.supplements?.items??[]).filter(i=>!report.supplements?.selection||report.supplements.selection.sources.includes(i.source));
 const available=items.filter(i=>i.data&&['READY','PARTIAL'].includes(i.status));
 const gangs=new Map(report.colonies.flatMap(c=>c.gangs.map(g=>[g.id,g] as const)));
 findings.push(report.gangCatalogStatus==='READY'?`El catálogo autorizado registra ${gangs.size} pandillas con vinculación geográfica coincidente en las colonias seleccionadas. La vinculación requiere validar su vigencia y no acredita control territorial ni participación en incidentes.`:'El catálogo no estuvo disponible; no puede concluirse que el territorio carezca de pandillas registradas.');
 if(report.incidence.status==='READY'){
  const data=report.incidence.data,top=[...data.byOffence].filter(v=>v.value!==null).sort((a,b)=>b.records-a.records)[0];
  findings.push(`La fuente delictiva contiene ${data.total} registros en el periodo y área consultados.${top?` La categoría con más registros es ${top.value}, con ${top.records}.`:''} Son conteos de registro; no miden por sí solos prevalencia, propensión individual ni eficacia de intervenciones.`);
 }else findings.push('No se obtuvo un resultado de incidencia: '+diagnosticSourceMessage(report.incidence.reason)+' Esto no establece ausencia de datos cargados ni de eventos.');
 if(report.rinas.status==='READY'){
  const data=report.rinas.data,context=data.reportedContext,peak=[...data.byHour].filter(v=>v.value!==null).sort((a,b)=>b.records-a.records)[0];
  findings.push(`La consulta C5i recupera ${data.total} reportes operativos con las etiquetas elegidas.${peak?` La hora de recepción con mayor conteo es ${peak.value}, con ${peak.records} registros; no necesariamente coincide con la hora del hecho.`:''}${context?` El cruce conserva ${context.careEvents} incidentes con complemento de atención y ${context.patientRows} filas de pacientes o atenciones. Estas unidades no se suman a los incidentes ni identifican personas únicas.`:''}`);
  recommendations.push('Revisar las descripciones y circunstancias del C5i junto con fechas, ubicación, atención y versiones de fuente. Contrastar las menciones de armas, alcohol o lesiones con el relato y los registros originales antes de considerarlas hechos corroborados.');
  if(context){
   const mentions=Object.entries(context.mentions).filter(([,n])=>n>0).sort((a,b)=>b[1]-a[1]);
   if(mentions.length)findings.push('Menciones literales en las descripciones: '+mentions.map(([key,n])=>`${MENTION_LABELS[key]??key}: ${n} reportes`).join('; ')+'. Las categorías pueden coexistir e incluyen negaciones; no acreditan presencia ni se suman como eventos distintos.');
   const care=Object.entries(context.counters).filter(([key,n])=>n>0&&key.startsWith('resultado_'));
   if(care.length)findings.push('Resultados de atención registrados: '+care.map(([key,n])=>`${CARE_COUNTER_LABELS[key]??key}: ${n} filas`).join('; ')+'. La unidad es fila de atención; no equivale a personas únicas.');
  }
 }
 const census=report.colonies.filter(c=>c.census.status==='READY');
 findings.push(`El contexto censal por unidad fuente está disponible en ${census.length} de ${report.colonies.length} colonias. Su referencia es 2020; la EIC 2025 se presenta por municipio completo y con su propio universo estadístico.`);
 const urban=census.flatMap(c=>c.census.status==='READY'&&c.census.data.urbanEnvironment?.status==='READY'?[{name:c.name,data:c.census.data.urbanEnvironment.data}]:[]);
 if(urban.length){
  findings.push('Las características de vialidad proceden del producto oficial de Entorno Urbano 2020. Describen manzanas intersectadas, incluidas las parcialmente intersectadas, y requieren comprobación de las condiciones actuales.');
  const lighting=urban.filter(c=>(c.data.features.find(f=>f.code==='ALUMPUB_C')?.none??0)>0);
  if(lighting.length)recommendations.push(`Verificar en campo la infraestructura y el alumbrado de las manzanas señaladas sin disponibilidad en 2020 en ${lighting.map(c=>c.name).join(', ')}. Esta selección orienta la actualización del inventario urbano y no constituye una clasificación de peligrosidad.`);
 }
 const directory=available.filter(i=>i.source==='DENUE'),equipment=new Map(directory.flatMap(i=>i.data!.establishments.filter(u=>u.equipment!=='Sin clasificación de equipamiento').map(u=>[u.id,u] as const)));
 if(directory.length){
  findings.push(`El directorio permite distinguir las actividades económicas de ${equipment.size} equipamientos identificados en la vista disponible. Los cortes y omisiones de cada consulta deben revisarse antes de interpretar la distribución.`);
  recommendations.push('Verificar con las áreas responsables cuáles escuelas, servicios de salud, centros culturales y espacios de recreación identificados pueden apoyar prevención, atención o actividades comunitarias. Confirmar acceso, horarios, capacidad y competencias institucionales.');
 }
 const articles=available.filter(i=>['RSS','GOOGLE'].includes(i.source)).flatMap(i=>i.data!.articles),urls=new Set(articles.map(a=>safeSupplementUrl(a.url)).filter(Boolean));
 if(articles.length){findings.push(`Las fuentes abiertas aportan ${urls.size} URL de publicación distintas después de normalizar enlaces. Una publicación, sus réplicas y un incidente son unidades diferentes; las fechas de publicación no prueban la fecha del hecho.`);recommendations.push('Contrastar publicaciones con las fuentes operativas y conservar las contradicciones y la revisión de duplicados. Una coincidencia temática sirve para formular una pregunta de análisis, no para atribuir autoría.');}
 const street=available.filter(i=>i.source==='STREETVIEW').flatMap(i=>i.data!.panoramas),analyzed=street.filter(p=>p.status==='ANALYZED');
 if(street.length){findings.push(`Street View conserva ${analyzed.length} observaciones analizadas de ${street.length} puntos procesados. Las imágenes mantienen su fecha y sus vacíos de cobertura; sus señales visuales son propuestas de revisión.`);recommendations.push('Usar los panoramas para preparar verificaciones de campo y actualizar condiciones observadas. Confirmar los indicios visuales antes de incorporarlos como hallazgos actuales.');}
 recommendations.push('Definir acciones con responsable, plazo, evidencia e indicador de seguimiento. Comparar periodos y fuentes compatibles; una variación de registros no demuestra por sí sola el efecto causal de una intervención.');
 return {findings,recommendations};
}
