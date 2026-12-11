import 'server-only';
import { CURATION_SOURCES, type CleanAnalyticalProfile, type CurationGap } from '@/types/sourceCuration';
import { MULTISOURCE_SCHEMA, type MultisourcePackage, type SourceLedgerEntry, type EvidenceRelation } from '@/types/multisourceAnalyticalAssembly';
import { assertC5iAnalyticalSummary } from './c5iAnalyticalProjection';
import { assertInegiAnalyticalSummary } from './inegiAnalyticalProjection';
import { assertContextualSummary } from './contextualAnalyticalProjection';
import { assertWaOperationalSummary } from './wa5OperationalTemporalSummary';
import { assertAnalyticalSafe, assertCleanAnalyticalBundle } from './cleanAnalyticalBundle';
import { contextualDigest } from '@/types/contextualSourceCuration';
import { contractError, exact, reference, text } from './collectionCaptureContract';
import { validateMultisourceRelations } from './multisourceEvidenceRelations';

export const COUNTING_UNITS:Record<typeof CURATION_SOURCES[number],SourceLedgerEntry['counting_unit']>={C5I:'EVENTS',SCINCE:'INDICATORS',DENUE:'ESTABLISHMENTS',OSINT:'REFERENCES',FIELD:'PHOTOS',STREET_VIEW:'COMPARISONS',PANDILLAS:'REFERENCES',WA5:'REPORTS'};
export function assertMultisourcePackage(v:unknown):asserts v is MultisourcePackage {
  exact(v,['schema','bundle','profiles','source_ledger','relations','intelligence_gaps','technical_registry_ref']);if(v.schema!==MULTISOURCE_SCHEMA)contractError();assertCleanAnalyticalBundle(v.bundle);
  if(v.technical_registry_ref!=='multisource-registry:'+v.bundle.technical_annex_ref.slice('analytical-annex:'.length))contractError();
  exact(v.profiles,['c5i','inegi','contextual','wa5']);
  if(v.profiles.c5i)assertC5iAnalyticalSummary(v.profiles.c5i);if(v.profiles.inegi)assertInegiAnalyticalSummary(v.profiles.inegi);if(v.profiles.contextual)assertContextualSummary(v.profiles.contextual);if(v.profiles.wa5)assertWaOperationalSummary(v.profiles.wa5);
  for(const p of Object.values(v.profiles) as any[])if(p&&(p.tasking_id!==v.bundle.tasking.tasking_id||p.tasking_version!==v.bundle.tasking.version||p.common_bundle_ref!==v.bundle.technical_annex_ref))contractError();
  if(!Array.isArray(v.source_ledger)||v.source_ledger.length!==8||new Set(v.source_ledger.map((r:any)=>r.source)).size!==8)contractError();
  for(const l of v.source_ledger){exact(l,['source','state','counting_unit','admitted']);if(!CURATION_SOURCES.includes(l.source)||COUNTING_UNITS[l.source as keyof typeof COUNTING_UNITS]!==l.counting_unit||!['NOT_REQUESTED','NOT_CONFIGURED','ACCESS_DENIED','UNAVAILABLE','ACQUIRED'].includes(l.state))contractError();const s=v.bundle.quantitative_summaries.find((s:any)=>s.source===l.source),requested=v.bundle.tasking.collection_plan.some((p:any)=>p.source===l.source);if(!requested?l.state!=='NOT_REQUESTED':l.state==='NOT_REQUESTED')contractError();if(s?l.state!=='ACQUIRED'||l.admitted!==s.admitted:l.admitted!==null||l.state==='ACQUIRED')contractError();}
  for(const s of v.bundle.quantitative_summaries){const p=v.profiles;const count=s.source==='C5I'?p.c5i?.admitted:s.source==='SCINCE'?p.inegi?.scince?.admitted:s.source==='DENUE'?p.inegi?.denue?.admitted:s.source==='WA5'?p.wa5?.local_admitted:p.contextual?.sections.find((x:any)=>x.source===s.source)?.admitted;if(count!==s.admitted)contractError();}
  validateMultisourceRelations(v.relations,v.bundle);
  if(!Array.isArray(v.intelligence_gaps)||v.intelligence_gaps.length>5000)contractError();for(const g of v.intelligence_gaps){exact(g,['code','source','count','scope','consequence','verification','state']);if(!CURATION_SOURCES.includes(g.source)||g.state!=='OPEN'||g.count!==null&&(!Number.isSafeInteger(g.count)||g.count<0))contractError();reference(g.code);[g.scope,g.consequence,g.verification].forEach(x=>text(x));}
  assertAnalyticalSafe(v);
  if(Buffer.byteLength(JSON.stringify(v))>18*1024*1024)throw Error('MULTISOURCE_CAPACITY_EXCEEDED');
}
export function projectMultisourcePackage(bundle:CleanAnalyticalProfile,profiles:MultisourcePackage['profiles'],ledger:SourceLedgerEntry[],relations:EvidenceRelation[],gaps:CurationGap[]):MultisourcePackage {
  const v:MultisourcePackage={schema:MULTISOURCE_SCHEMA,bundle:structuredClone(bundle),profiles:structuredClone(profiles),source_ledger:structuredClone(ledger),relations:validateMultisourceRelations(relations,bundle),intelligence_gaps:structuredClone(gaps),technical_registry_ref:'multisource-registry:'+bundle.technical_annex_ref.slice('analytical-annex:'.length)};
  assertMultisourcePackage(v);
  if(contextualDigest(v.bundle)!==contextualDigest(bundle))contractError();return v;
}
