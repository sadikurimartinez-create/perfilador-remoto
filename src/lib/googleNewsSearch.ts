import 'server-only';
import {acquireRss,type RssSource} from './rssAcquisition';
import {parseGoogleWebReportCriteria,type GoogleWebReportCriteria} from './googleWebCriteria';
import {DIAGNOSTIC_SEARCH_TERMS} from '@/modules/pandillas/diagnosticSearchTerms';

/** Deterministic news-index discovery; it does not require model credentials or generate claims. */
export function googleNewsSearchPlan(colony:string,municipality:string,names:string[],criteria:GoogleWebReportCriteria){
 const period=parseGoogleWebReportCriteria(criteria);
 const location=colony.trim().replace(/^(?:colonia|fraccionamiento|fracc\.?|barrio|unidad habitacional|condominio)\s+/i,'');
 const quote=(s:string)=>JSON.stringify(s.replace(/["\\\x00-\x1f]/g,' ').trim());
 const territories=[location,...names.slice(0,2)].filter(Boolean);
 const topics=['(riña OR riñas OR pelea OR enfrentamiento OR pandilla)', '(lesionados OR heridos OR homicidio OR disparos OR arma)', '(detenidos OR agresión OR vandalismo OR drogas OR amenazas)'];
 const before=new Date(Date.parse(period.endDate+'T00:00:00Z')+86400000).toISOString().slice(0,10);
 const queries=territories.flatMap(name=>topics.map(topic=>`${quote(name)} ${quote(municipality)} Aguascalientes ${topic} after:${period.startDate} before:${before}`));
 const sources:RssSource[]=queries.map((query,i)=>({id:'google-news-search-'+i,name:'Google Noticias · índice de búsqueda',url:'https://news.google.com/rss/search?'+new URLSearchParams({q:query,hl:'es-419',gl:'MX',ceid:'MX:es-419'}),kind:'PRESS'}));
 return {queries,sources,locationTerms:[location,...names.slice(0,2)]};
}
export async function acquireGoogleNewsSearch(colony:string,municipality:string,names:string[],criteria:GoogleWebReportCriteria){
 const plan=googleNewsSearchPlan(colony,municipality,names,criteria);
 const acquisition=await acquireRss(plan.sources,{locationTerms:plan.locationTerms,topicTerms:[...DIAGNOSTIC_SEARCH_TERMS]});
 if(acquisition.status==='FAILED'||!acquisition.checks.length)throw Error('GOOGLE_NEWS_SEARCH_UNAVAILABLE');
 return {provider:'GOOGLE_NEWS_SEARCH' as const,queries:plan.queries,acquisition};
}
