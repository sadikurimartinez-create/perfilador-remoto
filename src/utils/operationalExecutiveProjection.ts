import type {ExecutiveGeointReportDocumentModel,ExecutiveDocumentSectionId} from './executiveGeointReportDocumentModel';
import {assertReconciledDocumentSemanticAudit,reconcileMaterializedDocument,type DocumentClaim} from './institutionalDocumentSemanticIntegrity';
import {buildOperationalIntelligenceSynthesis,assertOperationalIntelligenceSynthesis} from './operationalIntelligenceSynthesis';
export interface OperationalBriefSelection {
  schema:'OPERATIONAL_EXECUTIVE_SELECTION_V1';
  paragraphs:Array<{reference:string;claimId:string;sectionId:ExecutiveDocumentSectionId;page:1|2|3;originalParagraphIndex:number;sourceSectionId?:string;sourceClaimId?:string;sourceClaimIds?:string[]}>;
  omittedClaims:Array<{claimId:string;reason:'TECHNICAL_BACKING'|'DUPLICATE'|'EXECUTIVE_CAPACITY'|'VISUAL_CAPACITY'}>;
  omittedVisualIds:string[];reviewStatus:'PENDING_HUMAN_PRODUCT_ACCEPTANCE';
}
/** Project admitted paragraphs and source-bound proposals. Certified source text
 * is immutable and remains complete in the backing; proposals await human review. */
export function projectOperationalExecutive(source:ExecutiveGeointReportDocumentModel,assets:Record<string,any>){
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
  const selected:DocumentClaim[]=[],selection:OperationalBriefSelection={schema:'OPERATIONAL_EXECUTIVE_SELECTION_V1',paragraphs:[],omittedClaims:[],omittedVisualIds:[],reviewStatus:'PENDING_HUMAN_PRODUCT_ACCEPTANCE'};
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
