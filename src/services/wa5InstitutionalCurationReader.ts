import 'server-only';
import type { IntelligenceTasking } from '@/types/intelligenceTasking';
import type { CurationReader } from '@/types/sourceCuration';
import { waInstitutionalDigest, waOriginalDigest, type WaInstitutionalPrepared, type WaLocalDecision, type WaOriginRecord } from '@/types/wa5InstitutionalCuration';
import { readWaInstitutionalSource, type WaInstitutionalReadDependencies } from './wa5InstitutionalRepository';
import { prepareWaInstitutionalCuration } from '@/utils/wa5InstitutionalCuration';

export type WaInstitutionalReaderDependencies = WaInstitutionalReadDependencies & { session: unknown; decisionFor: (record: WaOriginRecord, hash: string, tasking: IntelligenceTasking) => Promise<WaLocalDecision | null> };
export function createWaInstitutionalCurationReader(d: WaInstitutionalReaderDependencies) {
  let prepared: WaInstitutionalPrepared | null = null;
  const currentDecisions = async (p: WaInstitutionalPrepared) => {
    const values = [];
    for (const r of p.receipt.doc_b.included_records as unknown as WaOriginRecord[]) values.push({report_id:r.report_id,decision:await d.decisionFor(structuredClone(r),waOriginalDigest(r),structuredClone(p.tasking))});
    return values;
  };
  const reader: CurationReader = {source:'WA5',custodial_project_id:d.custodian,
    async read(t) { prepared = null; const receipt = await readWaInstitutionalSource(t,d.session,d), initial: WaInstitutionalPrepared = {receipt,tasking:t,decisions:[],batch:null as any}; const decisions = await currentDecisions(initial); prepared = prepareWaInstitutionalCuration(receipt,t,decisions,d.now()); return structuredClone(prepared.batch); },
    async assertCurrent(capture) {
      if (!prepared || waInstitutionalDigest(capture) !== waInstitutionalDigest(prepared.batch.capture)) return false;
      return await d.sourceCurrent(structuredClone(prepared.receipt)) && waInstitutionalDigest(await currentDecisions(prepared)) === waInstitutionalDigest(prepared.decisions);
    },
  };
  return {reader,privateSnapshot:() => prepared === null ? null : structuredClone(prepared)};
}
