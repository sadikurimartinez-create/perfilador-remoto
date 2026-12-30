'use strict';
const fs=require('fs'),ts=require('typescript'),Module=require('module'),original=Module._load;
Module._load=function(id,...args){return id==='server-only'?{}:original.call(this,id,...args)};
require('tsconfig-paths/register');
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{target:9,module:1,esModuleInterop:true}}).outputText,f);
let runtimeStage='GDELT_NATIVE';
(async()=>{
 let pools;
 try{
  for(const [kind,run]of Object.entries({NGRAMS:require('../src/lib/gdeltNativeFeeds.ts').searchGdeltNgrams,GKG:require('../src/lib/gdeltNativeFeeds.ts').searchGdeltGkg})){
   runtimeStage='GDELT_'+kind;
   const native=await run('Mexico',{location:'Mexico',limit:3,deadlineMs:40000}),m=native.providerMetadata;
   if(native.acquisitionStatus!=='PARTIAL'||!m?.sourceFiles?.length||!m.recordsScanned)throw Error('GDELT_NATIVE_LIVE_FAILED');
   console.log(JSON.stringify({status:'GDELT_NATIVE_LIVE_PASSED',kind,records:native.length,scanned:m.recordsScanned,files:m.sourceFiles.length,institutionalWrites:0,scope:'PUBLIC_CONNECTIVITY_PROBE_NOT_CASE_EVIDENCE'}));
  }
  runtimeStage='GOOGLE_PLACES_NEW';
  let places;try{places=await require('../src/lib/googlePlaces.ts').searchPlacesAround(21.9305,-102.2561,250,{maxResultCount:3});}catch(error){console.error(JSON.stringify({status:'GOOGLE_PLACES_NEW_LIVE_FAILED',code:error.code,diagnostic:error.diagnostic??null}));throw Error('GOOGLE_PLACES_NEW_LIVE_FAILED');}
  const nativePlaces=[...places.escuelas,...places.expendiosAlcohol,...places.chatarrerasOTalleres,...places.otros],reviews=nativePlaces.flatMap(p=>p.reviews??[]);
  if(!nativePlaces.length||!reviews.length||places.acquisition.detailsFailed)throw Error('GOOGLE_PLACES_NEW_LIVE_FAILED');
  console.log(JSON.stringify({status:'GOOGLE_PLACES_NEW_LIVE_PASSED',places:nativePlaces.length,reviews:reviews.length,api:'PLACES_API_NEW_V1',institutionalRecordsRead:0,personalCaseDataSent:false}));
  runtimeStage='DENUE';
  try{const result=await require('../src/lib/denueClient.ts').queryDenue(21.9305,-102.2561,500);if(!result.records.length)throw Error('DENUE_LIVE_NO_RECORDS');console.log(JSON.stringify({status:'PERFILADOR_DENUE_LIVE_PASSED',received:result.coverage.received,valid:result.records.length,institutionalRecordsRead:0}));}
  catch(error){const failure=require('../src/utils/externalProviderError.ts').classifyExternalFailure(error).failure;console.error(JSON.stringify({status:'PERFILADOR_DENUE_LIVE_FAILED',reason:failure.reason,code:failure.technicalCode,httpStatus:failure.httpStatus}));throw Error('PERFILADOR_DENUE_LIVE_FAILED');}
  runtimeStage='SCINCE_BACKEND';pools=require('../src/lib/db.ts');
  await pools.getInstitutionalAccessPool().query('SELECT project_id,institutional_user_id,allowed_actions,revoked_at FROM public.institutional_project_access LIMIT 0');
  const releases=await pools.getPool().query("SELECT count(*)::integer AS n FROM public.inegi_scince_normalization_release WHERE status='READY'");
  if(!releases.rows[0]?.n)throw Error('SCINCE_NORMALIZATION_RELEASE_MISSING');
  console.log(JSON.stringify({status:'PERFILADOR_SCINCE_BACKEND_PASSED',readyReleases:releases.rows[0].n,institutionalRecordsRead:0}));
  runtimeStage='GOOGLE_CONTEXT';
  const generated=await require('../src/services/perfiladorContextGeneration.ts').generatePerfiladorContext([{text:'Prueba técnica sintética sin expedientes. Devuelve únicamente JSON con score:90 y suggestions:"Prueba técnica correcta".'}]);
  const parsed=JSON.parse(generated.text);if(typeof parsed.score!=='number'||typeof parsed.suggestions!=='string')throw Error('PERFILADOR_CONTEXT_CONTRACT_FAILED');
  console.log(JSON.stringify({status:'PERFILADOR_CONTEXT_LIVE_PASSED',model:generated.model,institutionalRecordsRead:0,personalDataSent:false}));
 }finally{if(pools)await Promise.allSettled([pools.getPool().end(),pools.getInstitutionalAccessPool().end()]);}
})().catch(error=>{const failure=require('../src/utils/externalProviderError.ts').classifyExternalFailure(error).failure,safe=value=>typeof value==='string'&&/^[A-Z0-9_]{1,96}$/.test(value)?value:undefined;console.error(JSON.stringify({status:'PERFILADOR_RUNTIME_PROBE_FAILED',stage:runtimeStage,code:safe(error.message)??safe(error.code)??safe(failure.technicalCode)??'UNAVAILABLE',reason:failure.reason,httpStatus:failure.httpStatus}));process.exitCode=1});
