import 'server-only';
import { createC5iCurationReader } from './c5iCurationReader';
import { createScinceCurationReader } from './scinceCurationReader';
import { createDenueCurationReader } from './denueCurationReader';
import { createOsintCurationReader } from './osintCurationReader';
import { createFieldEvidenceCurationReader } from './fieldEvidenceCurationReader';
import { createStreetViewCurationReader } from './streetViewCurationReader';
import { createPandillasCurationReader } from './pandillasCurationReader';
import { createWaInstitutionalCurationReader, type WaInstitutionalReaderDependencies } from './wa5InstitutionalCurationReader';
import type { IntelligenceTasking } from '@/types/intelligenceTasking';
import type { CurationSource } from '@/types/sourceCuration';
import type { MultisourceAdapter, MultisourcePrepared } from '@/types/multisourceAnalyticalAssembly';
import type { ContextualReaderDependencies } from './visualCurationRepository';
import type { authorizeInstitutionalProjectAccess } from './institutionalProjectAccessService';

export type MultisourceReaderConfiguration={c5i?:Omit<Parameters<typeof createC5iCurationReader>[0],'now'>;scince?:Omit<Parameters<typeof createScinceCurationReader>[0],'now'|'session'>;denue?:Omit<Parameters<typeof createDenueCurationReader>[0],'now'|'session'|'authorize'>;contextual?:Partial<Record<'OSINT'|'FIELD'|'STREET_VIEW'|'PANDILLAS',Omit<ContextualReaderDependencies,'now'|'session'>>>;wa5?:Omit<WaInstitutionalReaderDependencies,'now'|'session'|'authorize'>};
export function createMultisourceCurationReaders(t:IntelligenceTasking,session:unknown,config:MultisourceReaderConfiguration,authorize:typeof authorizeInstitutionalProjectAccess,now:()=>Date):MultisourceAdapter[]{
  const result:MultisourceAdapter[]=[];
  const add=(source:CurationSource,a:{reader:MultisourceAdapter['reader'];privateSnapshot:()=>unknown})=>{result.push({reader:a.reader,privateSnapshot:()=>{const value=a.privateSnapshot();return value?{source,value} as MultisourcePrepared:null;}});};
  const requested=new Set(t.payload.collection_plan.map(p=>p.source));
  if(requested.has('C5I')&&config.c5i)add('C5I',createC5iCurationReader({...config.c5i,now}));
  if(requested.has('SCINCE')&&config.scince)add('SCINCE',createScinceCurationReader({...config.scince,session,now,ports:{...config.scince.ports,authorize}}));
  if(requested.has('DENUE')&&config.denue)add('DENUE',createDenueCurationReader({...config.denue,authorize,session,now}));
  const factories={OSINT:createOsintCurationReader,FIELD:createFieldEvidenceCurationReader,STREET_VIEW:createStreetViewCurationReader,PANDILLAS:createPandillasCurationReader};
  for(const source of ['OSINT','FIELD','STREET_VIEW','PANDILLAS'] as const){const d=config.contextual?.[source];if(requested.has(source)&&d)add(source,factories[source]({...d,session,now,ports:{...d.ports,authorize}}));}
  if(requested.has('WA5')&&config.wa5)add('WA5',createWaInstitutionalCurationReader({...config.wa5,authorize,session,now}));
  return result;
}
