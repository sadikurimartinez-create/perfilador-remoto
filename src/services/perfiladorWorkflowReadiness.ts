import {projectPersistedInstitutionalInputs} from '@/utils/institutionalReportInputProjection';
import 'server-only';
import {getInstitutionalAdminDb} from '@/lib/firebaseAdmin';
import {authorizeInstitutionalProjectAccess} from './institutionalProjectAccessService';
import {materializePerfiladorContextObservations} from './perfiladorContextObservation';
import {buildWorkflowReference,materializeWorkflowReferences,isWorkflowReference,workflowHash} from './perfiladorWorkflowMinimum';
import {PERFILADOR_FLOW_STEPS,type PerfiladorFlowStep} from '@/utils/perfiladorWorkflow';
import {isPerfiladorWorkflowStep,readinessStepForDomain,workflowPendingMessage,type WorkflowReadiness} from '@/utils/perfiladorWorkflowReadiness';
import {assessReportReadiness} from '@/utils/reportReadyGovernance';
import {photoReviewContext,ppcReviewDisplayStatus} from '@/utils/institutionalEvidenceReview';
import {normalizeInstitutionalBaseEvidence} from '@/utils/institutionalBaseEvidenceNormalizer';
import {isAnalysisObjective} from '@/types/analysisObjective';
import {readInstitutionalTaskingState} from './institutionalIntelligenceTasking';
const active=(v:any)=>v&&!v.deleted&&!v.lifecycleDeletionPending&&!v.replacedByInitialPhotoId;
const array=(v:any):any[]=>Array.isArray(v)?v:[];
const optional=new Set(['clock','capture','scince','denue','map','multimodal','incidence','gangs','cifa','saved']);
type Dependencies={database:typeof getInstitutionalAdminDb;authorize:typeof authorizeInstitutionalProjectAccess};
/** Transactional source reader: status checks never call a model or acquire provider data. */
async function readState(db:any,tx:any,projectId:string){
 const ref=db.doc('projects/'+projectId),snap=await tx.get(ref),root=snap.data();
 if(!root||root.deleted||root.lifecycleDeletionPending||root.estado==='ARCHIVADO'||root.status==='ARCHIVADO')throw Error('WORKFLOW_PROJECT_UNAVAILABLE');
 const collections=['photos','documents','assistantAnalyses','geoint_temporal_comparisons','workflow_minimum_state','perfilador_flow_runs'];
 const rows=await Promise.all(collections.map(name=>tx.get(ref.collection(name))));
 const mapped=Object.fromEntries(rows.map((s:any,i)=>[collections[i],s.docs.map((d:any)=>({...d.data(),id:d.id}))]));
 const head=(await tx.get(ref.collection('analysis_objective_state').doc('current'))).data();let objective=null;
 if(head){if(head.projectId!==projectId||!Number.isInteger(head.version)||head.version<1||head.objectiveId!=='analysis-objective-v'+head.version)throw Error('WORKFLOW_OBJECTIVE_INVALID');objective=(await tx.get(ref.collection('analysis_objective_versions').doc(head.objectiveId))).data();if(!isAnalysisObjective(objective,projectId)||objective.version!==head.version)throw Error('WORKFLOW_OBJECTIVE_INVALID');const {contentSha256,...body}=objective;if(workflowHash(body)!==contentSha256)throw Error('WORKFLOW_OBJECTIVE_INVALID');}
 const adapter={doc:(path:string)=>({get:()=>tx.get(db.doc(path))})},sources=new Map<string,any>([...mapped.photos.map((v:any)=>['photos/'+v.id,v] as [string,any]),...mapped.documents.map((v:any)=>['documents/'+v.id,v] as [string,any])]);
 // Keep the exact stored source (including whether it had an id) for seal verification.
 for(let i=0;i<2;i++)for(const d of rows[i].docs)sources.set(collections[i]+'/'+d.id,d.data());
 let project:any={...root,id:projectId,analysisObjective:objective,album:mapped.photos.filter(active),documents:mapped.documents.filter(active)};
 project=await materializePerfiladorContextObservations(projectId,project,adapter,sources);
 project=projectPersistedInstitutionalInputs(project).project;
 project=await materializeWorkflowReferences(projectId,project,adapter);
 const normalized=project.album.map((v:any)=>({...v,...normalizeInstitutionalBaseEvidence({...v,expedienteId:projectId,geographyId:v.geographyId??project.canonicalGeography?.geographyId,geographyType:project.canonicalGeography?.type,legacy:!v.traceabilityId||!v.sourceEvidenceId}).fields}));
  const tasking=await readInstitutionalTaskingState(projectId,db,r=>tx.get(r));
  return {ref,root,project:{...project,album:normalized},mapped,tasking};
}
function describe(projectId:string,state:Awaited<ReturnType<typeof readState>>,writable:boolean):WorkflowReadiness{
 const {project,mapped,root,tasking}=state,assessment=assessReportReadiness(project,{automaticPerfilador:true}),pending:Record<string,string[]>={};
 const add=(step:string,text:string)=>{(pending[step]??=[]).push(text);};
 if(tasking.status!=='CURRENT')add('objective','Confirma un encargo vigente con pregunta, geografía y audiencia.');
 for(const reason of [...assessment.blockingReasons,...assessment.unresolvedItems]){if(reason.code==='SUPPORTED_ANALYSIS_MISSING'&&!assessment.analysisReady&&project.approvedFindingRefs?.some((v:any)=>v.schemaVersion==='PERFILADOR_CONTEXT_OBSERVATION_V1'))continue;add(readinessStepForDomain(reason.domain),workflowPendingMessage(reason.domain));}
 for(const d of project.documents)if(photoReviewContext(d).length<10)add('capture','Contextualiza cada archivo adicional antes de integrarlo.');
 for(const p of project.album)if(photoReviewContext(p).length<10||ppcReviewDisplayStatus(p)!=='APPROVED')add('album','Guarda el contexto y confirma cada imagen que integrarás al informe.');
 if(!project.album.length&&!project.documents.length)add('album','Carga y contextualiza al menos una evidencia.');
 const ownOutputs=array(project.analysisOutputs).filter(v=>!isWorkflowReference(v));
 const fields:Record<PerfiladorFlowStep,unknown>={
  geography:{canonicalGeography:root.canonicalGeography??null,photos:mapped.photos.map((v:any)=>({id:v.id,territorialRef:v.territorialRef??null,deleted:v.deleted??false,replacedBy:v.replacedByInitialPhotoId??null,sha:v.initialCaptureSha256??v.sha256??null,reference:v.previewUrl??v.url??null}))},
  clock:mapped.geoint_temporal_comparisons,capture:mapped.documents,album:{photos:mapped.photos,observations:project.approvedFindingRefs??[],evidence:root.evidence??[],findings:root.findings??[],approvedFindings:root.approvedFindings??[],analysisOutputs:ownOutputs},
   objective:{purpose:project.analysisObjective??root.hypothesisRecord??root.hypothesis??null,tasking:tasking.current?{ref:tasking.current.id,version:tasking.current.version,hash:tasking.current.content_sha256,status:tasking.status}:null},
  scince:{snapshot:root.iaAnalysis?.scinceCanonicalSnapshot??null,incorporation:root.iaAnalysis?.scinceCanonicalIncorporation??null},denue:root.denueContextRef??root.denuePois??null,map:root.mapObservations??null,
  multimodal:mapped.assistantAnalyses.filter((v:any)=>v.origin==='PERFILADOR_MULTIMODAL_SWEEP'),incidence:root.crimeIncidenceExportContract??root.iaAnalysis?.crimeIncidenceExportContract??null,gangs:root.perfiladorPandillasCross??null,cifa:mapped.assistantAnalyses.filter((v:any)=>v.origin==='PERFILADOR_CIFA_SWEEP'),report:{analysisOutputs:ownOutputs,documentGovernance:root.documentGovernance??null},saved:root.officialReports??null,
 };
 for(const step of ['scince','denue','incidence','gangs','cifa','clock','multimodal'] as const)fields[step]={source:fields[step],analyses:mapped.perfilador_flow_runs.filter((v:any)=>v.stage===step)};
 const prefix:any[]=[];
 const steps=PERFILADOR_FLOW_STEPS.map(({id})=>{prefix.push([id,fields[id]]);const basis=workflowHash({schema:'PERFILADOR_WORKFLOW_MINIMUM_V1',projectId,prefix}),head=mapped.workflow_minimum_state.find((v:any)=>v.id===id),messages=[...new Set(pending[id]??[])];return {step:id,basis,pending:messages,canConfirm:messages.length===0,confirmed:head?.basis===basis&&head?.projectId===projectId,confirmedAt:head?.basis===basis?head.confirmedAt:undefined,confirmedBy:head?.basis===basis?head.actorName:undefined,optional:optional.has(id),resultCount:Array.isArray(fields[id])?(fields[id] as any[]).length:fields[id]===null?0:1};});
 if(!assessment.readyForInstitutionalReport||tasking.status!=='CURRENT'){const report=steps.find(v=>v.step==='report')!;report.pending=['Completa los requisitos señalados en las pestañas anteriores.'];report.canConfirm=false;}
 return {projectId,writable,steps,reportReady:assessment.readyForInstitutionalReport&&tasking.status==='CURRENT',contextVersions:[...mapped.photos.filter(active).map((v:any)=>({locator:'PHOTO/'+v.id,sha256:workflowHash(photoReviewContext(v))})),...mapped.documents.filter(active).map((v:any)=>({locator:'DOCUMENT_PHOTO/'+v.id,sha256:workflowHash(photoReviewContext(v))}))]};
}
export async function executePerfiladorWorkflowReadiness(input:{projectId:string;session:unknown;operation:'READ'|'CONFIRM';step?:unknown;basis?:unknown},overrides:Partial<Dependencies>={}):Promise<WorkflowReadiness>{
 const deps={database:getInstitutionalAdminDb,authorize:authorizeInstitutionalProjectAccess,...overrides},access=await deps.authorize({projectId:input.projectId,sessionToken:input.session,action:input.operation==='READ'?'READ':'WRITE'});
 if(!access.allowed)throw Error('WORKFLOW_ACCESS_DENIED');
 if(input.operation==='CONFIRM'&&(!isPerfiladorWorkflowStep(input.step)||typeof input.basis!=='string'||!/^[a-f0-9]{64}$/.test(input.basis)))throw Error('WORKFLOW_INPUT_INVALID');
 const writable=input.operation==='CONFIRM'||(await deps.authorize({projectId:access.projectId,sessionToken:input.session,action:'WRITE'})).allowed;
 const db=deps.database();
 return db.runTransaction(async tx=>{
  const state=await readState(db,tx,access.projectId),editable=writable&&!['CERRADO','EN REVISIÓN'].includes(state.root.estado),status=describe(access.projectId,state,editable);
  if(input.operation==='READ')return status;
  if(!editable)throw Error('WORKFLOW_READ_ONLY');
  const step=status.steps.find(v=>v.step===input.step)!;
  if(step.basis!==input.basis)throw Error('WORKFLOW_SOURCE_CHANGED');if(!step.canConfirm)throw Error('WORKFLOW_MINIMUM_PENDING');
  const at=new Date().toISOString(),actor=access.actor,receiptId=input.step+'-'+workflowHash([step.basis,actor.institutionalUserId]),journal=state.ref.collection('workflow_minimum_confirmations').doc(receiptId),prior:any=await tx.get(journal);
  let binding:any=null,bindingRef:any=null,existingBinding:any=null;
  if(input.step==='album'&&state.project.approvedFindingRefs?.some((v:any)=>v.schemaVersion==='PERFILADOR_CONTEXT_OBSERVATION_V1'&&v.usedInReport!==false)){
   binding=buildWorkflowReference(access.projectId,state.project,actor,at);bindingRef=state.ref.collection('workflow_reference_bindings').doc(binding.id);existingBinding=(await tx.get(bindingRef) as any).data();
   if(existingBinding&&(existingBinding.projectId!==access.projectId||existingBinding.basisHash!==binding.basisHash||existingBinding.outputHash!==workflowHash(existingBinding.output)))throw Error('WORKFLOW_BINDING_INVALID');
  }
  // Recheck authorization immediately before committing; no client identity is trusted.
  const fresh=await deps.authorize({projectId:access.projectId,sessionToken:input.session,action:'WRITE'});if(!fresh.allowed||fresh.actor.institutionalUserId!==actor.institutionalUserId||fresh.actor.role!==actor.role)throw Error('WORKFLOW_ACCESS_DENIED');
  const receipt={schema:'PERFILADOR_WORKFLOW_MINIMUM_V1',projectId:access.projectId,step:input.step,basis:step.basis,actorId:actor.institutionalUserId,actorName:actor.username,confirmedAt:at,mode:'AVAILABLE_MINIMUM_CONFIRMED',scanCompletedClaim:false};
  const saved=prior.exists?prior.data()!:receipt;
  if(!prior.exists)tx.create(journal,receipt);
  tx.set(state.ref.collection('workflow_minimum_state').doc(input.step as string),saved);
  if(binding){const trusted=existingBinding??binding;if(!existingBinding)tx.create(bindingRef,binding);const outputs=[...array(state.project.analysisOutputs).filter(v=>!isWorkflowReference(v)),trusted.output];tx.update(state.ref,{analysisOutputs:outputs,...(state.root.iaAnalysis&&Array.isArray(state.root.iaAnalysis.analysisOutputs)?{iaAnalysis:{...state.root.iaAnalysis,analysisOutputs:outputs}}:{})});state.project.analysisOutputs=outputs;}
  const after=describe(access.projectId,state,editable);
  return {...after,steps:after.steps.map(v=>v.step===input.step?{...v,confirmed:true,confirmedAt:saved.confirmedAt,confirmedBy:saved.actorName}:v)};
 });
}
