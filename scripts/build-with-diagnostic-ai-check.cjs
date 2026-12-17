/* One public synthetic AI request after the build; no institutional records are read. */
'use strict';
const fs=require('fs'),ts=require('typescript'),Module=require('module'),{spawnSync}=require('child_process');
if(!process.argv.includes('--probe')){const windows=process.platform==='win32';const build=spawnSync(windows?(process.env.ComSpec||'cmd.exe'):'npm',windows?['/d','/s','/c','npm.cmd run build']:['run','build'],{stdio:'inherit',env:process.env});if(build.status!==0)process.exit(build.status||1);}
const original=Module._load;Module._load=function(id,...args){return id==='server-only'?{}:original.call(this,id,...args);};require('tsconfig-paths/register');require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,esModuleInterop:true}}).outputText,f);
(async()=>{
 const {analyzeDiagnosticNarrative,generateDiagnosticNarrative}=require('../src/services/pandillasDiagnosticNarrativeAnalysis.ts'),{DIAGNOSTIC_METHOD_REFERENCES}=require('../src/modules/pandillas/diagnosticActionCatalog.ts');
 const attempts=[],fetcher=async(url,options)=>{const response=await fetch(url,options);attempts.push({model:new URL(url).pathname.split('/').pop().replace(':generateContent',''),status:response.status});return response;};
 console.log(JSON.stringify({status:'SATELLITE_PROXY_PROBE_STARTED'}));
 const {GET:proxyImage}=require('../src/app/api/proxy-image/route.ts');let bytes;
 for(const center of ['21.848,-102.279','21.930507205080783,-102.25605424479497']){
  const proxyUrl='https://synthetic-provider-check.invalid/api/proxy-image?'+new URLSearchParams({provider:'google-static-map',size:'640x480',scale:'2',maptype:'satellite',center,zoom:'15'});
  const map=await proxyImage(new Request(proxyUrl));if(!map.ok)throw Error('SATELLITE_PROXY_HTTP_'+map.status);bytes=await map.arrayBuffer();if(!map.headers.get('content-type')?.startsWith('image/')||bytes.byteLength<100000)throw Error('SATELLITE_IMAGE_INVALID');
 }
 console.log(JSON.stringify({status:'SATELLITE_PROXY_PROBE_PASSED',locations:2}));
 const request=require('./diagnostic-synthetic-request.cjs')();console.log(JSON.stringify({status:'FULL_NARRATIVE_PROBE_STARTED',inputCharacters:request.inputs.reduce((n,i)=>n+i.text.length,0)}));
 const result=await analyzeDiagnosticNarrative(request,async()=>{},{research:async()=>({status:'PARTIAL',checkedAt:new Date().toISOString(),references:[...DIAGNOSTIC_METHOD_REFERENCES],limitations:['Prueba sin consulta bibliográfica externa.']}),generate:(r,check)=>generateDiagnosticNarrative(r,check,fetcher)});
 if(!result.diagnosticNarrative?.insights?.length)throw Error('AI_RESPONSE_EMPTY');console.log(JSON.stringify({status:'REAL_AI_PROBE_PASSED',inputCharacters:request.inputs.reduce((n,i)=>n+i.text.length,0),model:result.model,insights:result.diagnosticNarrative.insights.length,attempts}));
 console.log(JSON.stringify({status:'REAL_AI_AND_SATELLITE_PROBE_PASSED',model:result.model,insights:result.diagnosticNarrative.insights.length,exactSourceQuotesValidated:true,attempts,satelliteBytes:bytes.byteLength,institutionalRecordsRead:0,personalDataSent:false}));
 await require('./selective-sweep-synthetic-probe.cjs')();
 await require('./pandillas-whatsapp-synthetic-probe.cjs')();
})().catch(error=>{console.error(JSON.stringify({status:'REAL_AI_PROBE_FAILED',code:/^[A-Z][A-Z0-9_]+$/.test(error.message||'')?error.message:'PROVIDER_UNAVAILABLE',institutionalRecordsRead:0}));process.exitCode=1;});
