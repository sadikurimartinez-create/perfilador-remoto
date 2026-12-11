import 'server-only';
import { type WaInstitutionalBacking, waInstitutionalBinding, waInstitutionalDigest } from '@/types/wa5InstitutionalCuration';
import { assertBinding, contractError, digest, exact, reference, timestamp } from '@/utils/collectionCaptureContract';
import { checkedTasking } from './institutionalIntelligenceTasking';
import { prepareWaInstitutionalCuration } from '@/utils/wa5InstitutionalCuration';
import { curateSourceBatch } from '@/utils/sourceCurationPipeline';
import { createTypedPrivateStore, multiUuid, type MultisourcePrivateObjects, type TypedPrivateStore } from './multisourceTechnicalAnnex';

export function assertWaInstitutionalBacking(v:unknown):asserts v is WaInstitutionalBacking {
  exact(v,['schema','export_id','project_id','actor_id','created_at','binding','common_annex_ref','common_clean_sha256','summary_sha256','prepared','pipeline']);
  if(v.schema!=='WA5_INSTITUTIONAL_TECHNICAL_ANNEX_V1'||!multiUuid.test(v.export_id)||!/^user:[A-Za-z0-9:._-]+$/.test(v.actor_id))contractError();reference(v.project_id);timestamp(v.created_at);assertBinding(v.binding);digest(v.common_clean_sha256);digest(v.summary_sha256);reference(v.common_annex_ref);
  exact(v.prepared,['receipt','tasking','decisions','batch']);const t=checkedTasking(v.prepared.tasking,v.project_id,new Date(v.created_at));
  if(waInstitutionalDigest(waInstitutionalBinding(t))!==waInstitutionalDigest(v.binding))contractError();
  const replay=prepareWaInstitutionalCuration(v.prepared.receipt,t,v.prepared.decisions,new Date(v.created_at));
  if(waInstitutionalDigest(replay)!==waInstitutionalDigest(v.prepared)||waInstitutionalDigest(curateSourceBatch(replay.batch,new Date(v.created_at)))!==waInstitutionalDigest(v.pipeline))contractError();
}
export type WaInstitutionalBackingStore=TypedPrivateStore<WaInstitutionalBacking>;
export const createWaInstitutionalBackingStore=(io:MultisourcePrivateObjects)=>createTypedPrivateStore(io,'wa5-institutional-annexes',assertWaInstitutionalBacking,v=>[v.prepared.receipt.custodian]);
