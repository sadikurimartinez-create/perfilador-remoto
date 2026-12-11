import {validateSweepCircle,type SweepCircle} from '@/lib/streetViewSweepPlan';
import {calculateHaversineDistanceMeters} from '@/utils/geoResolver';
export const STREET_VIEW_COVERAGE_SYMBOLS={
  ANALYZED:{label:'Panorama observado · pendiente de revisión',color:'#2563eb',path:'M 0,-5 A 5,5 0 1,0 0,5 A 5,5 0 1,0 0,-5'},
  NO_IMAGERY:{label:'Punto consultado sin imagen',color:'#64748b',path:'M -5,-5 L 5,5 M -5,5 L 5,-5'},
  OUTSIDE_AREA:{label:'Panorama encontrado fuera del área admisible',color:'#b45309',path:'M 0,-6 L 6,5 L -6,5 Z'},
  FAILED:{label:'Punto con fallo de adquisición',color:'#dc2626',path:'M -5,-5 L 5,5 M -5,5 L 5,-5'},
} as const;
export type CoverageStatus=keyof typeof STREET_VIEW_COVERAGE_SYMBOLS;
export interface StreetViewCoveragePoint {id:string;status:CoverageStatus;position:{lat:number;lng:number};
  coordinateMeaning:'OBSERVED_PANORAMA'|'PLANNED_ROAD_SAMPLE';sampleId:string;panoId:string|null;captureDate:string|null}
const list=(v:unknown):any[]=>Array.isArray(v)?v:[];
const id=(v:unknown):v is string=>typeof v==='string'&&v.length>0&&v.length<=300;
/** A map projection, not territory admission or a continuous coverage measure. */
export function buildStreetViewCoverage(value:unknown){
  const data=(value&&typeof value==='object'?value:{}) as any;
  const empty=(reason:string)=>({status:'UNAVAILABLE' as const,reason,circle:null as SweepCircle|null,
    points:[] as StreetViewCoveragePoint[],eligiblePoints:0,omittedPoints:0,rejectedPoints:0,
    counts:{ANALYZED:0,NO_IMAGERY:0,OUTSIDE_AREA:0,FAILED:0},markerLimit:1000});
  if(!['COMPLETED','PARTIAL','INTERRUPTED','NO_ROADS'].includes(data.status))return empty('SWEEP_NOT_AVAILABLE');
  let circle:SweepCircle;
  try{validateSweepCircle(data.plan?.circle);circle={colonyName:data.plan.circle.colonyName,
    center:{lat:data.plan.circle.center.lat,lng:data.plan.circle.center.lng},radiusMeters:data.plan.circle.radiusMeters};}
  catch{return empty('EXPLICIT_SWEEP_CIRCLE_REQUIRED');}
  const candidates:StreetViewCoveragePoint[]=[],seen=new Set<string>();let rejectedPoints=0;
  const inside=(p:any)=>Number.isFinite(p?.lat)&&Number.isFinite(p?.lng)&&Math.abs(p.lat)<=90&&Math.abs(p.lng)<=180
    &&calculateHaversineDistanceMeters(circle.center.lat,circle.center.lng,p.lat,p.lng)<=circle.radiusMeters;
  const add=(item:any,status:CoverageStatus,p:any,panoId:string|null)=>{
    const key=status==='ANALYZED'?'pano:'+panoId:'sample:'+item?.sampleId;
    if(!id(item?.sampleId)||!inside(p)||seen.has(key)){rejectedPoints++;return;}
    seen.add(key);candidates.push({id:key,status,position:{lat:p.lat,lng:p.lng},
      coordinateMeaning:status==='ANALYZED'?'OBSERVED_PANORAMA':'PLANNED_ROAD_SAMPLE',sampleId:item.sampleId,panoId,
      captureDate:typeof item.captureDate==='string'&&/^\d{4}-(0[1-9]|1[0-2])$/.test(item.captureDate)?item.captureDate:null});
  };
  for(const item of list(data.observations)){
    if(item?.status!=='ANALYZED'||!id(item.panoId)
      ||!list(item.captures).some(c=>typeof c?.imageSha256==='string'&&/^[a-f0-9]{64}$/i.test(c.imageSha256))){rejectedPoints++;continue;}
    add(item,'ANALYZED',item.coordinates,item.panoId);
  }
  for(const item of list(data.unobservedSamples)){
    if(!['NO_IMAGERY','OUTSIDE_AREA','FAILED'].includes(item?.status)){rejectedPoints++;continue;}
    add(item,item.status,item.sampleCoordinates,null);
  }
  const counts={ANALYZED:0,NO_IMAGERY:0,OUTSIDE_AREA:0,FAILED:0};for(const point of candidates)counts[point.status]++;
  return {status:'AVAILABLE' as const,reason:null,circle,points:candidates.slice(0,1000),eligiblePoints:candidates.length,
    omittedPoints:Math.max(0,candidates.length-1000),rejectedPoints,counts,markerLimit:1000};
}
export type StreetViewCoverage=ReturnType<typeof buildStreetViewCoverage>;
