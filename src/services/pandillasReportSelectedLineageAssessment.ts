import 'server-only';
import {validateLineage,type CanonicalLineageNode} from '@/utils/evidenceLineage';
import type {ReviewedInputRef} from '@/modules/pandillas/pandillasReportReviewedInputContract';
import type {OriginalFileCheck} from './pandillasReportOriginalFileVerificationService';
type Item={reference:ReviewedInputRef;record:any};
/** Selected-record reference checks only. An internally consistent graph does
 * not establish truth, source authority, geographic admission or report approval. */
export function assessSelectedReportLineage(items:Item[],files:OriginalFileCheck[]){
 const verified=files.filter(f=>f.status==='VERIFIED_ORIGINAL_BYTES'),owners=new Map<string,Item[]>();
 for(const item of items.filter(i=>i.reference.source!=='STREETVIEW_FINDING')){
  for(const id of new Set([item.reference.id,item.record.evidenceId,item.record.multimodalEvidence?.evidenceId].filter((v):v is string=>typeof v==='string'&&!!v.trim()))){owners.set(id,[...(owners.get(id)??[]),item]);}
 }
 const assessed=items.map(item=>{
   const nodes=item.record.lineage??item.record.multimodalEvidence?.lineage;
   if(!Array.isArray(nodes)||!nodes.length)return {reference:item.reference,status:'LINEAGE_MISSING' as const,unresolvedEvidenceIds:[] as string[]};
   try{
    if(nodes.length>128||nodes.some(n=>!n||typeof n.id!=='string'||!n.id.trim()||n.id.length>2000||!['GEOGRAPHY','SOURCE','EVIDENCE','FINDING','INFERENCE','ANALYSIS','CONCLUSION'].includes(n.type)
     ||['supportingEvidenceIds','derivedFromFindingIds','supportingFindingIds','supportingInferenceIds','supportingAnalysisIds'].some(k=>n[k]!==undefined&&(!Array.isArray(n[k])||n[k].length>50||n[k].some((v:unknown)=>typeof v!=='string'||!v.trim()||v.length>2000)))))throw Error();
    if(new Set(nodes.map(n=>n.id)).size!==nodes.length)throw Error();
    const graph=validateLineage(nodes as CanonicalLineageNode[]),evidence=nodes.filter(n=>n.type==='EVIDENCE'),unresolvedEvidenceIds=evidence.map(n=>typeof n.evidenceId==='string'&&n.evidenceId?n.evidenceId:n.id).filter(id=>{
     const matches=owners.get(id)??[];return matches.length!==1||!verified.some(f=>f.reference.id===matches[0].reference.id&&f.reference.source===matches[0].reference.source);
    });
    const ownId=item.reference.source==='STREETVIEW_FINDING'?(item.record.findingId??item.reference.id):(item.record.evidenceId??item.record.multimodalEvidence?.evidenceId??item.reference.id),ownType=item.reference.source==='STREETVIEW_FINDING'?'FINDING':'EVIDENCE';
    const own=nodes.filter(n=>n.type===ownType&&(n[ownType==='FINDING'?'findingId':'evidenceId']??n.id)===ownId);
    if(own.length>1)throw Error();
    return {reference:item.reference,status:graph.status!=='SUPPORTED'?'LINEAGE_GRAPH_UNSUPPORTED' as const:!own.length?'RECORD_NODE_MISSING' as const:!evidence.length||unresolvedEvidenceIds.length?'SELECTED_EVIDENCE_UNRESOLVED' as const:'SELECTED_EVIDENCE_LINKS_MATCH' as const,unresolvedEvidenceIds:[...new Set(unresolvedEvidenceIds)]};
   }catch{return {reference:item.reference,status:'LINEAGE_INVALID' as const,unresolvedEvidenceIds:[] as string[]};}
  });
 const findingSupportChecks=items.filter(i=>i.reference.source==='STREETVIEW_FINDING').map(item=>{
  type Link={declaredEvidenceId:string;reference:ReviewedInputRef;sha256:string;generation:string};
  const result=(status:'MATCHED_SELECTED_ORIGINALS'|'LINEAGE_NOT_RESOLVED'|'DECLARED_SUPPORT_CONFLICT',links:Link[]=[])=>({reference:item.reference,status,links,distinctVerifiedByteHashes:new Set(links.map(l=>l.sha256)).size,independentEvents:null});
  const assessment=assessed.find(a=>a.reference===item.reference);
  if(assessment?.status!=='SELECTED_EVIDENCE_LINKS_MATCH')return result('LINEAGE_NOT_RESOLVED');
  const nodes=item.record.lineage??item.record.multimodalEvidence?.lineage,ownId=item.record.findingId??item.reference.id,
   own=nodes.find((n:any)=>n.type==='FINDING'&&(n.findingId??n.id)===ownId),ids=own.supportingEvidenceIds as string[];
  const resolve=(id:string)=>{const matches=[...(owners.get(id)??[])];
   for(const n of nodes.filter((n:any)=>n.type==='EVIDENCE'&&(n.id===id||n.evidenceId===id)))matches.push(...(owners.get(n.evidenceId??n.id)??[]));
   const unique=new Map(matches.map(i=>[i.reference.source+':'+i.reference.id,i]));return unique.size===1?[...unique.values()][0]:null;};
  const key=(id:string)=>{const match=resolve(id);return match?match.reference.source+':'+match.reference.id:null;};
  if(ids.some(id=>!key(id)))return result('LINEAGE_NOT_RESOLVED');
  const expected=new Set(ids.map(key));
  // Stored native support must agree with the reviewed graph. Neither is repaired
  // or silently substituted when the two declarations differ.
  const explicit=item.record.supportingEvidenceIds;
  if(explicit!==undefined&&(!Array.isArray(explicit)||explicit.length>50||explicit.some((id:unknown)=>typeof id!=='string'||!id.trim())
   ||new Set(explicit.map(key)).size!==expected.size||explicit.some((id:string)=>!key(id)||!expected.has(key(id)))))return result('DECLARED_SUPPORT_CONFLICT');
  for(const field of ['sourceEvidenceId','evidenciaId']){const id=item.record[field];if(id!=null&&(typeof id!=='string'||!key(id)||!expected.has(key(id))))return result('DECLARED_SUPPORT_CONFLICT');}
  const seen=new Set<string>(),links:Link[]=[];
  for(const id of ids){const owner=resolve(id)!,identity=key(id)!;if(seen.has(identity))continue;seen.add(identity);
   const file=verified.find(f=>f.reference.id===owner.reference.id&&f.reference.source===owner.reference.source)!;
   links.push({declaredEvidenceId:id,reference:owner.reference,sha256:file.sha256,generation:file.generation});}
  return result('MATCHED_SELECTED_ORIGINALS',links);
 });
 return {schemaVersion:'PANDILLAS_SELECTED_LINEAGE_CHECKS_V1' as const,scope:'SELECTED_REVIEWED_INPUTS_ONLY' as const,
  items:assessed,findingSupportChecks,geographyAuthorityVerified:false as const,factualValidationPerformed:false as const,reportEligibilityAssessed:false as const,publicationAllowed:false as const};
}
