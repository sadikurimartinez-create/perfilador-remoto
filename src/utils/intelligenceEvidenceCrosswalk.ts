import 'server-only';
import type { MultisourcePackage } from '@/types/multisourceAnalyticalAssembly';
import { LENSES, type Lens } from '@/types/intelligenceExploitation';
import { checkedPackage, evidenceRefs, fail } from './intelligenceExploitationContract';
import type {CleanAnalyticalProfile} from '@/types/sourceCuration';
export function intelligenceEvidenceCrosswalk(value:MultisourcePackage){
 const p=checkedPackage(value);
 return cleanEvidenceCrosswalk(p.bundle,p.relations);
}
export function cleanEvidenceCrosswalk(bundle:CleanAnalyticalProfile,relations:MultisourcePackage['relations']=[]){
 return bundle.curated_evidence.map(e=>({
  ...e,independence:'UNKNOWN' as const,
  related:relations.filter(r=>r.left===e.evidence_ref||r.right===e.evidence_ref).map(r=>({kind:r.kind,other:r.left===e.evidence_ref?r.right:r.left})),
  eligible_lenses:LENSES.filter(l=>l==='CONVERGENCIA_TEMPORAL'?!!e.occurred_on&&!!e.place_label:l==='NODOS_RUTAS_BORDES'?!!e.place_label:['FIELD','STREET_VIEW'].includes(e.source)) as Lens[]
 }));
}
export function validateLens(lens:unknown,refs:unknown,p:MultisourcePackage){
 const rows=intelligenceEvidenceCrosswalk(p);evidenceRefs(refs,new Set(rows.map(r=>r.evidence_ref)));
 if(!LENSES.includes(lens as Lens)||!refs.every(ref=>rows.find(r=>r.evidence_ref===ref)!.eligible_lenses.includes(lens as Lens)))fail('LENS_WITHOUT_PREMISES');
}
