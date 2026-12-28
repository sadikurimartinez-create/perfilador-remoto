jest.mock('server-only',()=>({}),{virtual:true});
jest.mock('../src/lib/firebaseAdmin',()=>({getInstitutionalAdminDb:jest.fn()}));
jest.mock('../src/services/institutionalProjectAccessService',()=>({authorizeInstitutionalProjectAccess:jest.fn()}));
jest.mock('../src/services/perfiladorOrderedAnalysis',()=>({requirePreparedOrderedContext:jest.fn()}));
jest.mock('../src/services/institutionalIntelligenceTasking',()=>({readInstitutionalTaskingState:jest.fn()}));
jest.mock('../src/services/perfiladorContextGeneration',()=>({generatePerfiladorContext:jest.fn()}));
jest.mock('../src/services/perfiladorCifaAcquisition',()=>({acquireCifaSources:jest.fn()}));
jest.mock('../src/services/perfiladorOrderedContext',()=>({flowHash:(v:unknown)=>JSON.stringify(v),readOrderedFlowContext:jest.fn()}));
jest.mock('../src/services/placesStudyCriteria',()=>({buildPlacesStudyCriteria:jest.fn()}));
jest.mock('../src/services/perfiladorMultimodalSweep',()=>({resolvePerfiladorSweepGeography:jest.fn()}));
jest.mock('../src/lib/providers/googleProvider',()=>({GoogleProvider:jest.fn()}));
jest.mock('../src/lib/gdeltSourceCache',()=>({advanceCachedGdeltSource:jest.fn(),readGdeltCacheVersion:jest.fn().mockResolvedValue(1)}));
import {executePerfiladorCifa} from '../src/services/perfiladorCifaSweep';
import {getInstitutionalAdminDb} from '../src/lib/firebaseAdmin';
import {authorizeInstitutionalProjectAccess} from '../src/services/institutionalProjectAccessService';
import {requirePreparedOrderedContext} from '../src/services/perfiladorOrderedAnalysis';
import {readInstitutionalTaskingState} from '../src/services/institutionalIntelligenceTasking';
import {advanceCachedGdeltSource as advanceGdeltHistory} from '../src/lib/gdeltSourceCache';
import {resolveGdeltStudyWindow} from '../src/lib/gdeltStudyWindow';
import {acquireCifaSources} from '../src/services/perfiladorCifaAcquisition';
import {generatePerfiladorContext} from '../src/services/perfiladorContextGeneration';
import {cifaRequestedScope} from '../src/utils/cifaSearchScope';

const id='00000000-0000-4000-8000-000000000001',runId='00000000-0000-4000-8000-000000000002';
const tasking:any={status:'CURRENT',current:{id:'tasking-v1',version:1,content_sha256:'confirmed-period',payload:{observation_period:{date_from:'2024-01-01',date_to:'2026-12-01'},timezone:'America/Mexico_City'}}};
const studyWindow=resolveGdeltStudyWindow(tasking)!;
const project={id,estado:'ABIERTO',analystDraft:'conservar captura',photoIds:['original-photo']};
const initialRun=()=>({schema:'PERFILADOR_CIFA_RUN_V1',id:runId,projectId:id,inputFingerprint:'prepared',status:'ACQUIRING',
  rssPolicy:'RSS_STUDY_SOURCE_CAPTURE_V1',sourceUpdateMode:'LOCAL_ONLY',historyPolicy:'CACHED_STUDY_WINDOW_V2',historyBudgetUsed:0,studyWindow,location:'Aguascalientes',locationSource:'PERSISTED_CASE_LOCATION',
  plan:{queries:[{text:'movilidad',reason:'objetivo'}],limitations:[]},jobs:[{source:'gdelt_gkg',query:'movilidad',queryIndex:0}],sourceCursor:0,analysisCursor:0,coverage:[]});
const clone=<T,>(value:T):T=>JSON.parse(JSON.stringify(value));
let store:Map<string,any>;
function ref(path:string):any{return {path,get:async()=>({exists:store.has(path),data:()=>clone(store.get(path)??null)}),collection:(collection:string)=>({doc:(name:string)=>ref(path+'/'+collection+'/'+name)})};}
const execute=()=>executePerfiladorCifa({projectId:id,session:'fixture-session',action:'ACQUIRE',runId,inputFingerprint:'prepared'});
function result(complete=false){const cursor={revision:1,phase:complete?'COMPLETE':'COLLECTING',count:complete?1:0,cacheVersion:1};
 const coverage={policy:'GDELT_HISTORICAL_WINDOW_QUERY_V1',requestedWindow:studyWindow,from:studyWindow.from,to:studyWindow.to,endExclusive:true,queryComplete:complete,queriedWindows:complete?[studyWindow]:[],pendingWindows:complete?[]:[studyWindow]};
 return {cursor,complete,coverage,records:complete?[{id:'native-1',sourceUrl:'https://news.example/a',publishedAt:null,observedAt:'2025-01-01T10:00:00Z',reviewStatus:'PENDING_REVIEW'}]:[],budgetDelta:0,waitMs:complete?0:2000,blocked:null,diagnostic:null,cacheHit:complete,cacheReadAt:'2026-12-28T03:00:00Z',acquiredAt:'2026-12-28T02:00:00Z',rawPageReference:'projects/'+id+'/gdelt_acquisitions/a/record_pages/1',receipt:{},progress:{revision:1,stage:cursor.phase,pages:1,count:cursor.count,completedSegments:complete?1:0,totalSegments:1,retryAt:null}};}
beforeEach(()=>{
  jest.clearAllMocks();store=new Map([['projects/'+id,clone(project)],['projects/'+id+'/cifa_sweeps/'+runId,initialRun()]]);
  const db={doc:ref,runTransaction:async(fn:any)=>{const writes:any[]=[];const value=await fn({get:async(r:any)=>r.get(),set:(r:any,v:any)=>writes.push({path:r.path,value:v}),create:(r:any,v:any)=>writes.push({path:r.path,value:v,create:true})});for(const w of writes)if(w.create&&store.has(w.path))throw Error('ALREADY_EXISTS');for(const w of writes)store.set(w.path,clone(w.value));return value;}};
  (getInstitutionalAdminDb as jest.Mock).mockReturnValue(db);
  (authorizeInstitutionalProjectAccess as jest.Mock).mockResolvedValue({allowed:true,projectId:id,actor:{institutionalUserId:'analyst-fixture'},project});
  (requirePreparedOrderedContext as jest.Mock).mockResolvedValue({inputFingerprint:'prepared',sourceIds:[]});
  (readInstitutionalTaskingState as jest.Mock).mockResolvedValue(tasking);
  (advanceGdeltHistory as jest.Mock).mockResolvedValue(result());
});

test('historical ACQUIRE checkpoints internal progress without advancing the source or overwriting analyst capture',async()=>{
  const r=await execute();expect(r.run?.sourceCursor).toBe(0);expect(r.run?.historyProgress).toMatchObject({revision:1,waitMs:2000});
  expect(store.get('projects/'+id)).toEqual(project);expect(acquireCifaSources).not.toHaveBeenCalled();
  expect(advanceGdeltHistory).toHaveBeenCalledWith(expect.objectContaining({mode:'LOCAL_ONLY'}),null,expect.anything());
  expect([...store.keys()].some(p=>p.includes('assistantAnalyses')||p.includes('human_decision'))).toBe(false);
});
test('the whole-range completion retains page references, raw records and the final coverage, but does not approve evidence',async()=>{
  (advanceGdeltHistory as jest.Mock).mockResolvedValue(result(true));
  const r=await execute();expect(r.run).toMatchObject({sourceCursor:1,status:'ANALYZING',coverage:[{status:'PARTIAL',count:1,effectiveCoverage:{windowStatus:'FULL_STUDY_INDEX_QUERY',requestedWindowApplied:true,endExclusive:true}}]});
  const pageRefs=[...store.entries()].filter(([p])=>p.includes('/history_references/'));
  expect(pageRefs[0][1].references).toEqual([{reference:'https://news.example/a'}]);
  expect([...store.keys()].some(p=>p.includes('/records/')&&p.endsWith('history-final'))).toBe(true);
  const text=JSON.stringify([...store.entries()].filter(([p])=>p.includes('/records/')));
  expect(text).toContain('native-1');expect(text).toContain('PENDING_REVIEW');expect(store.get('projects/'+id)).toEqual(project);
});
test('a budget block persists an explicit pending window and cannot be mistaken for a completed/no-data source',async()=>{
  const blocked=result();blocked.cursor.revision=0;blocked.waitMs=0;(blocked as any).blocked='GDELT_HISTORY_PAID_QUERIES_DISABLED';
  (advanceGdeltHistory as jest.Mock).mockResolvedValue(blocked);
  const r=await execute();expect(r.run).toMatchObject({sourceCursor:0,status:'ACQUIRING',coverage:[],historyProgress:{blocked:'GDELT_HISTORY_PAID_QUERIES_DISABLED'}});
  expect([...store.keys()].some(p=>p.includes('/sources/')||p.includes('/records/'))).toBe(false);
});
test('a changed confirmed study period invalidates the old run before any external query',async()=>{
  (readInstitutionalTaskingState as jest.Mock).mockResolvedValue({...tasking,current:{...tasking.current,version:2}});
  await expect(execute()).rejects.toThrow('CIFA_INPUTS_CHANGED');expect(advanceGdeltHistory).not.toHaveBeenCalled();
});
test('a missing/currently stale study period cannot silently fall back to the latest partition',async()=>{
  (readInstitutionalTaskingState as jest.Mock).mockResolvedValue({...tasking,status:'STALE'});
  await expect(execute()).rejects.toThrow('CONFIRMED_STUDY_PERIOD_REQUIRED');expect(acquireCifaSources).not.toHaveBeenCalled();expect(advanceGdeltHistory).not.toHaveBeenCalled();
});
test('an unfinished legacy run is conserved but cannot resume a recent partition as historical coverage',async()=>{
  const row=store.get('projects/'+id+'/cifa_sweeps/'+runId);delete row.historyPolicy;
  await expect(execute()).rejects.toThrow('CIFA_GDELT_HISTORICAL_REPLAN_REQUIRED');
  expect(acquireCifaSources).not.toHaveBeenCalled();expect(advanceGdeltHistory).not.toHaveBeenCalled();
  expect(store.get('projects/'+id)).toEqual(project);
});
test('revoked access after an external response prevents persistence of that response',async()=>{
  (advanceGdeltHistory as jest.Mock).mockImplementation(async()=>{(authorizeInstitutionalProjectAccess as jest.Mock).mockResolvedValue({allowed:false});return result(true);});
  await expect(execute()).rejects.toThrow('CIFA_ACCESS_DENIED');expect(store.get('projects/'+id+'/cifa_sweeps/'+runId)).toEqual(initialRun());
});
test('closing the browser permits archiving an already funded response with current access, then cancels the analytical run',async()=>{
  const abort=new AbortController();let sourceArchivingAuthorized=false;
  (advanceGdeltHistory as jest.Mock).mockImplementation(async(_request,_cursor,deps)=>{abort.abort();await deps.afterProvider();sourceArchivingAuthorized=true;return result(true);});
  await expect(executePerfiladorCifa({projectId:id,session:'fixture-session',action:'ACQUIRE',runId,inputFingerprint:'prepared',signal:abort.signal})).rejects.toThrow('CIFA_CANCELLED');
  expect(sourceArchivingAuthorized).toBe(true);expect(store.get('projects/'+id+'/cifa_sweeps/'+runId)).toEqual(initialRun());
});
test('a competing request that already advanced the cursor wins; stale data is not written twice',async()=>{
  (advanceGdeltHistory as jest.Mock).mockImplementation(async()=>{const row=store.get('projects/'+id+'/cifa_sweeps/'+runId);row.historyActive={revision:3};row.historyProgress={revision:3};return result();});
  const r=await execute();expect(r.run?.historyProgress?.revision).toBe(3);
  expect([...store.keys()].some(p=>p.includes('/history_receipts/'))).toBe(false);
});
test('repeating a completed local analysis with unchanged inputs and cache does not regenerate an AI plan or reacquire sources',async()=>{
  const row={...initialRun(),status:'COMPLETED',cacheVersion:1,scopeFingerprint:JSON.stringify(cifaRequestedScope(project))};
  store.set('projects/'+id+'/cifa_sweeps/'+runId,row);store.set('projects/'+id+'/cifa_flow_state/latest',{runId});
  const answer=await executePerfiladorCifa({projectId:id,session:'fixture-session',action:'PLAN',inputFingerprint:'prepared',sourceUpdateMode:'LOCAL_ONLY'});
  expect(answer.run?.id).toBe(runId);expect(generatePerfiladorContext).not.toHaveBeenCalled();expect(advanceGdeltHistory).not.toHaveBeenCalled();expect(acquireCifaSources).not.toHaveBeenCalled();expect(store.get('projects/'+id)).toEqual(project);
});
