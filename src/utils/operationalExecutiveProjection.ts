import type {ExecutiveGeointReportDocumentModel,ExecutiveDocumentSectionId} from './executiveGeointReportDocumentModel';
import {assertReconciledDocumentSemanticAudit,reconcileMaterializedDocument,type DocumentClaim} from './institutionalDocumentSemanticIntegrity';
import {buildOperationalIntelligenceSynthesis,assertOperationalIntelligenceSynthesis} from './operationalIntelligenceSynthesis';
import {assertInvisibleDoctrine} from '../prompts/doctrinaInvisible';
import type {ExecutiveGeointTechnicalAnnexModel} from './executiveGeointTechnicalAnnexModel';
export interface OperationalBriefSelection {
  schema:'OPERATIONAL_EXECUTIVE_SELECTION_V1';
  profile?:'DOCTRINAL_8_12_V1';
  pages?:Array<{number:number;title:string;visualIds:string[];notes:string[]}>;
  paragraphs:Array<{reference:string;claimId:string;sectionId:ExecutiveDocumentSectionId;page:number;originalParagraphIndex:number;sourceSectionId?:string;sourceClaimId?:string;sourceClaimIds?:string[];sourceSpan?:{start:number;end:number}}>;
  omittedClaims:Array<{claimId:string;reason:'TECHNICAL_BACKING'|'DUPLICATE'|'EXECUTIVE_CAPACITY'|'VISUAL_CAPACITY'}>;
  omittedVisualIds:string[];reviewStatus:'PENDING_HUMAN_PRODUCT_ACCEPTANCE'|'AUTOMATIC_EDITORIAL_PROJECTION';
}
/** Keep literal source spans while reserving machine locators for B. This is
 * selection, never a rewritten conclusion or a replacement of the source. */
export function operationalNarrativeSpans(text:string,maximumCharacters=Infinity):Array<{text:string;start:number}>{
 const match=/\s+Fuentes?:\s*(?:IMAGE_\d+|R\d+)(?:\s*,\s*(?:IMAGE_\d+|R\d+))*\s*\.?/.exec(text);
 if(!match)return [{text,start:0}];
 const result:Array<{text:string;start:number}>=[],before=text.slice(0,match.index).trimEnd();
 if(before)result.push({text:before,start:0});
 const tail=match.index+match[0].length,after=text.slice(tail).trimStart();
 if(after)result.push({text:after,start:text.length-after.length});
 // Never publish a statement while dropping its qualifier for lack of space.
 return result.reduce((sum,span)=>sum+span.text.length,0)<=maximumCharacters?result:[];
}
/** Project admitted paragraphs and source-bound proposals. Certified source text
 * is immutable and remains complete in the backing; proposals await human review. */
export function projectOperationalExecutive(source:ExecutiveGeointReportDocumentModel,assets:Record<string,any>,annex?:ExecutiveGeointTechnicalAnnexModel){
  if(annex)return projectDoctrinalExecutive(source,assets,annex);
  assertReconciledDocumentSemanticAudit(source.semanticIntegrity);
  reconcileMaterializedDocument(source,assets);
  const model=structuredClone(source),original=source.semanticIntegrity;
  const synthesis=buildOperationalIntelligenceSynthesis(source),working=structuredClone(source);
  for(const sectionId of ['priority-findings','decision-implications','validated-conclusions'] as const){
    const entries=synthesis.entries.filter(e=>e.claim.sectionId===sectionId);
    if(!entries.length)continue;
    const section=working.sections.find(s=>s.sectionId===sectionId)!;
    section.content=entries.map(e=>e.claim.text);section.status='READY';
    working.semanticIntegrity!.narrativeClaims=working.semanticIntegrity!.narrativeClaims.filter(c=>c.sectionId!==sectionId)
      .concat(entries.map((e,i)=>({...e.claim,paragraphIndex:i})));
  }
  const contextEntries=synthesis.entries.filter(e=>e.claim.sectionId==='territorial-situation');
  if(contextEntries.length){
    const section=working.sections.find(s=>s.sectionId==='territorial-situation')!;
    for(const e of contextEntries){const paragraphIndex=section.content.length;section.content.push(e.claim.text);working.semanticIntegrity!.narrativeClaims.push({...e.claim,paragraphIndex});}
  }
  const selected:DocumentClaim[]=[],selection:OperationalBriefSelection={schema:'OPERATIONAL_EXECUTIVE_SELECTION_V1',paragraphs:[],omittedClaims:[],omittedVisualIds:[],reviewStatus:source.technicalMetadata.automaticProductBinding?'AUTOMATIC_EDITORIAL_PROJECTION':'PENDING_HUMAN_PRODUCT_ACCEPTANCE'};
  const seen=new Set<string>(),required=new Set<string>(['principal-territorial-map']);
  const budgets={1:2600,2:1600,3:3200},maxVisuals=4;
  const policy:Array<[ExecutiveDocumentSectionId,1|2|3,number]>=[
    ['initial-hypothesis',1,1],['validated-conclusions',1,1],['priority-findings',1,3],
    ['territorial-situation',2,2],['territorial-situation',3,1],['decision-implications',3,3],['multisource-analysis',3,1],['additional-context',3,1],['descriptive-closure',3,1],
  ];
  const kept=new Map<string,Array<{text:string;claim:DocumentClaim}>>();
  for(const [id,page,max]of policy){const section=working.sections.find(s=>s.sectionId===id);if(!section||section.status==='OPTIONAL_SUPPRESSED')continue;let taken=0;
    const paragraphs=[...section.content.entries()];
    if(id==='territorial-situation'&&page===2)paragraphs.sort((a,b)=>Number(/^(Lectura para el objetivo:|DENUE:)/.test(b[1]))-Number(/^(Lectura para el objetivo:|DENUE:)/.test(a[1])));
    for(const [index,text]of paragraphs){
      const claim=working.semanticIntegrity!.narrativeClaims.find(c=>c.sectionId===id&&c.paragraphIndex===index);
      if(!claim)throw Error('P5_BLOCKED:UNRESERVED_NARRATIVE_CLAIM');
      if(selected.some(c=>c.claimId===claim.claimId))continue;
      if(synthesis.entries.some(e=>e.theme==='PROVISIONAL_ANSWER')&&(id==='descriptive-closure'||id==='additional-context'&&/^Limitación: Las imágenes analizadas presentan diferencias/.test(text))){selection.omittedClaims.push({claimId:claim.claimId,reason:'DUPLICATE'});continue;}
      if(id==='territorial-situation'&&/^Cartografía canónica/.test(text)){if(!selection.omittedClaims.some(c=>c.claimId===claim.claimId))selection.omittedClaims.push({claimId:claim.claimId,reason:'DUPLICATE'});continue;}
      if(id==='territorial-situation'){const incidence=/^(?:Delitos|Incidencia|Periodo de los registros)/.test(text);if(page===2&&incidence||page===3&&!incidence)continue;}
      const key=text.replace(/\s+/g,' ').trim();
      // Historical reservations may contain the catalogue envelope as if it were
      // selected time. Preserve them only in the backing; never republish that range.
      const technical=/^Asistente de Inteligencia|Consultas y cobertura:|Referencias de adquisición:|\b[0-9a-f]{64}\b|^\s*[{[]\s*["{[]|Escenario con tasa histórica municipal|Población aproximada del entorno a /i.test(text)||id==='territorial-situation'&&/^Delitos/.test(text)&&/Archivos verificados:/.test(text);
      const newVisuals=[...new Set([...required,...claim.visualIds])];
      const reason=technical?'TECHNICAL_BACKING':seen.has(key)?'DUPLICATE':newVisuals.length>maxVisuals?'VISUAL_CAPACITY':taken>=max||text.length>budgets[page]?'EXECUTIVE_CAPACITY':null;
      if(reason){selection.omittedClaims.push({claimId:claim.claimId,reason});continue;}
      const rows=kept.get(id)??[],copy={...claim,paragraphIndex:rows.length};rows.push({text,claim:copy});kept.set(id,rows);selected.push(copy);seen.add(key);budgets[page]-=text.length;taken++;newVisuals.forEach(v=>required.add(v));
      const derived=synthesis.entries.find(e=>e.claim.claimId===claim.claimId),parent=derived&&original.narrativeClaims.find(c=>c.claimId===derived.parentClaimId);
      selection.paragraphs.push({reference:'R'+(selection.paragraphs.length+1),claimId:claim.claimId,sectionId:id,page,originalParagraphIndex:parent?.paragraphIndex??index,...(parent?{sourceClaimId:parent.claimId,sourceSectionId:parent.sectionId,sourceClaimIds:(derived!.claim.provenance as any).derivation?.parentClaimIds??[parent.claimId]}:{})});
    }
  }
  for(const claim of original.narrativeClaims)if(!selected.some(c=>c.claimId===claim.claimId)&&!selection.omittedClaims.some(c=>c.claimId===claim.claimId))selection.omittedClaims.push({claimId:claim.claimId,reason:'TECHNICAL_BACKING'});
  const titles:Partial<Record<ExecutiveDocumentSectionId,string>>={'initial-hypothesis':'Pregunta y alcance','validated-conclusions':'Estado de la respuesta','priority-findings':'Hallazgos para la decisión','territorial-situation':'Lectura territorial y temporalidad','decision-implications':'Comprobaciones propuestas','multisource-analysis':'Contraste de fuentes','additional-context':'Análisis revisados pertinentes','descriptive-closure':'Incertidumbres y límites'};
  model.sections=model.sections.map(section=>({...section,title:titles[section.sectionId]??section.title,content:(kept.get(section.sectionId)??[]).map(r=>r.text),status:kept.has(section.sectionId)?section.status:'OPTIONAL_SUPPRESSED'}));
  model.visualPlacements=model.visualPlacements.filter(p=>required.has(p.visualId));
  for(const id of required)if(!model.visualPlacements.some(p=>p.visualId===id))throw Error('P5_BLOCKED:REQUIRED_VISUAL_NOT_SELECTED:'+id);
  selection.omittedVisualIds=source.visualPlacements.filter(p=>!required.has(p.visualId)).map(p=>p.visualId);
  model.semanticIntegrity={...structuredClone(original),narrativeClaims:selected,numericAssertions:selected.flatMap(c=>c.numericAssertions),requiredVisualIds:[...required],optionalVisualIds:[],visualDescriptions:original.visualDescriptions.filter(v=>required.has(v.visualId)),renderedVisualIds:[],missingVisualAssetIds:[],status:'RESERVED'};
  const sourceRefs=new Set(selected.flatMap(c=>((c.provenance as any)?.sources??[]).map((s:any)=>s.sourceReferenceId)));
  if(model.semanticIntegrity.sourceRegistry)model.semanticIntegrity.sourceRegistry=model.semanticIntegrity.sourceRegistry.filter(s=>sourceRefs.has(s.referenceId));
  const sourceClaims=new Map<string,Set<string>>();
  for(const claim of selected)for(const sourceId of claim.sourceIds){const ids=sourceClaims.get(sourceId)??new Set<string>();ids.add(claim.claimId);sourceClaims.set(sourceId,ids);}
  model.semanticIntegrity.sourceAssertions=[...sourceClaims].map(([sourceId,ids])=>({sourceId,provenance:{schemaVersion:'DOCUMENT_CLAIM_REFERENCES_V1',claimIds:[...ids]}}));
  model.scinceCover=undefined; // Complete census cover and its separate map stay in the technical product.
  model.presentation.documentTitle='INFORME EJECUTIVO OPERATIVO';
  model.paginationPolicy={...model.paginationPolicy,targetPageRange:'3-4',ordinaryMaximumPages:4,note:'Proyección ejecutiva; el respaldo conserva íntegros los apartados y activos no seleccionados.'};
  model.presentation.visibleText=model.sections.flatMap(s=>s.content);
  model.technicalMetadata.operationalSelection=selection;
  assertOperationalIntelligenceSynthesis(source,synthesis);
  model.technicalMetadata.operationalSynthesis=synthesis;
  model.technicalMetadata.sectionCount=model.sections.filter(s=>s.status!=='OPTIONAL_SUPPRESSED').length;
  model.technicalMetadata.visualPlacementCount=model.visualPlacements.length;
  model.semanticIntegrity=reconcileMaterializedDocument(model,assets);
  return {model,selection};
}

/** Editorial projection of admitted text only. No regex-generated conclusions,
 * new model, new human decisions or silent loss of backing evidence. */
function projectDoctrinalExecutive(source:ExecutiveGeointReportDocumentModel,assets:Record<string,any>,annex:ExecutiveGeointTechnicalAnnexModel){
 assertReconciledDocumentSemanticAudit(source.semanticIntegrity);
 reconcileMaterializedDocument(source,assets);
 const model=structuredClone(source),original=source.semanticIntegrity!;
 const selection:OperationalBriefSelection={schema:'OPERATIONAL_EXECUTIVE_SELECTION_V1',profile:'DOCTRINAL_8_12_V1',paragraphs:[],omittedClaims:[],omittedVisualIds:[],reviewStatus:source.technicalMetadata.automaticProductBinding?'AUTOMATIC_EDITORIAL_PROJECTION':'PENDING_HUMAN_PRODUCT_ACCEPTANCE',pages:[
  {number:1,title:'INFORME EJECUTIVO OPERATIVO',visualIds:[],notes:[]},
  {number:2,title:'Territorio y alcance de la decisión',visualIds:[],notes:[]},
  {number:3,title:'Condiciones del entorno y actividad económica',visualIds:[],notes:[]},
  {number:4,title:'Incidencia: composición y horario de los registros',visualIds:[],notes:[]},
  {number:5,title:'Evidencia visual del territorio',visualIds:[],notes:[]},
  {number:6,title:'Cruce analítico y explicaciones a contrastar',visualIds:[],notes:[]},
  {number:7,title:'Acciones y verificaciones propuestas',visualIds:[],notes:[]},
  {number:8,title:'Alcance, incertidumbre y seguimiento',visualIds:[],notes:[]},
 ]};
 const pages=selection.pages!,budget=[0,3000,2000,1300,1000,600,3600,3400,2500],kept=new Map<string,DocumentClaim[]>(),seen=new Set<string>();
 const selected:DocumentClaim[]=[],used=new Set<string>();
 const add=(parent:DocumentClaim,page:number,text=parent.text,start=0)=>{
  if(!text.trim()||seen.has(text)||text.length>budget[page])return false;
  // Historic machine traces and academic passages remain in B; never delete
  // their words to make an unsupported claim appear operational.
  if(/\b[a-f0-9]{64}\b|\b[a-f0-9]{8}-[a-f0-9-]{27,}\b|^\s*[{[]|^Asistente de Inteligencia|Consultas y cobertura:|Referencias de adquisición:|Referencia (?:técnica|interna):|(?:projects|assistantAnalyses)\//i.test(text))return false;
  try{assertInvisibleDoctrine(text);}catch{return false;}
  if(parent.text.slice(start,start+text.length)!==text)throw Error('P5_BLOCKED:CLAIM_TEXT_CHANGED:'+parent.claimId);
  const rows=kept.get(parent.sectionId)??[],span={start,end:start+text.length},claim={...structuredClone(parent),claimId:parent.claimId+'-executive-'+selection.paragraphs.length,paragraphIndex:rows.length,text,
   provenance:{sources:(parent.provenance as any)?.sources??[],derivation:{schema:'DOCTRINAL_EXECUTIVE_LITERAL_SPAN_V1',parentClaimId:parent.claimId,sourceSpan:{...span,text}}},numericAssertions:parent.numericAssertions.filter(n=>text.includes(n.value))};
  rows.push(claim);kept.set(parent.sectionId,rows);selected.push(claim);used.add(parent.claimId);seen.add(text);budget[page]-=text.length;
  selection.paragraphs.push({reference:'R'+(selection.paragraphs.length+1),claimId:claim.claimId,sectionId:parent.sectionId as ExecutiveDocumentSectionId,page,originalParagraphIndex:parent.paragraphIndex,sourceClaimId:parent.claimId,sourceSectionId:parent.sectionId,sourceSpan:span});return true;
 };
 const canonical=(source.technicalMetadata as any).analyticalCycleBinding??((source.technicalMetadata as any).automaticProductBinding?{cycleId:(source.technicalMetadata as any).automaticProductBinding.productId}:undefined);
 const claims=original.narrativeClaims.filter(c=>!canonical||c.analysisIds.includes(canonical.cycleId)||['initial-hypothesis','territorial-situation','key-evidence'].includes(c.sectionId)).sort((a,b)=>canonical?Number(b.analysisIds.includes(canonical.cycleId))-Number(a.analysisIds.includes(canonical.cycleId)):0);
 const objective=claims.find(c=>c.sectionId==='initial-hypothesis'&&/^Objetivo del an[aá]lisis:/i.test(c.text))??claims.find(c=>c.sectionId==='initial-hypothesis');
 if(objective){const first=[...new Intl.Segmenter('es',{granularity:'sentence'}).segment(objective.text)][0]?.segment.trim()??objective.text;const bounded=first.length<=540?first:first.slice(0,500).replace(/\s+\S*$/,'');add(objective,1,bounded);}
 // Reviewed final analysis has priority. It is already admitted upstream; the
 // projection never reads pending assistant rows or manufactures validation.
 const fragments=claims.flatMap(c=>c.text.split(/\n\s*\n|\n/).map(t=>({parent:c,text:t.trim(),start:c.text.indexOf(t.trim())}))).filter(r=>r.text.length>20);
 for(const r of fragments){
  const t=r.text;
  const page=/^(?:Dictamen operativo|Respuesta al objetivo|Confianza en el juicio|Acci[oó]n prioritaria)/i.test(t)?1:
   /^(?:Acci[oó]n (?:policial|situacional|interinstitucional)|Comprobaci[oó]n para|Verificaci[oó]n propuesta)/i.test(t)?7:
   /^(?:Explicaci[oó]n (?:principal|alternativa)|Supuesto sensible|Relaci[oó]n territorial|Cruce anal[ií]tico)/i.test(t)?6:0;
  if(page)for(const span of operationalNarrativeSpans(t,budget[page]))add(r.parent,page,span.text,r.start+span.start);
  if(page===7&&/^Acci[oó]n /.test(t)){const end=t.indexOf(' Lugar:');if(end>0&&end<=260)add(r.parent,1,t.slice(0,end),r.start);}
 }
 for(const c of claims.filter(c=>c.sectionId==='territorial-situation')){
  if(/^(?:Lectura para el objetivo|DENUE:)/.test(c.text))add(c,3);
  else if(/^La unidad de estudio/.test(c.text))add(c,2);
 }
 // Only admitted analytical content belongs in the cross-source discussion.
 // Diagnostic exclusion lists are preserved in B, not printed as the analysis.
 for(const c of claims.filter(c=>c.sectionId==='multisource-analysis'&&!/no constan|no consta|^Limitaci[oó]n:|^Sin |^Nivel de soporte:/i.test(c.text)))if(!used.has(c.claimId))add(c,6);
 for(const c of claims.filter(c=>c.sectionId==='decision-implications'))if(!used.has(c.claimId))add(c,7);
 for(const c of claims.filter(c=>c.sectionId==='validated-conclusions'&&!/^No consta/.test(c.text)))if(!used.has(c.claimId))add(c,8);
 // A dated-source limit is part of the decision product, not merely its trace.
 // Reserve its space before optional limitations can exhaust the page budget.
 if(source.technicalMetadata.automaticProductBinding)for(const r of fragments.filter(r=>/^Limitaci[oó]n documental:/i.test(r.text)))if(!add(r.parent,8,r.text,r.start))throw Error('EXECUTIVE_SOURCE_LIMITATION_CAPACITY');
 for(const r of fragments.filter(r=>/^(?:Limitaci[oó]n del producto|Probabilidad del escenario)/i.test(r.text)))add(r.parent,8,r.text,r.start);
 if(canonical){
  const accepted=claims.filter(c=>c.analysisIds.includes(canonical.cycleId));
  const required=[/^Dictamen operativo:/,/^Confianza en el juicio:/,/^Probabilidad del escenario:/];
  if(required.some(pattern=>!accepted.some(c=>pattern.test(c.text)&&used.has(c.claimId)))
   ||!accepted.some(c=>/^Relación territorial/.test(c.text)&&used.has(c.claimId))
   ||!accepted.some(c=>/^Acción /.test(c.text)&&selection.paragraphs.some(p=>p.sourceClaimId===c.claimId&&p.page===7)))throw Error('CANONICAL_EXECUTIVE_CONTENT_INCOMPLETE');
 }
 if(!assets['executive-territorial-map']?.data?.byteLength)throw Error('EXECUTIVE_MAP_ASSET_REQUIRED');
 const placements:ExecutiveGeointReportDocumentModel['visualPlacements']=source.visualPlacements.filter(v=>v.visualId==='principal-territorial-map').map(v=>({...v,visualId:'executive-territorial-map',headline:'Síntesis territorial',caption:'Geografía rectora validada sobre cartografía de referencia. Se omiten los puntos de establecimientos del mapa ejecutivo; el anexo conserva la consulta contextual completa.',cartographicMetadata:v.cartographicMetadata?{...v.cartographicMetadata,legendLabel:'Trazo de la geografía rectora; sin puntos DENUE.'}:undefined}));
 if(placements.length!==1)throw Error('P5_BLOCKED:REQUIRED_VISUAL_NOT_SELECTED:principal-territorial-map');
 pages[1].visualIds.push(placements[0].visualId);
 const photos=annex.sections.filter(s=>s.sectionId==='field-photographs').flatMap(s=>s.records).filter(r=>r.visualReference).slice(0,6);
 const gallery=annex.sections.find(s=>s.sectionId==='documentary-captures')?.records??[];
 if(gallery.length)pages[4].notes.push('Selección para la decisión. El anexo técnico de esta misma versión contiene la galería documental completa de '+gallery.length+' capturas con sus contextualizaciones íntegras.');
 for(const [index,record] of photos.entries()){
  const old=source.visualPlacements.find(v=>v.visualId===record.recordId);
  const location=record.locationLabel||'Fotografía '+(index+1);
  const documented=record.contextOriginal||record.summary;
  const available=Math.max(70,205-location.length),span=documented.length>available?documented.slice(0,available).replace(/\s+\S*$/,'')+'…':documented;
  const caption=location+'. Contexto aportado: '+span;
  assertInvisibleDoctrine(caption);
  placements.push({...old,visualId:record.recordId,sectionId:'key-evidence',placementRole:'SUPPORTING_EVIDENCE',visualClass:'FOTOGRAFIA_CAMPO',headline:record.title,caption,visibleSourceLabel:record.sourceType});pages[4].visualIds.push(record.recordId);
 }
 for(const chart of annex.technicalMetadata.executiveCharts??[]){
  const page=chart.visualId.includes('incidence')?4:3;
  placements.push({visualId:chart.visualId,sectionId:page===4?'territorial-situation':'territorial-situation',placementRole:'ANALYTICAL_SUPPORT',visualClass:'GRAFICA_ESTADISTICA',headline:chart.title,caption:chart.note,visibleSourceLabel:chart.source});pages[page-1].visualIds.push(chart.visualId);
 }
 if(!selection.paragraphs.some(r=>r.page===1&&r.claimId!==selection.paragraphs[0]?.claimId))pages[0].notes.push('El dictamen integrado está pendiente de revisión del analista; este producto conserva las observaciones disponibles y no constituye una conclusión institucional.');
 if(!photos.length)pages[4].notes.push('No hay fotografías admitidas disponibles para el cuerpo ejecutivo. El anexo identifica el inventario y su estado.');
 if(!selection.paragraphs.some(r=>r.page===6))pages[5].notes.push('No consta una síntesis integrada revisada. Debe completarse el contraste de las capas disponibles antes de presentar un dictamen definitivo.');
 if(!selection.paragraphs.some(r=>r.page===7))pages[6].notes.push('No constan acciones específicas incorporadas y revisadas. Su definición requiere completar la síntesis y asignar lugar, horario, responsable propuesto y medida de cumplimiento.');
 pages[7].notes.push('Registrar la decisión adoptada, la acción efectivamente realizada, su fecha y el resultado de las verificaciones. Comparar después los mismos ámbitos y periodos; un cambio descriptivo no demuestra por sí solo un efecto causal.','El anexo técnico de este mismo folio y versión conserva fuentes, fotografías, distribuciones completas, exclusiones y trazabilidad. Su manejo corresponde a los permisos del expediente.');
 const required=placements.map(v=>v.visualId);
 selection.omittedClaims=claims.filter(c=>!used.has(c.claimId)).map(c=>({claimId:c.claimId,reason:'TECHNICAL_BACKING'}));
 selection.omittedVisualIds=source.visualPlacements.filter(v=>!required.includes(v.visualId)).map(v=>v.visualId);
 model.sections=model.sections.map(s=>({...s,content:(kept.get(s.sectionId)??[]).map(c=>c.text),status:kept.has(s.sectionId)?s.status:'OPTIONAL_SUPPRESSED'}));
 model.visualPlacements=placements;model.scinceCover=undefined;
 model.semanticIntegrity={...structuredClone(original),narrativeClaims:selected,numericAssertions:selected.flatMap(c=>c.numericAssertions),requiredVisualIds:required,optionalVisualIds:[],visualDescriptions:placements.map(v=>({visualId:v.visualId,headline:v.headline,caption:v.caption})),renderedVisualIds:[],missingVisualAssetIds:[],status:'RESERVED'};
 model.presentation.documentTitle='INFORME EJECUTIVO OPERATIVO';model.presentation.visibleText=model.sections.flatMap(s=>s.content);
 model.paginationPolicy={...model.paginationPolicy,targetPageRange:'8-12',ordinaryMaximumPages:12,note:'ADR-PERF-00: ejecutivo de 8–12 páginas y anexo técnico separado; la conservación íntegra no implica volcar el respaldo en A.'};
 model.technicalMetadata.operationalSelection=selection;model.technicalMetadata.operationalSynthesis=undefined;model.technicalMetadata.visualPlacementCount=placements.length;
 model.semanticIntegrity=reconcileMaterializedDocument(model,assets);
 return {model,selection};
}

/** One full source paragraph per claim, even when a quote, answer and check reuse
 * it. Multi-parent answers link every source, not merely their first finding. */
export function operationalBackingReferences(source:ExecutiveGeointReportDocumentModel,selection:OperationalBriefSelection):string[][]{
  const grouped=new Map<string,{references:Set<string>;claim:DocumentClaim}>();
  for(const row of selection.paragraphs)for(const id of row.sourceClaimIds??[row.sourceClaimId??row.claimId]){
    const claim=source.semanticIntegrity?.narrativeClaims.find(c=>c.claimId===id);
    if(!claim)throw Error('P5_BLOCKED:CLAIM_PROVENANCE_MISSING:'+id);
    const existing=grouped.get(id)??{references:new Set<string>(),claim};existing.references.add(row.reference);grouped.set(id,existing);
  }
  return [...grouped.values()].map(({references,claim})=>[[...references].join(', '),claim.sectionId,claim.text]);
}
