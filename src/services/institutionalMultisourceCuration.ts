import 'server-only';
import { CURATION_SOURCES, type CurationGap, type PipelineResult } from '@/types/sourceCuration';
import { multisourceBatch, type MultisourcePrepared, type MultisourcePackage, type EvidenceRelation, type MultisourceRegistry, type MultisourceAnnexRef } from '@/types/multisourceAnalyticalAssembly';
import { contextualBinding, contextualDigest, type ContextualPrepared, type ContextualBacking } from '@/types/contextualSourceCuration';
import type { C5iTechnicalBacking } from '@/types/c5iCuration';
import type { InegiTechnicalBacking, InegiPrepared } from '@/types/inegiCuration';
import type { WaInstitutionalBacking } from '@/types/wa5InstitutionalCuration';
import { createMultisourceCurationReaders, type MultisourceReaderConfiguration } from './multisourceCurationReaders';
import { executeInstitutionalAnalyticalCuration } from './institutionalAnalyticalCuration';
import { checkedTasking } from './institutionalIntelligenceTasking';
import { deliverInstitutionalMultisourcePackage, type MultisourceAuthority, type MultisourceStores } from './institutionalMultisourceDelivery';
import { curateSourceBatch, curationGap } from '@/utils/sourceCurationPipeline';
import { assertJointCapacity } from '@/utils/multisourceAnalyticalSafety';
import { projectC5iSummary } from '@/utils/c5iAnalyticalProjection';
import { projectInegiAnalyticalSummary } from '@/utils/inegiAnalyticalProjection';
import { projectContextualSummary } from '@/utils/contextualAnalyticalProjection';
import { buildWaOperationalSummary } from '@/utils/wa5OperationalTemporalSummary';
import { projectMultisourcePackage, COUNTING_UNITS } from '@/utils/multisourceAnalyticalProjection';
import { assertC5iBacking } from './c5iTechnicalAnnex';
import { assertInegiBacking, inegiCustodians } from './inegiTechnicalAnnex';
import { assertContextualBacking, contextualCustodians } from './contextualTechnicalAnnex';
import { assertWaInstitutionalBacking } from './wa5InstitutionalTechnicalAnnex';
import { assertMultisourceRegistry } from './multisourceTechnicalAnnex';
import { reconcileMultisourceGaps } from '@/utils/multisourceCurationAccounting';
import { c5iTime } from '@/utils/c5iCuration';

export type MultisourceExecutionDependencies=MultisourceAuthority&{configuration:MultisourceReaderConfiguration;stores:MultisourceStores;uuid:()=>string;relations:()=>Promise<EvidenceRelation[]>};
/** New internal entry only. Never invokes legacy report routes, models or a default live capability. */
export async function executeInstitutionalMultisourceCuration(input:{projectId:string;session:unknown},d:MultisourceExecutionDependencies){
  const access=await d.authorize({projectId:input.projectId,sessionToken:input.session,action:'GENERATE_REPORT'});if(!access.allowed||access.projectId!==input.projectId)throw Error('MULTISOURCE_ACCESS_DENIED');
  const t=checkedTasking(await d.tasking(access.projectId,input.session),access.projectId,d.now()),binding=contextualBinding(t),adapters=createMultisourceCurationReaders(t,input.session,d.configuration,d.authorize,d.now),failures:CurationGap[]=[],accepted:PipelineResult[]=[];
  const readers=adapters.map(a=>({...a.reader,read:async(task:typeof t)=>{
    try{const batch=await a.reader.read(task),pipeline=curateSourceBatch(batch,d.now());assertJointCapacity([...accepted,pipeline],failures);accepted.push(pipeline);return batch;}
    catch(error){const code=error instanceof Error?error.message:'';failures.push(curationGap(a.reader.source,code.includes('CAPACITY')?'CAPACITY_EXCEEDED':code.includes('ACCESS')?'ACCESS_DENIED':code.includes('STALE')||code.includes('CHANGED')?'SOURCE_STALE':code.includes('NOT_CONFIGURED')?'NOT_CONFIGURED':code.includes('TEMPORAL_BASIS')?'TEMPORAL_BASIS_UNSUPPORTED':'SOURCE_UNAVAILABLE'));throw Error('MULTISOURCE_SOURCE_UNAVAILABLE');}
  }}));
  const common=await executeInstitutionalAnalyticalCuration({...input,readers},{authorize:d.authorize,tasking:d.tasking,store:d.stores.common,now:d.now,uuid:d.uuid});
  const prepared=adapters.flatMap(a=>{const p=a.privateSnapshot();return p&&common.bundle.quantitative_summaries.some(s=>s.source===p.source)?[p]:[];});
  const entries=prepared.map(p=>({p,pipeline:curateSourceBatch(multisourceBatch(p),d.now())}));
  const checkpoint=async()=>{
    const a=await d.authorize({projectId:input.projectId,sessionToken:input.session,action:'GENERATE_REPORT'});if(!a.allowed||a.projectId!==access.projectId||a.actor.institutionalUserId!==access.actor.institutionalUserId||a.actor.role!==access.actor.role)throw Error('MULTISOURCE_ACCESS_CHANGED');
    const current=checkedTasking(await d.tasking(input.projectId,input.session),input.projectId,d.now());if(contextualDigest(contextualBinding(current))!==contextualDigest(binding))throw Error('MULTISOURCE_TASKING_CHANGED');
    for(const e of entries){const batch=multisourceBatch(e.p),s=await d.authorize({projectId:batch.capture.custodial_project_id,sessionToken:input.session,action:'READ'});if(!s.allowed||s.actor.institutionalUserId!==access.actor.institutionalUserId||s.actor.role!==access.actor.role||s.projectId!==batch.capture.custodial_project_id||!await adapters.find(a=>a.reader.source===e.p.source)!.reader.assertCurrent(batch.capture))throw Error('MULTISOURCE_SOURCE_CHANGED');}
  };
  await checkpoint();const profiles:MultisourcePackage['profiles']={c5i:null,inegi:null,contextual:null,wa5:null},refs:MultisourceAnnexRef[]=[];
  const base={project_id:input.projectId,actor_id:'user:'+access.actor.institutionalUserId,created_at:d.now().toISOString(),binding,common_annex_ref:common.bundle.technical_annex_ref,common_clean_sha256:contextualDigest(common.bundle)};
  const c=entries.find((e):e is {p:Extract<MultisourcePrepared,{source:'C5I'}>;pipeline:PipelineResult}=>e.p.source==='C5I');
  try{
    if(c){const id=d.uuid();profiles.c5i=projectC5iSummary(c.p.value,c.pipeline,t,common.bundle,'c5i-annex:'+id,d.now());const body:C5iTechnicalBacking={schema:'C5I_TECHNICAL_ANNEX_V1',export_id:id,...base,summary_sha256:contextualDigest(profiles.c5i),snapshot:c.p.value.snapshot,batch:c.p.value.batch,pipeline:c.pipeline,candidates:c.p.value.candidates};assertC5iBacking(body);await checkpoint();await d.stores.c5i.save(body);refs.push({kind:'C5I',reference:profiles.c5i.technical_annex_ref,sha256:contextualDigest(body),custodians:[body.snapshot.scope.custodial_project_id]});}
    const inegi=entries.filter(e=>e.p.source==='SCINCE'||e.p.source==='DENUE').map(e=>({prepared:e.p.value as InegiPrepared,pipeline:e.pipeline}));
    if(inegi.length){const id=d.uuid();profiles.inegi=projectInegiAnalyticalSummary(t,common.bundle,inegi,'inegi-annex:'+id);const body:InegiTechnicalBacking={schema:'INEGI_TECHNICAL_ANNEX_V1',export_id:id,...base,summary_sha256:contextualDigest(profiles.inegi),entries:inegi,source_gaps:[]};assertInegiBacking(body);await checkpoint();await d.stores.inegi.save(body);refs.push({kind:'INEGI',reference:profiles.inegi.technical_annex_ref,sha256:contextualDigest(body),custodians:inegiCustodians(body)});}
    const contextual=entries.filter(e=>['OSINT','FIELD','STREET_VIEW','PANDILLAS'].includes(e.p.source)).map(e=>({prepared:e.p.value as ContextualPrepared,pipeline:e.pipeline}));
    if(contextual.length){const id=d.uuid();profiles.contextual=projectContextualSummary(t,common.bundle,contextual.map(e=>e.prepared),'contextual-annex:'+id);const body:ContextualBacking={schema:'CONTEXTUAL_TECHNICAL_ANNEX_V1',export_id:id,...base,tasking:t,summary_sha256:contextualDigest(profiles.contextual),entries:contextual,source_gaps:[]};assertContextualBacking(body);await checkpoint();await d.stores.contextual.save(body);refs.push({kind:'CONTEXTUAL',reference:profiles.contextual.technical_annex_ref,sha256:contextualDigest(body),custodians:contextualCustodians(body)});}
    const wa=entries.find(e=>e.p.source==='WA5');
    if(wa&&wa.p.source==='WA5'){const id=d.uuid();profiles.wa5=buildWaOperationalSummary(wa.p.value,wa.pipeline,common.bundle,'wa5-institutional-annex:'+id);const body:WaInstitutionalBacking={schema:'WA5_INSTITUTIONAL_TECHNICAL_ANNEX_V1',export_id:id,...base,summary_sha256:contextualDigest(profiles.wa5),prepared:wa.p.value,pipeline:wa.pipeline};assertWaInstitutionalBacking(body);await checkpoint();await d.stores.wa5.save(body);refs.push({kind:'WA5',reference:profiles.wa5.technical_annex_ref,sha256:contextualDigest(body),custodians:[body.prepared.receipt.custodian]});}
    const ledger=CURATION_SOURCES.map(source=>{const s=common.bundle.quantitative_summaries.find(s=>s.source===source),requested=t.payload.collection_plan.some(p=>p.source===source),configured=adapters.some(a=>a.reader.source===source);return {source,state:s?'ACQUIRED' as const:!requested?'NOT_REQUESTED' as const:!configured||failures.some(g=>g.source===source&&g.code==='NOT_CONFIGURED')?'NOT_CONFIGURED' as const:common.bundle.intelligence_gaps.some(g=>g.source===source&&g.code==='ACCESS_DENIED')?'ACCESS_DENIED' as const:'UNAVAILABLE' as const,counting_unit:COUNTING_UNITS[source],admitted:s?.admitted??null};});
    const supplements:CurationGap[]=[...failures,...ledger.filter(l=>l.state==='NOT_CONFIGURED').map(l=>curationGap(l.source,'NOT_CONFIGURED')),...(profiles.contextual?.sections.flatMap(s=>s.gaps)??[]),...(profiles.wa5?.gaps??[])];
    if(c){const unknown=c.p.value.snapshot.rows.filter(r=>c5iTime(r).state!=='KNOWN').length;if(unknown)supplements.push(curationGap('C5I','HOUR_COVERAGE_LIMITED',unknown));if(c.p.value.candidates.length)supplements.push(curationGap('C5I','DUPLICATE_CANDIDATES_UNCONFIRMED',c.p.value.candidates.length));}
    const gaps=reconcileMultisourceGaps(common.bundle.intelligence_gaps,supplements);
    const packet=projectMultisourcePackage(common.bundle,profiles,ledger,await d.relations(),gaps);await checkpoint();
    const id=common.bundle.technical_annex_ref.slice('analytical-annex:'.length),generic=await d.stores.common.read(input.projectId,id);
    const registry:MultisourceRegistry={schema:'MULTISOURCE_TECHNICAL_REGISTRY_V1',export_id:id,project_id:input.projectId,actor_id:base.actor_id,created_at:base.created_at,binding,common_annex_ref:common.bundle.technical_annex_ref,common_sha256:contextualDigest(generic),package_sha256:contextualDigest(packet),source_refs:refs};assertMultisourceRegistry(registry);await d.stores.registry.save(registry);
    return {status:common.status,packet:await deliverInstitutionalMultisourcePackage({...input,packet},{...d,verifySources:checkpoint})};
  }catch{throw Error('MULTISOURCE_BACKING_OR_DELIVERY_FAILED');}
}
