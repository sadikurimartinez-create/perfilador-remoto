import {runBoundedOrderedAnalysis} from './perfiladorBoundedOrderedAnalysis';
import {prepareBoundedFlowContext,PERFILADOR_BOUNDED_INPUT_PROTOCOL} from './perfiladorBoundedContext';
import 'server-only';
import {getInstitutionalAdminDb} from '@/lib/firebaseAdmin';
import {authorizeInstitutionalProjectAccess} from './institutionalProjectAccessService';
import {readOrderedFlowContext,flowHash} from './perfiladorOrderedContext';
import {generatePerfiladorContext} from './perfiladorContextGeneration';
import {orderedBatches,parseOrderedAnalysis,orderedReportTextChunks,DENUE_PERTINENCE_METHOD,type BusinessRating} from '@/utils/perfiladorOrderedInputs';
import {PERFILADOR_FLOW_STEPS,type PerfiladorFlowStep} from '@/utils/perfiladorWorkflow';
import {resolvePerfiladorSweepGeography} from './perfiladorMultimodalSweep';
import {perfiladorInterestRadius} from '@/utils/perfiladorAnalysisArea';
export async function executeOrderedAnalysis(input:{projectId:string;stage:PerfiladorFlowStep;session:unknown;operation:'READ'|'ADVANCE'|'REVIEW';expectedCursor?:unknown;expectedFingerprint?:unknown;signal?:AbortSignal}){
 if(!['scince','denue','multimodal','incidence','gangs','cifa','report'].includes(input.stage)||!PERFILADOR_FLOW_STEPS.some(s=>s.id===input.stage))throw Error('FLOW_STAGE_INVALID');
 if(input.operation==='REVIEW'&&['multimodal','cifa','report'].includes(input.stage))throw Error('FLOW_PREPARATION_REVIEW_INVALID');
 const access=await authorizeInstitutionalProjectAccess({projectId:input.projectId,sessionToken:input.session,action:input.operation==='READ'?'READ':'WRITE'});if(!access.allowed)throw Error('FLOW_ACCESS_DENIED');
 if(input.operation!=='READ'&&['CERRADO','EN REVISIÓN'].includes(String(access.project.estado)))throw Error('FLOW_PROJECT_UNAVAILABLE');
 const context=await readOrderedFlowContext(access.projectId,input.stage),db=getInstitutionalAdminDb(),ref=db.doc('projects/'+access.projectId+'/perfilador_flow_runs/'+input.stage+'-'+context.fingerprint),head=db.doc('projects/'+access.projectId+'/perfilador_flow_state/'+input.stage);
 const stored=(await ref.get()).data(),existing=stored?.status==='COMPLETED'||stored?.preparationProtocol===PERFILADOR_BOUNDED_INPUT_PROTOCOL?stored:null,compact=prepareBoundedFlowContext(context);
 const assertRead=async()=>{const fresh=await authorizeInstitutionalProjectAccess({projectId:access.projectId,sessionToken:input.session,action:'READ'});if(!fresh.allowed||fresh.actor.institutionalUserId!==access.actor.institutionalUserId)throw Error('FLOW_ACCESS_DENIED');};
 const publicValue=(row:any,stale=false)=>({schema:'ORDERED_FLOW_ANALYSIS_V1',projectId:access.projectId,stage:input.stage,inputFingerprint:row?.inputFingerprint??context.fingerprint,stale,cursor:row?.cursor??0,totalBatches:row?.totalBatches??1,processedRecords:row?.processedRecords??0,totalRecords:row?.totalRecords??context.records.length,status:row?.status??'NOT_EXECUTED',summary:row?.summary??'',limitations:row?.limitations??[],top10:row?.top10??[],businesses:context.businesses,spatialPairs:context.spatialPairs,method:DENUE_PERTINENCE_METHOD,reviewStatus:row?.reviewStatus??'PENDING_HUMAN_REVIEW',model:row?.model??null,provider:row?.provider??null,updatedAt:row?.updatedAt??null,sourceStatuses:context.statuses,modelRequestBudget:row?.modelRequestBudget??{maximum:2,used:row?null:0,inputBytes:compact.inputBytes,externalProviderQueries:0},budgetReady:compact.withinBudget,legacyPreparationAvailable:Boolean(stored&&!existing)});
 if(input.stage==='multimodal'||input.stage==='report'){await assertRead();return {...publicValue({cursor:0,totalBatches:0,processedRecords:context.records.length,totalRecords:context.records.length,status:'COMPLETED',modelRequestBudget:{maximum:2,used:0,inputBytes:compact.inputBytes,externalProviderQueries:0},summary:input.stage==='report'?'Todas las fuentes guardadas preparadas; síntesis GEOINT pendiente de generación y revisión.':'Contexto preparado localmente; el contraste de imágenes está pendiente.'}),preparationMode:'LOCAL_SOURCES_NO_MODEL',objectiveAvailable:Boolean(context.purpose),inputBytes:compact.inputBytes,analyticalRows:compact.analyticalRows};}
 if(input.operation==='READ'){
  await assertRead();
  if(existing)return publicValue(existing);
  if(stored)return publicValue(null);
  const latest=(await head.get()).data();if(latest?.runId&&/^[a-z]+-[a-f0-9]{64}$/.test(latest.runId)){const old=(await db.doc('projects/'+access.projectId+'/perfilador_flow_runs/'+latest.runId).get()).data();if(old?.projectId===access.projectId&&old.stage===input.stage)return publicValue(old,true);}
  return publicValue(null);
 }
 if(input.operation==='REVIEW'){
  if(!existing||existing.status!=='COMPLETED'||input.expectedFingerprint!==context.fingerprint)throw Error('FLOW_INPUTS_CHANGED');
  const geo=resolvePerfiladorSweepGeography(access.project.canonicalGeography),hash=flowHash({projectId:access.projectId,stage:input.stage,input:context.fingerprint}),id=hash.slice(0,8)+'-'+hash.slice(8,12)+'-'+hash.slice(12,16)+'-'+hash.slice(16,20)+'-'+hash.slice(20,32),assistant=db.doc('projects/'+access.projectId+'/assistantAnalyses/'+id),now=new Date().toISOString();
  const summary=existing.summary+(input.stage==='denue'?'\n\nTop 10 de pertinencia respecto al objetivo (no es probabilidad delictiva):\n'+existing.top10.map((r:any)=>r.name+' · '+r.percent+'% · '+r.reason).join('\n'):'');
  const fresh=await readOrderedFlowContext(access.projectId,input.stage);if(fresh.fingerprint!==context.fingerprint)throw Error('FLOW_INPUTS_CHANGED');
  const permission=await authorizeInstitutionalProjectAccess({projectId:access.projectId,sessionToken:input.session,action:'WRITE'});if(!permission.allowed||permission.actor.institutionalUserId!==access.actor.institutionalUserId)throw Error('FLOW_ACCESS_DENIED');
  await db.runTransaction(async tx=>{const [row,parent,already]=await Promise.all([tx.get(ref),tx.get(db.doc('projects/'+access.projectId)),tx.get(assistant)]);const r=row.data(),p=parent.data();if(!r||r.status!=='COMPLETED'||!p||p.deleted||p.lifecycleDeletionPending||['ARCHIVADO','CERRADO','EN REVISIÓN'].includes(p.estado)||p.status==='ARCHIVADO')throw Error('FLOW_INPUTS_CHANGED');
   if(already.exists)return;
   if(!already.exists)tx.create(assistant,{version:'PERFILADOR_ASSISTANT_V1',id,projectId:access.projectId,actorId:access.actor.institutionalUserId,geographyFingerprint:geo.fingerprint,radiusMeters:perfiladorInterestRadius(access.project),provider:r.provider,model:r.model,governance:r.governance??null,generatedAt:r.updatedAt,reviewed:true,reviewedBy:access.actor.institutionalUserId,reviewedAt:now,inputText:'Síntesis del flujo ordenado '+input.stage,orderedFlowBinding:{schema:'ORDERED_FLOW_CONTEXT_V1',stage:input.stage,inputFingerprint:context.fingerprint,runId:ref.id},results:orderedReportTextChunks(summary).map(summary=>({taskId:'buscar_inteligencia',summary,entities:[],limitations:[...r.limitations,'Resultado de IA revisado por el analista. No acredita delitos ni responsabilidad por sí solo.',...(input.stage==='denue'?['Método de pertinencia '+DENUE_PERTINENCE_METHOD+': 50% objetivo, 30% contexto observado y 20% relación espacial; cada dimensión de 0 a 4.']:[])]}))});
   tx.update(ref,{reviewStatus:'HUMAN_REVIEWED',reviewedBy:access.actor.institutionalUserId,reviewedAt:now,assistantId:id});
   if(!already.exists)tx.create(db.doc('audit_logs/ordered-flow-review-'+hash),{action:'ORDERED_FLOW_ANALYSIS_REVIEWED',projectId:access.projectId,stage:input.stage,inputFingerprint:context.fingerprint,actorInstitutionalUserId:access.actor.institutionalUserId,createdAt:now});
  });
  const after=await readOrderedFlowContext(access.projectId,input.stage);await assertRead();return publicValue({...existing,reviewStatus:'HUMAN_REVIEWED'},after.fingerprint!==context.fingerprint);
 }
 if(!context.purpose)throw Error('FLOW_OBJECTIVE_REQUIRED');
 if((input.stage==='denue'&&context.statuses.denue!=='PERSISTED')||(input.stage==='scince'&&context.statuses.scince!=='CURRENT'))throw Error('FLOW_SOURCE_REQUIRED');
 if(['incidence','gangs'].includes(input.stage)&&context.statuses[input.stage]!=='PERSISTED')throw Error('FLOW_SOURCE_REQUIRED');
 if(!Number.isInteger(input.expectedCursor)||Number(input.expectedCursor)<0)throw Error('FLOW_CURSOR_INVALID');
 if(existing?.status==='COMPLETED')return {...publicValue(existing),reused:true};
 if(input.expectedCursor!==0)return publicValue(null);
 if(!context.records.length)throw Error('FLOW_NO_INPUTS');
 const saved=await runBoundedOrderedAnalysis({context,access,session:input.session,signal:input.signal,db,ref,head});
 await assertRead();const after=await readOrderedFlowContext(access.projectId,input.stage);return publicValue(saved,after.fingerprint!==context.fingerprint);
}
/** Internal query boundary: the purpose and all prior data must have a completed, current server synthesis. */
export async function requirePreparedOrderedContext(projectId:string,stage:'multimodal'|'cifa',expectedFingerprint?:unknown){
 const context=await readOrderedFlowContext(projectId,stage);if(expectedFingerprint!==undefined&&expectedFingerprint!==context.fingerprint)throw Error('FLOW_INPUTS_CHANGED');
 const run=(await getInstitutionalAdminDb().doc('projects/'+projectId+'/perfilador_flow_runs/'+stage+'-'+context.fingerprint).get()).data();
 if(!context.purpose||!run||run.projectId!==projectId||run.stage!==stage||run.inputFingerprint!==context.fingerprint||run.status!=='COMPLETED'||run.totalRecords!==context.records.length||run.processedRecords!==context.records.length||typeof run.summary!=='string'||!run.summary.trim())throw Error('FLOW_PREPARATION_REQUIRED');
 return{schema:'ORDERED_PREPARED_CONTEXT_V1' as const,projectId,stage,inputFingerprint:context.fingerprint,purpose:context.purpose,summary:run.summary,limitations:run.limitations,sourceIds:run.sourceIds,sourceStatuses:context.statuses,processedRecords:run.processedRecords,totalRecords:run.totalRecords,model:run.model,provider:run.provider};
}
