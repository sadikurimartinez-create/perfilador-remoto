'use strict';
// Explicit release QA with the configured server identity. Reads saved sources
// only; it never evaluates, approves, generates a judgment or changes a case.
const fs=require('fs'),ts=require('typescript'),Module=require('module'),crypto=require('crypto'),load=Module._load;
Module._load=function(id,...args){return id==='server-only'?{}:load.call(this,id,...args);};require('tsconfig-paths/register');
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{target:9,module:1,esModuleInterop:true}}).outputText,f);
const hash=v=>crypto.createHash('sha256').update(JSON.stringify(v)).digest('hex');
(async()=>{
 const id=process.env.PERFILADOR_VERIFY_RSS_PROJECT_ID;if(!id)return;if(!/^[a-f0-9-]{36}$/i.test(id))throw Error('RSS_PROBE_PROJECT_ID_INVALID');
 const admin=require('../src/lib/firebaseAdmin.ts'),db=admin.getInstitutionalAdminDb(),ref=db.doc('projects/'+id),project=(await ref.get()).data();
 if(!project||project.deleted||project.lifecycleDeletionPending||project.estado==='ARCHIVADO')throw Error('RSS_PROBE_PROJECT_UNAVAILABLE');
 const before=hash(project),analysis=await require('../src/utils/scinceSnapshotStorage.ts').decodeScinceAnalysisFromStorage(project.iaAnalysis??{}),freshness=await require('../src/services/scinceStoredFreshness.ts').evaluateStoredScinceFreshness(id,project,analysis.scinceCanonicalSnapshot);
 if(freshness.territorialFreshness!=='CURRENT')throw Error('RSS_PROBE_SCINCE_NOT_CURRENT');
 const state={projectId:id,contexts:new Map(),runs:new Map(),scinceFreshness:Promise.resolve({success:true,freshness})},reader=require('../src/services/perfiladorOrderedContext.ts'),report=await reader.readOrderedFlowContext(id,'report',state),cifa=await reader.readOrderedFlowContext(id,'cifa',state),direct=await require('../src/services/perfiladorDirectMultimodalContext.ts').readDirectMultimodalContext(id,undefined,'report',state);
 const rss=report.records.filter(r=>r.path.startsWith('rssArticles/')),cards=require('../src/utils/perfiladorAnalyticalBridge.ts').documentaryEvidenceCards(rss,'Ámbito documental del expediente');
 if(!rss.length||cards.length!==rss.length||rss.some(r=>!direct.sourceIds.includes(r.id))||cifa.records.some(r=>r.path.startsWith('rssArticles/')))throw Error('RSS_PROBE_REPORT_CONTEXT_INVALID');
 const port=require('../src/services/perfiladorRssCapture.ts'),backing=port.rssAnalyticalBacking(rss,new Set(rss.map(r=>r.id))),native=await port.hydrateRssAnalyticalBacking(id,backing);
 if(!native.nativeFeedCount||before!==hash((await ref.get()).data()))throw Error('RSS_PROBE_CUSTODY_INVALID');
 const tasking=await require('../src/services/institutionalIntelligenceTasking.ts').readInstitutionalTaskingState(id,db),cycles=(await ref.collection('intelligence_cycle_versions').count().get()).data().count;
 console.log(JSON.stringify({status:'RSS_REAL_CASE_SOURCE_CROSSING_VERIFIED',rssRecords:rss.length,cards:cards.length,nativeFeedsVerified:native.nativeFeedCount,scinceFreshness:freshness.territorialFreshness,quantitativeReadings:direct.quantitativeReadings.length,reportContextContainsEveryRss:true,cifaPlanningBasisExcludesOwnRss:true,humanSourcePlanEntries:tasking.current?.payload.collection_plan?.length??0,canonicalVersions:cycles,finalEmission:'NOT_ATTEMPTED_WITHOUT_AUTHENTICATED_HUMAN_REVIEW',caseWrites:0,humanDecisions:0,modelRequests:0,paidBigQueryQueries:0}));
})().catch(e=>{console.error(JSON.stringify({status:'RSS_REAL_CASE_SOURCE_CROSSING_FAILED',code:/^[A-Z0-9_]+$/.test(e.message??'')?e.message:/^[A-Z0-9_]+$/.test(e.code??'')?e.code:'UNAVAILABLE'}));process.exitCode=1;}).finally(async()=>{try{await require('../src/lib/db.ts').getPool().end();}catch{}try{await Promise.all(require('firebase-admin/app').getApps().map(a=>require('firebase-admin/app').deleteApp(a)));}catch{}});
