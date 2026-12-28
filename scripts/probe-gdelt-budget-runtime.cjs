'use strict';
// Uses actual runtime identity, with a free dry run and no case contents.
const fs=require('fs'),ts=require('typescript'),Module=require('module'),original=Module._load;
Module._load=function(id,...args){return id==='server-only'?{}:original.call(this,id,...args);};
require('tsconfig-paths/register');
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{target:9,module:1,esModuleInterop:true}}).outputText,f);
(async()=>{
 let admin;
 try{
  const history=require('../src/lib/gdeltHistoricalSearch.ts');
  if(!history.gdeltHistoryQueryBudget()){console.log(JSON.stringify({status:'GDELT_HISTORY_LOCAL_ONLY',paidQueriesSubmitted:0}));return;}
  if(!process.env.CRON_SECRET||process.env.CRON_SECRET.length<32)throw Error('GDELT_DRAIN_SECRET_REQUIRED');
  admin=require('firebase-admin/app');
  const db=require('../src/lib/firebaseAdmin.ts').getInstitutionalAdminDb(),policy=(await db.doc('provider_spend_policies/gdelt-bigquery-perfil-remoto').get()).data();
  if(!policy?.enabled||policy.projectId!=='perfil-remoto'||policy.monthlyLimitMicrousd!==10000000)throw Error('GDELT_MONTHLY_POLICY_NOT_READY');
  const sql=require('../src/lib/gdeltHistoricalQuery.ts').gdeltHistoricalSql('GKG','movilidad','Aguascalientes',{from:'2025-01-01T00:00:00.000Z',to:'2025-01-02T00:00:00.000Z',endExclusive:true});
  const result=await history.createGdeltHistoryClient().request('POST','/jobs',{jobReference:{projectId:'perfil-remoto',location:'US'},configuration:{dryRun:true,query:{query:sql.query,queryParameters:sql.queryParameters,parameterMode:'NAMED',useLegacySql:false}}});
  if(!/^\d+$/.test(String(result.statistics?.query?.totalBytesProcessed)))throw Error('GDELT_FREE_ESTIMATE_INVALID');
  console.log(JSON.stringify({status:'GDELT_BUDGET_RUNTIME_PASSED',project:'perfil-remoto',mode:'DRY_RUN_ONLY',paidQueriesSubmitted:0,monthlyLimitUsd:10}));
 }finally{if(admin)await Promise.all(admin.getApps().map(app=>admin.deleteApp(app)));}
})().catch(async error=>{
 const response=error.response,body=response?.data?.error;
 const diagnostic=body?await require('../src/lib/googleApiFailureDiagnostic.ts').googleApiFailureDiagnostic(new Response(JSON.stringify({error:body}),{status:response.status}),[process.env.GCP_PRIVATE_KEY??'',process.env.GEMINI_API_KEY??'']):{code:/^[A-Z_]+$/.test(error.message??'')?error.message:'GDELT_RUNTIME_UNAVAILABLE'};
 const identity=process.env.GCP_CLIENT_EMAIL;
 console.error(JSON.stringify({status:'GDELT_BUDGET_RUNTIME_FAILED',diagnostic,identity:/^[\w.+-]+@[\w.-]+\.iam\.gserviceaccount\.com$/.test(identity??'')?identity:null,paidQueriesSubmitted:0}));process.exitCode=1;
});
