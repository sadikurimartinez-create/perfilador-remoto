import {gzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import JSZip from 'jszip';
import {searchGdeltNgrams,searchGdeltGkg} from '../src/lib/gdeltNativeFeeds';
import {compileGdeltNativeQuery} from '../src/lib/gdeltNativeQuery';
import {cifaEffectiveCoverage} from '../src/utils/cifaSearchScope';
import {PERFILADOR_CIFA_SOURCES} from '../src/utils/perfiladorCifaPlan';
import {getSourceRoutes} from '../src/lib/providers/sourceRegistry';
const now=()=>Date.parse('2026-12-27T22:50:00Z'),slot='20261227224500';
const toc=[{ID:1,date:'2026-12-27T22:45:00Z',title:'Información sintética',lang:'es',url:'https://media.example/a'},{ID:2,date:'2026-12-27T22:45:00Z',title:'Otra sintética',lang:'es',url:'https://media.example/b'}].map(v=>JSON.stringify(v)).join('\n');
function fetchNgrams(grams:string,customToc=toc){return jest.fn(async(url:any)=>new Response(gzipSync(String(url).includes('.toc.')?customToc:grams),{status:200}));}
test('matches the geographic anchor AND the thematic Boolean query in the same native document',async()=>{
 const fetcher=fetchNgrams('1\tAguascalientes tiene un acceso\t1\n1\tiluminación de acceso peatonal\t1\n2\tiluminación de acceso peatonal\t1\n');
 const r=await searchGdeltNgrams('iluminación OR movilidad',{location:'Aguascalientes',fetcher,now});
 expect(r).toHaveLength(1);expect(r[0]).toMatchObject({sourceUrl:'https://media.example/a',publishedAt:null,observedAt:'2026-12-27T22:45:00.000Z',eventLocation:null,reviewStatus:'PENDING_REVIEW'});expect(r[0].text).toBeNull();expect(r.providerMetadata).toMatchObject({nativeFeed:'NGRAMS',recordsScanned:3,fullArticlesFetched:0,nativeCoverage:{inventoryComplete:false}});expect(r.acquisitionStatus).toBe('PARTIAL');
});
test('does not reconstruct phrases across histogram rows or combine unrelated document IDs',async()=>{
 const fetcher=fetchNgrams('1\ten Guadalupe un dato\t1\n1\tPeralta aparece en otro\t1\n2\tAguascalientes registra varios datos\t1\n2\tGuadalupe Peralta ejemplo nativo\t1\n');
 const r=await searchGdeltNgrams('"Guadalupe Peralta"',{location:'Aguascalientes',fetcher,now});expect(r.map(v=>v.sourceUrl)).toEqual(['https://media.example/b']);
 expect(()=>compileGdeltNativeQuery('"una frase demasiado larga de ejemplo"','Aguascalientes')).toThrow('PHRASE_LIMIT');
});
test('empty matches remain PARTIAL in the scanned partition, and requested history is not invented',async()=>{
 const r=await searchGdeltNgrams('movilidad',{location:'Aguascalientes',fetcher:fetchNgrams('1\tAguascalientes ejemplo sin coincidencia\t1\n'),now});expect(r).toHaveLength(0);expect(r.acquisitionStatus).toBe('PARTIAL');
 const m=r.providerMetadata as any,c=cifaEffectiveCoverage('gdelt_ngrams',new Date(now()).toISOString(),{from:'2025-01-01',to:'2026-12-27'},m.nativeCoverage);expect(c.requestedWindowApplied).toBe(false);expect(c.effectiveWindow?.from).toBe('2026-12-27T22:45:00.000Z');
});
test('no recent partition is unavailable, never a successful empty search',async()=>{const f=jest.fn(async()=>new Response('',{status:404}));await expect(searchGdeltNgrams('movilidad',{location:'Aguascalientes',fetcher:f,now})).rejects.toMatchObject({failure:{technicalCode:'GDELT_NGRAMS_NO_RECENT_PARTITION'}});expect(f).toHaveBeenCalledTimes(16);});
test('an oversized partition is explicitly skipped within the existing bounded lookback without mixing source files',async()=>{
 const older='20261227224400',fetcher=jest.fn(async(u:any)=>{const url=String(u);if(url.includes(slot)&&url.includes('.ngrams.'))return new Response('',{status:200,headers:{'content-length':String(16*1024*1024+1)}});return new Response(gzipSync(url.includes('.toc.')?toc:'1\tAguascalientes movilidad local\t1\n'),{status:200});});
 const r=await searchGdeltNgrams('movilidad',{location:'Aguascalientes',fetcher,now});expect(fetcher).toHaveBeenCalledTimes(4);expect(r).toHaveLength(1);expect(r[0].nativePartition).toBe(older);expect(r.acquisitionStatus).toBe('PARTIAL');expect(r.providerMetadata).toMatchObject({skippedNativePartitions:[{slot,reason:'CAPACITY_LIMIT'}],nativeCoverage:{from:'2026-12-27T22:44:00.000Z',to:'2026-12-27T22:44:00.000Z',inventoryComplete:false}});expect((r.providerMetadata as any).sourceFiles).toHaveLength(2);expect((r.providerMetadata as any).sourceFiles.every((f:any)=>f.url.includes(older))).toBe(true);expect((r.providerMetadata as any).limitations.join(' ')).toContain('No equivalen a ausencia de noticias');
});
test('capacity exhaustion stays a failure and never bypasses the 16-attempt or byte limits',async()=>{
 const fetcher=jest.fn(async()=>new Response('',{status:200,headers:{'content-length':String(4*1024*1024+1)}}));await expect(searchGdeltNgrams('movilidad',{location:'Aguascalientes',fetcher,now})).rejects.toMatchObject({failure:{technicalCode:'GDELT_NATIVE_COMPRESSED_LIMIT'}});expect(fetcher).toHaveBeenCalledTimes(16);
});
test('malformed catalogues and missing paired histograms are rejected',async()=>{
 await expect(searchGdeltNgrams('movilidad',{location:'Aguascalientes',fetcher:fetchNgrams('',toc+'\n'+toc.split('\n')[0]),now})).rejects.toMatchObject({failure:{technicalCode:'GDELT_NGRAMS_TOC_INVALID'}});
 const f=jest.fn(async(u:any)=>String(u).includes('.toc.')?new Response(gzipSync(toc),{status:200}):new Response('',{status:404}));await expect(searchGdeltNgrams('movilidad',{location:'Aguascalientes',fetcher:f,now})).rejects.toMatchObject({failure:{technicalCode:'GDELT_NGRAMS_PAIR_MISSING'}});
});
test('one unsafe native URL is quarantined without admitting it or rejecting independent valid documents',async()=>{
 const row=JSON.parse(toc.split('\n')[0]),unsafe={...row,ID:999,url:'https://example.invalid/private?token=NEVER_EMIT_THIS_TOKEN'},catalogue=toc+'\n'+JSON.stringify(unsafe),r=await searchGdeltNgrams('movilidad',{location:'Aguascalientes',fetcher:fetchNgrams('1\tAguascalientes movilidad local\t1\n999\tAguascalientes movilidad local\t1\n',catalogue),now});
 expect(r).toHaveLength(1);expect(r.acquisitionStatus).toBe('PARTIAL');expect(r.providerMetadata).toMatchObject({invalidRecords:1,quarantinedDocumentCount:1,quarantineListTruncated:false,quarantinedNativeDocuments:[{nativeDocumentId:'999',reason:'UNSAFE_SOURCE_URL'}]});expect((r.providerMetadata as any).quarantinedNativeDocuments[0].recordSha256).toMatch(/^[a-f0-9]{64}$/);expect(JSON.stringify(r)).not.toContain('NEVER_EMIT_THIS_TOKEN');expect(JSON.stringify(r.providerMetadata)).not.toContain('NEVER_EMIT_THIS_TOKEN');expect((r.providerMetadata as any).limitations.join(' ')).toContain('excluidas por URL insegura');
});
test('an entirely unsafe catalogue is a failure; duplicate IDs cannot be hidden behind quarantined URLs',async()=>{
 const row=JSON.parse(toc.split('\n')[0]),unsafe={...row,url:'https://example.invalid/?key=NEVER_EMIT_THIS_KEY'};
 await expect(searchGdeltNgrams('movilidad',{location:'Aguascalientes',fetcher:fetchNgrams('',JSON.stringify(unsafe)),now})).rejects.toMatchObject({failure:{technicalCode:'GDELT_NGRAMS_NO_SAFE_DOCUMENTS'}});
 await expect(searchGdeltNgrams('movilidad',{location:'Aguascalientes',fetcher:fetchNgrams('',JSON.stringify(unsafe)+'\n'+JSON.stringify(row)),now})).rejects.toMatchObject({failure:{technicalCode:'GDELT_NGRAMS_TOC_INVALID'}});
});
async function gkgFixture(overrides:{location?:string;slot?:string;badChecksum?:boolean}={}){
 const actualSlot=overrides.slot??slot,fields=Array(27).fill('');Object.assign(fields,{0:actualSlot+'-T1',1:actualSlot,2:'1',3:'media.example',4:'https://media.example/aguascalientes-movilidad',7:'TRANSPORT;',10:overrides.location??'4#Aguascalientes, Mexico#MX#MX01##21.88#-102.29#123#40'});const zip=new JSZip();zip.file(actualSlot+'.gkg.csv',fields.join('\t')+'\n');const bytes=await zip.generateAsync({type:'nodebuffer'}),md5=createHash('md5').update(bytes).digest('hex');
 return jest.fn(async(u:any)=>new Response(String(u).endsWith('lastupdate.txt')?`${bytes.length} ${overrides.badChecksum?'0'.repeat(32):md5} http://data.gdeltproject.org/gdeltv2/${actualSlot}.gkg.csv.zip\n`:bytes,{status:200}));
}
test('GKG retains native coordinates as mentions, never as confirmed event coordinates',async()=>{const r=await searchGdeltGkg('movilidad',{location:'Aguascalientes',fetcher:await gkgFixture(),now});expect(r).toHaveLength(1);expect(r[0]).toMatchObject({publishedAt:null,eventLocation:null,nativeRecordId:slot+'-T1',locations:[{lat:21.88,lng:-102.29,role:'MENTIONED_LOCATION_NOT_EVENT_LOCATION'}],reviewStatus:'PENDING_REVIEW'});expect(r[0].geometry).toBeUndefined();});
test('empty coordinates do not become 0,0; a failed checksum is not accepted',async()=>{const r=await searchGdeltGkg('movilidad',{location:'Aguascalientes',fetcher:await gkgFixture({location:'4#Aguascalientes#MX#MX01######'}),now});expect((r[0] as any).locations).toEqual([]);expect(r.providerMetadata).toMatchObject({invalidRecords:0,invalidLocations:1});await expect(searchGdeltGkg('movilidad',{location:'Aguascalientes',fetcher:await gkgFixture({badChecksum:true}),now})).rejects.toMatchObject({failure:{technicalCode:'GDELT_GKG_CHECKSUM_MISMATCH'}});});
test('an ahead-of-clock partition label is retained but never certified as observation or publication time',async()=>{const r=await searchGdeltGkg('movilidad',{location:'Aguascalientes',fetcher:await gkgFixture({slot:'20261227230000'}),now});const m=r.providerMetadata as any;expect(m.nativeCoverage.timeStatus).toBe('FUTURE_PARTITION_LABEL');expect(cifaEffectiveCoverage('gdelt_gkg',new Date(now()).toISOString(),undefined,m.nativeCoverage).effectiveWindow).toBeNull();expect(r[0].publishedAt).toBeNull();});
test('new plans use independent native routes, leaving existing legacy providers available for explicit diagnostics',()=>{expect(PERFILADOR_CIFA_SOURCES).toContain('gdelt_ngrams');expect(PERFILADOR_CIFA_SOURCES).toContain('gdelt_gkg');expect(PERFILADOR_CIFA_SOURCES).not.toContain('gdelt_doc');const routes=getSourceRoutes();for(const key of['GDELT_NGRAMS','GDELT_GKG'])expect(routes.find(r=>r.sourceFamily===key)).toMatchObject({authoritative:false,operationalMode:'PRODUCTIVE_OBSERVED'});expect(routes.find(r=>r.routeId==='gdelt.geo.v2')).toBeDefined();});
