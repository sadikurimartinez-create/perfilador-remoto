'use strict';
// Explicit release QA only. Uses the configured server identity, reads one
// authorized case, and never approves a proposal or changes case records.
const fs=require('fs'),ts=require('typescript'),Module=require('module'),crypto=require('crypto');
const original=Module._load;
Module._load=function(id,...args){return id==='server-only'?{}:original.call(this,id,...args);};
require('tsconfig-paths/register');
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{target:9,module:1,esModuleInterop:true}}).outputText,f);
async function main(){
 const projectId=process.env.PERFILADOR_VERIFY_GEOINT_PROJECT_ID;
 if(!projectId)return;
 if(!/^[a-f0-9-]{36}$/i.test(projectId))throw Error('GEOINT_PROBE_PROJECT_ID_INVALID');
 const {getInstitutionalAdminDb,getInstitutionalAdminBucket}=require('../src/lib/firebaseAdmin.ts');
 const ref=getInstitutionalAdminDb().doc('projects/'+projectId),parent=await ref.get(),project=parent.data();
 if(!project||project.deleted||project.lifecycleDeletionPending||['ARCHIVADO','CERRADO','EN REVISIÓN'].includes(project.estado)||project.status==='ARCHIVADO')throw Error('GEOINT_PROBE_PROJECT_UNAVAILABLE');
 const before=crypto.createHash('sha256').update(JSON.stringify(project)).digest('hex');
 // A build has no cookies() scope. Reuse the exact persisted freshness engine
 // under the configured server identity, never an invented user session or
 // hardcoded CURRENT result. Each checkpoint re-reads the live catalogue.
 const readContext=async expected=>{
  const current=(await ref.get()).data(),analysis=await require('../src/utils/scinceSnapshotStorage.ts').decodeScinceAnalysisFromStorage(current.iaAnalysis??{});
  const scinceFreshness=require('../src/services/scinceStoredFreshness.ts').evaluateStoredScinceFreshness(projectId,current,analysis.scinceCanonicalSnapshot)
   .then(freshness=>({success:true,freshness})).catch(error=>{
    console.error(JSON.stringify({status:'GEOINT_QA_SCINCE_CATALOGUE_UNAVAILABLE',code:/^[A-Z0-9_]+$/i.test(error.code??'')?error.code:'UNAVAILABLE'}));
    return {success:false,code:'UNAVAILABLE'};
   });
  const state={projectId,contexts:new Map(),runs:new Map(),scinceFreshness};
  return require('../src/services/perfiladorDirectMultimodalContext.ts').readDirectMultimodalContext(projectId,expected,'report',state);
 };
 const context=await readContext();
 const {readStoredSweepImage,assertStoredSweepImagesCurrent}=require('../src/services/perfiladorStoredSweepImage.ts');
 const photos=(await ref.collection('photos').get()).docs.map(d=>({...d.data(),id:d.id})).filter(p=>!p.deleted&&!p.lifecycleDeletionPending&&!p.replacedByInitialPhotoId&&p.isGeometry===true).sort((a,b)=>(a.territorialRef?.order??0)-(b.territorialRef?.order??0)).slice(0,8);
 if(!photos.length)throw Error('GEOINT_PROBE_PHOTOS_REQUIRED');
 const bindings=[],queries=[];
 for(const p of photos){
  const image=await readStoredSweepImage(projectId,p.id,'photos');bindings.push(image.binding);
  queries.push({subject:'Contraste territorial del punto documentado en la fotografía guardada.',action:'Responder al objetivo con observaciones, relaciones sustentadas, vacíos y comprobaciones verificables; no inferir causalidad ni peligrosidad.',environment:'Verificación de la síntesis final con los datos guardados; el contexto documental y su revisión se conservan en las referencias R.',sourceEvidenceId:p.id,imageBase64:image.imageBase64,imageMimeType:image.imageMimeType,storedImageMetadata:image.sourceMetadata});
 }
 const {preparePerfiladorMultimodalSweep,parsePerfiladorMultimodalResult}=require('../src/services/perfiladorMultimodalSweep.ts');
 const prepared=await preparePerfiladorMultimodalSweep({queries,caseContext:context},project.canonicalGeography,{},require('../src/utils/perfiladorAnalysisArea.ts').perfiladorInterestRadius(project));
 const parts=[{text:prepared.prompt}];prepared.images.forEach((image,index)=>parts.push({text:'Imagen IMAGE_'+(index+1)},image));
 require('../src/services/perfiladorBoundedContext.ts').assertBoundedAnalyticalText(parts);
 const parse=text=>{const clean=text.replace(/```json/gi,'').replace(/```/g,'').trim(),start=clean.indexOf('{'),end=clean.lastIndexOf('}');return parsePerfiladorMultimodalResult(JSON.parse(start>=0&&end>start?clean.slice(start,end+1):clean),prepared);};
 const checkpoint=async()=>{if(crypto.createHash('sha256').update(JSON.stringify((await ref.get()).data())).digest('hex')!==before)throw Error('GEOINT_PROBE_PROJECT_CHANGED');await readContextAgain();await assertStoredSweepImagesCurrent(projectId,bindings);};
 const readContextAgain=()=>readContext(context.inputFingerprint);
 await checkpoint();
 let cleanMap;
 try{cleanMap=await require('../src/services/institutionalVisualAuthorityService.ts').materializeExecutiveTerritorialMap({projectId,project:{...project,canonicalGeography:prepared.geography},action:'GENERATE_REPORT'});await checkpoint();}
 catch(error){console.error(JSON.stringify({status:'PERFILADOR_EXECUTIVE_MAP_PROBE_FAILED',code:error.message,httpStatus:error.httpStatus??null,reason:error.providerReason??null}));throw error;}
 const executiveMap={type:cleanMap.asset.type,width:cleanMap.asset.width,height:cleanMap.asset.height,dataBase64:Buffer.from(cleanMap.asset.data).toString('base64'),denueMarkers:cleanMap.spec.denueMarkers.length,geographyId:cleanMap.spec.technicalMetadata.geographyId,scale:cleanMap.spec.cartographicScale};

 const rejected=[],providerFailures=[];let generated;
 // Keep HTTP code/message/details privately, without request URLs, headers,
 // credentials or prompts. Do not change a rejected request or retry policy.
 const fetcher=async(...args)=>{const response=await fetch(...args);if(!response.ok){const body=await response.clone().json().catch(()=>null),value=body?.error;providerFailures.push({httpStatus:response.status,error:value?{code:value.code,status:String(value.status??'').slice(0,100),message:String(value.message??'').slice(0,8000),details:Array.isArray(value.details)?value.details.slice(0,8).map(detail=>({reason:String(detail?.reason??'').slice(0,200),type:String(detail?.['@type']??'').slice(0,300),json:JSON.stringify(detail).slice(0,8000)})):null}:null});}return response;};
 try{generated=await require('../src/services/perfiladorMultimodalGeneration.ts').generatePerfiladorMultimodalDraft(parts,prepared,{checkpoint,fetcher,onRejected:(error,text)=>rejected.push({code:error.message,field:error.field??null,text}),governanceContext:{projectId,stage:'report-geoint-release-qa',inputIds:bindings.map(b=>b.id),sourceReferences:['ordered-input:'+context.inputSha256]}});}
 catch(error){if(rejected.length||providerFailures.length){const path='private-verification/perfilador/'+projectId+'/'+crypto.randomUUID()+'.json';try{await getInstitutionalAdminBucket().file(path).save(JSON.stringify({mode:'REJECTED_QA_OUTPUT_NEVER_ADMITTED',projectId,inputFingerprint:context.inputFingerprint,rejected,providerFailures,responseSchema:prepared.outputSchema},null,2),{resumable:false,contentType:'application/json',metadata:{cacheControl:'private,no-store'}});console.error(JSON.stringify({status:'PERFILADOR_GEOINT_REJECTED_OUTPUT_PRESERVED',httpStatuses:providerFailures.map(f=>f.httpStatus),privateQaArtifact:path}));}catch{console.error(JSON.stringify({status:'PERFILADOR_GEOINT_REJECTED_OUTPUT_ARCHIVE_UNAVAILABLE'}));}}throw error;}
 const result=parse(generated.text);await checkpoint();
 const product=result.data.geointProduct,path='private-verification/perfilador/'+projectId+'/'+crypto.randomUUID()+'.json';
 // No download token, public ACL, case write or human-review seal is created.
 const documentContractSha256=require('../src/utils/documentClassificationContract.ts').DOCUMENT_CLASSIFICATION_CONTRACT_SHA256;
 await getInstitutionalAdminBucket().file(path).save(JSON.stringify({mode:'RELEASE_QA_NOT_AN_INSTITUTIONAL_DECISION',documentContractSha256,projectId,inputFingerprint:context.inputFingerprint,model:generated.model,provider:generated.provider,providerAttempts:generated.providerAttempts,groundingReview:generated.groundingReview,generationAudit:generated.generationAudit,executiveMap,result:result.data},null,2),{resumable:false,contentType:'application/json',metadata:{cacheControl:'private,no-store'}});
 console.log(JSON.stringify({status:'PERFILADOR_GEOINT_REAL_CASE_PRODUCT_PASSED',documentContractSha256,images:photos.length,sourceRows:context.sourceCount,geometry:prepared.canonicalGeography.type,geometryBound:product.geographyId===prepared.canonicalGeography.geographyId,executiveMapDenueMarkers:executiveMap.denueMarkers,baseMapRequests:1,groundingReview:generated.groundingReview.status,relations:product.relations.length,checks:product.checks.length,quantitativePanels:result.data.quantitativeReadings.length,reviewStatus:product.reviewStatus,certified:product.certified,provider:generated.provider,model:generated.model,modelRequests:generated.providerAttempts?.length??null,externalSearches:0,caseRecordsModified:0,humanDecisionsModified:0,privateQaArtifact:path}));
}
main().catch(error=>{console.error(JSON.stringify({status:'PERFILADOR_GEOINT_REAL_CASE_PRODUCT_FAILED',code:/^[A-Z0-9_]+$/.test(error.message??'')?error.message:'UNAVAILABLE',attempts:Array.isArray(error.attempts)?error.attempts.map(a=>({provider:a.provider,model:a.model,httpStatus:a.httpStatus,category:a.category,validationCode:a.validationCode})):[]}));process.exitCode=1;}).finally(async()=>{try{const db=require('../src/lib/db.ts');await Promise.allSettled([db.getPool().end(),db.getInstitutionalAccessPool().end()]);}catch{}try{const admin=require('firebase-admin/app');await Promise.all(admin.getApps().map(app=>admin.deleteApp(app)));}catch{}});
