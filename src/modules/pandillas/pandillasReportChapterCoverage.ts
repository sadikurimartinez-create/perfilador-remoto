import {plannedReportOutline} from './pandillasReportOutline';
import type {PandillasReportPlan,ReportSourceId} from './pandillasReportPlan';
import {InstitutionalChapterID as C} from '@/types/Report';
/** Editorial correspondence only: reference support is not chapter completion. */
const correspondence:Record<string,C[]>={ficha:[C.CAP_02_FICHA_TECNICA],'0':[C.CAP_02_FICHA_TECNICA,C.CAP_03_MARCO_GEOGRAFICO],'1':[C.CAP_01_RESUMEN],'2':[C.CAP_06_IAC_NARRATIVA],'3':[C.CAP_03_MARCO_GEOGRAFICO,C.CAP_04_GEOINT],'4':[C.CAP_04_GEOINT,C.CAP_05_OSINT],'5':[C.CAP_04_GEOINT],'6':[C.CAP_04_GEOINT],'7':[C.CAP_06_IAC_NARRATIVA],'8':[C.CAP_06_IAC_NARRATIVA],'9':[C.CAP_05_OSINT],'10':[C.CAP_06_IAC_NARRATIVA],'11':[C.CAP_08_RECOMENDACIONES],anexos:[C.CAP_09_ANEXOS_TECNICOS]};
export function buildReportChapterCoverage(plan:PandillasReportPlan,sources:readonly ReportSourceId[],citationCount:number,mapCount:number){
 if(!Number.isSafeInteger(citationCount)||citationCount<0||citationCount>5||!Number.isSafeInteger(mapCount)||mapCount<0||mapCount>3||sources.some(s=>!plan.selectedSources.includes(s))||new Set(sources).size!==sources.length)throw Error('REPORT_CHAPTER_COVERAGE_INVALID');
 const chapters=plannedReportOutline(plan).map(c=>({id:c.id,title:c.title,canonicalChapterIds:correspondence[c.id],conditional:!!c.conditional,
  plannedSources:c.plannedSources,selectedSourceSupport:c.plannedSources.filter(s=>sources.includes(s)),
  selectedCitationSupport:c.plannedSources.includes('documents')?citationCount:0,
  selectedTerritoryPlateSupport:c.plannedMaps.includes('territory')?mapCount:0,
  pendingMaps:c.plannedMaps.filter(m=>m!=='territory'||!mapCount),
  status:'EDITORIAL_DEVELOPMENT_AND_REVIEW_PENDING' as const}));
 const renderedText=['CONTROL DE COBERTURA POR CAPÍTULO · NO ES CERTIFICACIÓN',
  'Correspondencia editorial con el esquema canónico existente. No modifica títulos institucionales ni acredita capítulos completos.',
  'Una misma fuente o cita puede apoyar varios capítulos: no contar estas referencias como hechos, personas o fuentes independientes.',
  ...chapters.map(c=>`${c.title}\nReferencia canónica: ${c.canonicalChapterIds.join(', ')}\nFuentes seleccionadas de apoyo: ${c.selectedSourceSupport.join(', ')||'ninguna'}. Citas de apoyo: ${c.selectedCitationSupport}. Láminas territoriales: ${c.selectedTerritoryPlateSupport}.\nMapas solicitados sin incorporar: ${c.pendingMaps.join(', ')||'ninguno solicitado pendiente'}.\nEstado: desarrollo editorial y revisión pendientes.${c.conditional?' Capítulo condicional: evaluar pertinencia documental; no inferir relaciones.':''}`),
  'Pendientes transversales: corroboración, fechas y ubicación de hechos, síntesis, contraste de hipótesis, conclusiones y revisión humana.',
  'CAP_10_CERTIFICACION: sin certificación. La selección, el análisis y GENERATE_REPORT no autorizan certificación ni publicación.'].join('\n\n');
 return {schemaVersion:'PANDILLAS_CHAPTER_COVERAGE_V1' as const,chapters,certified:false as const,publicationAllowed:false as const,renderedText};
}
