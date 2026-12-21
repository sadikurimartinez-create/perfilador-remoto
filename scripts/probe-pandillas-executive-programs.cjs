'use strict';
// Exact executive selection and PDF renderer, using only fabricated fixtures.
const fs=require('fs'),ts=require('typescript'),Module=require('module');
const load=Module._load;Module._load=function(id,...args){return id==='server-only'?{}:load.call(this,id,...args);};
require('tsconfig-paths/register');require.extensions['.ts']=(module,file)=>module._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,esModuleInterop:true}}).outputText,file);
(async()=>{
 if(!process.env.GCP_PROJECT_ID)throw Error('EXECUTIVE_PROGRAMS_AUTH_UNAVAILABLE');
 const attempts=[],native=global.fetch;global.fetch=async(url,options)=>{const response=await native(url,options);const target=new URL(typeof url==='string'?url:url.url??url.href);if(target.pathname.endsWith(':generateContent'))attempts.push({provider:target.hostname,model:target.pathname.split('/').pop().replace(':generateContent',''),http:response.status});return response;};
 const programs=Array.from({length:6},(_,i)=>({id:'synthetic-'+i,name:'TestProgram'+i,institution:'TestInstitution'+i,actions:['Deporte voluntario','Orientación educativa voluntaria','Empleo voluntario','Salud voluntaria','Cultura voluntaria','Orientación familiar voluntaria'][i],population:'Población sintética',startsOn:'',endsOn:'',active:true}));
 const {analyzeExecutiveProgramProfile}=require('../src/services/pandillasExecutiveProgramAnalysis.ts');
 const result=await analyzeExecutiveProgramProfile({integrantes:10,menoresDeEdad:4,adultosConEdadRegistrada:6,edadesSinDato:0,contexto:'Prueba técnica con datos sintéticos; no corresponde a personas reales.'},programs,async()=>{});
 if(result.programs.length!==5||new Set(result.programs.map(row=>row.id)).size!==5||attempts.some(row=>row.provider!=='aiplatform.googleapis.com'))throw Error('EXECUTIVE_PROGRAMS_PROBE_FAILED');
 const {createExecutiveSheetPdf}=require('../src/modules/pandillas/executiveSheetPdf.ts');
 const pdf=createExecutiveSheetPdf({id:'synthetic',projectId:'synthetic-project',nombre:'PRUEBA TECNICA - DATOS SINTETICOS',zonaInfluencia:'Referencia de prueba',integrantes:[]},{programs:result.programs,photos:[],map:null,mapNotes:[]});
 const bytes=pdf.output(),streams=[...bytes.matchAll(/stream\r?\n([\s\S]*?)\r?\nendstream/g)].map(match=>require('zlib').inflateSync(Buffer.from(match[1],'latin1')).toString('latin1')).join('\n');
 if(!bytes.startsWith('%PDF-')||!result.programs.every(row=>streams.includes(row.name)&&streams.includes(row.institution)))throw Error('EXECUTIVE_PDF_PROGRAMS_PROBE_FAILED');
 console.log(JSON.stringify({status:'PANDILLAS_EXECUTIVE_EXACT_PROVIDER_AND_PDF_PASSED',model:result.model,programs:5,uniquePrograms:5,pdfPages:pdf.getNumberOfPages(),pdfBytes:Buffer.byteLength(bytes,'latin1'),attempts,institutionalRecordsRead:0,personalDataSent:false}));
})().catch(error=>{console.error(JSON.stringify({status:'PANDILLAS_EXECUTIVE_PROBE_BLOCKED',code:/^[A-Z0-9_]+$/.test(error?.message??'')?error.message:'DEPENDENCY_UNAVAILABLE',institutionalRecordsRead:0}));process.exitCode=1;});
