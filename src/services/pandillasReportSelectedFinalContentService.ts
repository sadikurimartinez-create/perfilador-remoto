import 'server-only';
import {createHash} from 'crypto';
import {createPandillasReportFinalSourceService} from './pandillasReportFinalSourceService';
import {createPandillasReportSelectedFinalBindingService} from './pandillasReportSelectedFinalBindingService';
import type {assessSelectedInstitutionalContracts} from './pandillasReportSelectedInstitutionalContracts';

/** Server-only content selection from one authorized snapshot. Never shallow-copy
 * a whole-project input with its old analyses, narrative, maps or readiness into
 * a selected report: dependent models must be rebuilt for the selected scope. */
export function createPandillasReportSelectedFinalContentService(overrides:Partial<{
 finalSource:Pick<ReturnType<typeof createPandillasReportFinalSourceService>,'prepare'>;
}>={}){
 const finalSource=overrides.finalSource??createPandillasReportFinalSourceService();
 return {async prepare(token:unknown,projectId:string,version:number,actorId:string,assessment:ReturnType<typeof assessSelectedInstitutionalContracts>,analysisIds:string[]=[]){try{
  if(!Array.isArray(analysisIds)||analysisIds.length>10||new Set(analysisIds).size!==analysisIds.length||analysisIds.some(id=>typeof id!=='string'||!id.trim()||id!==id.trim()||id.length>1500))throw Error();
  const final=await finalSource.prepare(token,projectId,version,actorId,{includeNativeReviewSources:true});
  // Reuse precisely this snapshot for native/final correspondence, not a second
  // independently resolved project that could have changed between reads.
  const binding=await createPandillasReportSelectedFinalBindingService({finalSource:{prepare:async()=>final}}).inspect(token,projectId,version,actorId,assessment);
  if(final.status!=='BOUND_FOR_GOVERNED_GENERATION'||!binding.allMatchedExistingEligibleInput)throw Error();
  const evidence:any[]=[],findings:any[]=[],entries:Array<{reference:{source:string;id:string};kind:'EVIDENCE'|'FINDING';nativeId:string}>=[];
  for(const item of binding.items){
   if(item.status==='MATCHED_EXISTING_ELIGIBLE_EVIDENCE'){
    const rows=final.input.evidence.filter(row=>row.id===item.reference.id);if(rows.length!==1)throw Error();
    evidence.push(structuredClone(rows[0]));entries.push({reference:{...item.reference},kind:'EVIDENCE',nativeId:rows[0].id});
   }else if(item.status==='MATCHED_EXISTING_ELIGIBLE_FINDING'){
    const native=final.source.nativeReviewSources?.streetviewFindings.filter(row=>row.locatorId===item.reference.id);
    if(native?.length!==1)throw Error();const id=native[0].record.findingId;
    const rows=final.input.findings.filter(row=>row.findingId===id);if(rows.length!==1)throw Error();
    findings.push(structuredClone(rows[0]));entries.push({reference:{...item.reference},kind:'FINDING',nativeId:id});
   }else throw Error();
  }
  // Distinct locators must not silently count the same final record twice.
  if(new Set(entries.map(e=>e.kind+':'+e.nativeId)).size!==entries.length)throw Error();
  const evidenceIds=new Set(evidence.flatMap(r=>[r.id,r.evidenceId].filter(Boolean))),findingIds=new Set(findings.map(r=>r.findingId));
  const analyses=analysisIds.map(id=>{
   const rows=(final.input.analyses??[]).filter(r=>(r.analysisId??r.id??r.outputId)===id);if(rows.length!==1)throw Error();
   const record=rows[0],eligibility=record.publicationEligibility,refs=eligibility?.lineageRefs;
   if(!['ELIGIBLE','ELIGIBLE_WITH_DISCLOSURE'].includes(eligibility?.eligibility)||eligibility.role!=='ANALYSIS'
    ||!Array.isArray(refs?.evidenceIds)||!Array.isArray(refs?.findingIds)||!refs.findingIds.length
    ||refs.evidenceIds.some((ref:unknown)=>!evidenceIds.has(ref))||refs.findingIds.some((ref:unknown)=>!findingIds.has(ref))
    ||!Array.isArray(refs.analysisIds)||refs.analysisIds.some((ref:unknown)=>ref!==id)||!Array.isArray(refs.conclusionIds)||refs.conclusionIds.length)throw Error();
   return structuredClone(record);
  });
  const project=final.source.project;
  const reportContext={projectId,canonicalGeography:structuredClone(project.canonicalGeography??null),canonicalHypothesis:structuredClone(project.canonicalHypothesis??null),
   projectName:typeof project.nombre==='string'?project.nombre:projectId,numeroExpediente:typeof project.numeroExpediente==='string'?project.numeroExpediente:undefined,...(project.documentGovernance?{documentGovernance:structuredClone(project.documentGovernance)}:{})};
  const fingerprint=createHash('sha256').update(JSON.stringify([projectId,version,entries,evidence,findings,analyses,reportContext])).digest('hex');
  await final.revalidate();
  return {schemaVersion:'PANDILLAS_SELECTED_FINAL_CONTENT_V1' as const,scope:'SELECTED_EXISTING_FINAL_INPUTS_ONLY' as const,
   projectId,draftVersion:version,entries,evidence,findings,analyses,reportContext,contentFingerprint:fingerprint,
   sourceAuthority:{sourceFingerprint:final.source.sourceFingerprint,actor:structuredClone(final.source.actor),action:final.source.action},
   dependentModelsRebuildRequired:true as const,canGenerate:false as const,newAdmissionsCreated:0 as const,
   certified:false as const,published:false as const,revalidate:final.revalidate};
 }catch{throw Error('REPORT_SELECTED_FINAL_CONTENT_UNAVAILABLE');}}};
}
