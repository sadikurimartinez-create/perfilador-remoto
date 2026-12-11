import {emptyPandillasReportPlan,parsePandillasReportPlan} from '@/modules/pandillas/pandillasReportPlan';
import type {RssCollection} from './rssAcquisition';
export interface RssReportCriteria {objective:string;initialHypothesis:string;startDate:string;endDate:string;instruction:string}
export function parseRssReportCriteria(value:unknown):RssReportCriteria {
  const fail=():never=>{throw new Error('RSS_REPORT_CRITERIA_INVALID');};
  if(!value||typeof value!=='object'||Array.isArray(value))return fail();
  const c=value as Record<string,unknown>,fields=['objective','initialHypothesis','startDate','endDate','instruction'];
  if(Object.keys(c).length!==5||!fields.every(k=>typeof c[k]==='string')
    ||fields.some(k=>/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(c[k] as string)))return fail();
  try {
    const p=parsePandillasReportPlan({...emptyPandillasReportPlan(),objective:c.objective,initialHypothesis:c.initialHypothesis,
      startDate:c.startDate,endDate:c.endDate,selectedSources:['rss'],sourceInstructions:{rss:c.instruction}});
    return {objective:p.objective.trim(),initialHypothesis:p.initialHypothesis.trim(),startDate:p.startDate,
      endDate:p.endDate,instruction:p.sourceInstructions.rss!.trim()};
  }catch{return fail();}
}
export function rssCriteriaFromReportPlan(value:unknown):RssReportCriteria {
  const p=parsePandillasReportPlan(value);
  if(!p.selectedSources.includes('rss'))throw new Error('RSS_SOURCE_NOT_SELECTED');
  return parseRssReportCriteria({objective:p.objective,initialHypothesis:p.initialHypothesis,startDate:p.startDate,
    endDate:p.endDate,instruction:p.sourceInstructions.rss??''});
}
/** Publication dates only; never discard undated articles or infer event dates. */
export function rssPublicationPeriodCoverage(articles:RssCollection['articles'],value:RssReportCriteria){
  const c=parseRssReportCriteria(value);
  const counts={withinPublicationPeriod:0,outsidePublicationPeriod:0,unknownPublicationDate:0};
  for(const article of articles){
    const time=typeof article.publishedAt==='string'?Date.parse(article.publishedAt):NaN;
    if(!Number.isFinite(time)){counts.unknownPublicationDate++;continue;}
    const day=new Date(time).toISOString().slice(0,10);
    if(day>=c.startDate&&day<=c.endDate)counts.withinPublicationPeriod++;else counts.outsidePublicationPeriod++;
  }
  return {...counts,requestedPeriod:{from:c.startDate,to:c.endDate},dateBasis:'PUBLICATION_DATE_UTC_NOT_EVENT_DATE' as const,
    historicalArchiveRetrieved:false as const,articlesExcludedByReportPeriod:0};
}
