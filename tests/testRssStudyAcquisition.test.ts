jest.mock('server-only',()=>({}),{virtual:true});
import {createHash} from 'node:crypto';
import * as registry from '../src/lib/osintSources';
import {acquireRss,canonicalArticleUrl} from '../src/lib/rssAcquisition';
import {collectCifaRss} from '../src/lib/cifaRssCollection';
import {cifaEffectiveCoverage} from '../src/utils/cifaSearchScope';
const source={id:'press-qa',name:'QA publisher',url:'https://press.example/feed/',region:'Aguascalientes'};
const window={from:'2024-01-01T06:00:00.000Z',to:'2026-12-02T06:00:00.000Z',endExclusive:true as const};
const now=new Date('2026-12-28T14:00:00Z');
const item=(id:string,date:string,description='Guadalupe Peralta, Aguascalientes: mantenimiento de espacios públicos.')=>`<item><title>Publicación ${id}</title><link>https://press.example/${id}</link>${date?`<pubDate>${date}</pubDate>`:''}<description><![CDATA[${description}]]></description></item>`;
const feed=(items:string)=>`<?xml version="1.0"?><rss version="2.0"><channel><title>QA publisher</title><link>https://press.example/</link>${items}</channel></rss>`;
const xml=feed(item('inside','Tue, 25 Aug 2026 10:29:17 GMT')+item('edge','Wed, 02 Dec 2026 06:00:00 GMT')+item('undated',''));
const previousFetch=globalThis.fetch;
afterEach(()=>{jest.restoreAllMocks();globalThis.fetch=previousFetch;});

test('composite, accented and municipality labels retain their explicitly named regional sources',()=>{
 const expected=registry.getRegionalRSSFeeds('Aguascalientes').filter(s=>s.region==='Aguascalientes').map(s=>s.id);
 for(const label of ['Jesús María, Aguascalientes','AGUASCALIENTES, MÉXICO','Guadalupe Peralta, Aguascalientes'])expect(registry.getRegionalRSSFeeds(label).filter(s=>s.region==='Aguascalientes').map(s=>s.id)).toEqual(expected);
 expect(registry.getRegionalRSSFeeds('Aguascalientess, México').some(s=>s.region==='Aguascalientes')).toBe(false);
 expect(registry.getRegionalRSSFeeds('Guadalajara, Jalisco').some(s=>s.region==='Aguascalientes')).toBe(false);
});
test('the confirmed period replaces the moving thirty-day cutoff and keeps its exact exclusive end',async()=>{
 const result=await acquireRss([source],{now,maxAgeDays:30,publicationWindow:window,fetcher:async()=>new Response(xml)});
 expect(result.articles.map(a=>a.link)).toEqual(['https://press.example/inside']);
 expect(result.articles[0]).toMatchObject({publishedAt:'2026-08-25T10:29:17.000Z',acquiredAt:now.toISOString()});
 expect(result.checks[0]).toMatchObject({received:3,accepted:1,undated:1,outsidePeriod:2,stale:0});
 expect(result.query.maxAgeDays).toBeNull();expect(result.query.publicationWindow).toEqual(window);
});
test('the full native response survives exclusion and its receipt contains no XML or download token',async()=>{
 const archiveNative=jest.fn(async({source,xml,acquiredAt,sha256})=>({sourceId:source.id,feedUrl:source.url,acquiredAt,sha256,bytes:Buffer.byteLength(xml),storagePath:'projects/qa/rss-native/hash.xml.gz'}));
 const result=await acquireRss([source],{now,publicationWindow:window,archiveNative,fetcher:async()=>new Response(xml)});
 expect(archiveNative.mock.calls[0][0].xml).toContain('undated');expect(result.nativeArchives).toHaveLength(1);expect(result.nativeArchives![0].sha256).toBe(createHash('sha256').update(xml).digest('hex'));
 expect(result.nativeArchives![0]).not.toHaveProperty('xml');expect(result.inventoryComplete).toBe(false);
});
test('a required native archive failure does not present the source as successfully collected',async()=>{
 const result=await acquireRss([source],{archiveNative:async()=>{throw Error('RSS_NATIVE_ARCHIVE_UNAVAILABLE');},fetcher:async()=>new Response(xml)});
 expect(result.status).toBe('FAILED');expect(result.articles).toEqual([]);expect(result.checks[0].error).toBe('RSS_NATIVE_ARCHIVE_UNAVAILABLE');
});
test('lexical filtering uses the available feed text beyond the preview without claiming a complete displayed excerpt',async()=>{
 const result=await acquireRss([source],{now,publicationWindow:window,matchesQuery:text=>text.includes('iluminación'),fetcher:async()=>new Response(feed(item('long','Tue, 25 Aug 2026 10:29:17 GMT','Guadalupe Peralta '+ 'texto '.repeat(300)+' iluminación')))});
 expect(result.articles).toHaveLength(1);expect(result.articles[0].excerptTruncated).toBe(true);expect(result.articles[0].description).not.toContain('iluminación');expect(result.articles[0].nativeExcerptSha256).toHaveLength(64);
});
test('publisher searches use a literal discovery seed and preserve the original Boolean and geographic filters',async()=>{
 jest.spyOn(registry,'getRegionalRSSFeeds').mockReturnValue([{...source,type:'RSS',level:'REGIONAL',searchFeed:'WORDPRESS'}]);
 const fetcher=jest.fn(async(url:any)=>new Response(feed(String(url).includes('s=')?item('found','Tue, 25 Aug 2026 10:29:17 GMT','Guadalupe Peralta: mantenimiento de iluminación.')+item('other','Tue, 25 Aug 2026 10:29:17 GMT','Guadalupe Peralta: fútbol sin relación con la iluminación del lugar.'):'')));
 globalThis.fetch=fetcher as any;
 const result=await collectCifaRss('Jesús María, Aguascalientes','"Guadalupe Peralta" iluminación',{publicationWindow:window,territoryTerms:['Guadalupe Peralta']});
 expect(fetcher).toHaveBeenCalledTimes(2);const search=new URL(String(fetcher.mock.calls[1][0]));expect(search.hostname).toBe('press.example');expect(search.searchParams.get('s')).toBe('guadalupe peralta');
 expect(result.length).toBe(2);expect(result[0]).toMatchObject({nativeSourceReference:result[0].link,nativeSourceId:source.id,spatialStatus:'TEXT_MATCH_NOT_GEOCODED'});
 const coverage=cifaEffectiveCoverage('rss_regional',now.toISOString(),window,result.rssAcquisition.nativeCoverage as any);
 expect(coverage).toMatchObject({requestedWindowApplied:true,windowStatus:'RSS_FILTERED_EDITORIAL_FEED',completeness:'PARTIAL_PROVIDER_COVERAGE',absenceOfAntecedentsEstablished:false});
 expect(result.rssAcquisition).not.toHaveProperty('articles');
});
test('publisher search does not admit an item that fails the original Boolean query',async()=>{
 jest.spyOn(registry,'getRegionalRSSFeeds').mockReturnValue([{...source,type:'RSS',level:'REGIONAL',searchFeed:'WORDPRESS'}]);
 globalThis.fetch=jest.fn(async()=>new Response(feed(item('irrelevant','Tue, 25 Aug 2026 10:29:17 GMT','Guadalupe Peralta: campeonato deportivo.'))));
 expect(await collectCifaRss('Aguascalientes','"Guadalupe Peralta" iluminación',{publicationWindow:window,territoryTerms:['Guadalupe Peralta']})).toHaveLength(0);
});
test('invalid periods and credential-bearing article links remain excluded',async()=>{
 await expect(acquireRss([source],{publicationWindow:{...window,from:window.to}})).rejects.toThrow('RSS_PUBLICATION_WINDOW_INVALID');
 expect(canonicalArticleUrl('https://press.example/a?token=secret')).toBeNull();expect(canonicalArticleUrl('https://press.example/a?utm_source=feed')).toBe('https://press.example/a');
});
