import {NextResponse} from 'next/server';
import {cookies} from 'next/headers';
import {authorizeInstitutionalProjectAccess} from '@/services/institutionalProjectAccessService';
import {requirePandillasDenueArea} from '@/modules/pandillas/pandillasDenueArea';
import {searchNewsOsint} from '@/lib/newsOsint';
import {analyzeRssNews} from '@/lib/rssNewsAnalysis';
import {parseRssReportCriteria,rssPublicationPeriodCoverage} from '@/lib/rssReportCriteria';
export const runtime='nodejs';
export const maxDuration=180;
export async function POST(request:Request){
 const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{'Cache-Control':'no-store'}});
 try{
  if(request.headers.get('origin')!==new URL(request.url).origin)return reply({error:'RSS_ORIGIN_DENIED'},403);
  const text=await request.text();if(Buffer.byteLength(text)>16384)return reply({error:'RSS_QUERY_TOO_LARGE'},413);
  let body:any;try{body=JSON.parse(text);}catch{return reply({error:'RSS_INVALID_QUERY'},400);}
  const access=await authorizeInstitutionalProjectAccess({projectId:body?.projectId,sessionToken:(await cookies()).get('ceipol_session')?.value,action:'READ'});if(!access.allowed)return reply({error:'RSS_ACCESS_DENIED'},403);
  let circle;try{circle=requirePandillasDenueArea(body.circle);if(circle.colonyName.length>200)throw new Error();}catch{return reply({error:'RSS_INVALID_QUERY'},400);}
  let criteria;try{criteria=body.reportCriteria===undefined?undefined:parseRssReportCriteria(body.reportCriteria);}
  catch{return reply({error:'RSS_REPORT_CRITERIA_INVALID'},400);}
  const result=await (criteria?searchNewsOsint(circle.colonyName,null,null,criteria):searchNewsOsint(circle.colonyName,null,null));
  const analysis=result.acquisition?await (criteria?analyzeRssNews(result.acquisition,undefined,criteria):analyzeRssNews(result.acquisition)):{status:'FAILED',error:'RSS_NOT_ACQUIRED'};
  const reportContext=criteria?{reportCriteria:criteria,publicationPeriodCoverage:result.acquisition
    ?rssPublicationPeriodCoverage(result.acquisition.articles,criteria):null}:{};
  return reply({...result,analysis,circle,...reportContext,spatialWarning:'La búsqueda usa menciones textuales de la colonia; no acredita ubicación dentro del radio ni relación con una pandilla.'});
 }catch{return reply({error:'RSS_QUERY_FAILED'},502);}
}
