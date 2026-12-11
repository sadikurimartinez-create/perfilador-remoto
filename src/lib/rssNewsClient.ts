import {parseRssReportCriteria,type RssReportCriteria} from './rssReportCriteria';
export async function queryRssNews(projectId:string,circle:unknown,reportCriteria?:RssReportCriteria){
 const criteria=reportCriteria===undefined?undefined:parseRssReportCriteria(reportCriteria);
 const response=await fetch('/api/rss/news',{method:'POST',headers:{'Content-Type':'application/json'},signal:AbortSignal.timeout(180000),body:JSON.stringify({projectId,circle,...(criteria?{reportCriteria:criteria}:{})})});
 const data=await response.json();if(!response.ok)throw new Error(/^RSS_[A-Z_]+$/.test(data?.error)?data.error:'RSS_QUERY_FAILED');return data;
}
export function buildRssNewsContext(data:any){
 return JSON.stringify({source:'RSS_PRESS_UNVERIFIED_CONTEXT',status:data.acquisition?.status??'FAILED',error:data.error,query:data.acquisition?.query,reportCriteria:data.reportCriteria,publicationPeriodCoverage:data.publicationPeriodCoverage,spatialWarning:data.spatialWarning,coverage:data.acquisition?.checks,analysis:data.analysis,articles:(data.acquisition?.articles??[]).map((a:any)=>({id:a.id,title:a.title,source:a.source,url:a.link,publishedAt:a.publishedAt,spatialStatus:a.spatialStatus})),reviewStatus:'PENDING_REVIEW'});
}
