import type {ExploitationOutput} from '@/types/intelligenceExploitation';
import type {CleanAnalyticalProfile} from '@/types/sourceCuration';
import {CycleFieldError} from './perfiladorCycleControls';
export const CANONICAL_CYCLE_GROUNDING_POLICY='PERFILADOR_CROSS_SOURCE_GROUNDING_V1';
const tokens=(text:string)=>(text.match(/(?<![\p{L}\p{N}_])\d+(?:[.,:]\d+)*/gu)??[]).map(v=>/^[1-9]\d{0,2}(?:,\d{3})+(?:\.\d+)?$/.test(v)?v.replace(/,/g,''):v);
/** Cross-layer use is distinct from independent corroboration. A comparison may
 * state a limit or contradiction; it never has to assert a causal mechanism. */
export function assertCycleSourceCoverage(output:ExploitationOutput,bundle:CleanAnalyticalProfile){
 const evidence=new Map(bundle.curated_evidence.map(e=>[e.evidence_ref,e])),sources=new Set(bundle.curated_evidence.map(e=>e.source));
 const refs=[...output.premisas_e_inferencias.flatMap(p=>p.evidence_refs),...output.hipotesis_evaluadas.flatMap(h=>[...h.support,...h.refutation]),...Object.values(output.recomendaciones).flat().flatMap(a=>a.evidence_refs)];
 const used=new Set(refs.map(ref=>evidence.get(ref)?.source).filter(Boolean));
 const missing=[...sources].filter(source=>!used.has(source));
 const crossed=output.premisas_e_inferencias.filter(p=>new Set(p.evidence_refs.map(ref=>evidence.get(ref)?.source).filter(Boolean)).size>1).length;
 if(output.status==='PROPOSED'&&missing.length)throw new CycleFieldError('analysis','El análisis omitió capas admitidas: '+missing.join(', ')+'. Contrástalas con sus referencias o explica sus límites; no inventes coincidencias.');
 if(output.status==='PROPOSED'&&sources.size>1&&!crossed)throw new CycleFieldError('analysis','Falta un contraste explícito entre las capas admitidas. Vincula al menos una premisa a fuentes de capas distintas y explica su relación o sus límites.');
 return {policy:CANONICAL_CYCLE_GROUNDING_POLICY,admittedSources:[...sources].sort(),usedSources:[...used].sort(),crossSourcePremises:crossed};
}
/** Documentary numbers are scoped to the actual cited references, never the
 * inventory/gate counts or a number found in an unrelated layer. */
export function assertCycleReferenceNumbers(output:ExploitationOutput,bundle:CleanAnalyticalProfile){
 const evidence=new Map(bundle.curated_evidence.map(e=>[e.evidence_ref,e]));
 const check=(text:string,refs:string[],label:string)=>{
  const allowed=new Set(tokens(refs.map(ref=>evidence.get(ref)?.summary??'').join(' ')));
  const missing=[...new Set(tokens(text).filter(n=>!allowed.has(n)))];
  if(missing.length)throw new CycleFieldError('analysis',`${label}: las cifras ${missing.join(', ')} no están respaldadas por las referencias citadas. Corrige la cifra o su fuente; no la tomes de otra capa.`);
 };
 output.premisas_e_inferencias.forEach((p,i)=>check(p.text,p.evidence_refs,'Premisa '+(i+1)));
 output.hipotesis_evaluadas.forEach((h,i)=>check(h.text,[...h.support,...h.refutation],'Hipótesis '+(i+1)));
 output.supuestos_clave.forEach((s,i)=>check(s.text,s.evidence_refs,'Supuesto '+(i+1)));
 // The concise executive may use another figure from the same cited native
 // reference; it need not repeat every census total in the premise prose.
 const grounded=new Set(tokens(output.premisas_e_inferencias.flatMap(p=>p.evidence_refs).map(ref=>evidence.get(ref)?.summary??'').join(' ')));
 if(tokens(output.dictamen_ejecutivo).some(n=>!grounded.has(n)))throw new CycleFieldError('analysis','El dictamen contiene cifras sin respaldo en las referencias utilizadas por sus premisas.');
 return {numericScope:'CITED_REFERENCES' as const};
}
export function assertCanonicalCycleGrounding(output:ExploitationOutput,bundle:CleanAnalyticalProfile){return {...assertCycleSourceCoverage(output,bundle),...assertCycleReferenceNumbers(output,bundle)};}
