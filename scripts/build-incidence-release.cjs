'use strict';
// Version-scoped build wrapper. Credentials remain inside Vercel's production environment.
const fs=require('fs'),path=require('path'),{spawnSync}=require('child_process');
async function main(){
const gdelt=spawnSync(process.execPath,['scripts/probe-gdelt-budget-runtime.cjs'],{stdio:'inherit',env:process.env});if(gdelt.status!==0)throw Error('GDELT_BUDGET_RUNTIME_NOT_READY');
const mediaRuntime=spawnSync(process.execPath,['scripts/prepare-mining-media-runtime.cjs'],{stdio:'inherit',env:process.env});if(mediaRuntime.status!==0)throw Error('MINING_MEDIA_RUNTIME_UNAVAILABLE');
const field=spawnSync(process.execPath,["scripts/probe-field-creation-policy.cjs"],{stdio:"inherit",env:process.env});if(field.status!==0)throw Error("FIELD_OPERATOR_POLICY_PROBE_FAILED");
const executive=spawnSync(process.execPath,['scripts/probe-pandillas-executive-programs.cjs'],{stdio:'inherit',env:process.env});if(executive.status!==0)throw Error('PANDILLAS_EXECUTIVE_EXACT_PROBE_FAILED');
console.log(JSON.stringify({status:'INCIDENCE_SHARED_CORPUS_TEMPORAL_POLICY',policy:'VERIFIED_SOURCE_REGISTRY_INTERSECTION',legacyGlobalEnvelopeApplied:false}));
const perfilador=spawnSync(process.execPath,['scripts/probe-perfilador-runtime.cjs'],{stdio:'inherit',env:process.env});if(perfilador.status!==0)throw Error('PERFILADOR_RUNTIME_PROBE_FAILED');
if(process.env.PERFILADOR_VERIFY_RSS_PROJECT_ID){const rss=spawnSync(process.execPath,['scripts/probe-perfilador-rss-project.cjs'],{stdio:'inherit',env:process.env});if(rss.status!==0)throw Error('PERFILADOR_RSS_REAL_CASE_SOURCES_FAILED');}
if(process.env.PERFILADOR_VERIFY_GEOINT_PROJECT_ID){const geoint=spawnSync(process.execPath,['scripts/probe-perfilador-geoint-product.cjs'],{stdio:'inherit',env:process.env});if(geoint.status!==0)throw Error('PERFILADOR_GEOINT_REAL_CASE_PRODUCT_FAILED');}
if(process.env.PERFILADOR_VERIFY_PROJECT_ID){const exact=spawnSync(process.execPath,['scripts/probe-perfilador-project-flow.cjs'],{stdio:'inherit',env:process.env});if(exact.status!==0)throw Error('PERFILADOR_EXACT_PROJECT_FLOW_FAILED');}
if(process.env.MINING_VERIFY_ANALYSIS_ID){const exact=spawnSync(process.execPath,['scripts/probe-mining-complete-context.cjs'],{stdio:'inherit',env:process.env});if(exact.status!==0)throw Error('MINING_EXACT_ANALYSIS_COMPLETE_CONTEXT_FAILED');}
const maps=spawnSync(process.execPath,['scripts/probe-mining-google-maps.cjs'],{stdio:'inherit',env:process.env});if(maps.status!==0)throw Error('MINING_GOOGLE_MAP_LIVE_PROBE_FAILED');
const planProvider=spawnSync(process.execPath,['scripts/probe-incidence-plan-provider.cjs'],{stdio:'inherit',env:process.env});if(planProvider.status!==0)throw Error('INCIDENCE_REAL_PLAN_PROVIDER_PROBE_FAILED');
const built=spawnSync(process.execPath,['scripts/build-with-diagnostic-ai-check.cjs'],{stdio:'inherit',env:process.env});if(built.status!==0)throw Error('INCIDENCE_BUILD_FAILED');
const perfiladorAssets=spawnSync(process.execPath,['scripts/verify-perfilador-report-runtime.cjs'],{stdio:'inherit',env:process.env});if(perfiladorAssets.status!==0)throw Error('PERFILADOR_REPORT_RUNTIME_NOT_READY');
const tracePath=path.resolve('.next/server/app/api/incidencia/analyses/[id]/plan/route.js.nft.json'),trace=JSON.parse(fs.readFileSync(tracePath));
for(const suffix of ['pdfjs-dist/legacy/build/pdf.mjs','pdfjs-dist/legacy/build/pdf.worker.mjs'])if(!trace.files.some(f=>f.replace(/\\/g,'/').endsWith(suffix)))throw Error('INCIDENCE_PDF_TRACE_MISSING');
const runTrace=JSON.parse(fs.readFileSync('.next/server/app/api/incidencia/analyses/[id]/runs/route.js.nft.json'));for(const suffix of ['LiberationSans-Regular.ttf','LiberationSans-Bold.ttf'])if(!runTrace.files.some(f=>f.endsWith(suffix)))throw Error('MINING_REPORT_FONT_TRACE_MISSING');
console.log(JSON.stringify({status:'MINING_REPORT_FONT_RUNTIME_TRACE_VERIFIED'}));
console.log(JSON.stringify({status:'INCIDENCE_PDF_RUNTIME_TRACE_VERIFIED'}));
for(const route of ['api/incidencia/analyses/[id]/media','api/internal/mining-media-probe']){const filename=path.resolve('.next/server/app',route,'route.js.nft.json'),mediaTrace=JSON.parse(fs.readFileSync(filename));for(const suffix of ['/runtime/bin/ffmpeg','/runtime/bin/ffprobe','/runtime/etc/roots.crt'])if(!mediaTrace.files.some(file=>file.replace(/\\/g,'/').endsWith(suffix)))throw Error('MINING_MEDIA_RUNTIME_TRACE_MISSING');if(route.includes('internal')&&!mediaTrace.files.some(file=>file.endsWith('/runtime/fixtures/diagnostic.mp4')))throw Error('MINING_MEDIA_FIXTURE_TRACE_MISSING');}
console.log(JSON.stringify({status:'MINING_MEDIA_RUNTIME_TRACE_VERIFIED'}));
const capacity=spawnSync(process.execPath,['scripts/probe-incidence-xlsx-capacity.cjs'],{stdio:'inherit',env:process.env});if(capacity.status!==0)throw Error('INCIDENCE_XLSX_PROBE_FAILED');
if(process.env.INCIDENCE_RELEASE_MIGRATIONS!=='1')return;
if(process.env.VERCEL_ENV!=='production'||process.env.VERCEL_PROJECT_ID!=='prj_bcWgO4iShQyDOfIwtztQlQ6caYoP')throw Error('INCIDENCE_MIGRATION_ENVIRONMENT_REJECTED');
const u=new URL(process.env.DATABASE_URL||'');if(!u.hostname.endsWith('.neon.tech')||decodeURIComponent(u.pathname.slice(1))!=='Perfil_Remoto')throw Error('INCIDENCE_MIGRATION_DATABASE_REJECTED');
const ts=require('typescript');require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,esModuleInterop:true}}).outputText,f);
const config=require('../src/lib/db.ts').runtimeDatabaseConfiguration(process.env.DATABASE_URL,'production'),client=new(require('pg').Client)({...config,connectionTimeoutMillis:15000});
let begun=false;try{await client.connect();await client.query('BEGIN');begun=true;await client.query("SET LOCAL statement_timeout='60s'");await client.query("SET LOCAL lock_timeout='10s'");await client.query("SELECT pg_advisory_xact_lock(hashtext('INCIDENCE_ANALYSIS_RELEASE_V1'))");
const names=['incidence_analysis_processes','incidence_analysis_revisions','incidence_analysis_files','shared_statistical_bindings','incidence_analysis_inputs','incidence_analysis_runs','incidence_analysis_artifacts'];
let rows=(await client.query("SELECT name,to_regclass('public.'||name) IS NOT NULL AS installed FROM unnest($1::text[]) name",[names])).rows;
if(rows.some(r=>r.installed)&&!rows.every(r=>r.installed))throw Error('INCIDENCE_PARTIAL_MIGRATION_REVIEW_REQUIRED');const applied=[];
if(!rows.some(r=>r.installed))for(const name of ['001_up.sql','002_execution_up.sql']){const sql=fs.readFileSync(path.join('database/migrations/incidence-analysis',name),'utf8').replace(/^BEGIN;\s*$/gm,'').replace(/^COMMIT;\s*$/gm,'');await client.query(sql);applied.push(name);}
for(const name of names){const privileges=await client.query("SELECT has_table_privilege(current_user,$1,'SELECT') AS readable",['public.'+name]);if(!privileges.rows[0].readable)throw Error('INCIDENCE_RUNTIME_PRIVILEGE_MISSING');}
const bindings=(await client.query('SELECT count(*)::integer AS n FROM public.shared_statistical_bindings')).rows[0].n;
await client.query('COMMIT');begun=false;console.log(JSON.stringify({status:'INCIDENCE_PRODUCTION_STORAGE_READY',migrationsApplied:applied,tables:7,approvedBindings:bindings,existingRecordsChanged:false,sourceApprovalsCreated:false,credentialsIncluded:false}));
}catch(e){if(begun)await client.query('ROLLBACK').catch(()=>{});throw e;}finally{await client.end().catch(()=>{});}
}
main().catch(e=>{console.error(JSON.stringify({status:'INCIDENCE_RELEASE_BUILD_BLOCKED',code:/^[A-Z0-9_]+$/.test(e.message)?e.message:/^[A-Z0-9_]+$/.test(e.code||'')?e.code:'UNAVAILABLE'}));process.exitCode=1;});
