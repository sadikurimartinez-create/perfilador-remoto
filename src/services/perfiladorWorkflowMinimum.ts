import 'server-only';
import {createHash} from 'crypto';
import {canonicalSemanticValue} from '@/utils/institutionalDocumentSemanticIntegrity';
import {createInstitutionalReviewedAnalysisOutput,compactReportAnalysisOutput} from '@/utils/aiAnalysisGovernance';
import {PERFILADOR_CONTEXT_OBSERVATION_SCHEMA} from './perfiladorContextObservation';
export const WORKFLOW_REFERENCE_SCHEMA='PERFILADOR_MINIMUM_REFERENCE_BINDING_V1';
export const workflowHash=(value:unknown)=>createHash('sha256').update(canonicalSemanticValue(value)).digest('hex');
export const isWorkflowReference=(v:any)=>v?.provenance?.schema===WORKFLOW_REFERENCE_SCHEMA||/^workflow-analysis-[a-f0-9]{64}$/.test(v?.outputId??'');
export function workflowReferenceBasis(project:any){
 return {geography:project.canonicalGeography??null,observations:(project.approvedFindingRefs??[]).filter((v:any)=>v?.schemaVersion===PERFILADOR_CONTEXT_OBSERVATION_SCHEMA&&v.usedInReport!==false).map((v:any)=>({findingId:v.findingId,sourceEvidenceId:v.sourceEvidenceId,sourceReviewSealId:v.sourceReviewSealId,sourceMetadataHash:v.sourceMetadataHash})).sort((a:any,b:any)=>a.findingId.localeCompare(b.findingId))};
}
export function buildWorkflowReference(projectId:string,project:any,actor:any,at:string){
 const basis=workflowReferenceBasis(project);if(!basis.observations.length)throw Error('WORKFLOW_ALBUM_CONTEXT_REQUIRED');
 const basisHash=workflowHash(basis),id='workflow-analysis-'+basisHash;
 const output:any=createInstitutionalReviewedAnalysisOutput({projectId,geographyId:project.canonicalGeography.geographyId,geographyType:project.canonicalGeography.type,evidenceIds:basis.observations.map((v:any)=>v.sourceEvidenceId),findingIds:basis.observations.map((v:any)=>v.findingId),validatedAt:at,generatedAt:at,validatedBy:{id:actor.institutionalUserId,uid:'user:'+actor.institutionalUserId,name:actor.username,role:actor.role},sourceReferences:['projects/'+projectId+'/workflow_reference_bindings/'+id],limitations:['Vinculación humana de evidencias y contextos confirmados. No representa un barrido ni una conclusión generada por IA.']});
 output.outputId=id;output.lineage=output.lineage.map((n:any)=>n.type==='ANALYSIS'?{...n,id,analysisId:id}:n);output.provenance={schema:WORKFLOW_REFERENCE_SCHEMA,basisHash,sourceStep:'report'};
 const compact=compactReportAnalysisOutput(output);return {id,basisHash,basis,output:compact,outputHash:workflowHash(compact),projectId,actorId:actor.institutionalUserId,confirmedAt:at};
}
/** Only the immutable server journal and current sealed observations admit this derived reference. */
export async function materializeWorkflowReferences(projectId:string,project:any,db:any){
 if(!(project.analysisOutputs??[]).some(isWorkflowReference)&&!(project.iaAnalysis?.analysisOutputs??[]).some(isWorkflowReference))return project;
 const basisHash=workflowHash(workflowReferenceBasis(project)),outputs:any[]=[];
 for(const value of project.analysisOutputs??[]){if(!isWorkflowReference(value)){outputs.push(value);continue;}
  const id=value.outputId;if(!/^workflow-analysis-[a-f0-9]{64}$/.test(id??'')||value.usedInReport===false)continue;
  const stored=(await db.doc('projects/'+projectId+'/workflow_reference_bindings/'+id).get()).data();
  if(stored?.projectId===projectId&&stored.id===id&&stored.basisHash===basisHash&&workflowHash(stored.basis)===basisHash&&stored.outputHash===workflowHash(stored.output)&&stored.outputHash===workflowHash(value)&&stored.actorId===value.validatedBy?.id&&stored.confirmedAt===value.validatedAt)outputs.push(value);
 }
 const nested=project.iaAnalysis?.analysisOutputs;
 return {...project,analysisOutputs:outputs,...(Array.isArray(nested)?{iaAnalysis:{...project.iaAnalysis,analysisOutputs:nested.filter((v:any)=>!isWorkflowReference(v)||outputs.some(o=>o.outputId===v.outputId&&workflowHash(o)===workflowHash(v)))}}:{})};
}

