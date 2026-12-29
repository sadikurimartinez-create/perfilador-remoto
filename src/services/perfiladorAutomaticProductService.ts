import 'server-only';
import {randomUUID,createHash} from 'node:crypto';
import {gzipSync,gunzipSync} from 'node:zlib';
import {getInstitutionalAdminDb,getInstitutionalAdminBucket} from '@/lib/firebaseAdmin';
import {authorizeInstitutionalProjectAccess} from './institutionalProjectAccessService';
import {executePerfiladorWorkflowReadiness} from './perfiladorWorkflowReadiness';
import {readDirectMultimodalContext} from './perfiladorDirectMultimodalContext';
import {readInstitutionalTaskingState} from './institutionalIntelligenceTasking';
import {readStoredSweepImage,assertStoredSweepImagesCurrent} from './perfiladorStoredSweepImage';
import {preparePerfiladorMultimodalSweep,parsePerfiladorMultimodalResult} from './perfiladorMultimodalSweep';
import {generatePerfiladorMultimodalDraft} from './perfiladorMultimodalGeneration';
import {rssAnalyticalBacking,hydrateRssAnalyticalBacking} from './perfiladorRssCapture';
import {assertBoundedAnalyticalText} from './perfiladorBoundedContext';
import {prepareNativeCanonicalDigest} from '@/utils/canonicalSemanticDigest';
import {perfiladorInterestRadius} from '@/utils/perfiladorAnalysisArea';
import {DOCUMENT_CLASSIFICATION_CONTRACT_SHA256} from '@/utils/documentClassificationContract';
import {readNativeWaProductSource} from './perfiladorNativeWaSource';
import {AUTOMATIC_PRODUCT_CONTRACT,automaticProductHash,assertAutomaticProduct,type PerfiladorAutomaticProduct} from '@/utils/perfiladorAutomaticProductDocument';

export class AutomaticProductError extends Error {
 constructor(public code:string,public fields:Array<{field:string;code:string;message:string}>){super(code);}
}
type Dependencies={database:typeof getInstitutionalAdminDb;bucket:typeof getInstitutionalAdminBucket;authorize:typeof authorizeInstitutionalProjectAccess;
 readiness:typeof executePerfiladorWorkflowReadiness;context:typeof readDirectMultimodalContext;tasking:typeof readInstitutionalTaskingState;
 readImage:typeof readStoredSweepImage;checkImages:typeof assertStoredSweepImagesCurrent;generate:typeof generatePerfiladorMultimodalDraft;now:()=>number};
const defaults:Dependencies={database:getInstitutionalAdminDb,bucket:getInstitutionalAdminBucket,authorize:authorizeInstitutionalProjectAccess,readiness:executePerfiladorWorkflowReadiness,context:readDirectMultimodalContext,tasking:readInstitutionalTaskingState,readImage:readStoredSweepImage,checkImages:assertStoredSweepImagesCurrent,generate:generatePerfiladorMultimodalDraft,now:Date.now};
const digest=(b:Uint8Array)=>createHash('sha256').update(b).digest('hex');
const fieldIds:Record<string,string>={objective:'report-readiness-hypothesis',geography:'report-readiness-geography',album:'report-readiness-evidence',capture:'report-readiness-attachments',scince:'perfilador-step-scince',denue:'perfilador-step-denue',incidence:'perfilador-step-incidence',gangs:'perfilador-step-gangs',cifa:'perfilador-step-cifa'};
/** Saved modules are the sole source. No source plan, 4x4 selection, second
 * analyst acceptance, new sweeps, certification or delivery is synthesized. */
export async function prepareAutomaticPerfiladorProduct(projectId:string,session:unknown,project:any,overrides:Partial<Dependencies>&{allowGenerate?:boolean}={}):Promise<PerfiladorAutomaticProduct|null>{
 const d={...defaults,...overrides};await prepareNativeCanonicalDigest();
 const access=await d.authorize({projectId,sessionToken:session,action:'GENERATE_REPORT'});if(!access.allowed)throw Error('AUTOMATIC_PRODUCT_ACCESS_DENIED');
 const observe=async<T>(stage:string,work:()=>Promise<T>):Promise<T>=>{try{return await work();}catch(error){if(error instanceof Error)Object.assign(error,{automaticProductStage:stage});throw error;}};
 const [workflow,context,tasking]=await Promise.all([observe('WORKFLOW_READINESS',()=>d.readiness({projectId,session,operation:'READ'})),observe('SAVED_SOURCE_CONTEXT',()=>d.context(projectId,undefined,'report')),observe('CURRENT_TASKING',()=>d.tasking(projectId))]);
 const pending=workflow.steps.filter(s=>!['report','saved'].includes(s.step)).flatMap(s=>s.pending.map(message=>({field:fieldIds[s.step]??'perfilador-step-'+s.step,code:'MODULE_INCOMPLETE',message})));
 if(context.sourceStatuses?.cifa==='IN_PROGRESS')pending.push({field:'perfilador-step-cifa',code:'SOURCE_ACQUISITION_IN_PROGRESS',message:'Concluye el barrido de fuentes abiertas en curso antes de generar el informe.'});
 if(context.sourceStatuses?.wa5==='UNAVAILABLE')pending.push({field:'perfilador-step-cifa',code:'NATIVE_SOURCE_UNAVAILABLE',message:'No se pudo verificar la fuente de WhatsApp vinculada. Revisa su conexión antes de generar el informe; los registros existentes se conservan.'});
 for(const step of ['scince','denue','multimodal','incidence','gangs','cifa'] as const){const state=workflow.steps.find(s=>s.step===step),rows=context.aliasEvidence.filter(r=>r.step===step&&r.kind==='PERSISTED_SOURCE'&&!/excludedFromAnalyticalUse["\s:]+true/.test(r.text)),processed=['CURRENT','PERSISTED','SAVED_NATIVE_SOURCES','PERSISTED_PROPOSALS','PERSISTED_REVIEWED'].includes(context.sourceStatuses?.[step])||['PENDING_HUMAN_REVIEW','HUMAN_REVIEWED'].includes(context.sourceStatuses?.[step+'Analysis']);if(!rows.length&&!state?.confirmed&&!processed)pending.push({field:fieldIds[step]??'perfilador-step-'+step,code:'MODULE_NOT_COMPLETED',message:'Completa '+step+' o registra en ese módulo que no hay resultados aplicables. No se ejecutarán barridos al generar el informe.'});}
 if(tasking.status!=='CURRENT'||!tasking.current)pending.push({field:'report-readiness-hypothesis',code:'PLANNING_INCOMPLETE',message:'Guarda el objetivo y confirma la planeación vigente.'});
 if(pending.length){if(overrides.allowGenerate===false)return null;throw new AutomaticProductError('AUTOMATIC_PRODUCT_MODULES_INCOMPLETE',pending);}
 const id=automaticProductHash({contract:AUTOMATIC_PRODUCT_CONTRACT,documentContract:DOCUMENT_CLASSIFICATION_CONTRACT_SHA256,inputFingerprint:context.inputFingerprint}),db=d.database(),ref=db.doc('projects/'+projectId+'/automatic_report_products/'+id),bucket=d.bucket(),owner=randomUUID();
 const checkpoint=async()=>{const fresh=await d.authorize({projectId,sessionToken:session,action:'GENERATE_REPORT'});if(!fresh.allowed||fresh.actor.institutionalUserId!==access.actor.institutionalUserId)throw Error('AUTOMATIC_PRODUCT_ACCESS_DENIED');await d.context(projectId,context.inputFingerprint,'report');};
 if(overrides.allowGenerate===false&&(await ref.get()).data()?.status!=='GENERATED')return null;
 const reservation=await db.runTransaction(async tx=>{const saved=(await tx.get(ref)).data();if(saved?.status==='GENERATED')return saved;if(overrides.allowGenerate===false)throw Error('AUTOMATIC_PRODUCT_CACHE_CHANGED');if(saved?.status==='GENERATING'&&saved.leaseUntil>d.now())throw new AutomaticProductError('AUTOMATIC_PRODUCT_IN_PROGRESS',[{field:'institutional-report-downloads',code:'PROCESSING',message:'Se está preparando el mismo informe. Tu captura se conserva; consulta de nuevo en unos segundos.'}]);tx.set(ref,{schema:AUTOMATIC_PRODUCT_CONTRACT,projectId,id,inputFingerprint:context.inputFingerprint,status:'GENERATING',owner,leaseUntil:d.now()+330000});return null;});
 if(reservation){
  if(reservation.projectId!==projectId||reservation.id!==id||reservation.inputFingerprint!==context.inputFingerprint||reservation.storagePath!==`projects/${projectId}/automatic-report-products/${id}/${reservation.sha256}.json.gz`)throw Error('AUTOMATIC_PRODUCT_CACHE_INVALID');
  const file=bucket.file(reservation.storagePath),[metadata]=await file.getMetadata();if(Number(metadata.size)>16*1024*1024)throw Error('AUTOMATIC_PRODUCT_CACHE_INVALID');
  const [bytes]=await bucket.file(reservation.storagePath,{generation:metadata.generation}).download(),raw=gunzipSync(bytes,{maxOutputLength:32*1024*1024});if(digest(raw)!==reservation.sha256)throw Error('AUTOMATIC_PRODUCT_CACHE_INVALID');
  const value=JSON.parse(raw.toString());assertAutomaticProduct(value,projectId);await checkpoint();await d.checkImages(projectId,value.imageBindings);if(value.nativeBacking?.rss)value.nativeBacking.rss=await hydrateRssAnalyticalBacking(projectId,value.nativeBacking.rss,bucket);return value;
 }
 let auditInput:unknown;
 const preserveAudit=async(generationAudit:unknown,status:'PROPOSAL_GENERATED'|'FAILED')=>{
  if(!generationAudit)return undefined;
  const raw=Buffer.from(JSON.stringify({schema:'AUTOMATIC_GENERATION_PRIVATE_AUDIT_V1',projectId,productId:id,inputFingerprint:context.inputFingerprint,status,input:auditInput,generationAudit}));
  if(raw.length>8*1024*1024)throw Error('AUTOMATIC_PRIVATE_AUDIT_CAPACITY');
  const sha256=digest(raw),storagePath=`projects/${projectId}/automatic-report-products/${id}/audits/${owner}/${sha256}.json.gz`,descriptor={schema:'AUTOMATIC_GENERATION_PRIVATE_AUDIT_V1',status,projectId,productId:id,inputFingerprint:context.inputFingerprint,sha256,storagePath,bytes:raw.length,createdAt:new Date(d.now()).toISOString()};
  await bucket.file(storagePath).save(gzipSync(raw),{resumable:false,preconditionOpts:{ifGenerationMatch:0},contentType:'application/gzip',metadata:{cacheControl:'private,no-store',metadata:{projectId,sha256}}});
  const journal=db.doc('projects/'+projectId+'/automatic_report_products/'+id+'/generation_attempts/'+owner);
  await db.runTransaction(async tx=>{if(!(await tx.get(journal)).exists)tx.create(journal,descriptor);});return descriptor;
 };
 try{
  const imageRows=Array.isArray(project.serverDocumentaryInventory)?project.serverDocumentaryInventory.filter((p:any)=>p.kind==='IMAGE'&&!p.historical).map((p:any)=>({id:p.sourceId,collection:p.collection})):(project.album??[]).filter((p:any)=>!p.deleted&&!p.lifecycleDeletionPending&&!p.replacedByInitialPhotoId).map((p:any)=>({id:p.sourceDocumentId??p.id,collection:p.sourceDocumentId?'documents':'photos'})),queries:any[]=[],bindings:any[]=[];
  if(imageRows.length>64)throw new AutomaticProductError('AUTOMATIC_PRODUCT_IMAGE_CAPACITY',[{field:'report-readiness-evidence',code:'IMAGE_CAPACITY',message:'Las imágenes exceden la capacidad de una solicitud analítica. Todos los originales se conservan; prepara el procesamiento por lotes.'}]);
  for(const row of imageRows){const image=await d.readImage(projectId,row.id,row.collection);bindings.push(image.binding);queries.push({subject:'Responder al objetivo confirmado con los datos guardados.',action:'Depurar ruido, distinguir observaciones, reportes no corroborados y propuestas; cruzar las capas pertinentes sin inventar hechos.',environment:'Síntesis automática del expediente; conservar incertidumbre, límites y verificaciones operativas.',sourceEvidenceId:row.id,imageBase64:image.imageBase64,imageMimeType:image.imageMimeType,storedImageMetadata:image.sourceMetadata});}
  if(!queries.length)queries.push({subject:'Responder al objetivo confirmado.',action:'Depurar y cruzar los módulos guardados con sus límites.',environment:'Producto automático del expediente, sin ejecutar nuevos barridos.'});
  const prepared=await preparePerfiladorMultimodalSweep({queries,caseContext:context},project.canonicalGeography,{automaticProduct:true},perfiladorInterestRadius(project)),parts:any[]=[{text:prepared.prompt}];prepared.images.forEach((image,index)=>parts.push({text:'Imagen IMAGE_'+(index+1)},image));assertBoundedAnalyticalText(parts);
  auditInput={prompt:prepared.prompt,imageBindings:bindings,sourceAliases:context.aliases,inputFingerprint:context.inputFingerprint,inputSha256:context.inputSha256};
  const check=async()=>{await checkpoint();await d.checkImages(projectId,bindings);};
  const transportCheckpoint=async()=>{const fresh=await d.authorize({projectId,sessionToken:session,action:'GENERATE_REPORT'});if(!fresh.allowed||fresh.actor.institutionalUserId!==access.actor.institutionalUserId)throw Error('AUTOMATIC_PRODUCT_ACCESS_DENIED');};
  await check();
  const generated=await d.generate(parts,prepared,{automaticProduct:true,checkpoint:transportCheckpoint,sourceCheckpoint:check,governanceContext:{projectId,stage:'report-automatic-six-stages',inputIds:context.sourceIds}});
  const generationAudit=await preserveAudit(generated.generationAudit,'PROPOSAL_GENERATED');
  const clean=generated.text.replace(/```json|```/gi,'').trim(),data=parsePerfiladorMultimodalResult(JSON.parse(clean.slice(clean.indexOf('{'),clean.lastIndexOf('}')+1)),prepared).data;
  if(context.sourceStatuses?.gangs==='PERSISTED_CAPTURE_SNAPSHOT')(data as any).serverSourceDisclosures=['Pandillas se utiliza como una consulta documental guardada. Los cambios posteriores del catálogo impiden atribuirle actualidad; las coincidencias no prueban pertenencia individual, actividad delictiva ni control territorial.'];
  await check();
  const used=new Set(data.sources.map(s=>s.reference).filter((v):v is string=>typeof v==='string')),byAlias=new Map(context.aliases.map(a=>[a.alias,a.sourceId])),records=context.aliasEvidence.map(r=>({id:byAlias.get(r.alias)!,step:r.step as any,path:r.path,kind:r.kind as any,content:r.text}));
  const rss=rssAnalyticalBacking(records,used),at=new Date(d.now()).toISOString(),nativeWa=context.sourceIds.some(id=>id.startsWith('native-wa:'))?await readNativeWaProductSource(projectId,typeof session==='string'?session:undefined,db):null;
  let handling:4|5=4;const inspect=(v:any)=>{if(!v||typeof v!=='object')return;for(const [key,x]of Object.entries(v)){if(/^(?:handlingCode|handling_code|h_code|codigoManejo)$/.test(key)&&x===5)handling=5;else if(x&&typeof x==='object')inspect(x);}};for(const r of context.aliasEvidence){try{inspect(JSON.parse(r.text));}catch{}}
  const value:PerfiladorAutomaticProduct={schema:AUTOMATIC_PRODUCT_CONTRACT,state:'GENERATED',binding:{schema:AUTOMATIC_PRODUCT_CONTRACT,productId:id,projectId,inputFingerprint:context.inputFingerprint,outputHash:automaticProductHash(data),generatedAt:at,handlingCode:handling,technicalHandlingCode:5,audience:tasking.current!.payload.audience_destination.unit},data,model:generated.model,provider:generated.provider,sourceIds:[...used],imageBindings:bindings,
   machineProcessing:{stages:['PLANEACION','RECOPILACION','EXPLOTACION','ANALISIS','DISENO','DIFUSION'],performed:['EXPLOTACION','ANALISIS'],modelRequests:generated.providerAttempts.length,normalization:'BOUNDED_SAVED_SOURCE_PROJECTION',machineReview:generated.groundingReview,humanAssessmentCreated:false,humanAcceptanceCreated:false,certified:false,published:false},
   nativeBacking:{packedSourceContext:context.payload,sourceAliases:context.aliases,sourceStatuses:context.sourceStatuses,...(rss?{rss}:{}),...(nativeWa&&'backing' in nativeWa?{wa5:nativeWa.backing}:{})}};
  assertAutomaticProduct(value,projectId);const raw=Buffer.from(JSON.stringify(value)),sha=digest(raw),path=`projects/${projectId}/automatic-report-products/${id}/${sha}.json.gz`;
  if(raw.length>32*1024*1024)throw Error('AUTOMATIC_PRODUCT_BACKING_CAPACITY');
  await bucket.file(path).save(gzipSync(raw),{resumable:false,preconditionOpts:{ifGenerationMatch:0},contentType:'application/gzip',metadata:{cacheControl:'private,no-store',metadata:{projectId,sha256:sha}}});
  await check();await db.runTransaction(async tx=>{const live=(await tx.get(ref)).data();if(live?.owner!==owner||live.status!=='GENERATING')throw Error('AUTOMATIC_PRODUCT_LEASE_CHANGED');tx.set(ref,{schema:AUTOMATIC_PRODUCT_CONTRACT,projectId,id,inputFingerprint:context.inputFingerprint,status:'GENERATED',sha256:sha,storagePath:path,generatedAt:at,...(generationAudit?{generationAudit}:{})});});
  if(rss)value.nativeBacking.rss=await hydrateRssAnalyticalBacking(projectId,rss,bucket);return value;
 }catch(error){let failureAudit:Awaited<ReturnType<typeof preserveAudit>>;try{failureAudit=await preserveAudit((error as any)?.generationAudit,'FAILED');}catch{/* Audit transport must not replace the original failure. */}await db.runTransaction(async tx=>{const live=(await tx.get(ref)).data();if(live?.owner===owner&&live.status==='GENERATING')tx.set(ref,{...live,status:'FAILED',leaseUntil:0,errorCode:(error as any)?.name==='TimeoutError'?'AUTOMATIC_PRODUCT_TIMEOUT':error instanceof Error&&/^[A-Z0-9_]+$/.test(error.message)?error.message:'AUTOMATIC_PROCESSING_FAILED',...(failureAudit?{generationAudit:failureAudit}:{})});}).catch(()=>{});throw error;}
}
