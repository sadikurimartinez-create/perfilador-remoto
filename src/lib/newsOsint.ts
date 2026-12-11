import {OSINT_SOURCES} from './osintSources';
import {acquireRss,type RssSource,type RssCollection} from './rssAcquisition';
import {parseRssReportCriteria,type RssReportCriteria} from './rssReportCriteria';
export {RSS_FEEDS} from './newsRssSources';
export const NEWS_TOPICS=['robo','asalto','homicidio','asesinato','balacera','cateo','operativo','cartel','narcomenudeo','riña','riñas','lesión','lesiones','lesionado','lesionados','pandilla','pandillas','enfrentamiento','enfrentamientos','pelea','peleas','detenido','violencia','secuestro','extorsión','crimen','policía','drogas','cristal','fentanilo','cocaína','sobredosis','vandalismo','seguridad','inundación','accidente'];
export function getPressRssSources():RssSource[]{return OSINT_SOURCES.filter(s=>s.type==='RSS'&&!s.id.startsWith('rss_reddit')).map(s=>({id:s.id,name:s.name,url:s.url,region:s.region,kind:'PRESS',enabled:s.enabled,unavailableReason:s.unavailableReason}));}
export type NewsOsintResult={exito:boolean;resumen:string;noticiasRelevantes:Array<{titular:string;fuente:string;fecha:string|null;url:string}>;acquisition?:RssCollection};
export async function searchNewsOsint(colonia:string|null,municipio:string|null,estado:string|null,reportCriteria?:RssReportCriteria,searchOptions?:{topicTerms?:string[];locationAliases?:string[]}):Promise<NewsOsintResult>{
 const criteria=reportCriteria===undefined?undefined:parseRssReportCriteria(reportCriteria);
 const colonyVariant=colonia?.trim().replace(/^(?:colonia|fraccionamiento|fracc\.?|barrio|unidad habitacional|condominio)\s+/i,'');
 const locationTerms=[colonia?.trim()||municipio?.trim()||estado?.trim(),...(colonyVariant&&colonyVariant!==colonia?.trim()?[colonyVariant]:[]),...(searchOptions?.locationAliases??[])].filter((s):s is string=>Boolean(s));
 if(!locationTerms.length)return {exito:false,resumen:'Se requiere una ubicación explícita para consultar noticias.',noticiasRelevantes:[]};
 const searchFeeds:RssSource[]=criteria?[colonyVariant,...(searchOptions?.locationAliases??[]).slice(0,2)].filter((v):v is string=>!!v?.trim()).map((name,index)=>{const query=JSON.stringify(name)+' '+(estado??'Aguascalientes')+' (riña OR riñas OR pandilla OR pandillas OR enfrentamiento OR lesionados) after:'+criteria.startDate+' before:'+new Date(Date.parse(criteria.endDate+'T00:00:00Z')+86400000).toISOString().slice(0,10);return {id:'news-search-'+index,name:'Google News · búsqueda histórica',url:'https://news.google.com/rss/search?'+new URLSearchParams({q:query,hl:'es-419',gl:'MX',ceid:'MX:es-419'}),region:estado??undefined,kind:'PRESS'};}):[];
 const acquisition=await acquireRss([...searchFeeds,...getPressRssSources()],{locationTerms,topicTerms:searchOptions?.topicTerms??NEWS_TOPICS,...(criteria?{}:{maxAgeDays:30})});
 const noticiasRelevantes=acquisition.articles.map(a=>({titular:a.title,fuente:a.source,fecha:a.publishedAt,url:a.link}));
 return {exito:acquisition.status!=='FAILED',resumen:acquisition.status==='FAILED'?'No se pudieron consultar los feeds; no acredita ausencia de noticias.':`${noticiasRelevantes.length} artículos con coincidencia textual territorial y temática ${criteria?'recuperados de feeds y búsquedas históricas indexadas; sin garantía de archivo completo':'en los últimos 30 días'}. Estado ${acquisition.status}; la ubicación dentro del radio no está acreditada.`,noticiasRelevantes,acquisition};
}
