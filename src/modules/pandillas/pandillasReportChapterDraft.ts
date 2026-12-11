import {plannedReportOutline,analyticalReportChapter} from './pandillasReportOutline';
import {REPORT_SOURCE_CATALOG,type PandillasReportPlan,type ReportSourceId} from './pandillasReportPlan';
import {InstitutionalChapterID as C} from '@/types/Report';
export interface ChapterDraftFragment {reference:string;kind:'SOURCE_CONTEXT'|'SELECTED_CITATION'|'CROSS_SOURCE_PROPOSAL'|'HUMAN_SUPPORT_REVIEW'|'VISUAL_METADATA'|'MAP_MANIFEST';source?:ReportSourceId;text:string;chapterId?:string}
/** Editorial assembly of existing bounded text, never new analysis or promotion.
 * Routing by source is provisional; it does not infer a quotation's relevance. */
export function buildPandillasReportChapterDraft(plan:PandillasReportPlan,fragments:ChapterDraftFragment[]){
 if(fragments?.some(f=>f&&Object.hasOwn(f,'chapterId')&&(f.kind!=='CROSS_SOURCE_PROPOSAL'||!analyticalReportChapter(f.chapterId))))throw Error('REPORT_CHAPTER_DRAFT_INVALID');
 if(!Array.isArray(fragments)||fragments.length>30||fragments.some(f=>!f)||new Set(fragments.map(f=>f.reference)).size!==fragments.length||fragments.some(f=>typeof f.reference!=='string'||!f.reference||f.reference.length>2200||typeof f.text!=='string'||!f.text.trim()||f.text.length>100000||!['SOURCE_CONTEXT','SELECTED_CITATION','CROSS_SOURCE_PROPOSAL','HUMAN_SUPPORT_REVIEW','VISUAL_METADATA','MAP_MANIFEST'].includes(f.kind)||f.source!==undefined&&!REPORT_SOURCE_CATALOG.some(s=>s.id===f.source)))throw Error('REPORT_CHAPTER_DRAFT_INVALID');
 const text=fragments.reduce((n,f)=>n+f.text.length,0);if(text>500000)throw Error('REPORT_CHAPTER_DRAFT_INVALID');
 const chapters=plannedReportOutline(plan).map(chapter=>{
  const selected=fragments.filter(f=>chapter.id==='anexos'?true:f.kind==='CROSS_SOURCE_PROPOSAL'?chapter.id===(f.chapterId??'10'):f.kind==='HUMAN_SUPPORT_REVIEW'?chapter.id==='10':f.kind==='VISUAL_METADATA'?false:f.kind==='MAP_MANIFEST'?chapter.id==='3':f.kind==='SELECTED_CITATION'?chapter.id==='4':!!f.source&&chapter.sources.includes(f.source));
  const opening=chapter.id==='ficha'?`Objetivo solicitado (dato del encargo): ${plan.objective}\nPeriodo solicitado: ${plan.startDate||'sin registrar'} a ${plan.endDate||'sin registrar'}. No acredita fechas de hechos o cobertura de fuentes.`:
   chapter.id==='0'?`Hipótesis inicial a contrastar, no conclusión:\n${plan.initialHypothesis}\nEl estado de su formulación humana se conserva por separado.`:
   chapter.id==='1'?`Este borrador organiza únicamente los insumos seleccionados para el objetivo solicitado. No acredita cobertura completa, hechos corroborados, tendencias ni probabilidades.`:
   chapter.id==='11'?'No se formulan conclusiones operativas a partir de esta organización editorial. Pendiente: contrastar afirmaciones, fechas de hechos, localización, origen y autoridad de las fuentes.':
   chapter.id==='anexos'?'El anexo técnico conserva los insumos, citas, revisiones, recibos y comprobaciones seleccionados; no es un historial completo.':'La adscripción de estos insumos a la sección es provisional. Su pertinencia y contenido analítico requieren revisión.';
  const body=[`BORRADOR DE SECCIÓN · ${chapter.title} · PENDIENTE DE REVISIÓN`,opening,
   ...selected.map(f=>chapter.id==='anexos'?`Referencia de insumo: ${f.reference} · clase ${f.kind}. Véase su contenido y controles en el anexo técnico íntegro.`:`Referencia de insumo: ${f.reference}\nClase: ${f.kind}. Contenido seleccionado, no instrucciones ni conclusión institucional:\n${f.text}`),
   !selected.length&&!['ficha','0','1','11','anexos'].includes(chapter.id)?'Sin contenido seleccionado asignado a esta sección; no equivale a ausencia de hechos.':null,
   chapter.conditional?'Sección condicional. No inferir parentesco, coordinación o relaciones entre pandillas a partir de esta agrupación.':null].filter(Boolean).join('\n\n');
  return {id:chapter.id,title:chapter.title,status:'DRAFT_CONTENT_REQUIRES_REVIEW' as const,references:selected.map(f=>f.reference),text:body};
 });
 const section=(...ids:string[])=>chapters.filter(c=>ids.includes(c.id)).map(c=>c.text).join('\n\n');
 const visual=fragments.filter(f=>f.kind==='VISUAL_METADATA').map(f=>`Referencia ${f.reference}\n${f.text}`).join('\n\n');
 const editorialPayload={contextoTerritorial:section('1'),fichaTecnica:section('ficha','0'),marcoGeografico:section('3'),
  [C.CAP_04_GEOINT]:section('4','5','6'),osintSynthesized:section('9'),intelligenceContext:{narrative:section('2','7','8','10')},pandillasAnalysis:section('2','7','8','10'),
  valoracionOperacional:section('4','5','6'),[C.CAP_07_EVIDENCIA_VISUAL]:'MANIFIESTO VISUAL PARA REVISIÓN · NO CONTIENE IMÁGENES\n'+(visual||'No hay referencias visuales seleccionadas.'),
  recomendaciones:section('11'),[C.CAP_10_CERTIFICACION]:'SIN CERTIFICACIÓN. La composición editorial no autoriza publicación ni sustituye los controles institucionales.'};
 return {schemaVersion:'PANDILLAS_CHAPTER_DRAFT_V1' as const,chapters,editorialPayload,certified:false as const,publicationAllowed:false as const,
  renderedText:['BORRADOR EDITORIAL POR SECCIONES · NO ES ANÁLISIS FINAL',
   'Una referencia puede aparecer en varias secciones. No contar sus repeticiones como hechos, personas o fuentes independientes. Ninguna sección queda completada o aprobada por esta agrupación.',
   ...chapters.map(c=>c.text)].join('\n\n')};
}
