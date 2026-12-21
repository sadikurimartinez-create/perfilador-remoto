'use strict';
const fs=require('fs'),path=require('path');
const required=['node_modules/pdfjs-dist/standard_fonts/LiberationSans-Regular.ttf','node_modules/pdfjs-dist/standard_fonts/LiberationSans-Bold.ttf','public/logos/logo-ssp.png','public/logos/logo-ceipol.png','public/logos/perfilador.png'];
function verifyReportRuntime(files){if(!Array.isArray(files)||required.some(suffix=>!files.some(file=>typeof file==='string'&&file.replace(/\\/g,'/').endsWith(suffix))))throw Error('PERFILADOR_REPORT_RUNTIME_ASSET_MISSING');}
module.exports={verifyReportRuntime};
if(require.main===module)(async()=>{
 const trace=JSON.parse(fs.readFileSync(path.resolve('.next/server/app/api/institutional/reports/route.js.nft.json'),'utf8'));verifyReportRuntime(trace.files);
 const ts=require('typescript'),Module=require('module'),load=Module._load;Module._load=function(id,...args){return id==='server-only'?{}:load.call(this,id,...args);};require('tsconfig-paths/register');require.extensions['.ts']=(module,file)=>module._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,esModuleInterop:true}}).outputText,file);
 const {serverDocumentEmblems}=require('../src/services/documentPresentationAssets.ts'),assets=await serverDocumentEmblems('Per','Reservado');
 if(['sspe','ceipol','module','watermark'].some(key=>!assets[key]?.byteLength))throw Error('PERFILADOR_REPORT_TEMPLATE_PROBE_FAILED');
 console.log(JSON.stringify({status:'PERFILADOR_REPORT_DEPLOYED_ASSETS_VERIFIED',tracedFonts:2,tracedLogos:3,actualTemplateRasters:4,institutionalRecordsRead:0}));
})().catch(error=>{console.error(JSON.stringify({status:'PERFILADOR_REPORT_RUNTIME_PROBE_FAILED',code:/^[A-Z0-9_]+$/.test(error?.message??'')?error.message:'TEMPLATE_ASSET_UNAVAILABLE'}));process.exitCode=1;});
