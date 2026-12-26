import 'server-only';
import { OUTPUT,type ExploitationOutput } from '@/types/intelligenceExploitation';
import type { MultisourcePackage } from '@/types/multisourceAnalyticalAssembly';
import { assertPromptSafe,checkedPackage,exactObject,evidenceRefs,prose,fail } from './intelligenceExploitationContract';
import {validateHypotheses} from './intelligenceHypothesisContrast';
import {cleanEvidenceCrosswalk} from './intelligenceEvidenceCrosswalk';
import {assertCleanAnalyticalBundle} from './cleanAnalyticalBundle';
import type {CleanAnalyticalProfile} from '@/types/sourceCuration';
export function validateJudgment(v:unknown,input:MultisourcePackage):ExploitationOutput{
 const p=checkedPackage(input);return validateCleanJudgment(v,p.bundle,p.intelligence_gaps);
}
/** Shared judgment validator; the bridge counts documentary references, not native events. */
export function validateCleanJudgment(v:unknown,bundle:CleanAnalyticalProfile,gaps=bundle.intelligence_gaps):ExploitationOutput{
 assertCleanAnalyticalBundle(bundle);assertPromptSafe(v);
 exactObject(v,['schema','review_status','status','reason','dictamen_ejecutivo','nivel_confianza','probabilidad_escenario','premisas_e_inferencias','hipotesis_evaluadas','supuestos_clave','recomendaciones','brechas_verificacion']);
 if(v.schema!==OUTPUT||v.review_status!=='PENDING'||!['PROPOSED','INSUFFICIENT'].includes(v.status as string))fail();
 prose(v.reason);prose(v.dictamen_ejecutivo);
 exactObject(v.nivel_confianza,['level','reason']);prose(v.nivel_confianza.reason);
 if(!['ALTO','MEDIO','BAJO'].includes(v.nivel_confianza.level as string))fail();
 // The frozen clean contract does not certify independent origins. Never invent that attestation.
 if(v.nivel_confianza.level==='ALTO')fail('INDEPENDENCE_NOT_ACCREDITED');
 exactObject(v.probabilidad_escenario,['level','reason']);prose(v.probabilidad_escenario.reason);
 if(![null,'MUY_IMPROBABLE','IMPROBABLE','EQUILIBRADO','PROBABLE','MUY_PROBABLE'].includes(v.probabilidad_escenario.level as null|string))fail();
 const rows=cleanEvidenceCrosswalk(bundle),refs=new Set(rows.map(e=>e.evidence_ref));
 for(const key of ['premisas_e_inferencias','hipotesis_evaluadas','supuestos_clave','brechas_verificacion'])if(!Array.isArray(v[key])||(v[key] as unknown[]).length>100)fail();
 exactObject(v.recomendaciones,['policial','situacional','interinstitucional']);
 if(v.status==='INSUFFICIENT'){
  if(v.nivel_confianza.level!=='BAJO'||v.probabilidad_escenario.level!==null)fail();
  if(['premisas_e_inferencias','hipotesis_evaluadas','supuestos_clave'].some(k=>(v[k] as unknown[]).length))fail();
 }else{
  if(!refs.size||!(v.premisas_e_inferencias as unknown[]).length||!(v.supuestos_clave as unknown[]).length)fail();
  validateHypotheses(v.hipotesis_evaluadas,refs);
 }
 for(const x of v.premisas_e_inferencias as unknown[]){
  exactObject(x,['evidence_refs','lens','nature','text','limitation']);evidenceRefs(x.evidence_refs,refs);
  if(!x.evidence_refs.every(ref=>rows.find(r=>r.evidence_ref===ref)!.eligible_lenses.includes(x.lens as any)))fail('LENS_WITHOUT_PREMISES');
  if(!['CONCLUSION_OPERATIVA','HIPOTESIS_TRABAJO','ESTIMACION'].includes(x.nature as string))fail();
  prose(x.text);prose(x.limitation);
 }
 for(const x of v.supuestos_clave as unknown[]){exactObject(x,['text','change_indicator','evidence_refs']);prose(x.text);prose(x.change_indicator);evidenceRefs(x.evidence_refs,refs);}
 let actions=0;
 for(const rows of Object.values(v.recomendaciones)){
  if(!Array.isArray(rows)||rows.length>10)fail();
  for(const x of rows){exactObject(x,['evidence_refs','lugar','horario','responsable_propuesto','finalidad','proporcionalidad','metrica','review_status']);
   evidenceRefs(x.evidence_refs,refs);['lugar','horario','responsable_propuesto','finalidad','proporcionalidad','metrica'].forEach(k=>prose(x[k]));
   if(x.review_status!=='PENDING')fail();actions++;
  }
 }
 if(v.status==='INSUFFICIENT'?actions!==0:actions===0)fail();
 const checks=v.brechas_verificacion as unknown[];
 if(checks.length>4||(gaps.length>0&&checks.length<2)||(!gaps.length&&checks.length))fail('GAP_VERIFICATION_REQUIRED');
 const seen=new Set<string>();
 for(const x of checks){exactObject(x,['gap_code','source','lugar','horario','evidencia_requerida','review_status']);
  if(x.review_status!=='PENDING'||!gaps.some(g=>g.code===x.gap_code&&g.source===x.source))fail('UNKNOWN_GAP');
  ['lugar','horario','evidencia_requerida'].forEach(k=>prose(x[k]));
  const key=JSON.stringify(x);if(seen.has(key))fail();seen.add(key);
 }
 return structuredClone(v) as ExploitationOutput;
}
