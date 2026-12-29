jest.mock('server-only',()=>({}),{virtual:true});
jest.mock('../src/lib/firebaseAdmin',()=>({getInstitutionalAdminDb:jest.fn(),getInstitutionalAdminBucket:jest.fn()}));
jest.mock('../src/services/institutionalIntelligenceTasking',()=>({readInstitutionalTaskingState:jest.fn()}));
jest.mock('../src/services/perfiladorDenueContextService',()=>({readPerfiladorDenueContext:jest.fn().mockResolvedValue({pois:[],stale:false,contextRef:null})}));
jest.mock('next/headers',()=>({cookies:async()=>({get:()=>({value:'TEST_ONLY_SESSION'})})}));
jest.mock('../src/services/perfiladorPandillasCrossService',()=>{const actual=jest.requireActual('../src/services/perfiladorPandillasCrossService');return {...actual,resolvePerfiladorPandillasReportBindings:jest.fn(async(p:any,_token:any,options:any)=>options?.sourcePolicy==='RECEIPT_AS_CAPTURED'?{...p,perfiladorPandillasCrossReportState:{status:'AS_CAPTURED',queriedAt:'2026-12-03T16:52:04.151Z'}}:{...p,perfiladorPandillasCross:undefined})};});
import {createHash} from 'node:crypto';
import {persistRssCapture} from '../src/services/perfiladorRssCapture';
import {readOrderedFlowContext,type FlowReadState} from '../src/services/perfiladorOrderedContext';
import {readInstitutionalTaskingState} from '../src/services/institutionalIntelligenceTasking';
import {adminFixture} from './helpers/p8InstitutionalAdminFixture';
import {perfiladorCrossHash,perfiladorCrossProjectScope} from '../src/services/perfiladorPandillasCrossService';

const id='00000000-0000-4000-8000-000000000001',runId='00000000-0000-4000-8000-000000000002',root='projects/'+id;
const window={from:'2024-01-01T06:00:00.000Z',to:'2026-12-02T06:00:00.000Z',endExclusive:true as const};
const project={estado:'ABIERTO',locationName:'Guadalupe Peralta, Aguascalientes'};
const tasking={status:'CURRENT',current:{schema:'INTELLIGENCE_TASKING_V1',tasking_id:'tasking-v1',version:1,content_sha256:'human-confirmed-tasking',payload:{question:'Revisar iluminación y accesibilidad en Guadalupe Peralta.',decision_to_support:'Priorizar verificación de campo.',timezone:'America/Mexico_City',observation_period:{date_from:'2024-01-01',date_to:'2026-12-01'},audience_destination:{unit:'QA'}}}};
const sha=(s:string)=>createHash('sha256').update(s).digest('hex');
const url='https://press.example/public-space',article={id:'rss:'+sha(url),link:url,sourceReference:url,source:'QA press',sourceKind:'PRESS',sourceId:'qa',feedUrl:'https://press.example/feed/',title:'Guadalupe Peralta: mantenimiento del espacio público',description:'El medio reporta mantenimiento; requiere contraste territorial y temporal.',publishedAt:'2026-08-25T10:29:17.000Z',acquiredAt:'2026-12-28T15:00:00Z',observations:[],locationMatches:['Guadalupe Peralta'],topicMatches:[],spatialStatus:'TEXT_MATCH_NOT_GEOCODED'};
async function fixture(){
 const f=adminFixture({[root]:project}),ref=f.db.doc(root),empty={docs:[]};
 await persistRssCapture({projectId:id,runId,sourceIndex:0,project,query:'"Guadalupe Peralta"',publicationWindow:window,inputFingerprint:'basis',envelope:{sourceKey:'rss_regional',data:[article],acquiredAt:article.acquiredAt,sourceReference:article.feedUrl,providerMetadata:{nativeCoverage:{filterApplied:true,...window}}}},f.db);
 const state=():FlowReadState=>({projectId:id,contexts:new Map(),runs:new Map(),source:Promise.resolve({db:f.db,ref,project,objective:{text:tasking.current.payload.question},photos:empty,documents:empty,temporal:empty,analysis:{}})});
 (readInstitutionalTaskingState as jest.Mock).mockResolvedValue(tasking);return {f,state};
}
test('native RSS reaches report context, changes its freshness and never invalidates its own CIFA planning basis',async()=>{
 const {f,state}=await fixture(),before=f.entries(),report=await readOrderedFlowContext(id,'report',state()),cifa=await readOrderedFlowContext(id,'cifa',state());
 expect(report.statuses.rss).toBe('SAVED_DOCUMENTARY_SOURCES');expect(report.records.filter(r=>r.path.startsWith('rssArticles/'))).toHaveLength(1);
 expect(cifa.records.some(r=>r.path.startsWith('rssArticles/'))).toBe(false);expect(cifa.statuses.rss).toBeUndefined();expect(f.entries()).toEqual(before);
 const h=f.entries().find(([p])=>p.includes('/rss_capture_heads/'))!;await f.db.doc(h[0]).delete();
 const without=await readOrderedFlowContext(id,'report',state()),withoutCifa=await readOrderedFlowContext(id,'cifa',state());
 expect(without.fingerprint).not.toBe(report.fingerprint);expect(withoutCifa.fingerprint).toBe(cifa.fingerprint);
});
test('a changed human study period excludes old RSS from the report without deleting the original acquisition',async()=>{
 const {f,state}=await fixture(),before=f.entries();(readInstitutionalTaskingState as jest.Mock).mockResolvedValue({...tasking,current:{...tasking.current,version:2,payload:{...tasking.current.payload,observation_period:{date_from:'2025-01-01',date_to:'2026-12-01'}}}});
 const report=await readOrderedFlowContext(id,'report',state());expect(report.records.some(r=>r.path.startsWith('rssArticles/'))).toBe(false);expect(report.statuses.rss).toBe('NO_CURRENT_RSS_CANDIDATES');
 expect(report.records.some(r=>r.path.includes('rssCaptureExclusions'))).toBe(true);expect(f.entries()).toEqual(before);
});
test('a final dated Pandillas snapshot does not alter the preceding CIFA acquisition fingerprint through the shared read cache',async()=>{
 const {f,state}=await fixture(),hash='e'.repeat(64),cross={projectId:id,fingerprint:hash,matches:[],queriedAt:'2026-12-03T16:52:04.151Z'},extended={...project,perfiladorPandillasCross:cross,evidence:[{source:'INSTITUTIONAL_PANDILLAS',evidenceId:'pandillas-cross-'+hash}]};f.seed(root+'/perfiladorPandillasCrosses/'+hash,{schema:'PERFILADOR_PANDILLAS_RECEIPT_V1',cross,scopeHash:perfiladorCrossHash(perfiladorCrossProjectScope({...extended,id}))});
 const scope=async()=>{const s=state(),source=await s.source!;s.source=Promise.resolve({...source,project:extended});return s;},strict=await readOrderedFlowContext(id,'cifa',await scope()),shared=await scope(),report=await readOrderedFlowContext(id,'report',shared),after=await readOrderedFlowContext(id,'cifa',shared);
 expect(report.statuses.gangs).toBe('PERSISTED_CAPTURE_SNAPSHOT');expect(after.statuses.gangs).toBe('STALE');expect(after.fingerprint).toBe(strict.fingerprint);expect(report.records.some(r=>r.path==='metadata/pandillasCapturedSourceState')).toBe(true);
});
