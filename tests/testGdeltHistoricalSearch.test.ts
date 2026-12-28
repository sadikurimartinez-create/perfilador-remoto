jest.mock('server-only',()=>({}),{virtual:true});
import {gdeltLocalMidnight,resolveGdeltStudyWindow,type GdeltStudyWindow} from '../src/lib/gdeltStudyWindow';
import {gdeltHistoricalSql} from '../src/lib/gdeltHistoricalQuery';
import {advanceGdeltHistory,initialGdeltHistoryState,gdeltHistoryCoverage,gdeltHistoryQueryBudget,gdeltHistoricalRawChunks,gdeltHistoricalSegment,gdeltHistoricalDictionaryBinding,type HistorySpec,type HistoryClient} from '../src/lib/gdeltHistoricalSearch';
import {cifaEffectiveCoverage} from '../src/utils/cifaSearchScope';
import {compileGdeltNativeQuery} from '../src/lib/gdeltNativeQuery';
import {cifaHistoryBlockMessage,cifaStepAdvanced} from '../src/utils/cifaHistoryProgress';

const tasking=(from='2024-01-01',to='2026-12-01',timezone='America/Mexico_City'):any=>({status:'CURRENT',current:{id:'tasking-v1',version:1,content_sha256:'a'.repeat(64),payload:{observation_period:{date_from:from,date_to:to},timezone}}});
const window=resolveGdeltStudyWindow(tasking())!;
const spec=(kind:'GKG'|'NGRAMS'='GKG'):HistorySpec=>({runId:'fixture-run',sourceIndex:3,kind,query:'movilidad OR iluminación',location:'Aguascalientes',window:resolveGdeltStudyWindow(tasking('2025-04-03','2025-04-03','UTC'))!});
const now=()=>Date.parse('2026-12-28T01:00:00Z');
const minimum=10*1024*1024;
const page=(rows:Record<string,string>[],token?:string,totalRows=rows.length)=>({jobComplete:true,totalRows:String(totalRows),schema:{fields:Object.keys(rows[0]??{url:'',indexedAt:'',matchingTerms:''}).map(name=>({name}))},rows:rows.map(row=>({f:Object.values(row).map(v=>({v}))})),...(token?{pageToken:token}:{})});
const gkgRow=(url='https://news.example/nota')=>({url,indexedAt:'2025-04-03T10:12:00.000Z',matchingTerms:JSON.stringify(['movilidad','aguascalientes']),nativeJson:JSON.stringify({GKGRECORDID:'20250403101200-T1',DATE:20250403101200,SourceCommonName:'news.example',V2Locations:'4#Aguascalientes#MX#MX01##21.88#-102.29#123#40'})});
function client(resultPages:any[]=[page([gkgRow()])]){
  let i=0;
  const request=jest.fn(async(method:string,path:string,body?:any)=>{
    if(body?.configuration?.dryRun)return {statistics:{query:{totalBytesProcessed:String(minimum)}}};
    if(method==='POST')return {jobReference:body.jobReference};
    if(path.startsWith('/jobs/'))return {status:{state:'DONE'},statistics:{query:{totalBytesBilled:String(minimum)}}};
    return resultPages[i++];
  });
  return {project:'fixture-project',request} satisfies HistoryClient;
}
const dependencies=(c:HistoryClient)=>({client:c,now,paidQueriesEnabled:true});
test('raw archive chunks round-trip all native metadata including emoji across a chunk boundary',()=>{
  const native='a'.repeat(59999)+'📍'+JSON.stringify(gkgRow())+'b'.repeat(65000),chunks=gdeltHistoricalRawChunks(native);
  expect(chunks.map(v=>Buffer.from(v,'utf8').toString('utf8')).join('')).toBe(native);expect(chunks.every(v=>Buffer.byteLength(v)<200000)).toBe(true);
});

test('uses all 1066 local calendar days of the confirmed real-case period with an exclusive end',()=>{
  expect(window).toMatchObject({from:'2024-01-01T06:00:00.000Z',to:'2026-12-02T06:00:00.000Z',endExclusive:true,calendarDays:1066,taskingVersion:1});
  expect(resolveGdeltStudyWindow({...tasking(),status:'STALE'})).toBeNull();
  expect(resolveGdeltStudyWindow({status:'MISSING',current:null} as any)).toBeNull();
});
test('the entire real study is partitioned without a gap, overlap or latest-only cutoff',()=>{
  const s={...spec('NGRAMS'),window},state=initialGdeltHistoryState(s);let count=0,hours=0,through=window.from;
  while(Date.parse(state.segmentFrom)<Date.parse(window.to)){
    const segment=gdeltHistoricalSegment(s,state);expect(segment.from).toBe(through);
    hours+=(Date.parse(segment.to)-Date.parse(segment.from))/3600000;count++;through=segment.to;
    if(through===window.to)break;state.segmentFrom=through;
  }
  expect(count).toBe(1067);expect(hours).toBe(1066*24);expect(through).toBe(window.to);
});
test.each([['2021-04-04',23],['2021-10-31',25],['2024-02-29',24]])('resolves local midnights independently across DST and leap dates: %s', (date,hours)=>{
  const w=resolveGdeltStudyWindow(tasking(date,date))!;
  expect((Date.parse(w.to)-Date.parse(w.from))/3600000).toBe(hours);expect(w.calendarDays).toBe(1);
});
test.each(['2025-02-29','2024-13-01','2024-2-01'])('rejects corrupt calendar date %s instead of normalizing it',date=>expect(()=>gdeltLocalMidnight(date,'America/Mexico_City')).toThrow());

test.each(['NGRAMS','GKG'] as const)('SQL for %s covers the confirmed window using named parameters and has no first-page LIMIT',kind=>{
  const sql=gdeltHistoricalSql(kind,spec().query,spec().location,window,kind==='NGRAMS'?['Aguascalientes']:undefined);
  expect(sql.queryParameters.slice(0,2).map(v=>v.parameterValue.value)).toEqual([window.from,window.to]);
  expect(sql.query).not.toMatch(/\bLIMIT\s+\d+/i);expect(sql.query).not.toContain('movilidad');expect(sql.query).not.toContain('Aguascalientes');
  expect(sql.query).toContain('gdelt-bq.gdeltv2.');
});
test('historical dictionary discovers original casing/punctuation over the entire period; it does not guess just six variants',()=>{
  const sql=gdeltHistoricalSql('NGRAMS','movilidad','Ciudad de México',window);
  expect(sql.stage).toBe('DICTIONARY');expect(sql.query).toContain('SELECT DISTINCT ngram');
  expect(sql.queryParameters.find(p=>p.name==='seeds')?.parameterValue.arrayValues?.map((v:any)=>v.value)).toEqual(expect.arrayContaining(['ciudad','movilidad']));
  expect(sql.query).toContain('date>=@from AND date<@to');
});
test('historical context matching preserves Boolean AND/OR/phrases and never stitches snippet text',()=>{
  const q=compileGdeltNativeQuery('"Guadalupe Peralta" (movilidad OR iluminación)','Aguascalientes');
  const predicate=q.sql(t=>'H'+q.terms.indexOf(t));
  expect(predicate).toContain('H3 AND');expect(predicate).toMatch(/H0 AND.*H1.*OR.*H2/);
  expect(q.match(new Set(['guadalupe peralta','movilidad','aguascalientes']))).toBe(true);
  expect(q.match(new Set(['guadalupe','peralta','movilidad','aguascalientes']))).toBe(false);
  const sql=gdeltHistoricalSql('NGRAMS','"Guadalupe Peralta" (movilidad OR iluminación)','Aguascalientes',window,['Aguascalientes']);
  expect(sql.query).toContain('GROUP BY url,date');expect(sql.query).toContain('LOGICAL_OR');expect(sql.query).not.toContain('STRING_AGG');
});
test('GKG is partition-pruned with exact index-time boundaries, and matching does not join text across metadata fields',()=>{
  const sql=gdeltHistoricalSql('GKG','movilidad','Aguascalientes',window);
  expect(sql.query).toContain('_PARTITIONTIME>=TIMESTAMP_TRUNC(@from,DAY)');expect(sql.query).toContain('TIMESTAMP_SUB(@to,INTERVAL 1 MICROSECOND)');
  expect(sql.query).toContain('AND DATE<CAST');expect(sql.query).toContain('UNNEST(normalized) field');
});
test('paid history is disabled by default and makes zero external requests',async()=>{
  const old=process.env.GDELT_HISTORY_MAX_BYTES_PER_QUERY;delete process.env.GDELT_HISTORY_MAX_BYTES_PER_QUERY;
  try{expect(gdeltHistoryQueryBudget()).toBe(0);const c=client();const r=await advanceGdeltHistory(spec(),null,0,{client:c,now});expect(r.blocked).toBe('GDELT_HISTORY_PAID_QUERIES_DISABLED');expect(c.request).not.toHaveBeenCalled();expect(r.state.stage).not.toBe('COMPLETE');}
  finally{if(old===undefined)delete process.env.GDELT_HISTORY_MAX_BYTES_PER_QUERY;else process.env.GDELT_HISTORY_MAX_BYTES_PER_QUERY=old;}
});
test('a budget rejection only executes a free dry run and submits no paid job',async()=>{
  const c=client(),r=await advanceGdeltHistory(spec(),null,minimum-1,dependencies(c));
  expect(r.blocked).toBe('GDELT_HISTORY_BYTE_BUDGET_EXCEEDED');expect(c.request).toHaveBeenCalledTimes(1);
  expect((c.request.mock.calls[0][2] as any).configuration.dryRun).toBe(true);expect(r.budgetDelta).toBe(0);
});
test('submission is deterministic and bounded even if the response is lost before checkpointing',async()=>{
  const c=client(),a=await advanceGdeltHistory(spec(),null,minimum,dependencies(c)),b=await advanceGdeltHistory(spec(),null,minimum,dependencies(c));
  expect(a.state.jobId).toBe(b.state.jobId);expect(a.state.revision).toBe(1);expect(a.budgetDelta).toBe(minimum);
  const submissions=c.request.mock.calls.filter(v=>(v[2] as any)?.configuration?.query?.maximumBytesBilled);
  expect(submissions).toHaveLength(2);expect((submissions[0][2] as any).configuration.query.maximumBytesBilled).toBe(String(minimum));
});
test('BigQuery duplicate-job 409 resumes the same immutable job',async()=>{
  const c=client();c.request.mockImplementation(async(method,path,body:any)=>{if(body.configuration.dryRun)return {statistics:{query:{totalBytesProcessed:String(minimum)}}};throw {response:{status:409}};});
  const r=await advanceGdeltHistory(spec(),null,minimum,dependencies(c));expect(r.blocked).toBeNull();expect(r.state.jobId).toMatch(/^perfilador_gdelt_/);
});
test('all pages are drained before the full requested range is marked queried; no latest-partition substitution',async()=>{
  const c=client([page([gkgRow()],'next-page',2),page([gkgRow('https://news.example/second')],undefined,2)]);
  const a=await advanceGdeltHistory(spec(),null,minimum,dependencies(c));
  const b=await advanceGdeltHistory(spec(),a.state,0,dependencies(c));
  expect(b.records).toHaveLength(1);expect(b.state.pageToken).toBe('next-page');expect(b.state.stage).not.toBe('COMPLETE');
  expect(gdeltHistoryCoverage(spec(),b.state).queriedWindows).toEqual([]);
  const d=await advanceGdeltHistory(spec(),b.state,0,dependencies(c));expect(d.state.stage).toBe('COMPLETE');expect(d.state.count).toBe(2);
  expect(c.request.mock.calls.some(call=>call[1].includes('pageToken=next-page'))).toBe(true);
  const coverage=gdeltHistoryCoverage(spec(),d.state),effective=cifaEffectiveCoverage('gdelt_gkg',new Date(now()).toISOString(),spec().window,coverage);
  expect(effective).toMatchObject({requestedWindowApplied:true,endExclusive:true,windowStatus:'FULL_STUDY_INDEX_QUERY',completeness:'PARTIAL_PROVIDER_COVERAGE',absenceOfAntecedentsEstablished:false});
  expect(coverage.inventoryComplete).toBe(false);expect(coverage.pendingWindows).toEqual([]);
});
test('finishing one daily segment resumes the next and cannot certify the whole study prematurely',async()=>{
  const s={...spec(),window:resolveGdeltStudyWindow(tasking('2025-04-03','2025-04-04','UTC'))!};
  const c=client([page([gkgRow()]),page([{...gkgRow('https://news.example/day2'),indexedAt:'2025-04-04T10:00:00.000Z'}])]);
  const start=initialGdeltHistoryState(s);start.segmentMode='UTC_DAY';
  const a=await advanceGdeltHistory(s,start,minimum,dependencies(c)),b=await advanceGdeltHistory(s,a.state,minimum,dependencies(c));
  expect(b.state.stage).toBe('QUERY');expect(b.state.completedSegments).toBe(1);expect(b.state.jobId).toBeNull();
  expect(gdeltHistoryCoverage(s,b.state)).toMatchObject({queryComplete:false,pendingWindows:[{from:'2025-04-04T00:00:00.000Z'}]});
  const d=await advanceGdeltHistory(s,b.state,minimum,dependencies(c));expect(d.state.jobId).not.toBe(a.state.jobId);
  const e=await advanceGdeltHistory(s,d.state,minimum,dependencies(c));expect(e.state.stage).toBe('COMPLETE');expect(e.state.completedSegments).toBe(2);expect(e.state.count).toBe(2);
  expect(gdeltHistoryCoverage(s,e.state).queriedWindows).toEqual([{from:s.window.from,to:s.window.to,endExclusive:true}]);
});
test('GKG queries the full requested period in one job when the byte and monthly budgets permit it',async()=>{
  const s={...spec(),window},c=client(),a=await advanceGdeltHistory(s,null,minimum,dependencies(c));
  const submitted=c.request.mock.calls.find(v=>(v[2] as any)?.configuration?.query?.maximumBytesBilled)![2] as any;
  expect(submitted.configuration.query.queryParameters.slice(0,2).map((p:any)=>p.parameterValue.value)).toEqual([window.from,window.to]);
  const b=await advanceGdeltHistory(s,a.state,minimum,dependencies(c));
  expect(gdeltHistoryCoverage(s,b.state)).toMatchObject({queryComplete:true,totalSegments:1,queriedWindows:[{from:window.from,to:window.to}]});
});
test('a whole-period GKG estimate that exceeds the per-query cap is replanned into daily segments before spending',async()=>{
  const s={...spec(),window},c=client();
  c.request.mockResolvedValue({statistics:{query:{totalBytesProcessed:String(minimum*2)}}});
  const a=await advanceGdeltHistory(s,null,minimum,dependencies(c));
  expect(a.state.segmentMode).toBe('UTC_DAY');expect(a.state.revision).toBe(1);expect(a.blocked).toBeNull();
  expect(c.request).toHaveBeenCalledTimes(1);expect((c.request.mock.calls[0][2] as any).configuration.dryRun).toBe(true);
});
test('a diagnostic subwindow cannot claim that the wider requested study window was applied',()=>{
  const s=spec(),state=initialGdeltHistoryState(s);state.stage='COMPLETE';state.completedThrough=s.window.to;state.completedSegments=1;
  const effective=cifaEffectiveCoverage('gdelt_gkg',new Date(now()).toISOString(),window,gdeltHistoryCoverage(s,state));
  expect(effective.requestedWindowApplied).toBe(false);expect(effective.effectiveWindow).toBeNull();
});
test('polling a running job does not increment source/data cursors or re-submit billable work',async()=>{
  const c=client(),a=await advanceGdeltHistory(spec(),null,minimum,dependencies(c));c.request.mockResolvedValue({status:{state:'RUNNING'}});
  const b=await advanceGdeltHistory(spec(),a.state,0,dependencies(c));expect(b.state).toEqual(a.state);expect(b.waitMs).toBeGreaterThan(0);expect(b.records).toEqual([]);expect(b.budgetDelta).toBe(0);
});
test('a response missing pages cannot certify whole-window coverage even if BigQuery says jobComplete',async()=>{
  const c=client([page([gkgRow()],undefined,2)]),a=await advanceGdeltHistory(spec(),null,minimum,dependencies(c)),b=await advanceGdeltHistory(spec(),a.state,0,dependencies(c));
  expect(b.blocked).toContain('MISSING_RESULT_PAGES');expect(b.state).toEqual(a.state);expect(b.records).toEqual([]);
});
test('a repeated provider cursor blocks instead of re-ingesting the same page forever',async()=>{
  const c=client([page([gkgRow()],'same',3),page([gkgRow()],'same',3)]),a=await advanceGdeltHistory(spec(),null,minimum,dependencies(c));
  const b=await advanceGdeltHistory(spec(),a.state,0,dependencies(c)),d=await advanceGdeltHistory(spec(),b.state,0,dependencies(c));
  expect(d.blocked).toContain('PAGE_CURSOR_STUCK');expect(d.state).toEqual(b.state);
});
test('large native pages are retried with fewer rows at the same cursor without truncation or a second paid job',async()=>{
  const big=(url:string)=>{const raw=gkgRow(url),native=JSON.parse(raw.nativeJson);native.AllNames='a'.repeat(900000);return {...raw,nativeJson:JSON.stringify(native)};};
  const first=big('https://news.example/first'),second=big('https://news.example/second');
  const c=client([page([first,second],undefined,2),page([first],'next',2),page([second],undefined,2)]);
  const a=await advanceGdeltHistory(spec(),null,minimum,dependencies(c)),b=await advanceGdeltHistory(spec(),a.state,minimum,dependencies(c));
  expect(b.state.pageSize).toBe(1);expect(b.state.pages).toBe(0);expect(b.records).toEqual([]);expect(b.budgetDelta).toBe(0);
  const d=await advanceGdeltHistory(spec(),b.state,minimum,dependencies(c)),e=await advanceGdeltHistory(spec(),d.state,minimum,dependencies(c));
  expect((d.records[0] as any).nativeRecord.AllNames).toHaveLength(900000);expect(e.state.count).toBe(2);expect(e.state.stage).toBe('COMPLETE');
  expect(c.request.mock.calls.filter(call=>call[0]==='POST'&&!(call[2] as any)?.configuration?.dryRun)).toHaveLength(1);
});
test('native index dates and GKG centroids never become verified publication/event coordinates',async()=>{
  const c=client(),a=await advanceGdeltHistory(spec(),null,minimum,dependencies(c)),b=await advanceGdeltHistory(spec(),a.state,0,dependencies(c));
  expect(b.records[0]).toMatchObject({publishedAt:null,eventLocation:null,reviewStatus:'PENDING_REVIEW',locations:[{lat:21.88,lng:-102.29,coordinateMeaning:'GAZETTEER_CENTROID_NOT_EVENT_POINT'}]});
  expect(b.records[0].geometry).toBeUndefined();
});
test('invalid/out-of-window native records are quarantined losslessly, never silently deleted or admitted',async()=>{
  const c=client([page([{...gkgRow(),indexedAt:'2023-12-31T23:59:59Z'}])]),a=await advanceGdeltHistory(spec(),null,minimum,dependencies(c)),b=await advanceGdeltHistory(spec(),a.state,0,dependencies(c));
  expect(b.records).toEqual([]);expect(b.quarantinedRecords).toHaveLength(1);expect(b.quarantinedRecords[0]).toMatchObject({admissible:false,record:{indexedAt:'2023-12-31T23:59:59Z'}});expect(b.state.invalidRecords).toBe(1);
});
test('a source returning records outside the Boolean/geographic scope blocks and preserves the prior page cursor',async()=>{
  const c=client([page([{...gkgRow(),matchingTerms:'["movilidad"]'}])]),a=await advanceGdeltHistory(spec(),null,minimum,dependencies(c)),b=await advanceGdeltHistory(spec(),a.state,0,dependencies(c));
  expect(b.blocked).toContain('SCOPE_MISMATCH');expect(b.state).toEqual(a.state);expect(b.records).toEqual([]);
});
test('native dictionary is paginated and then used to select matching native contexts',async()=>{
  const c=client([page([{ngram:'Aguascalientes,'}],'dict-next',2),page([{ngram:'AGUASCALIENTES'}],undefined,2)]);
  const a=await advanceGdeltHistory(spec('NGRAMS'),null,minimum*2,dependencies(c));
  const b=await advanceGdeltHistory(spec('NGRAMS'),a.state,minimum,dependencies(c));expect(b.state.stage).toBe('DICTIONARY');
  const d=await advanceGdeltHistory(spec('NGRAMS'),b.state,minimum,dependencies(c));expect(d.state.stage).toBe('QUERY');expect(d.state.grams).toEqual(['Aguascalientes,','AGUASCALIENTES']);
  const e=await advanceGdeltHistory(spec('NGRAMS'),d.state,minimum,dependencies(c));
  const body=c.request.mock.calls.at(-1)![2] as any;
  expect(body.configuration.query.queryParameters.find((p:any)=>p.name==='grams').parameterValue.arrayValues).toEqual([{value:'Aguascalientes,'},{value:'AGUASCALIENTES'}]);expect(e.state.jobId).not.toBe(a.state.jobId);
});
test('completed native dictionary is reused across lexical queries without a second paid dictionary scan',async()=>{
  const c=client(),job={stage:'DICTIONARY',jobId:'dictionary-job',sqlSha256:gdeltHistoricalDictionaryBinding(spec('NGRAMS'),null),table:'gdelt-bq.gdeltv2.webngrams',estimatedBytes:minimum,billedBytes:minimum};
  const a=await advanceGdeltHistory(spec('NGRAMS'),null,minimum,{...dependencies(c),dictionary:{grams:['Aguascalientes'],job,location:spec().location,segment:gdeltHistoricalSegment(spec('NGRAMS'),null)}});
  expect(a.state.stage).toBe('QUERY');expect(a.state.jobs[0].reused).toBe(true);expect(a.budgetDelta).toBe(minimum);
  expect(c.request.mock.calls.filter(call=>(call[2] as any)?.configuration?.query?.query?.includes('SELECT DISTINCT ngram'))).toHaveLength(0);
});
test('a genuinely empty whole-range response is distinct from unavailable/pending, and does not prove absence',async()=>{
  const c=client([page([])]),a=await advanceGdeltHistory(spec(),null,minimum,dependencies(c)),b=await advanceGdeltHistory(spec(),a.state,0,dependencies(c));
  expect(b.state.stage).toBe('COMPLETE');expect(b.state.count).toBe(0);expect(gdeltHistoryCoverage(spec(),b.state)).toMatchObject({queryComplete:true,inventoryComplete:false,publicationDatesVerified:false});
});
test.each([['accessDenied',403],['billingNotEnabled',403],['rateLimitExceeded',429]])('provider error %s remains a visible blocked run, not successful empty data',async(reason,status)=>{
  const c=client();c.request.mockRejectedValue({response:{status,data:{error:{errors:[{reason}]}}}});
  const a=await advanceGdeltHistory(spec(),null,minimum,dependencies(c));expect(a.blocked).toBe('GDELT_HISTORY_'+reason);expect(a.diagnostic).toMatchObject({httpStatus:status,reason});expect(a.state.revision).toBe(0);
});
test('changed study/tasking/query cannot reuse an old cursor or its paid job',async()=>{
  const s=spec(),state=initialGdeltHistoryState(s),c=client();
  await expect(advanceGdeltHistory({...s,query:'otra búsqueda'},state,minimum,dependencies(c))).rejects.toThrow('SCOPE_CHANGED');expect(c.request).not.toHaveBeenCalled();
});
test('a monthly budget block is resumable in the next billing period, with no paid submission while paused',async()=>{
  const c=client();c.request.mockRejectedValue({code:'MONTHLY_BUDGET_EXHAUSTED'});
  const a=await advanceGdeltHistory(spec(),null,minimum,dependencies(c));
  expect(a.blocked).toBe('GDELT_HISTORY_MONTHLY_BUDGET_PAUSED');expect(a.state.notBefore).toBe('2027-01-01T08:00:00.000Z');
  await advanceGdeltHistory(spec(),a.state,minimum,{...dependencies(c),now:()=>now()+60000});expect(c.request).toHaveBeenCalledTimes(1);
  const next=client(),b=await advanceGdeltHistory(spec(),a.state,minimum,{...dependencies(next),now:()=>Date.parse('2027-01-01T08:00:01Z')});
  expect(b.blocked).toBeNull();expect(b.state.jobId).not.toBeNull();
});
test('a daily quota rejection pauses until Pacific midnight, preserving the active segment',async()=>{
  const c=client();c.request.mockImplementation(async(method,path,body:any)=>{if(body?.configuration?.dryRun)return {statistics:{query:{totalBytesProcessed:String(minimum)}}};throw {response:{status:403,data:{error:{errors:[{reason:'quotaExceeded'}]}}}};});
  const a=await advanceGdeltHistory(spec(),null,minimum,dependencies(c));expect(a.blocked).toBe('GDELT_HISTORY_DAILY_QUOTA_PAUSED');
  expect(a.state.segmentFrom).toBe(spec().window.from);expect(a.state.notBefore).toBe('2026-12-28T08:00:00.000Z');
  await advanceGdeltHistory(spec(),a.state,minimum,dependencies(c));expect(c.request).toHaveBeenCalledTimes(2);
});
test('a failed zero-billed quota job can retry with a fresh id only after the quota reset',async()=>{
  const c=client(),a=await advanceGdeltHistory(spec(),null,minimum,dependencies(c));
  c.request.mockResolvedValue({status:{state:'DONE',errorResult:{reason:'quotaExceeded'}},statistics:{query:{totalBytesBilled:'0'}}});
  const b=await advanceGdeltHistory(spec(),a.state,0,dependencies(c));expect(b.state.jobId).toBeNull();expect(b.budgetDelta).toBe(-minimum);
  expect(b.state.jobs[0].error).toBe('quotaExceeded');
  const fresh=client(),d=await advanceGdeltHistory(spec(),b.state,minimum,{...dependencies(fresh),now:()=>Date.parse('2026-12-28T08:00:01Z')});
  expect(d.blocked).toBeNull();expect(d.state.jobId).not.toBe(a.state.jobId);
});
test('unavailable historical dates and future days block without narrowing the human study period',async()=>{
  const c=client(),s=spec('NGRAMS');s.window=resolveGdeltStudyWindow(tasking('2019-01-01','2019-02-01'))!;
  expect((await advanceGdeltHistory(s,null,minimum,dependencies(c))).blocked).toBe('GDELT_HISTORY_WINDOW_PRECEDES_DATASET');
  s.window=resolveGdeltStudyWindow(tasking('2026-12-27','2026-12-30'))!;
  expect((await advanceGdeltHistory(s,null,minimum,dependencies(c))).blocked).toBe('GDELT_HISTORY_WINDOW_NOT_YET_OBSERVABLE');expect(c.request).not.toHaveBeenCalled();
});
test('UI accepts durable historical page progress and explicit polling, but rejects a stuck cursor',()=>{
  const old={sourceCursor:3,analysisCursor:0},progress:any={revision:1,waitMs:0,blocked:null};
  expect(cifaStepAdvanced(old,{...old,status:'ACQUIRING',historyProgress:progress},true)).toBe(true);
  expect(cifaStepAdvanced({...old,historyProgress:progress},{...old,status:'ACQUIRING',historyProgress:{...progress,waitMs:2000}},true)).toBe(true);
  expect(cifaStepAdvanced({...old,historyProgress:progress},{...old,status:'ACQUIRING',historyProgress:progress},true)).toBe(false);
  expect(cifaHistoryBlockMessage({blocked:'GDELT_HISTORY_PAID_QUERIES_DISABLED'} as any)).toContain('desactivado');
});
