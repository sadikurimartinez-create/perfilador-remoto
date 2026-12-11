import type {XPost} from './xRecentSearch';
import type {PandillasDenueArea} from '@/modules/pandillas/pandillasDenueArea';
import {denueDistanceMeters} from './denueClient';
export function selectXCirclePosts(posts:XPost[],circle:PandillasDenueArea){
 let outside=0;const candidates=posts.flatMap<XPost&{circleStatus:string;distanceMeters:number|null}>(post=>{
  if(!post.coordinates)return [{...post,circleStatus:'UNCONFIRMED_TEXTUAL_CONTEXT',distanceMeters:null}];
  const distanceMeters=denueDistanceMeters(circle.center,post.coordinates);if(distanceMeters>circle.radiusMeters){outside++;return [];}
  return [{...post,circleStatus:'POINT_WITHIN_CIRCLE',distanceMeters}];
 });return {posts:candidates,spatialCoverage:{pointWithinCircle:candidates.filter(p=>p.circleStatus==='POINT_WITHIN_CIRCLE').length,unconfirmed:candidates.filter(p=>p.circleStatus==='UNCONFIRMED_TEXTUAL_CONTEXT').length,outsideExcluded:outside}};
}
