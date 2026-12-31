import {createHash} from 'node:crypto';
import {gunzipSync} from 'node:zlib';
import JSZip from 'jszip';
import {compileGdeltNativeQuery} from './gdeltNativeQuery';
import {ExternalProviderError} from '@/utils/externalProviderError';
import type {CifaObservedRecord,ProviderCollection} from '@/utils/cifaExpandedProviders';

const ORIGIN='https://data.gdeltproject.org',NGRAMS='/gdeltv5/weblegacy/ngrams/';
const hash=(v:Buffer|string)=>createHash('sha256').update(v).digest('hex');
const iso=(v:string)=>{const n=Date.parse(v);return Number.isFinite(n)?new Date(n).toISOString():null;};
const stamp=(n:number)=>new Date(n).toISOString().replace(/[-:TZ.]/g,'').slice(0,14);
function slotDate(s:string){if(!/^\d{14}$/.test(s))return null;const v=iso(`${s.slice(0,4)}-${s.slice(4,6)}-${s.slice(6,8)}T${s.slice(8,10)}:${s.slice(10,12)}:${s.slice(12,14)}Z`);return v&&stamp(Date.parse(v))===s?v:null;}
const fail=(code:string)=>new ExternalProviderError({reason:'INVALID_RESPONSE',technicalCode:code});
const publicUrl=(v:unknown)=>{try{const u=new URL(String(v));return /^https?:$/.test(u.protocol)&&!u.username&&!u.password&&!Array.from(u.searchParams.keys()).some(k=>/^(?:key|api_key|token|password|secret|signature)$/i.test(k))?u.toString():null;}catch{return null;}};
export interface NativeFeedOptions {location:string;limit?:number;fetcher?:typeof fetch;now?:()=>number;deadlineMs?:number;cache?:boolean}
interface Snapshot {kind:'NGRAMS'|'GKG';slot:string;at:string;fetchedAt:string;text:string;toc?:Map<string,any>;refs:Array<{url:string;sha256:string;bytes:number}>;quarantinedNativeDocuments?:Array<{nativeDocumentId:string;reason:'UNSAFE_SOURCE_URL';recordSha256:string}>;quarantinedDocumentCount?:number;skippedNativePartitions?:Array<{slot:string;reason:'CAPACITY_LIMIT'}>}
const snapshots=new Map<string,{until:number;value:Promise<Snapshot>}>();
async function get(url:string,max:number,fetcher:typeof fetch,deadline:number,now:()=>number){
 if(now()>=deadline)throw new ExternalProviderError({reason:'TIMEOUT',technicalCode:'GDELT_NATIVE_BUDGET_EXHAUSTED'});
 let r:Response;try{r=await fetcher(url,{headers:{Accept:'application/octet-stream','User-Agent':'PerfiladorRemoto-GDELT-Native/1.0'},redirect:'error',signal:AbortSignal.timeout(Math.max(1,Math.min(8000,deadline-now()))),cache:'no-store'});}catch{throw new ExternalProviderError({reason:'NETWORK_ERROR',technicalCode:'GDELT_NATIVE_DOWNLOAD_FAILED'});}
 if(r.status===404){await r.body?.cancel();return null;}
 if(!r.ok){await r.body?.cancel();throw new ExternalProviderError({reason:r.status===429?'RATE_LIMITED':'PROVIDER_UNAVAILABLE',technicalCode:'GDELT_NATIVE_HTTP_'+r.status,httpStatus:r.status});}
 if(Number(r.headers.get('content-length'))>max){await r.body?.cancel();throw fail('GDELT_NATIVE_COMPRESSED_LIMIT');}
 const reader=r.body?.getReader();if(!reader)throw fail('GDELT_NATIVE_EMPTY_BODY');let size=0;const chunks:Buffer[]=[];
 try{for(;;){const part=await reader.read();if(part.done)break;size+=part.value.length;if(size>max){await reader.cancel();throw fail('GDELT_NATIVE_COMPRESSED_LIMIT');}chunks.push(Buffer.from(part.value));}}finally{reader.releaseLock();}
 return Buffer.concat(chunks,size);
}
function unzipGzip(b:Buffer,max:number){try{return gunzipSync(b,{maxOutputLength:max}).toString('utf8');}catch{throw fail('GDELT_NATIVE_GZIP_INVALID_OR_LIMIT');}}
async function load(kind:Snapshot['kind'],o:NativeFeedOptions):Promise<Snapshot>{
 const now=o.now??Date.now,fetcher=o.fetcher??fetch,deadline=now()+(o.deadlineMs??40000),refs:Snapshot['refs']=[];
 const retrieve=async(path:string,max:number)=>{const url=ORIGIN+path,b=await get(url,max,fetcher,deadline,now);if(b)refs.push({url,sha256:hash(b),bytes:b.length});return b;};
 if(kind==='NGRAMS'){
  const start=Math.floor((now()-300000)/60000)*60000,skippedNativePartitions:NonNullable<Snapshot['skippedNativePartitions']>=[];let capacityError:unknown;
  for(let n=0;n<16;n++){const slot=stamp(start-n*60000),before=refs.length;try{const tocBytes=await retrieve(NGRAMS+slot+'.toc.json.gz',4000000);if(!tocBytes)continue;
   const tocText=unzipGzip(tocBytes,16000000),toc=new Map<string,any>(),seenIds=new Set<string>(),quarantinedNativeDocuments:NonNullable<Snapshot['quarantinedNativeDocuments']>=[];let quarantinedDocumentCount=0;
   for(const line of tocText.split('\n')){
    if(!line.trim())continue;let row;try{row=JSON.parse(line);}catch{throw fail('GDELT_NGRAMS_TOC_INVALID');}
    if(!row||!Number.isSafeInteger(row.ID)||row.ID<0||seenIds.has(String(row.ID))||typeof row.title!=='string'||!iso(row.date))throw fail('GDELT_NGRAMS_TOC_INVALID');
    seenIds.add(String(row.ID));
    // Reject the unsafe document, not independent valid documents in its index.
    // Never retain or emit the rejected URL, which may contain credentials.
    if(!publicUrl(row.url)){quarantinedDocumentCount++;if(quarantinedNativeDocuments.length<200)quarantinedNativeDocuments.push({nativeDocumentId:String(row.ID),reason:'UNSAFE_SOURCE_URL',recordSha256:hash(line)});continue;}
    toc.set(String(row.ID),row);
   }
   if(!toc.size)throw fail('GDELT_NGRAMS_NO_SAFE_DOCUMENTS');
   const grams=await retrieve(NGRAMS+slot+'.ngrams.txt.gz',16000000);if(!grams)throw fail('GDELT_NGRAMS_PAIR_MISSING');
   return {kind,slot,at:slotDate(slot)!,fetchedAt:new Date(now()).toISOString(),text:unzipGzip(grams,96000000),toc,refs,skippedNativePartitions,quarantinedNativeDocuments,quarantinedDocumentCount};
  }catch(error){if(!(error instanceof ExternalProviderError)||error.failure.technicalCode!=='GDELT_NATIVE_COMPRESSED_LIMIT')throw error;capacityError=error;refs.length=before;skippedNativePartitions.push({slot,reason:'CAPACITY_LIMIT'});}
  }
  if(capacityError)throw capacityError;
  throw new ExternalProviderError({reason:'PROVIDER_UNAVAILABLE',technicalCode:'GDELT_NGRAMS_NO_RECENT_PARTITION'});
 }
 const manifest=await retrieve('/gdeltv2/lastupdate.txt',16384);if(!manifest)throw fail('GDELT_GKG_MANIFEST_UNAVAILABLE');
 const entries=manifest.toString('utf8').trim().split(/\r?\n/).map(v=>/^(\d+) ([a-f0-9]{32}) https?:\/\/data\.gdeltproject\.org\/gdeltv2\/(\d{14})\.gkg\.csv\.zip$/.exec(v)).filter(Boolean);
 if(entries.length!==1)throw fail('GDELT_GKG_MANIFEST_INVALID');const entry=entries[0]!,slot=entry[3],at=slotDate(slot);if(!at||Date.parse(at)>now()+900000||now()-Date.parse(at)>7200000||Number(entry[1])>16000000)throw fail('GDELT_GKG_PARTITION_OUTDATED_OR_INVALID');
 const b=await retrieve('/gdeltv2/'+slot+'.gkg.csv.zip',16000000);if(!b||b.length!==Number(entry[1])||createHash('md5').update(b).digest('hex')!==entry[2])throw fail('GDELT_GKG_CHECKSUM_MISMATCH');
 let zip:JSZip;try{zip=await JSZip.loadAsync(b);}catch{throw fail('GDELT_GKG_ZIP_INVALID');}const files=Object.values(zip.files).filter(f=>!f.dir);if(files.length!==1||files[0].name!==slot+'.gkg.csv')throw fail('GDELT_GKG_ZIP_ENTRIES_INVALID');
 const text=await new Promise<string>((resolve,reject)=>{const chunks:Buffer[]=[];let size=0,done=false;const stream=files[0].nodeStream() as NodeJS.ReadableStream & {destroy:()=>void};stream.on('data',chunk=>{if(done)return;const part=Buffer.from(chunk);size+=part.length;if(size>96000000){done=true;stream.destroy();reject(fail('GDELT_GKG_EXPANDED_LIMIT'));return;}chunks.push(part);});stream.once('error',()=>{if(!done){done=true;reject(fail('GDELT_GKG_ZIP_INVALID'));}});stream.once('end',()=>{if(!done){done=true;resolve(Buffer.concat(chunks,size).toString('utf8'));}});});
 return {kind,slot,at,fetchedAt:new Date(now()).toISOString(),text,refs};
}
async function snapshot(kind:Snapshot['kind'],o:NativeFeedOptions){if(o.cache===false||o.fetcher||o.now)return load(kind,o);const cached=snapshots.get(kind);if(cached&&cached.until>Date.now())return cached.value;const value=load(kind,o);snapshots.set(kind,{until:Date.now()+120000,value});try{return await value;}catch(e){if(snapshots.get(kind)?.value===value)snapshots.delete(kind);throw e;}}
function base(query:string,s:Snapshot,id:string,url:string,title:string|null,now=Date.now()):CifaObservedRecord{return{id,title,description:null,text:null,author:null,sourceName:new URL(url).hostname,discoveryProvider:'GDELT_'+s.kind,sourceUrl:url,publishedAt:null,observedAt:Date.parse(s.at)>now?null:s.at,acquiredAt:new Date(now).toISOString(),query,providerQuery:query,sourceReference:'gdelt:'+s.kind.toLowerCase()+':'+s.slot+':'+id,nativeSourceReference:'gdelt:'+s.kind.toLowerCase()+':'+s.slot+':'+id,reviewStatus:'PENDING_REVIEW',eventLocation:null,publicationDateVerified:false,timeBasis:'NATIVE_INDEX_PARTITION_NOT_VERIFIED_PUBLICATION_TIME',nativePartition:s.slot,nativePartitionTime:s.at};}
export async function searchGdeltNativeFeed(kind:Snapshot['kind'],query:string,o:NativeFeedOptions):Promise<ProviderCollection<CifaObservedRecord>>{
 let scope:ReturnType<typeof compileGdeltNativeQuery>;try{scope=compileGdeltNativeQuery(query,o.location);}catch(e){throw new ExternalProviderError({reason:'INVALID_REQUEST',technicalCode:e instanceof Error?e.message:'GDELT_NATIVE_QUERY_INVALID'});}
 const limit=o.limit??20;if(!Number.isInteger(limit)||limit<1||limit>75)throw new ExternalProviderError({reason:'INVALID_REQUEST',technicalCode:'GDELT_NATIVE_LIMIT_INVALID'});
 const s=await snapshot(kind,o),items:CifaObservedRecord[]=[],matched=new Set<string>();let scanned=0,invalid=0,invalidLocations=0,matchedCount=0;
 if(kind==='NGRAMS'){
  const found=new Map<string,{terms:Set<string>;fragments:string[]}>();
  for(const line of s.text.split('\n')){if(!line.trim())continue;scanned++;const f=line.split('\t');if(f.length!==3||f[1].length>2000||!/^\d+$/.test(f[0])||!s.toc!.has(f[0])||!Number.isInteger(Number(f[2]))||Number(f[2])<1){invalid++;continue;}const terms=scope.scan(f[1]);if(!terms.length)continue;const hit=found.get(f[0])??{terms:new Set<string>(),fragments:[]};terms.forEach(t=>hit.terms.add(t));if(hit.fragments.length<4&&!hit.fragments.includes(f[1]))hit.fragments.push(f[1]);found.set(f[0],hit);}
  for(const[id,hit]of found){if(!scope.match(hit.terms))continue;matchedCount++;const t=s.toc!.get(id),n=(o.now??Date.now)();if(items.length<limit)items.push({...base(query,s,'gdelt-ngrams:'+s.slot+':'+id,publicUrl(t.url)!,t.title,n),language:t.lang??null,observedAt:Date.parse(t.date)>n?null:iso(t.date),providerDate:t.date,matchingQuadgrams:hit.fragments,matchingTerms:[...hit.terms],articleText:null,geographicRole:'LEXICAL_MENTION_NOT_VERIFIED_EVENT_LOCATION',locationMatch:scope.anchor});}
 }else{
  for(const line of s.text.split('\n')){if(!line.trim())continue;scanned++;const f=line.split('\t'),url=publicUrl(f[4]);if(f.length<27||!/^\d{14}-T?\d+$/.test(f[0])||f[2]!=='1'||!url){invalid++;continue;}const locations=[];for(const block of f[10].split(';').filter(Boolean)){const v=block.split('#'),lat=Number(v[5]),lng=Number(v[6]);if(v.length!==9||!v[1]||!v[5]||!v[6]||!Number.isFinite(lat)||!Number.isFinite(lng)||Math.abs(lat)>90||Math.abs(lng)>180){invalidLocations++;continue;}locations.push({name:v[1],locationType:v[0],coordinateMeaning:'GAZETTEER_CENTROID_NOT_EVENT_POINT',countryCode:v[2],adm1Code:v[3],adm2Code:v[4],lat,lng,featureId:v[7],role:'MENTIONED_LOCATION_NOT_EVENT_LOCATION',nativeOffset:v[8]});}
   const terms=new Set<string>();for(const field of[url,f[7],f[13],...locations.map(l=>l.name)])scope.scan(field).forEach(t=>terms.add(t));if(!scope.match(terms)||matched.has(url))continue;matched.add(url);matchedCount++;if(items.length<limit)items.push({...base(query,s,f[0],url,null,(o.now??Date.now)()),publisher:f[3],nativeRecordId:f[0],nativeRecordSha256:hash(line),providerDate:f[1],locations,matchingTerms:[...terms],geographicRole:'MENTIONED_LOCATION_NOT_VERIFIED_EVENT_LOCATION',metadataSearchOnly:true});
  }
 }
 const coverage={policy:'GDELT_NATIVE_PARTITION_SLICE_V1',from:s.at,to:s.at,timeStatus:Date.parse(s.at)>(o.now??Date.now)()?'FUTURE_PARTITION_LABEL':'INDEX_TIME',timeBasis:'INDEX_PARTITION_TIME_NOT_CONTINUOUS_COVERAGE',publicationDatesVerified:false,inventoryComplete:false};
 const providerMetadata={originalQuery:query,providerQuery:query,requestedLimit:limit,returnedCount:items.length,totalAvailable:matchedCount,truncated:matchedCount>items.length,nativeFeed:kind,sourceFiles:s.refs,sourceFetchedAt:s.fetchedAt,nativeCoverage:coverage,skippedNativePartitions:s.skippedNativePartitions??[],recordsScanned:scanned,invalidRecords:invalid,invalidLocations,quarantinedNativeDocuments:s.quarantinedNativeDocuments??[],quarantinedDocumentCount:s.quarantinedDocumentCount??0,quarantineListTruncated:(s.quarantinedDocumentCount??0)>(s.quarantinedNativeDocuments?.length??0),scopeAnchor:scope.anchor,fullArticlesFetched:0,limitations:['Cobertura parcial: sólo la partición nativa consultada, no una búsqueda histórica exhaustiva.',...(s.quarantinedDocumentCount?[`${s.quarantinedDocumentCount} referencias nativas excluidas por URL insegura; no equivalen a ausencia de noticias. Se conservan sus identificadores y huellas, sin divulgar las URL rechazadas.`]:[]),...(s.skippedNativePartitions?.length?[`No se capturaron ${s.skippedNativePartitions.length} particiones recientes por límite de capacidad; sus identificadores se conservan en los metadatos. No equivalen a ausencia de noticias.`]:[]),'Las fechas del índice no verifican la publicación ni la ocurrencia de un hecho.',kind==='NGRAMS'?'Histogramas léxicos: no se reconstruye texto ni orden de las frases; no aportan coordenadas.':'Metadatos GKG: lugares mencionados, no ubicaciones confirmadas de hechos; no equivalen a GEO API.','Requiere revisión de pertinencia, tiempo, territorio y decisión humana antes de admisión.']};
 return Object.assign(items,{providerMetadata,acquisitionStatus:'PARTIAL' as const});
}
export const searchGdeltNgrams=(query:string,o:NativeFeedOptions)=>searchGdeltNativeFeed('NGRAMS',query,o);
export const searchGdeltGkg=(query:string,o:NativeFeedOptions)=>searchGdeltNativeFeed('GKG',query,o);
