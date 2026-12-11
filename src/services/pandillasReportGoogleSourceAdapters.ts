import 'server-only';
import {searchPlacesAround} from '@/lib/googlePlaces';
import {analyzePlacesReviews} from '@/lib/placesReviewAnalysis';
import {acquireStreetViewRoadPlan,inspectSweepPoint} from '@/lib/streetViewSweepProvider';
import {validateSweepCircle} from '@/lib/streetViewSweepPlan';
import {createPandillasReportStreetViewContinuation} from './pandillasReportStreetViewContinuation';
import type {ReportSourceAdapter,ReportAdapterArea} from './pandillasReportTextSourceAdapters';
function circle(name:string,area:ReportAdapterArea|undefined){
 if(!area?.coverage)throw Error('REPORT_GOOGLE_COVERAGE_REQUIRED');const result={colonyName:name,...area.coverage};validateSweepCircle(result);return result;
}
const json=(value:unknown)=>JSON.parse(JSON.stringify(value,(_key,v)=>{if(typeof v==='number'&&!Number.isFinite(v))throw Error('REPORT_GOOGLE_RESULT_INVALID');return v===undefined?null:v;}));
export const reportGoogleSourceAdapters:Partial<Record<'streetview'|'places',ReportSourceAdapter>>={
 async places(request,name,checkpoint,area){
  if(request.source!=='places'||request.binding!=='GOOGLE_PLACES_CIRCLE_V1')throw Error('REPORT_SOURCE_BINDING_INVALID');
  const c=circle(name,area);await checkpoint();const data=await searchPlacesAround(c.center.lat,c.center.lng,c.radiusMeters);await checkpoint();
  let analysis;
  try{analysis=await analyzePlacesReviews(data,undefined,checkpoint,{instruction:request.requirement.instruction,from:request.requirement.requestedPeriod.from,to:request.requirement.requestedPeriod.to});}
  catch{analysis={status:'FAILED',error:'PLACES_AI_UNAVAILABLE',reviewStatus:'PENDING_REVIEW'};}
  await checkpoint();
  const acquisition=data.acquisition;if(!acquisition)throw Error('REPORT_GOOGLE_RESULT_INVALID');
  return {status:acquisition.status==='EMPTY'?'EMPTY':acquisition.status==='PARTIAL'||!['ANALYZED','NO_REVIEW_TEXT'].includes(analysis.status)?'PARTIAL':'ACQUIRED',
   payload:json({source:'GOOGLE_PLACES',...data,reviewAnalysis:analysis,requestedCriteria:request.criteria,
    reviewStatus:'PENDING_REVIEW',reviewRole:'UNVERIFIED_USER_GENERATED_CONTEXT',historicalReviewArchiveRetrieved:false})};
 },
 async streetview(request,name,checkpoint,area){
  if(request.source!=='streetview'||request.binding!=='STREET_VIEW_ROAD_BATCH_V1')throw Error('REPORT_SOURCE_BINDING_INVALID');
  const c=circle(name,area);await checkpoint();
  if(area?.streetViewJob){
   const result=await createPandillasReportStreetViewContinuation().advance(area.streetViewJob,c,checkpoint);
   const noRoads=result.plan.totalSamples===0,hasGaps=result.counts.failed||result.counts.noImagery||result.counts.outsideArea;
   const complete=result.status==='COMPLETED'&&!hasGaps;
   return {status:noRoads?'UNVERIFIED':complete?'ACQUIRED':'PARTIAL',payload:json({source:'STREET_VIEW',
    status:noRoads?'NO_ROADS':complete?'COMPLETED':'PARTIAL',plan:result.plan,processed:result.processed,counts:result.counts,
    observations:result.batch?.observations??[],unobservedSamples:result.batch?.unobservedSamples??[],observationsScope:'CURRENT_BATCH_ONLY',
    durableBatchesRecorded:result.batchCount,remainingSamples:result.remainingSamples,nextSampleIndex:result.remainingSamples?result.processed:null,
    continuationStatus:result.remainingSamples?'DURABLE_BATCH_AVAILABLE_INTERNAL_ONLY':'NO_REMAINING_SAMPLES',
    requestedCriteria:request.criteria,requestedFeatureInterpretation:'NOT_PERFORMED',graffitiReferenceComparison:'NOT_PERFORMED',historicalArchiveSearch:'NOT_PERFORMED',
    reviewStatus:'PENDING_REVIEW',coverageClaim:'SAMPLED_ROADS_ONLY_NOT_CONTINUOUS_VISUAL_COVERAGE'})};
  }
  const plan=await acquireStreetViewRoadPlan(c);await checkpoint();
  const observations:any[]=[],unobservedSamples:any[]=[],seen=new Set<string>(),counts={analyzed:0,noImagery:0,outsideArea:0,duplicates:0,failed:0};
  let processed=0;const deadline=Date.now()+45000;
  for(const point of plan.points.slice(0,4)){
   if(Date.now()>=deadline)break;await checkpoint();let result;
   try{result=await inspectSweepPoint(c,point,seen);}catch{result={sampleId:point.id,sampleCoordinates:{lat:point.lat,lng:point.lng},status:'FAILED',error:'STREET_VIEW_POINT_ACQUISITION_FAILED'};}
   await checkpoint();processed++;
   if(result.status==='ANALYZED'){counts.analyzed++;observations.push(result);}
   else if(result.status==='DUPLICATE')counts.duplicates++;
   else{if(result.status==='NO_IMAGERY')counts.noImagery++;else if(result.status==='OUTSIDE_AREA')counts.outsideArea++;else counts.failed++;unobservedSamples.push(result);}
  }
  const remainingSamples=plan.points.length-processed,status=!plan.points.length?'NO_ROADS':remainingSamples||counts.failed||counts.noImagery||counts.outsideArea?'PARTIAL':'COMPLETED';
  return {status:status==='NO_ROADS'?'UNVERIFIED':status==='COMPLETED'?'ACQUIRED':'PARTIAL',payload:json({source:'STREET_VIEW',status,
   plan:{planId:plan.planId,circle:c,totalSamples:plan.points.length,roadMeters:plan.roadMeters,spacingMeters:plan.spacingMeters,sources:plan.sources,roadReferenceYear:plan.roadReferenceYear,roadSourceSha256:plan.roadSourceSha256},
   processed,counts,observations,unobservedSamples,remainingSamples,nextSampleIndex:remainingSamples?processed:null,
   continuationStatus:remainingSamples?'DURABLE_CONTINUATION_PENDING':'NO_REMAINING_SAMPLES',
   requestedCriteria:request.criteria,requestedFeatureInterpretation:'NOT_PERFORMED',graffitiReferenceComparison:'NOT_PERFORMED',historicalArchiveSearch:'NOT_PERFORMED',
   reviewStatus:'PENDING_REVIEW',coverageClaim:'SAMPLED_ROADS_ONLY_NOT_CONTINUOUS_VISUAL_COVERAGE'})};
 },
};
