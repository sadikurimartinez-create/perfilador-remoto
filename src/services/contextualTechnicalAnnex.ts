import 'server-only';
import { contextualDigest, contextualPrivateSafe, contextualBinding, type ContextualBacking } from '@/types/contextualSourceCuration';
import type { CaptureBinding } from '@/types/sourceCuration';
import { assertBinding, contractError, digest, exact, reference, text, timestamp } from '@/utils/collectionCaptureContract';
import { checkedTasking } from './institutionalIntelligenceTasking';
import { curateSourceBatch } from '@/utils/sourceCurationPipeline';
import { prepareOsintCuration } from '@/utils/osintCuration';
import { prepareVisualCuration } from '@/utils/visualEvidenceCuration';
import { preparePandillasCuration } from '@/utils/pandillasCuration';

const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
export const contextualCustodians = (v: ContextualBacking) => [...new Set(v.entries.map(e => e.prepared.snapshot.custodian))].sort();
export interface ContextualBackingStore { save(v: ContextualBacking): Promise<void>; custodians(project: string, id: string): Promise<string[]>; read(project: string, id: string): Promise<ContextualBacking>; }
type Metadata = { project: string; custodians: string[]; sha256: string };
export type ContextualPrivateObjects = { headPrivate(key: string): Promise<Metadata>; readPrivate(key: string): Promise<{ metadata: Metadata; bytes: Uint8Array }>; createOnly(key: string, bytes: Uint8Array, metadata: Metadata): Promise<void> };
export function assertContextualBacking(v: unknown): asserts v is ContextualBacking {
  exact(v,['schema','export_id','project_id','actor_id','created_at','binding','tasking','common_annex_ref','common_clean_sha256','summary_sha256','entries','source_gaps']);
  if (v.schema !== 'CONTEXTUAL_TECHNICAL_ANNEX_V1' || !uuid.test(v.export_id) || !/^user:[A-Za-z0-9:._-]+$/.test(v.actor_id) || !/^analytical-annex:/.test(v.common_annex_ref)) contractError();
  reference(v.project_id); timestamp(v.created_at); assertBinding(v.binding); digest(v.common_clean_sha256); digest(v.summary_sha256);
  const t = checkedTasking(v.tasking,v.project_id,new Date(v.created_at)); if (contextualDigest(contextualBinding(t)) !== contextualDigest(v.binding)) contractError();
  if (!Array.isArray(v.entries) || v.entries.length > 4 || new Set(v.entries.map((e: any) => e.prepared.source)).size !== v.entries.length || !Array.isArray(v.source_gaps) || v.source_gaps.length > 5000) contractError();
  for (const e of v.entries) {
    exact(e,['prepared','pipeline']); exact(e.prepared,['source','snapshot','batch','withheld','selection','gaps']);
    const p = e.prepared;
    if (!['OSINT','FIELD','STREET_VIEW','PANDILLAS'].includes(p.source) || p.snapshot.project_id !== v.project_id || p.snapshot.source !== p.source) contractError();
    const replay = p.source === 'OSINT' ? prepareOsintCuration(p.snapshot,t,new Date(v.created_at)) : p.source === 'PANDILLAS' ? preparePandillasCuration(p.snapshot,t,new Date(v.created_at)) : prepareVisualCuration(p.snapshot,t,new Date(v.created_at));
    if (contextualDigest(replay) !== contextualDigest(p) || contextualDigest(curateSourceBatch(p.batch,new Date(v.created_at))) !== contextualDigest(e.pipeline)) contractError();
  }
  for (const g of v.source_gaps) { exact(g,['code','source','count','scope','consequence','verification','state']); reference(g.code); if (!['OSINT','FIELD','STREET_VIEW','PANDILLAS'].includes(g.source) || g.state !== 'OPEN' || g.count !== null && (!Number.isSafeInteger(g.count) || g.count < 0 || g.count > 5000)) contractError(); [g.scope,g.consequence,g.verification].forEach(s => text(s)); }
  contextualPrivateSafe(v);
}
function key(project: string, id: string) { reference(project); if (!uuid.test(id)) contractError(); return 'contextual-technical-annexes/'+project+'/'+id+'.json'; }
function checkMetadata(m: Metadata, project: string) { exact(m,['project','custodians','sha256']); if (m.project !== project || !Array.isArray(m.custodians) || m.custodians.length > 4 || new Set(m.custodians).size !== m.custodians.length) contractError(); m.custodians.forEach(reference); digest(m.sha256); }
export function createContextualBackingStore(io: ContextualPrivateObjects): ContextualBackingStore {
  return {
    async custodians(project,id) { const m = await io.headPrivate(key(project,id)); checkMetadata(m,project); return [...m.custodians].sort(); },
    async save(v) {
      assertContextualBacking(v); const bytes = Buffer.from(JSON.stringify(v)); if (bytes.length > 18*1024*1024) throw Error('CONTEXTUAL_CAPACITY_EXCEEDED');
      try { await io.createOnly(key(v.project_id,v.export_id),bytes,{project:v.project_id,custodians:contextualCustodians(v),sha256:contextualDigest(v)}); }
      catch { const old = await this.read(v.project_id,v.export_id); if (contextualDigest(old) !== contextualDigest(v)) throw Error('CONTEXTUAL_IMMUTABLE_CONFLICT'); }
    },
    async read(project,id) {
      const blob = await io.readPrivate(key(project,id)); checkMetadata(blob.metadata,project);
      if (!blob.bytes.length || blob.bytes.length > 18*1024*1024) throw Error('CONTEXTUAL_CAPACITY_EXCEEDED');
      const v: unknown = JSON.parse(Buffer.from(blob.bytes).toString('utf8')); assertContextualBacking(v);
      if (v.project_id !== project || v.export_id !== id || contextualDigest(v) !== blob.metadata.sha256 || contextualDigest(contextualCustodians(v)) !== contextualDigest([...blob.metadata.custodians].sort())) throw Error('CONTEXTUAL_BACKING_INTEGRITY');
      return structuredClone(v);
    },
  };
}
export async function resolveContextualBacking(input: { projectId: string; id: string; binding: CaptureBinding; custodians: string[] }, deps: { store: ContextualBackingStore; checkpoint: () => Promise<void> }) {
  await deps.checkpoint(); const ids = await deps.store.custodians(input.projectId,input.id);
  if (contextualDigest([...ids].sort()) !== contextualDigest([...input.custodians].sort())) throw Error('CONTEXTUAL_ACCESS_DENIED');
  await deps.checkpoint(); const v = await deps.store.read(input.projectId,input.id); assertContextualBacking(v);
  if (v.project_id !== input.projectId || v.export_id !== input.id || contextualDigest(v.binding) !== contextualDigest(input.binding) || contextualDigest(contextualCustodians(v)) !== contextualDigest([...ids].sort())) throw Error('CONTEXTUAL_SOURCE_STALE');
  await deps.checkpoint(); return structuredClone(v);
}
