import type {ExecutiveGeointReportDocumentModel,ExecutiveDocumentSectionId} from './executiveGeointReportDocumentModel';
import type {DocumentClaim} from './institutionalDocumentSemanticIntegrity';
import {projectUrbanEnvironment2020} from './inegiUrbanEnvironment2020Projection';
import {canonicalSemanticDigest} from './canonicalSemanticDigest';

export interface OperationalSynthesisEntry {
  claim:DocumentClaim;
  parentClaimId:string;
  sourceSpan:{start:number;end:number;text:string};
  theme:'ACCESS'|'VISIBILITY'|'REPORTED_CONTEXT'|'CENSUS_CONTEXT'|'ECONOMIC_CONTEXT'|'PROVISIONAL_ANSWER'|'HISTORICAL_TEMPORAL_LIMIT';
}
export interface OperationalIntelligenceSynthesis {
  schema:'SOURCE_BOUND_OPERATIONAL_SYNTHESIS_V1';
  reviewStatus:'PENDING_HUMAN_PRODUCT_ACCEPTANCE';
  entries:OperationalSynthesisEntry[];
}
/** These are proposed checks, never automatic risk scores or validated conclusions.
 * A rule may quote one complete sentence from an admitted contextual description.
 * The original assertion, validation and full narrative remain in the backing. */
const rules=[
  {theme:'ACCESS' as const,objective:/acceso|movilidad|peaton|banqueta|cruce|circulaci[oó]n/i,
    sentence:/ocupa parcialmente|obstrucci[oó]n temporal|maniobras de carga/i,
    title:'Continuidad del recorrido peatonal',
    limit:'Una toma no establece duración, recurrencia ni coincidencia con el horario operativo.',
    check:'Observar el recorrido peatonal y las maniobras durante el horario operativo confirmado; registrar paso libre y puntos de conflicto.',
    owner:'PPC y área competente de movilidad, por confirmar',
    completion:'Croquis de puntos, fecha, horario y fotografías de la comprobación'},
  {theme:'VISIBILITY' as const,objective:/ilumin|visibilidad|vespertino|escolar/i,
    sentence:/horario de \d{1,2}:\d{2} a \d{1,2}:\d{2}|alumbrado p[uú]blico|iluminaci[oó]n natural y artificial/i,
    title:'Horario y visibilidad por comprobar',
    limit:'El horario descrito requiere confirmación; la contextualización no mide iluminación ni verifica el ocaso.',
    check:'Confirmar el horario operativo y recorrer accesos y cruces en ese horario; documentar iluminación, obstáculos y visibilidad.',
    owner:'PPC y área responsable del sitio, por confirmar',
    completion:'Horario confirmado y ficha de observación por punto y fecha'},
  {theme:'REPORTED_CONTEXT' as const,objective:/conflictividad|vecinal|antecedente|reporte/i,
    sentence:/reporte difundido por|informaci[oó]n publicada|seg[uú]n (?:el reporte|la fuente)/i,
    title:'Antecedente publicado pendiente de corroboración',
    limit:'La referencia atribuida no acredita los hechos, su recurrencia, responsables ni su vigencia.',
    check:'Localizar la publicación original y contrastar fecha, lugar y contenido con registros autorizados; conservar coincidencias y discrepancias.',
    owner:'PPC, por confirmar',
    completion:'Referencia recuperable y resultado documentado del contraste'},
];
function sentences(text:string){
  return [...new Intl.Segmenter('es',{granularity:'sentence'}).segment(text)]
    .map(s=>({text:s.segment.trim(),index:s.index+s.segment.indexOf(s.segment.trim())}));
}
export function buildOperationalIntelligenceSynthesis(source:ExecutiveGeointReportDocumentModel):OperationalIntelligenceSynthesis{
  const result:OperationalIntelligenceSynthesis={schema:'SOURCE_BOUND_OPERATIONAL_SYNTHESIS_V1',reviewStatus:'PENDING_HUMAN_PRODUCT_ACCEPTANCE',entries:[]};
  const objective=source.sections.find(s=>s.sectionId==='initial-hypothesis')?.content[0]??'';
  // An objective is not manufactured for a hypothesis-driven or empty case.
  if(!/^Objetivo del an[aá]lisis:/i.test(objective))return result;
  const claims=source.semanticIntegrity?.narrativeClaims??[];
  for(const rule of rules){
    if(!rule.objective.test(objective))continue;
    for(const parent of claims.filter(c=>c.sectionId==='priority-findings')){
      const actual=source.sections.find(s=>s.sectionId===parent.sectionId)?.content[parent.paragraphIndex];
      if(actual!==parent.text)throw Error('P5_BLOCKED:CLAIM_TEXT_CHANGED:'+parent.claimId);
      const marker='Descripción documentada: ',start=parent.text.indexOf(marker);
      if(start<0||!parent.sourceIds.length&&!((parent.provenance as any)?.sources?.length))continue;
      const offset=start+marker.length,end=parent.text.indexOf(' Evidencia que lo sustenta:',offset);
      if(end<0)continue;
      const match=sentences(parent.text.slice(offset,end)).find(s=>s.text.length<=440&&rule.sentence.test(s.text));
      if(!match)continue;
      const sourceSpan={start:offset+match.index,end:offset+match.index+match.text.length,text:match.text};
      const common=`${rule.title}. Contextualización incorporada: «${match.text}»`;
      const texts:Array<[ExecutiveDocumentSectionId,string]>=[
        ['priority-findings',`${common} Alcance: ${rule.limit}`],
        ['decision-implications',`${rule.title}. Comprobación propuesta: ${rule.check} Responsable propuesto: ${rule.owner}. Evidencia de cumplimiento: ${rule.completion}. Pendiente de valoración de la PPC.`],
      ];
      for(const [sectionId,text]of texts){
        const claim:DocumentClaim={...structuredClone(parent),claimId:`OI-${rule.theme}-${sectionId}`,sectionId,paragraphIndex:0,text,state:'DERIVED',
          validation:{status:'PENDING_HUMAN_PRODUCT_ACCEPTANCE',sourceValidation:structuredClone(parent.validation)},
          provenance:{sources:structuredClone((parent.provenance as any)?.sources??[]),derivation:{schema:result.schema,parentClaimId:parent.claimId,sourceSpan,theme:rule.theme}},
          numericAssertions:parent.numericAssertions.filter(n=>text.includes(n.value))};
        result.entries.push({claim,parentClaimId:parent.claimId,sourceSpan,theme:rule.theme});
      }
      break;
    }
  }
  const findings=result.entries.filter(e=>e.claim.sectionId==='priority-findings');
  const closure=source.sections.find(s=>s.sectionId==='validated-conclusions');
  if(findings.length&&closure?.content.every(t=>/^No consta una conclusión institucional validada\./.test(t))){
    const parent=claims.find(c=>c.claimId===findings[0].parentClaimId)!;
    const themes=findings.map(e=>rules.find(r=>r.theme===e.theme)!.title.toLocaleLowerCase('es'));
    const text=`Respuesta provisional al objetivo: los insumos orientan comprobar ${themes.join('; ')}. Se propone verificar estos puntos en el horario operativo confirmado antes de decidir medidas. La contextualización no demuestra su vigencia ni una relación causal con delitos. No consta una conclusión institucional validada; la respuesta requiere valoración de la PPC.`;
    const sources=[...new Map(findings.flatMap(e=>(e.claim.provenance as any).sources).map((s:any)=>[s.sourceReferenceId,s])).values()];
    const claim:DocumentClaim={...structuredClone(parent),claimId:'OI-PROVISIONAL-ANSWER',sectionId:'validated-conclusions',paragraphIndex:0,text,state:'DERIVED',
      validation:{status:'PENDING_HUMAN_PRODUCT_ACCEPTANCE'},visualIds:[...new Set(findings.flatMap(e=>e.claim.visualIds))],
      sourceIds:[...new Set(findings.flatMap(e=>e.claim.sourceIds))],evidenceIds:[...new Set(findings.flatMap(e=>e.claim.evidenceIds))],findingIds:[...new Set(findings.flatMap(e=>e.claim.findingIds))],
      numericAssertions:[],provenance:{sources,derivation:{schema:result.schema,parentClaimIds:findings.map(e=>e.parentClaimId),operation:'PROPOSE_VERIFICATION_FROM_SUPPORTED_THEMES'}}};
    result.entries.push({claim,parentClaimId:parent.claimId,sourceSpan:findings[0].sourceSpan,theme:'PROVISIONAL_ANSWER'});
  }
  // Historical reports lacked the objective-bound reading introduced in Phase 3.
  // Reuse the official 2020 projection, with its full evidence in the derivation;
  // never claim these streets are in the same condition today.
  const registry=source.semanticIntegrity?.sourceRegistry??[];
  const census=registry.find(r=>(r.source as any)?.snapshot?.schemaVersion==='SCINCE_CANONICAL_SNAPSHOT_V2');
  const territorial=claims.filter(c=>c.sectionId==='territorial-situation');
  const addContext=(parent:DocumentClaim,theme:OperationalSynthesisEntry['theme'],text:string,sources:unknown[],proof:unknown)=>{
    const sourceSpan={start:0,end:parent.text.length,text:parent.text};
    const claim:DocumentClaim={...structuredClone(parent),claimId:`OI-${theme}`,sectionId:'territorial-situation',paragraphIndex:0,text,state:'DERIVED',
      sourceIds:sources.map((s:any)=>(registry.find(r=>r.referenceId===s.sourceReferenceId)?.source as any)?.id).filter((id:any):id is string=>typeof id==='string'),
      validation:{status:'PENDING_HUMAN_PRODUCT_ACCEPTANCE'},provenance:{sources,derivation:{schema:result.schema,parentClaimId:parent.claimId,sourceSpan,theme,proof}},
      numericAssertions:(text.match(/\b\d+(?:[.,]\d+)*\b/g)??[]).map(value=>({value,snapshotReference:`OPERATIONAL_DERIVATION:${theme}`}))};
    result.entries.push({claim,parentClaimId:parent.claimId,sourceSpan,theme});
  };
  if(census&&/acceso|movilidad|ilumin|visibilidad|peaton|cruce/i.test(objective)&&!territorial.some(c=>/^Lectura para el objetivo:/.test(c.text))){
    const snapshot=(census.source as any).snapshot,parent=territorial.find(c=>/^Aproximación espacial censal|^Perfil demográfico/.test(c.text)&&((c.provenance as any)?.sources??[]).some((s:any)=>s.sourceReferenceId===census.referenceId));
    if(parent&&snapshot.dataset?.year===2020&&Array.isArray(snapshot.multiunit?.unitDetails)){
      const projection=projectUrbanEnvironment2020(snapshot.multiunit.unitDetails);
      if(projection.view.status==='READY'){
        const d=projection.view.data,rows=d.features.filter(f=>/paso peatonal|alumbrado/i.test(f.label));
        if(rows.length)addContext(parent,'CENSUS_CONTEXT',`Lectura para el objetivo: SCINCE, vialidades de manzanas completas en 2020. ${rows.map(f=>`${f.label}: todas ${f.all}, alguna ${f.some}, ninguna ${f.none}, no especificado ${f.notSpecified}, no aplica ${f.notApplicable}`).join('; ')}. Cobertura: ${d.matchedManzanas}/${d.requestedManzanas} manzanas; ${d.partiallyIntersectedManzanas} parcialmente intersectadas. Orienta verificar cruces, continuidad peatonal e iluminación; no acredita su estado actual ni el de un frente concreto.`,[{sourceReferenceId:census.referenceId}],projection.evidence);
      }
    }
  }
  if(/movilidad|acceso|comerc/i.test(objective)&&!territorial.some(c=>/^DENUE:/.test(c.text))){
    const parent=territorial.find(c=>/^Composición económica observada\./.test(c.text));
    if(parent){
      const parentRefs=new Set(((parent.provenance as any)?.sources??[]).map((s:any)=>s.sourceReferenceId));
      const denue=[...new Map(registry.filter(r=>parentRefs.has(r.referenceId)&&(r.source as any)?.activityCode&&(r.source as any)?.coordinates&&typeof (r.source as any)?.id==='string').map(r=>[(r.source as any).id,r])).values()];
      if(denue.length)addContext(parent,'ECONOMIC_CONTEXT',`DENUE: ${denue.length} ${denue.length===1?'establecimiento incorporado':'establecimientos incorporados'} como contexto de actividad. Sirven para localizar puntos que contrastar con accesos y recorridos; no acreditan horarios, afluencia, maniobras ni riesgo delictivo. Se propone cotejar registro, ubicación y operación con la observación del sitio y el horario confirmado.`,denue.map(r=>({sourceReferenceId:r.referenceId})),{operation:'COUNT_ADMITTED_DENUE_RECORDS',referenceIds:denue.map(r=>r.referenceId)});
    }
  }
  const historicalTemporal=territorial.find(c=>/^Delitos/.test(c.text)&&/Archivos verificados:/.test(c.text));
  if(historicalTemporal){
    addContext(historicalTemporal,'HISTORICAL_TEMPORAL_LIMIT','Incidencia: el resumen histórico no conserva un periodo seleccionado calculado ni distribuciones horarias verificables. Los extremos del catálogo no constituyen el periodo analítico del caso. Se requiere reconstruir y admitir el subconjunto antes de priorizar días u horas; los reportes no equivalen a delitos confirmados.',[],{operation:'HISTORICAL_SELECTED_PERIOD_NOT_STORED'});
    result.entries[result.entries.length-1].claim.state='LIMITATION';
  }
  return result;
}

/** Recompute against the admitted source, including literal span and proposed text.
 * A self-declared hash or a renderer flag cannot admit an altered derivation. */
export function assertOperationalIntelligenceSynthesis(source:ExecutiveGeointReportDocumentModel,value:OperationalIntelligenceSynthesis){
  if(canonicalSemanticDigest(buildOperationalIntelligenceSynthesis(source),true)!==canonicalSemanticDigest(value,true))throw Error('P5_BLOCKED:OPERATIONAL_SYNTHESIS_CHANGED');
}
