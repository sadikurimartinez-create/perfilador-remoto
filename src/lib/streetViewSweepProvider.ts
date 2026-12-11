import 'server-only';
import {createHash} from 'crypto';
import {readStreetViewRoads} from './streetViewRoadDataset';
import {planStreetViewSweep,validateSweepCircle,type SweepCircle,type SweepPoint} from './streetViewSweepPlan';
import {calculateHaversineDistanceMeters as distance} from '@/utils/geoResolver';
import {analyzeBrokenWindowsWithVision} from './googleVision';
export async function acquireStreetViewRoadPlan(circle:SweepCircle){
 const dataset=readStreetViewRoads(circle);
 const plan=planStreetViewSweep(circle,dataset.roads);
 return {...plan,sources:[dataset.sourceUrl],roadReferenceYear:dataset.referenceYear,roadSourceSha256:dataset.sourceZipSha256,acquiredAt:new Date().toISOString(),planId:createHash('sha256').update(JSON.stringify(plan)).digest('hex')};
}
const pendingPanoramas=new WeakMap<Set<string>,Map<string,Promise<unknown>>>();
async function inspectPoint(circle:SweepCircle,point:SweepPoint,seen:Set<string>,fetcher:typeof fetch=fetch,analyze=analyzeBrokenWindowsWithVision,acceptLocation:((p:{lat:number;lng:number})=>boolean)|undefined,allowUnanalyzedImages=false){
 validateSweepCircle(circle);
 if(!Number.isFinite(point.lat)||!Number.isFinite(point.lng)||distance(circle.center.lat,circle.center.lng,point.lat,point.lng)>circle.radiusMeters)throw new Error('STREET_VIEW_SAMPLE_OUTSIDE_CIRCLE');
 const sampleCoordinates={lat:point.lat,lng:point.lng};
 const key=process.env.GOOGLE_MAPS_API_KEY?.trim();if(!key)throw new Error('STREET_VIEW_NOT_CONFIGURED');
 const query=new URLSearchParams({location:`${point.lat},${point.lng}`,radius:'50',source:'outdoor',key});
 const response=await fetcher('https://maps.googleapis.com/maps/api/streetview/metadata?'+query,{signal:AbortSignal.timeout(10000),cache:'no-store'});
 if(!response.ok)throw new Error('STREET_VIEW_METADATA_HTTP_ERROR');const meta=await response.json();
 if(meta.status==='ZERO_RESULTS')return {sampleId:point.id,sampleCoordinates,status:'NO_IMAGERY' as const};
 if(meta.status!=='OK'||typeof meta.pano_id!=='string'||!Number.isFinite(meta.location?.lat)||!Number.isFinite(meta.location?.lng))throw new Error('STREET_VIEW_METADATA_INVALID');
 if(distance(circle.center.lat,circle.center.lng,meta.location.lat,meta.location.lng)>circle.radiusMeters||distance(point.lat,point.lng,meta.location.lat,meta.location.lng)>50)return {sampleId:point.id,sampleCoordinates,status:'OUTSIDE_AREA' as const};
 if(acceptLocation&&!acceptLocation(meta.location))return {sampleId:point.id,sampleCoordinates,status:'OUTSIDE_AREA' as const};
 let pending=pendingPanoramas.get(seen);
 if(!pending){pending=new Map();pendingPanoramas.set(seen,pending);}
 while(pending.has(meta.pano_id)){
  try{await pending.get(meta.pano_id);}catch{/* Retry only after the previous acquisition settles. */}
 }
 if(seen.has(meta.pano_id))return {sampleId:point.id,sampleCoordinates,status:'DUPLICATE' as const,panoId:meta.pano_id};
 const acquisition=Promise.all([0,90,180,270].map(async heading=>{
  const params=new URLSearchParams({pano:meta.pano_id,heading:String(heading),pitch:'0',fov:'90',size:'640x480',source:'outdoor',return_error_code:'true',key});
  const image=await fetcher('https://maps.googleapis.com/maps/api/streetview?'+params,{signal:AbortSignal.timeout(15000),cache:'no-store'});
  if(!image.ok||!image.headers.get('content-type')?.startsWith('image/'))throw new Error('STREET_VIEW_IMAGE_UNAVAILABLE');
  const bytes=Buffer.from(await image.arrayBuffer());if(bytes.length<4||bytes.length>8*1024*1024||bytes[0]!==255||bytes[1]!==216)throw new Error('STREET_VIEW_IMAGE_INVALID');
  let analysis;try{analysis=await analyze({imageBase64:bytes.toString('base64')});}catch(error){if(!allowUnanalyzedImages)throw error;}
  if(!analysis&&!allowUnanalyzedImages)throw new Error('STREET_VIEW_ANALYSIS_UNAVAILABLE');
  return {heading,pitch:0,fov:90,imageSha256:createHash('sha256').update(bytes).digest('hex'),imageReference:`/api/proxy-image?${new URLSearchParams({lat:String(meta.location.lat),lng:String(meta.location.lng),pano:meta.pano_id,heading:String(heading),pitch:'0',fov:'90',size:'640x480'})}`,analysisAvailable:!!analysis,labels:analysis?.labels??[],objects:analysis?.localizedObjects??[],ocr:analysis?.ocrObservations??[],indicators:analysis?.indicadoresVentanasRotas??{}};
 }));
 pending.set(meta.pano_id,acquisition);
 let captures:Awaited<typeof acquisition>;
 try{captures=await acquisition;seen.add(meta.pano_id);}
 finally{if(pending.get(meta.pano_id)===acquisition)pending.delete(meta.pano_id);}
 return {sampleId:point.id,sampleCoordinates,status:captures.every(c=>c.analysisAvailable)?'ANALYZED' as const:'IMAGE_AVAILABLE' as const,panoId:meta.pano_id,coordinates:meta.location,captureDate:meta.date??null,copyright:meta.copyright??null,acquiredAt:new Date().toISOString(),reviewStatus:'PENDING_REVIEW' as const,captures};
}



export async function inspectSweepPoint(circle:SweepCircle,point:SweepPoint,seen:Set<string>,fetcher:typeof fetch=fetch,analyze=analyzeBrokenWindowsWithVision,acceptLocation?:(p:{lat:number;lng:number})=>boolean){const result=await inspectPoint(circle,point,seen,fetcher,analyze,acceptLocation);if(!('captures' in result))return result;if(result.status!=='ANALYZED')throw Error('STREET_VIEW_ANALYSIS_UNAVAILABLE');return {...result,status:'ANALYZED' as const};}
export async function inspectDiagnosticSweepPoint(circle:SweepCircle,point:SweepPoint,seen:Set<string>,fetcher:typeof fetch=fetch,analyze=analyzeBrokenWindowsWithVision,acceptLocation?:(p:{lat:number;lng:number})=>boolean){return inspectPoint(circle,point,seen,fetcher,analyze,acceptLocation,true);}
