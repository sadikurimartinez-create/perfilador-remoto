import Parser from 'rss-parser';
import {createHash} from 'crypto';

export interface RssSource {id:string;name:string;url:string;region?:string;kind?:'PRESS'|'FORUM';enabled?:boolean;unavailableReason?:string}
export interface RssArticle {
 id:string;source:string;sourceId:string;sourceKind:'PRESS'|'FORUM';feedUrl:string;sourceReference:string;
 title:string;description:string;link:string;publishedAt:string|null;acquiredAt:string;author:string|null;
 excerptCharacters?:number;excerptTruncated?:boolean;nativeExcerptSha256?:string;
 observations:Array<{sourceId:string;source:string;feedUrl:string}>;
 locationMatches:string[];topicMatches:string[];spatialStatus:'TEXT_MATCH_NOT_GEOCODED'|'NOT_ESTABLISHED';
}
export type RssPublicationWindow={from:string;to:string;endExclusive:true};
export type RssNativeArchive={sourceId:string;feedUrl:string;sha256:string;bytes:number;storagePath:string;acquiredAt:string};
export interface RssFeedCheck {sourceId:string;name:string;url:string;status:'SUCCESS'|'EMPTY'|'PARTIAL'|'FAILED';error?:string;httpStatus?:number;received:number;accepted:number;invalid:number;latestPublishedAt:string|null;undated:number;stale:number;future:number;unmatched:number;truncated:number;outsidePeriod?:number;receivedAt?:string}
export interface RssCollection {status:'SUCCESS'|'PARTIAL'|'FAILED'|'EMPTY';acquiredAt:string;articles:RssArticle[];checks:RssFeedCheck[];duplicates:number;inventoryComplete:false;query:{locationTerms:string[];topicTerms:string[];maxAgeDays:number|null;publicationWindow?:RssPublicationWindow};nativeArchives?:RssNativeArchive[];limits:string[]}
export const normalizeRssText=(value:string)=>value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
const clean=(value:unknown)=>typeof value==='string'?value.replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&apos;/g,"'").replace(/&amp;/g,'&').replace(/<!\[CDATA\[|\]\]>/g,'').replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').trim():'';
export function parseRssDate(raw:unknown):string|null {
 if(typeof raw!=='string')return null;let timestamp=Date.parse(raw);
 // Some publishers append a duplicate date after a localized weekday. Preserve the explicit numeric timezone.
 if(!Number.isFinite(timestamp)){const match=raw.match(/^\S{3},\s+(\d{1,2}\s+[A-Za-z]{3}\s+\d{4}\s+\d{2}:\d{2}:\d{2}\s+[+-]\d{4})(?:\s+\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2}:\d{2})?$/);if(match)timestamp=Date.parse(match[1]);}
 return Number.isFinite(timestamp)?new Date(timestamp).toISOString():null;
}
export function canonicalArticleUrl(value:unknown,base?:string):string|null {
 try{if(typeof value!=='string'||!value.trim())return null;const u=new URL(value,base);if(!['https:','http:'].includes(u.protocol)||u.username||u.password||[...u.searchParams.keys()].some(k=>/^(?:api_?key|access_?token|token|signature|password|secret|x-goog-signature)$/i.test(k)))return null;u.hash='';for(const key of [...u.searchParams.keys()])if(/^utm_|^(fbclid|gclid)$/i.test(key))u.searchParams.delete(key);u.searchParams.sort();return u.href;}catch{return null;}
}
const host=(url:string)=>new URL(url).hostname.replace(/^www\./,'');
async function readFeed(source:RssSource,fetcher:typeof fetch):Promise<string>{
 let url=source.url;const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),12000);
 try{for(let n=0;n<5;n++){
  const response=await fetcher(url,{redirect:'manual',signal:controller.signal,cache:'no-store',headers:{'User-Agent':'PerfiladorRemoto/1.0 RSS reader','Accept':'application/rss+xml, application/atom+xml, application/xml, text/xml'}});
  if(response.status>=300&&response.status<400){const next=canonicalArticleUrl(response.headers.get('location'),url);if(!next||host(next)!==host(source.url))throw new Error('RSS_REDIRECT_SOURCE_MISMATCH');url=next;continue;}
  if(!response.ok)throw new Error(`RSS_HTTP_${response.status}`);
  if(Number(response.headers.get('content-length'))>4*1024*1024)throw new Error('RSS_RESPONSE_TOO_LARGE');
  const reader=response.body?.getReader();if(!reader)throw new Error('RSS_BODY_UNAVAILABLE');let size=0;const chunks:Uint8Array[]=[];
  for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>4*1024*1024){await reader.cancel();throw new Error('RSS_RESPONSE_TOO_LARGE');}chunks.push(value);}
  return Buffer.concat(chunks).toString('utf8');
 }throw new Error('RSS_REDIRECT_LIMIT');}finally{clearTimeout(timer);}
}
export async function acquireRss(sources:RssSource[],options:{locationTerms?:string[];topicTerms?:string[];maxAgeDays?:number;now?:Date;fetcher?:typeof fetch;matchesQuery?:(text:string)=>boolean;publicationWindow?:RssPublicationWindow;archiveNative?:(input:{source:RssSource;xml:string;acquiredAt:string;sha256:string})=>Promise<RssNativeArchive>}={}):Promise<RssCollection>{
 const period=options.publicationWindow;if(period&&(!period.endExclusive||!Number.isFinite(Date.parse(period.from))||!Number.isFinite(Date.parse(period.to))||Date.parse(period.from)>=Date.parse(period.to)))throw Error('RSS_PUBLICATION_WINDOW_INVALID');
 const acquiredAt=(options.now??new Date()).toISOString(),now=Date.parse(acquiredAt),locationTerms=(options.locationTerms??[]).map(v=>v.trim()).filter(Boolean),topicTerms=(options.topicTerms??[]).filter(Boolean);
 const result:RssCollection={status:'EMPTY',acquiredAt,articles:[],checks:[],duplicates:0,inventoryComplete:false,query:{locationTerms,topicTerms,maxAgeDays:period?null:options.maxAgeDays??null,...(period?{publicationWindow:period}:{})},limits:['Los feeds son ventanas editoriales, no hemerotecas completas.','Coincidir en el texto con una colonia no acredita ubicación dentro del círculo.','Fechas ausentes, antiguas o futuras se informan; no se sustituyen por la fecha de consulta.']};
 const archives:RssNativeArchive[]=[];
 const parser=new Parser(),results:Array<{check:RssFeedCheck;articles:RssArticle[]}>=new Array(sources.length);let cursor=0;
 await Promise.all(Array.from({length:Math.min(6,sources.length)},async()=>{while(cursor<sources.length){const index=cursor++,source=sources[index],check:RssFeedCheck={sourceId:source.id,name:source.name,url:source.url,status:'FAILED',received:0,accepted:0,invalid:0,latestPublishedAt:null,undated:0,stale:0,future:0,unmatched:0,truncated:0},articles:RssArticle[]=[];
  try{if(source.enabled===false)throw new Error(/^RSS_[A-Z_]+$/.test(source.unavailableReason??'')?source.unavailableReason:'RSS_SOURCE_UNAVAILABLE');
   const xml=await readFeed(source,options.fetcher??fetch);if(/<!DOCTYPE|<!ENTITY/i.test(xml)||!/<(?:rss|feed|rdf:RDF)\b/i.test(xml))throw new Error('RSS_INVALID_XML');const receivedAt=(options.now??new Date()).toISOString();check.receivedAt=receivedAt;if(options.archiveNative)archives.push(await options.archiveNative({source,xml,acquiredAt:receivedAt,sha256:createHash('sha256').update(xml,'utf8').digest('hex')}));let parsed;try{parsed=await parser.parseString(xml);}catch{throw new Error('RSS_INVALID_XML');}
   const channelLink=canonicalArticleUrl(parsed.link,source.url);if(channelLink&&host(channelLink)!==host(source.url)&&!host(source.url).endsWith('.'+host(channelLink)))throw new Error('RSS_CHANNEL_SOURCE_MISMATCH');
   check.received=parsed.items.length;check.truncated=Math.max(0,parsed.items.length-200);
   for(const item of parsed.items.slice(0,200)){
    const title=clean(item.title),link=canonicalArticleUrl(item.link,source.url);if(!title||!link){check.invalid++;continue;}
    const publishedAt=parseRssDate(item.isoDate)||parseRssDate(item.pubDate),timestamp=publishedAt?Date.parse(publishedAt):NaN;
    if(publishedAt&&(!check.latestPublishedAt||publishedAt>check.latestPublishedAt))check.latestPublishedAt=publishedAt;
    if(!publishedAt)check.undated++;
    if(publishedAt&&timestamp>now+300000){check.future++;continue;}
    if(period&&(!publishedAt||timestamp<Date.parse(period.from)||timestamp>=Date.parse(period.to))){check.outsidePeriod=(check.outsidePeriod??0)+1;continue;}
    if(!period&&options.maxAgeDays!==undefined){if(!publishedAt){continue;}if(timestamp<now-options.maxAgeDays*86400000){check.stale++;continue;}}
    const nativeExcerpt=[item['content:encoded'],item.content,item.summary,item.contentSnippet,item['content:encodedSnippet']].map(clean).sort((a,b)=>b.length-a.length)[0]??'',description=nativeExcerpt.slice(0,1500),text=' '+normalizeRssText(title+' '+nativeExcerpt)+' ';
    const matches=(terms:string[])=>terms.filter(term=>text.includes(' '+normalizeRssText(term)+' '));
    const locationMatches=matches(locationTerms),topicMatches=matches(topicTerms);
    if((locationTerms.length&&!locationMatches.length)||(topicTerms.length&&!topicMatches.length)||(options.matchesQuery&&!options.matchesQuery(title+' '+nativeExcerpt))){check.unmatched++;continue;}
    articles.push({id:'rss:'+createHash('sha256').update(link).digest('hex'),source:source.name,sourceId:source.id,sourceKind:source.kind??'PRESS',feedUrl:source.url,sourceReference:link,title,description,excerptCharacters:nativeExcerpt.length,excerptTruncated:nativeExcerpt.length>1500,nativeExcerptSha256:createHash('sha256').update(nativeExcerpt).digest('hex'),link,publishedAt,acquiredAt:receivedAt,author:clean(item.creator)||null,observations:[{sourceId:source.id,source:source.name,feedUrl:source.url}],locationMatches,topicMatches,spatialStatus:locationMatches.length?'TEXT_MATCH_NOT_GEOCODED':'NOT_ESTABLISHED'});
   }
   check.accepted=articles.length;check.status=check.invalid||check.truncated?'PARTIAL':check.received?'SUCCESS':'EMPTY';
  }catch(error){const message=error instanceof Error?error.message:'';check.error=/^RSS_[A-Z0-9_]+$/.test(message)?message:error instanceof Error&&['AbortError','TimeoutError'].includes(error.name)?'RSS_TIMEOUT':'RSS_NETWORK_ERROR';const status=check.error.match(/^RSS_HTTP_(\d+)$/);if(status)check.httpStatus=Number(status[1]);}
  results[index]={check,articles};
 }}));
 const unique=new Map<string,RssArticle>();for(const row of results){result.checks.push(row.check);for(const article of row.articles){const previous=unique.get(article.id);if(previous){result.duplicates++;previous.observations.push(...article.observations);}else unique.set(article.id,article);}}
 if(options.archiveNative)result.nativeArchives=archives.sort((a,b)=>a.feedUrl.localeCompare(b.feedUrl));
 result.articles=[...unique.values()].sort((a,b)=>(b.publishedAt??'').localeCompare(a.publishedAt??''));
 const failed=result.checks.filter(c=>c.status==='FAILED').length;
 result.status=failed===sources.length&&sources.length?'FAILED':failed||result.checks.some(c=>c.status==='PARTIAL')?'PARTIAL':result.articles.length?'SUCCESS':'EMPTY';return result;
}
