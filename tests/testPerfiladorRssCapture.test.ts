jest.mock('server-only',()=>({}),{virtual:true});
jest.mock('../src/lib/firebaseAdmin',()=>({getInstitutionalAdminDb:jest.fn(),getInstitutionalAdminBucket:jest.fn()}));
import {createHash} from 'node:crypto';
import {gunzipSync} from 'node:zlib';
import {archiveRssNativeFeed,prepareRssCapture,persistRssCapture,readCurrentRssInputs,rssAnalyticalBacking,hydrateRssAnalyticalBacking} from '../src/services/perfiladorRssCapture';
import {documentaryEvidenceCards,buildAnalyticalBridge,cycleHash} from '../src/utils/perfiladorAnalyticalBridge';
import {assertCycleSourceCoverage} from '../src/utils/canonicalCycleGrounding';
import {adminFixture} from './helpers/p8InstitutionalAdminFixture';
import {cycleFixture} from './helpers/intelligenceCycleFixture';
const projectId='00000000-0000-4000-8000-000000000001',runId='00000000-0000-4000-8000-000000000002',base='projects/'+projectId;
const sha=(s:string)=>createHash('sha256').update(s).digest('hex');
const window={from:'2024-01-01T06:00:00.000Z',to:'2026-12-02T06:00:00.000Z',endExclusive:true as const};
const project={estado:'ABIERTO',analystDraft:'original capture',photos:['original-photo']};
const article={id:'rss:'+sha('https://press.example/nota'),title:'Reporte de mantenimiento de un espacio público',description:'Guadalupe Peralta: el medio reporta mantenimiento de un espacio; requiere comprobación de campo.',link:'https://press.example/nota',sourceReference:'src/lib/osintSources.ts:getRegionalRSSFeeds',sourceId:'regional-rss-feeds',source:'QA publisher',sourceKind:'PRESS',feedUrl:'https://press.example/feed/',publishedAt:'2026-08-25T10:29:17.000Z',acquiredAt:'2026-12-28T15:00:10.000Z',nativeAcquiredAt:'2026-12-28T15:00:01.000Z',nativeSourceId:'publisher-original',nativeSourceReference:'https://press.example/nota',observations:[],locationMatches:['Guadalupe Peralta'],topicMatches:[],spatialStatus:'TEXT_MATCH_NOT_GEOCODED'};
const input=()=>({projectId,runId,sourceIndex:3,project,query:'"Guadalupe Peralta"',publicationWindow:window,inputFingerprint:'current-source-basis',envelope:{sourceKey:'rss_regional',acquiredAt:'2026-12-28T15:00:10.000Z',sourceReference:'src/lib/osintSources.ts:getRegionalRSSFeeds',data:[article],providerMetadata:{nativeCoverage:{filterApplied:true,from:window.from,to:window.to},nativeArchives:[]}}});
test('immutable private native feeds retain exact bytes, receipt time and source hash without public download tokens',async()=>{
 let stored:any;const save=jest.fn(async(bytes:any,options:any)=>{stored={bytes,options};}),metadata=jest.fn(async()=>[{metadata:stored.options.metadata.metadata}]);
 const bucket={file:jest.fn(()=>({save,getMetadata:metadata}))},xml='<rss>entire native response, including excluded publications</rss>';
 const result=await archiveRssNativeFeed(projectId,runId,3,{source:{id:'publisher',name:'Publisher',url:'https://press.example/feed/'},xml,sha256:sha(xml),acquiredAt:'2026-12-28T15:00:01.000Z'},bucket);
 expect(gunzipSync(stored.bytes).toString('utf8')).toBe(xml);expect(stored.options.preconditionOpts.ifGenerationMatch).toBe(0);expect(stored.options.metadata.cacheControl).toBe('private,no-store');
 expect(JSON.stringify(stored.options)).not.toContain('firebaseStorageDownloadTokens');expect(result).toMatchObject({sha256:sha(xml),acquiredAt:'2026-12-28T15:00:01.000Z'});
});
test('native publisher references and reception timestamps survive the generic CIFA provenance wrapper',()=>{
 const capture=prepareRssCapture(input());expect(capture.pages[0][0]).toMatchObject({sourceReference:article.link,sourceId:'publisher-original',acquiredAt:article.nativeAcquiredAt});expect(capture.metadata.reviewStatus).toBe('PENDING_REVIEW');
});
test('source capture enters the documentary inventory without altering the case or inventing human decisions',async()=>{
 const f=adminFixture({[base]:project});await persistRssCapture(input(),f.db);const result=await readCurrentRssInputs(projectId,project,window,f.db);
 expect(f.get(base)).toEqual(project);expect(result.status).toBe('PENDING_HUMAN_EVALUATION');expect(result.records).toHaveLength(1);
 const cards=documentaryEvidenceCards(result.records,'QA area');expect(cards).toHaveLength(1);expect(cards[0]).toMatchObject({source:'OSINT',sourceReference:article.link,publishedAt:article.publishedAt,acquiredAt:article.nativeAcquiredAt});
 expect(cards[0].limitation).toContain('Publicación no acredita fecha del hecho');expect(f.entries().some(([p])=>/evaluations|acceptance|reportPublications/.test(p))).toBe(false);
});
test('retries are idempotent; two query observations of the same native article remain one documentary card',async()=>{
 const f=adminFixture({[base]:project});await persistRssCapture(input(),f.db);await persistRssCapture(input(),f.db);
 await persistRssCapture({...input(),runId:'00000000-0000-4000-8000-000000000003',query:'"Guadalupe Peralta" mantenimiento'},f.db);
 const result=await readCurrentRssInputs(projectId,project,window,f.db);expect(result.records).toHaveLength(1);expect(JSON.parse(result.records[0].content).nativeCaptureRefs).toHaveLength(2);
});
test('scope and period changes keep historical captures in custody and exclude them from current analysis',async()=>{
 const f=adminFixture({[base]:project});await persistRssCapture(input(),f.db);const before=f.entries();
 const result=await readCurrentRssInputs(projectId,project,{...window,to:'2026-11-01T06:00:00Z'},f.db);expect(result.records).toEqual([]);expect(result.exclusions).toHaveLength(1);expect(f.entries()).toEqual(before);
 const changed=await readCurrentRssInputs(projectId,{...project,locationName:'Another confirmed location'},window,f.db);expect(changed.records).toEqual([]);
});
test('archive corruption is visible instead of silently dropping a source',async()=>{
 const f=adminFixture({[base]:project}),capture=prepareRssCapture(input());await persistRssCapture(input(),f.db);
 const page=base+'/rss_captures/'+capture.id+'/pages/000000';f.seed(page,{...f.get(page),articles:[]});await expect(readCurrentRssInputs(projectId,project,window,f.db)).rejects.toThrow('RSS_CAPTURE_INTEGRITY_FAILED');
});
test('a failed commit cannot partially replace the capture head',async()=>{
 const f=adminFixture({[base]:project}),capture=prepareRssCapture(input());f.failCommit(true);await expect(persistRssCapture(input(),f.db)).rejects.toThrow('OFFLINE_COMMIT_FAILURE');expect(f.get(base+'/rss_capture_heads/'+capture.headId)).toBeUndefined();expect(f.entries()).toEqual([[base,project]]);
});
test('RSS outside the signed publication window cannot be silently admitted into the source inventory',()=>{
 const value=input();value.envelope.data=[{...article,publishedAt:'2026-12-20T10:00:00Z'}];expect(()=>prepareRssCapture(value)).toThrow('RSS_CAPTURE_RECORD_INVALID');
});
test('selected native RSS references and their exact original feed are preserved in the report backing',async()=>{
 const f=adminFixture({[base]:project}),xml='<rss>entire unmodified source response</rss>',digest=sha(xml),path=base+'/rss-native/'+runId+'/3/'+digest+'.xml.gz',value=input();
 (value.envelope.providerMetadata.nativeArchives as any[]).push({sourceId:'publisher-original',feedUrl:article.feedUrl,sha256:digest,storagePath:path,acquiredAt:article.nativeAcquiredAt});
 await persistRssCapture(value,f.db);const current=await readCurrentRssInputs(projectId,project,window,f.db);
 expect(rssAnalyticalBacking(current.records,new Set())).toBeUndefined();const backing=rssAnalyticalBacking(current.records,new Set(current.records.map(r=>r.id)))!;
 const compressed=require('node:zlib').gzipSync(xml),bucket={file:jest.fn(()=>({getMetadata:async()=>[{generation:'1',size:compressed.length,metadata:{projectId,sha256:digest,acquiredAt:article.nativeAcquiredAt}}],download:async()=>[compressed]}))};
 const hydrated=await hydrateRssAnalyticalBacking(projectId,backing,bucket);expect(hydrated.nativeFeeds[0].xml).toBe(xml);expect(hydrated.nativeFeedCount).toBe(1);expect(hydrated.reviewDecisionCreated).toBe(false);
 expect(JSON.stringify(hydrated)).not.toContain('HUMAN_CONFIRMED');
});
test('a technical backing cannot fetch native feeds from a different case or accept altered originals',async()=>{
 const bad={schema:'RSS_CUSTODIAL_BACKING_V1',records:[{content:{nativeArchiveRefs:['projects/00000000-0000-4000-8000-000000000099/rss-native/'+runId+'/3/'+sha('x')+'.xml.gz']}}]},bucket={file:jest.fn()};
 await expect(hydrateRssAnalyticalBacking(projectId,bad,bucket)).rejects.toThrow('RSS_BACKING_SCOPE_INVALID');expect(bucket.file).not.toHaveBeenCalled();
});
test('unselected RSS candidates remain unadmitted and an admitted OSINT layer cannot be omitted from the final cross-source judgment',async()=>{
 const f=adminFixture({[base]:project});await persistRssCapture(input(),f.db);const rss=await readCurrentRssInputs(projectId,project,window,f.db),fixture=cycleFixture(projectId),records=[...fixture.records,...rss.records],cards=documentaryEvidenceCards(records,'QA area'),fingerprint=cycleHash(records),tasking=structuredClone(fixture.tasking);
 tasking.payload.collection_plan.push({...tasking.payload.collection_plan[0],source:'OSINT'});
 const empty=buildAnalyticalBridge(projectId,tasking,cards,[],fingerprint,fixture.evaluation.at);expect(empty.selectedCount).toBe(0);
 const evaluation={...fixture.evaluation,inputFingerprint:fingerprint,choices:{...fixture.evaluation.choices,cardIds:cards.map(c=>c.id)}},bridge=buildAnalyticalBridge(projectId,tasking,cards,[evaluation],fingerprint,fixture.evaluation.at);
 expect(bridge.bundle.curated_evidence.some(e=>e.source==='OSINT')).toBe(true);
 const omitted=structuredClone(fixture.output);omitted.premisas_e_inferencias[0].evidence_refs=bridge.bundle.curated_evidence.filter(e=>e.source!=='OSINT').map(e=>e.evidence_ref);expect(()=>assertCycleSourceCoverage(omitted,bridge.bundle)).toThrow('OSINT');
 const output=structuredClone(omitted),rssReference=bridge.bundle.curated_evidence.find(e=>e.source==='OSINT')!.evidence_ref;output.premisas_e_inferencias[0].evidence_refs.push(rssReference);
 expect(assertCycleSourceCoverage(output,bridge.bundle).usedSources).toContain('OSINT');
});
