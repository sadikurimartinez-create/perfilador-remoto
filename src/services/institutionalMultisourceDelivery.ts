import 'server-only';
import type { MultisourcePackage, MultisourceAnnexRef } from '@/types/multisourceAnalyticalAssembly';
import { contextualBinding, contextualDigest } from '@/types/contextualSourceCuration';
import { taskingAnalyticalProjection } from '@/utils/intelligenceTasking';
import { assertMultisourcePackage } from '@/utils/multisourceAnalyticalProjection';
import { assertAnalyticalAnnex, type AnalyticalAnnexStore } from './analyticalTechnicalAnnex';
import { assertC5iBacking, type C5iBackingStore } from './c5iTechnicalAnnex';
import { assertInegiBacking, type InegiBackingStore } from './inegiTechnicalAnnex';
import { assertContextualBacking, type ContextualBackingStore } from './contextualTechnicalAnnex';
import { assertWaInstitutionalBacking, type WaInstitutionalBackingStore } from './wa5InstitutionalTechnicalAnnex';
import { assertMultisourceRegistry, registryCustodians, type MultisourceRegistryStore } from './multisourceTechnicalAnnex';
import { checkedTasking, type requireConfirmedIntelligenceTasking } from './institutionalIntelligenceTasking';
import type { authorizeInstitutionalProjectAccess } from './institutionalProjectAccessService';

export type MultisourceStores={common:AnalyticalAnnexStore;c5i:C5iBackingStore;inegi:InegiBackingStore;contextual:ContextualBackingStore;wa5:WaInstitutionalBackingStore;registry:MultisourceRegistryStore};
export type MultisourceAuthority={authorize:typeof authorizeInstitutionalProjectAccess;tasking:typeof requireConfirmedIntelligenceTasking;now:()=>Date};
export async function deliverInstitutionalMultisourcePackage(input:{projectId:string;session:unknown;packet:MultisourcePackage},d:MultisourceAuthority&{stores:MultisourceStores;verifySources:()=>Promise<void>}) {
  assertMultisourcePackage(input.packet);const packet=structuredClone(input.packet),id=packet.bundle.technical_annex_ref.slice('analytical-annex:'.length);
  const initial=await d.authorize({projectId:input.projectId,sessionToken:input.session,action:'GENERATE_REPORT'});if(!initial.allowed||initial.projectId!==input.projectId)throw Error('MULTISOURCE_ACCESS_DENIED');
  const task=checkedTasking(await d.tasking(input.projectId,input.session),input.projectId,d.now()),binding=contextualBinding(task);
  if(contextualDigest(packet.bundle.tasking)!==contextualDigest(taskingAnalyticalProjection(task)))throw Error('MULTISOURCE_TASKING_CHANGED');
  const checkpoint=async(ids:string[])=>{
    const c=await d.authorize({projectId:input.projectId,sessionToken:input.session,action:'GENERATE_REPORT'});if(!c.allowed||c.projectId!==input.projectId||c.actor.institutionalUserId!==initial.actor.institutionalUserId||c.actor.role!==initial.actor.role)throw Error('MULTISOURCE_ACCESS_CHANGED');
    const fresh=checkedTasking(await d.tasking(input.projectId,input.session),input.projectId,d.now());if(contextualDigest(contextualBinding(fresh))!==contextualDigest(binding))throw Error('MULTISOURCE_TASKING_CHANGED');
    for(const projectId of ids){const s=await d.authorize({projectId,sessionToken:input.session,action:'READ'});if(!s.allowed||s.projectId!==projectId||s.actor.institutionalUserId!==initial.actor.institutionalUserId||s.actor.role!==initial.actor.role)throw Error('MULTISOURCE_ACCESS_CHANGED');}
    await d.verifySources();
  };
  await checkpoint([]);const custodians=await d.stores.registry.custodians(input.projectId,id);await checkpoint(custodians);
  const registry=await d.stores.registry.read(input.projectId,id);assertMultisourceRegistry(registry);
  if(registry.project_id!==input.projectId||registry.export_id!==id||contextualDigest(registry.binding)!==contextualDigest(binding)||registry.package_sha256!==contextualDigest(packet)||contextualDigest(registryCustodians(registry))!==contextualDigest([...custodians].sort()))throw Error('MULTISOURCE_REGISTRY_INTEGRITY');
  const commonCustodians=await d.stores.common.custodians(input.projectId,id);if(contextualDigest([...commonCustodians].sort())!==contextualDigest([...custodians].sort()))throw Error('MULTISOURCE_CUSTODY_MISMATCH');await checkpoint(custodians);
  const common=await d.stores.common.read(input.projectId,id);assertAnalyticalAnnex(common);
  if(common.project_id!==input.projectId||common.export_id!==id||contextualDigest(common)!==registry.common_sha256||common.clean_sha256!==contextualDigest(packet.bundle)||contextualDigest(common.binding)!==contextualDigest(binding))throw Error('MULTISOURCE_COMMON_INTEGRITY');
  const expected:Record<MultisourceAnnexRef['kind'],any>={C5I:packet.profiles.c5i,INEGI:packet.profiles.inegi,CONTEXTUAL:packet.profiles.contextual,WA5:packet.profiles.wa5};
  if(Object.values(expected).filter(Boolean).length!==registry.source_refs.length)throw Error('MULTISOURCE_REGISTRY_INCOMPLETE');
  for(const r of registry.source_refs){
    await checkpoint(custodians);const exportId=r.reference.slice(r.reference.indexOf(':')+1);let body:any,actual:string[];
    if(r.kind==='C5I'){actual=[await d.stores.c5i.custodian(input.projectId,exportId)];}
    else actual=await (r.kind==='INEGI'?d.stores.inegi:r.kind==='CONTEXTUAL'?d.stores.contextual:d.stores.wa5).custodians(input.projectId,exportId);
    if(contextualDigest([...actual].sort())!==contextualDigest([...r.custodians].sort()))throw Error('MULTISOURCE_CUSTODY_MISMATCH');await checkpoint(actual);
    if(r.kind==='C5I'){body=await d.stores.c5i.read(input.projectId,exportId);assertC5iBacking(body);}
    else if(r.kind==='INEGI'){body=await d.stores.inegi.read(input.projectId,exportId);assertInegiBacking(body);}
    else if(r.kind==='CONTEXTUAL'){body=await d.stores.contextual.read(input.projectId,exportId);assertContextualBacking(body);}
    else{body=await d.stores.wa5.read(input.projectId,exportId);assertWaInstitutionalBacking(body);}
    const profile=expected[r.kind];if(!profile||profile.technical_annex_ref!==r.reference||body.project_id!==input.projectId||body.export_id!==exportId||body.common_annex_ref!==registry.common_annex_ref||body.common_clean_sha256!==contextualDigest(packet.bundle)||body.summary_sha256!==contextualDigest(profile)||contextualDigest(body)!==r.sha256||contextualDigest(body.binding)!==contextualDigest(binding))throw Error('MULTISOURCE_SOURCE_INTEGRITY');
  }
  await checkpoint(custodians);return packet; // No registry body, originals, private digests or transport credentials.
}
