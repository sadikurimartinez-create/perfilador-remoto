import {getRegionalRSSFeeds} from './osintSources';
import {acquireRss,type RssPublicationWindow,type RssNativeArchive,type RssSource} from './rssAcquisition';
import {buildCifaRssScope} from './cifaRssScope';

export type CifaRssOptions={territoryTerms?:string[];publicationWindow?:RssPublicationWindow;archiveNative?:(input:{source:RssSource;xml:string;acquiredAt:string;sha256:string})=>Promise<RssNativeArchive>};
/** Publisher search is a source-discovery superset. The original Boolean and
 * geographic filters still run locally; no broader scope is admitted. */
export async function collectCifaRss(location:string,query:string,options:CifaRssOptions={}){
  if(query.length>500)throw Error('RSS_QUERY_TOO_LONG');
  const scope=buildCifaRssScope(location,query),catalog=getRegionalRSSFeeds(location);
  const searches=catalog.filter(s=>s.searchFeed==='WORDPRESS'&&s.enabled!==false).map(source=>{
    const url=new URL(source.url);url.searchParams.set('s',scope.searchSeed);
    return {...source,url:url.href};
  });
  const territoryTerms=(options.territoryTerms??[]).filter(t=>typeof t==='string'&&t.trim()&&t.length<=250).slice(0,10);
  const result=await acquireRss([...catalog,...searches].map(feed=>({...feed,kind:feed.id.startsWith('rss_reddit')?'FORUM' as const:'PRESS' as const})),{
    ...options,maxAgeDays:options.publicationWindow?undefined:30,locationTerms:[...new Set([...scope.locationTerms,...territoryTerms])],matchesQuery:scope.matchesQuery,
  });
  const {articles,...metadata}=result;
  const dates=articles.flatMap(a=>a.publishedAt?[a.publishedAt]:[]).sort();
  return Object.assign(articles.map(article=>({...article,query,nativeSourceId:article.sourceId,nativeSourceReference:article.sourceReference,nativeAcquiredAt:article.acquiredAt})),{rssAcquisition:{...metadata,lexicalQuery:scope.query,locationName:location,
    nativeCoverage:{policy:'RSS_CONFIRMED_PUBLICATION_WINDOW_V1',from:options.publicationWindow?.from??null,to:options.publicationWindow?.to??null,
      endExclusive:true,filterApplied:Boolean(options.publicationWindow),observedFrom:dates[0]??null,observedTo:dates.at(-1)??null,
      inventoryComplete:false,historicalArchiveComplete:false,searchFeedCount:searches.length}}});
}
