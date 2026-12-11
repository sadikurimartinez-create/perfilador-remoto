import 'server-only';
import type { Wa5DocB } from '@/services/wa5Client';
import { contractError, exact } from './collectionCaptureContract';
import type { WaOriginRecord } from '@/types/wa5InstitutionalCuration';
import type { CurationGap } from '@/types/sourceCuration';

export const WA_REMOTE_PRIMARY_ORDER = ['CORRUPT_DATE','DUPLICATE','OUT_OF_SCOPE','NOT_VALIDATED'] as const;
export function reconcileWaRemote(b: Wa5DocB) {
  const included = b.included_records as unknown as WaOriginRecord[], excluded = b.excluded_records as unknown as (WaOriginRecord & {exclusion_codes: string[]})[];
  if (!Array.isArray(included) || !Array.isArray(excluded) || included.length+excluded.length > 5000) throw Error('MULTISOURCE_CAPACITY_EXCEEDED');
  const ids = [...included,...excluded].map(r => r.report_id);
  if (new Set(ids).size !== ids.length || b.excluded_count !== excluded.length || JSON.stringify(included.map(r => r.report_id)) !== JSON.stringify(b.included_report_ids)) contractError();
  const counts=b.excluded_counts as Record<string, number>,byCode=b.excluded_records_by_code as Record<string, string[]>;exact(counts,WA_REMOTE_PRIMARY_ORDER); exact(byCode,WA_REMOTE_PRIMARY_ORDER);
  const primary = new Map<string,number>(WA_REMOTE_PRIMARY_ORDER.map(c => [c,0]));
  for (const r of excluded) {
    if (!Array.isArray(r.exclusion_codes) || !r.exclusion_codes.length || new Set(r.exclusion_codes).size !== r.exclusion_codes.length || r.exclusion_codes.some(c => !WA_REMOTE_PRIMARY_ORDER.includes(c as any))) contractError();
    const code = WA_REMOTE_PRIMARY_ORDER.find(c => r.exclusion_codes.includes(c))!; primary.set(code,primary.get(code)!+1);
  }
  for (const code of WA_REMOTE_PRIMARY_ORDER) {
    const expected = excluded.filter(r => r.exclusion_codes.includes(code)).map(r => r.report_id).sort(), actual = byCode[code];
    if (!Array.isArray(actual) || JSON.stringify([...actual].sort()) !== JSON.stringify(expected) || counts[code] !== expected.length) contractError();
  }
  return { remote_received:ids.length, remote_included:included.length, remote_excluded:excluded.length, remote_primary_exclusions:[...primary].map(([code,records]) => ({code,records})) };
}
export function assertLocalPartition(received: number, included: number, excluded: number, admitted: number, localExcluded: number) {
  for (const n of [received,included,excluded,admitted,localExcluded]) if (!Number.isSafeInteger(n) || n < 0 || n > 5000) contractError();
  if (received !== included+excluded || included !== admitted+localExcluded) contractError();
}
/** Common gaps are authoritative for their own scope; do not sum a repeated projection of the same gap. */
export function reconcileMultisourceGaps(common:CurationGap[],extras:CurationGap[]):CurationGap[]{
  const aggregate=(items:CurationGap[])=>{const m=new Map<string,CurationGap>();for(const g of items){const key=g.source+':'+g.code,old=m.get(key);m.set(key,{...structuredClone(g),count:!old?g.count:old.count===null||g.count===null?null:old.count+g.count});}return m;};
  const base=aggregate(common);for(const[k,g]of aggregate(extras))if(!base.has(k))base.set(k,g);return [...base.values()];
}
