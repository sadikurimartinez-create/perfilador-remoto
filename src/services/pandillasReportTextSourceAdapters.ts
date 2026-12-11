import 'server-only';
import {acquireGoogleWebContext} from '@/lib/googleWebSearch';
import {searchNewsOsint} from '@/lib/newsOsint';
import {analyzeRssNews} from '@/lib/rssNewsAnalysis';
import {rssPublicationPeriodCoverage} from '@/lib/rssReportCriteria';
import type {ReportSourceRequest} from '@/modules/pandillas/pandillasReportSourceRequests';
import type {StreetViewJobBinding} from './pandillasReportStreetViewContinuation';

export interface ReportAcquiredSource {
  status:'ACQUIRED'|'PARTIAL'|'EMPTY'|'UNVERIFIED'|'FAILED';
  payload:unknown;
}
export interface ReportAdapterArea {projectId:string;coverage?:{center:{lat:number;lng:number};radiusMeters:number};streetViewJob?:StreetViewJobBinding;dossierGangIds?:string[]}
export type ReportSourceAdapter=(request:ReportSourceRequest,colonyName:string,checkpoint:()=>Promise<void>,area?:ReportAdapterArea)=>Promise<ReportAcquiredSource>;
/** Internal adapters. Their caller must resolve current authorization and territory
 * from server storage. No HTTP entry point or client-supplied scope is provided. */
export const reportTextSourceAdapters:Partial<Record<ReportSourceRequest['source'],ReportSourceAdapter>>={
  async google(request,colonyName){
    if(request.source!=='google'||request.binding!=='GOOGLE_WEB_REPORT_CRITERIA_V1')throw Error('REPORT_SOURCE_BINDING_INVALID');
    const payload=await acquireGoogleWebContext(colonyName,request.criteria);
    return {status:payload.status==='GROUNDED'?'ACQUIRED':payload.status==='PARTIAL'?'PARTIAL':'UNVERIFIED',payload};
  },
  async rss(request,colonyName,checkpoint){
    if(request.source!=='rss'||request.binding!=='RSS_REPORT_CRITERIA_V1')throw Error('REPORT_SOURCE_BINDING_INVALID');
    const result=await searchNewsOsint(colonyName,null,null,request.criteria);
    // RSS collection and model analysis are separate external operations.
    await checkpoint();
    if(!result.acquisition)return {status:'FAILED',payload:{...result,analysis:{status:'FAILED',error:'RSS_NOT_ACQUIRED'}}};
    let analysis:unknown;
    if(result.acquisition.status==='FAILED')analysis={status:'FAILED',error:'RSS_NOT_ACQUIRED'};
    else try{analysis=await analyzeRssNews(result.acquisition,undefined,request.criteria);}
    catch{analysis={status:'FAILED',error:'RSS_AI_UNAVAILABLE'};}
    const acquisition=result.acquisition.status;
    const status=acquisition==='FAILED'?'FAILED':acquisition==='EMPTY'?'EMPTY':
      acquisition==='PARTIAL'||(analysis as {status?:unknown})?.status!=='ANALYZED'?'PARTIAL':'ACQUIRED';
    return {status,payload:{...result,analysis,reportCriteria:request.criteria,
      publicationPeriodCoverage:rssPublicationPeriodCoverage(result.acquisition.articles,request.criteria),
      spatialWarning:'Las menciones textuales no acreditan ubicación dentro del radio ni relación con una pandilla.',
      reviewStatus:'PENDING_REVIEW'}};
  },
};
