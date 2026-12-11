import 'server-only';
import type { Hypothesis } from '@/types/intelligenceExploitation';
import { evidenceRefs,exactObject,fail,prose } from './intelligenceExploitationContract';
export function validateHypotheses(v:unknown,allowed:Set<string>):asserts v is Hypothesis[]{
 if(!Array.isArray(v)||v.length<2||v.length>3)fail('RIVALS_REQUIRED');
 const ids=new Set<string>(),texts=new Set<string>();
 for(const h of v){exactObject(h,['id','text','kind','support','refutation','missing_refutation_reason','assumption','change_indicator','review_status']);
  ['id','text','assumption','change_indicator'].forEach(k=>prose(h[k]));
  const id=h.id as string,t=(h.text as string).normalize('NFKC').trim().toLowerCase();
  if(ids.has(id)||texts.has(t)||!['MAIN','ALTERNATIVE','NULL'].includes(h.kind as string)||h.review_status!=='PENDING')fail();
  ids.add(id);texts.add(t);evidenceRefs(h.support,allowed,true);evidenceRefs(h.refutation,allowed,true);
  if(!h.support.length&&!h.refutation.length)fail('UNSUPPORTED_RIVAL');
  if(h.support.some(r=>(h.refutation as string[]).includes(r)))fail('CONTRADICTORY_REFERENCE');
  if(!h.refutation.length)prose(h.missing_refutation_reason);else if(h.missing_refutation_reason!==null)fail();
 }
 if(v.filter(h=>h.kind==='MAIN').length!==1||!v.some(h=>h.kind==='ALTERNATIVE'||h.kind==='NULL'))fail('RIVALS_REQUIRED');
}
