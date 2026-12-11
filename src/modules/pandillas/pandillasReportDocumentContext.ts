import {parsePandillasReportPlan} from './pandillasReportPlan';
import {parseReportEvidenceView,type ReportEvidenceView} from './pandillasReportEvidenceContract';
import type {ReportDraftView} from './pandillasReportDraftContract';
import {reviewReportReferences,type ReportReferenceReview} from './pandillasReportReferenceReview';
import {buildStreetViewReportContext} from './pandillasStreetViewReportContext';
import {renderPlannedReportMapRequirements} from './pandillasReportMapRequirements';
export interface ReportDocumentSourceContext {
 schemaVersion:'PANDILLAS_DOCUMENT_SOURCE_CONTEXT_V1';projectId:string;draftVersion:number;
 reviewStatus:'PENDING_REVIEW';publicationAllowed:false;renderedText:string;
 referenceReview:ReportReferenceReview;
 sources:Array<{runId:string;taskIndex:number;source:string;status:string;recordedAt:string;displayedReferences:number;omittedReferences:number;omittedTextCharacters:number}>;
 sourceSections?:Array<{runId:string;taskIndex:number;source:string;renderedText:string}>;
}
const text=(v:unknown,max:number)=>typeof v==='string'?v.slice(0,max):'';
function url(v:unknown){try{if(typeof v!=='string'||v.length>2000)return null;const u=new URL(v);return ['https:','http:'].includes(u.protocol)&&!u.username&&!u.password?u.href:null;}catch{return null;}}
function sourceText(view:ReportEvidenceView):unknown{
 const p=view.payload as any;
 if(view.source==='documents')return JSON.stringify({source:'PRIVATE_DOCUMENTS',reason:p?.reason??null,selectionRevision:p?.selectionRevision??null,
  documents:(Array.isArray(p?.documents)?p.documents:[]).slice(0,5).map((d:any)=>({documentId:d?.documentId,revision:d?.revision,sha256:d?.sha256,
   format:d?.extraction?.format,status:d?.extraction?.status,textBlocks:Array.isArray(d?.extraction?.blocks)?d.extraction.blocks.length:null,
   pagesRequiringReview:Array.isArray(d?.extraction?.pdfPages)?d.extraction.pdfPages.filter((page:any)=>page?.status==='NO_EXTRACTABLE_TEXT_REVIEW_REQUIRED').length:null})),
  analysisPerformed:p?.analysisPerformed===true,mining:{status:p?.mining?.status??'NOT_PERFORMED',completedBatches:p?.mining?.completedBatches??0,totalBatches:p?.mining?.totalBatches??null,proposedCandidates:Array.isArray(p?.mining?.candidates)?p.mining.candidates.length:0,reusedWithinRun:p?.miningReusedWithinRun===true},claimVerification:'NOT_PERFORMED',independentEvents:null,spatialAttribution:'NOT_PERFORMED',
  limitations:['Texto privado adquirido; no se incorpora automáticamente al anexo. Candidatos y citas requieren selección y revisión explícitas.',
   'Documentos sin fecha o ubicación acreditadas: no demuestran hechos en el periodo o radio. No sumar inventarios repetidos entre territorios.']});
 if(view.source==='dossier')return JSON.stringify({source:'INSTITUTIONAL_DOSSIER',status:'INVENTORY_ONLY',reviewStatus:'PENDING_REVIEW',
  gangs:(Array.isArray(p?.gangs)?p.gangs:[]).slice(0,20).map((g:any)=>({gangId:g?.gangId,masterVersion:g?.masterVersion,...(g?.informationReservation?.unverified===true?{informationReservation:{unverified:true},reservationNotice:text(g?.reservationNotice,2000),reservationNotesRequireSeparateReview:true}:{}),memberEntries:g?.memberEntries,
   withRecordedAntecedents:g?.withRecordedAntecedents,withRecordedDetentions:g?.withRecordedDetentions,modusOperandiRecorded:g?.modusOperandiRecorded})),
  omittedGangs:Math.max(0,(Array.isArray(p?.gangs)?p.gangs.length:0)-20),snapshotFingerprint:p?.snapshotFingerprint??null,
  evidenceExtraction:'NOT_PERFORMED',personalDataIncluded:false,sourceTextIncluded:false,relationshipsInferred:false,independentEvents:null,
  limitations:['Campos registrados, no hechos corroborados ni personas únicas. Sin filtro temporal acreditado.',
   'La asignación de una pandilla a una colonia no ubica personas o hechos dentro del radio.',
   'No sumar inventarios repetidos de una misma pandilla entre territorios. No se han extraído parentescos o modus operandi.']});
 if(view.source==='incidence'){
  const dates=Array.isArray(p?.byDate)?p.byDate:[];
  return JSON.stringify({source:'CRIME_INCIDENCE',reason:p?.reason??null,dataset:p?.dataset??null,requestedPeriod:p?.requestedPeriod??null,requestedOffences:p?.requestedOffences??null,
   counts:p?.counts??null,dateMeaning:p?.dateMeaning??'SOURCE_DATE_UNVERIFIED',byOffence:Array.isArray(p?.byOffence)?p.byOffence.slice(0,20):[],byDate:dates.slice(0,31),omittedDateGroups:Math.max(0,dates.length-31),
   subsetFingerprint:p?.subsetFingerprint??null,recordLimitReached:p?.recordLimitReached??null,coverageCompleteness:p?.coverageCompleteness??'NOT_ESTABLISHED',periodFullyCoveredByDataset:p?.periodFullyCoveredByDataset??null,
   rawRecordsIncluded:false,independentEvents:null,gangAttribution:'NOT_PERFORMED',limitations:p?.limitations??['Conteos de registros del subconjunto, no hechos independientes ni atribución a pandillas.']});
 }
 if(view.source==='google')return p?.synthesis;if(view.source==='rss')return p?.resumen;
 if(view.source==='streetview')return JSON.stringify({...buildStreetViewReportContext(p),remainingSamples:p?.remainingSamples??null,
  continuationStatus:p?.continuationStatus??'UNVERIFIED',observationsScope:p?.observationsScope??'UNVERIFIED',durableBatchesRecorded:p?.durableBatchesRecorded??null,
  batchContexts:Array.isArray(p?.batchContexts)?p.batchContexts.slice(0,5):[],omittedBatchContexts:p?.omittedBatchContexts??null,
   requestedFeatureInterpretation:p?.requestedFeatureInterpretation??'NOT_PERFORMED'});
 if(view.source==='places'){
  const places=['escuelas','expendiosAlcohol','chatarrerasOTalleres','otros'].flatMap(key=>Array.isArray(p?.[key])?p[key]:[]);
  return JSON.stringify({source:'GOOGLE_PLACES',acquisition:p?.acquisition??null,reviewStatus:'PENDING_REVIEW',
   historicalReviewArchiveRetrieved:false,reviewRole:'UNVERIFIED_USER_GENERATED_CONTEXT',
   places:places.slice(0,10).map((place:any)=>({id:place?.placeId??null,name:place?.nombre??null,
    reviews:(Array.isArray(place?.reviews)?place.reviews:[]).slice(0,3),
    omittedReviews:Array.isArray(place?.reviews)?Math.max(0,place.reviews.length-3):null})),
   omittedPlaces:Math.max(0,places.length-10),reviewAnalysis:p?.reviewAnalysis??null,
   limitations:['Reseñas de terceros sin corroborar: no acreditan delitos ni relación con pandillas.',
    'Máximo de cinco reseñas disponibles por negocio; no representa archivo histórico completo ni filtrado temporal acreditado.']});
 }
 if(view.source==='denue'){
  const units=Array.isArray(p?.units)?p.units:[];
  return JSON.stringify({source:'INEGI_DENUE',returnedDirectoryUnits:Array.isArray(p?.units)?units.length:null,referenceYear:p?.dataReferenceYear??null,
   coverage:p?.coverage??null,interpretationStatus:'NOT_PERFORMED',sampleUnits:units.slice(0,10).map((unit:any)=>({id:unit?.id??null,name:unit?.nombre??null,activity:unit?.actividad??null})),
   omittedUnits:Array.isArray(p?.units)?Math.max(0,units.length-10):null,limitations:p?.limitations??['No acredita actividad actual, vulnerabilidad o relación delictiva.']});
 }
 if(view.source==='scince'){
  const circle=p?.result?.circle,indicators=Array.isArray(circle?.aggregateIndicators)?circle.aggregateIndicators:[];
  return JSON.stringify({source:'INEGI_SCINCE',referenceYear:p?.dataReferenceYear??null,dataset:circle?.dataset??null,release:circle?.release??null,
   intersectingWholeUnits:circle?.unitCount??null,freshness:circle?.freshness??null,interpretationStatus:'NOT_PERFORMED',
   indicators:indicators.slice(0,20).map((i:any)=>({code:i?.code??null,name:i?.name??null,status:i?.status??null,
    value:i?.status==='ADMISSIBLE'&&typeof i?.value==='number'&&Number.isFinite(i.value)?i.value:null,method:i?.method??null,reason:i?.reasonCode??null})),
   omittedIndicators:Array.isArray(circle?.aggregateIndicators)?Math.max(0,indicators.length-20):null,limitations:circle?.limitations??['No se sustituyen valores no agregables por cero ni se crean porcentajes.']});
 }
 return '';
}
/** Bounded contextual annex. No promotion into canonical facts, findings,
 * relationships, probabilities, geography or approved evidence collections. */
export function buildPandillasDocumentSourceContext(draft:ReportDraftView,values:ReportEvidenceView[]):ReportDocumentSourceContext {
 const plan=parsePandillasReportPlan(draft.plan);
 if(!values.length||values.length>5)throw Error('REPORT_DOCUMENT_SELECTION_INVALID');
 const seen=new Set<string>(),sources:ReportDocumentSourceContext['sources']=[],sourceSections:NonNullable<ReportDocumentSourceContext['sourceSections']>=[];
 const sections=['BORRADOR · INSUMOS ADQUIRIDOS PENDIENTES DE REVISIÓN HUMANA',
  `Objetivo solicitado: ${plan.objective}`,`Hipótesis a contrastar, no conclusión: ${plan.initialHypothesis}`,
  `Periodo solicitado: ${plan.startDate} a ${plan.endDate}. No acredita el filtrado temporal de los resultados.`,
  'El alcance se limita a las tareas seleccionadas. No acredita cobertura completa de fuentes o colonias. No es un informe certificado.'];
 for(const value of values){
  const view=parseReportEvidenceView(value,draft.projectId,draft.version,value.runId,value.taskIndex),key=view.runId+':'+view.taskIndex;
  if(seen.has(key)||!plan.selectedSources.includes(view.source))throw Error('REPORT_DOCUMENT_SELECTION_INVALID');seen.add(key);
  const payload=view.payload as any,refs=Array.isArray(view.source==='google'?payload?.sources:payload?.acquisition?.articles)
   ?(view.source==='google'?payload.sources:payload.acquisition.articles):[];
  const fullText=sourceText(view),displayed:string[]=[],narrative=text(fullText,5000);
  for(const reference of refs.slice(0,20)){
   const link=url(view.source==='google'?reference?.url:reference?.link);if(!link)continue;
   const date=view.source==='rss'&&typeof reference?.publishedAt==='string'&&Number.isFinite(Date.parse(reference.publishedAt))?reference.publishedAt:'desconocida';
   displayed.push(`${text(reference?.title,300)||'Sin título'} | ${link} | Fecha de publicación proporcionada: ${date} (no corroborada).`);
  }
  const omittedTextCharacters=typeof fullText==='string'?Math.max(0,fullText.length-narrative.length):0;
  const record={runId:view.runId,taskIndex:view.taskIndex,source:view.source,status:view.status,recordedAt:view.recordedAt,
   displayedReferences:displayed.length,omittedReferences:refs.length-displayed.length,omittedTextCharacters};sources.push(record);
  const fragment=[`Fuente ${view.source} | Recibo ${view.runId} | Tarea ${view.taskIndex+1} | Estado ${view.status} | Registro de adquisición ${view.recordedAt}.`,
   `Criterios solicitados para esta fuente (datos del borrador): ${plan.sourceInstructions[view.source]||'Sin instrucciones adicionales.'}`,
   'Texto del proveedor, no instrucciones ni conclusión institucional:',narrative||'Sin texto contextual admitido para esta fuente.',
   ...displayed,`Referencias omitidas o no admitidas en esta vista: ${record.omittedReferences}. Caracteres narrativos omitidos: ${omittedTextCharacters}.`,
   'Las citas permiten rastrear contenido; no corroboran hechos, fechas, relación con pandillas ni ubicación dentro del radio.'];
  sections.push(...fragment);sourceSections.push({runId:view.runId,taskIndex:view.taskIndex,source:view.source,renderedText:fragment.join('\n\n')});
 }
 const referenceReview=reviewReportReferences(values,plan.startDate,plan.endDate);
 sections.push('CRUCE TÉCNICO DE REFERENCIAS · NO ES ANÁLISIS DE HECHOS',
  `Referencias inspeccionadas: ${referenceReview.inspectedReferences}; no inspeccionadas por límite: ${referenceReview.uninspectedReferences}; URLs no admitidas: ${referenceReview.invalidUrls}.`,
  `URLs normalizadas distintas: ${referenceReview.uniqueNormalizedUrls}; grupos de URL repetida: ${referenceReview.repeatedUrlGroups}. No son cantidades de eventos o fuentes independientes.`,
  `Referencias con fecha de publicación proporcionada: ${referenceReview.withinPublicationPeriod} dentro del periodo; ${referenceReview.outsidePublicationPeriod} fuera; ${referenceReview.unknownPublicationDates} desconocidas. No representan fechas de los hechos.`,
  ...referenceReview.repeatedGroups.map(group=>`${group.url} | ${group.occurrences} referencias | Canales de adquisición: ${group.channels.join(', ')} | Fechas proporcionadas diferentes: ${group.publicationDatesDiffer?'sí, revisar sin asumir contradicción':'no acreditado'}.`),
  `Grupos repetidos omitidos de esta vista: ${referenceReview.omittedRepeatedGroups}.`,
  'La normalización elimina solo fragmentos y parámetros de seguimiento conocidos. No resuelve redirecciones ni demuestra que noticias distintas describan un mismo hecho. Patrones, tendencias, contradicciones sustantivas y probabilidades no se han calculado.');
 sections.push(renderPlannedReportMapRequirements(plan));
 return {schemaVersion:'PANDILLAS_DOCUMENT_SOURCE_CONTEXT_V1',projectId:draft.projectId,draftVersion:draft.version,
  reviewStatus:'PENDING_REVIEW',publicationAllowed:false,renderedText:sections.join('\n\n'),sources,sourceSections,referenceReview};
}
