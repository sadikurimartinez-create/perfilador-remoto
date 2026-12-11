import { calculateHaversineDistanceMeters as distance } from '@/utils/geoResolver';
export type SweepCircle={colonyName:string;center:{lat:number;lng:number};radiusMeters:number};
export type RoadLine={id:string;coordinates:[number,number][]};
export type SweepPoint={id:string;roadId:string;lat:number;lng:number};
export function validateSweepCircle(circle:SweepCircle){
 if(!circle?.colonyName?.trim()||!Number.isFinite(circle.center?.lat)||!Number.isFinite(circle.center?.lng)||Math.abs(circle.center.lat)>80||Math.abs(circle.center.lng)>180||!Number.isFinite(circle.radiusMeters)||circle.radiusMeters<=0||circle.radiusMeters>5000)throw new Error('STREET_VIEW_CIRCLE_INVALID');
}
/** Clip every road segment to the explicit circle; sample the clipped line at <=40 m.
 * Local metric projection only plans queries; actual panoramas are independently checked with Haversine.
 */
export function planStreetViewSweep(circle:SweepCircle,roads:RoadLine[]){
 validateSweepCircle(circle);
 const scaleY=6371000*Math.PI/180,scaleX=scaleY*Math.cos(circle.center.lat*Math.PI/180),r=circle.radiusMeters;
 const points:SweepPoint[]=[],seen=new Set<string>();let roadMeters=0;
 const xy=([lng,lat]:[number,number])=>[(lng-circle.center.lng)*scaleX,(lat-circle.center.lat)*scaleY];
 for(const road of [...roads].sort((a,b)=>a.id.localeCompare(b.id)))for(let i=1;i<road.coordinates.length;i++){
  const a=road.coordinates[i-1],b=road.coordinates[i];
  if(!a||!b||![...a,...b].every(Number.isFinite))throw new Error('STREET_VIEW_ROADS_INVALID');
  const [x,y]=xy(a),[bx,by]=xy(b),dx=bx-x,dy=by-y,A=dx*dx+dy*dy;
  if(A===0)continue;
  const B=2*(x*dx+y*dy),C=x*x+y*y-r*r,D=B*B-4*A*C;if(D<0)continue;
  const low=Math.max(0,(-B-Math.sqrt(D))/(2*A)),high=Math.min(1,(-B+Math.sqrt(D))/(2*A));if(high<=low)continue;
  const length=Math.sqrt(A)*(high-low);roadMeters+=length;const n=Math.max(1,Math.ceil(length/40));
  for(let j=0;j<=n;j++){
   const t=low+(high-low)*j/n,lat=a[1]+(b[1]-a[1])*t,lng=a[0]+(b[0]-a[0])*t;
   if(distance(circle.center.lat,circle.center.lng,lat,lng)>r)continue;
   const key=`${lat.toFixed(7)},${lng.toFixed(7)}`;if(seen.has(key))continue;seen.add(key);
   points.push({id:`sample-${points.length}`,roadId:road.id,lat,lng});
   if(points.length>6000)throw new Error('STREET_VIEW_PLAN_LIMIT_EXCEEDED');
  }
 }
 return {circle,points,roadMeters:Math.round(roadMeters),spacingMeters:40,method:'INEGI_ROAD_SEGMENTS_CLIPPED_TO_CIRCLE_V1' as const};
}
