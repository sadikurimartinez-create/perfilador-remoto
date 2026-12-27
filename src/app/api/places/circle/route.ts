import {NextResponse} from 'next/server';
import {cookies} from 'next/headers';
import {authorizeInstitutionalProjectAccess} from '@/services/institutionalProjectAccessService';
import {requirePandillasDenueArea} from '@/modules/pandillas/pandillasDenueArea';
import {searchPlacesAround,GooglePlacesError} from '@/lib/googlePlaces';
import {analyzePlacesReviews} from '@/lib/placesReviewAnalysis';
import {readOrderedFlowContext} from '@/services/perfiladorOrderedContext';
import {buildPlacesStudyCriteria} from '@/services/placesStudyCriteria';
export const maxDuration=180;
export const runtime='nodejs';
export async function POST(request:Request){
 const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{'Cache-Control':'no-store'}});
 try{
  if(request.headers.get('origin')!==new URL(request.url).origin)return reply({error:'PLACES_ORIGIN_DENIED'},403);
  const text=await request.text();if(Buffer.byteLength(text)>16384)return reply({error:'PLACES_QUERY_TOO_LARGE'},413);
  let body:any;try{body=JSON.parse(text);}catch{return reply({error:'INVALID_QUERY'},400);}
  const access=await authorizeInstitutionalProjectAccess({projectId:body?.projectId,sessionToken:(await cookies()).get('ceipol_session')?.value,action:'READ'});
  if(!access.allowed)return reply({error:'PLACES_ACCESS_DENIED'},403);
  let circle;try{circle=requirePandillasDenueArea(body.circle);}catch{return reply({error:'INVALID_QUERY'},400);}
  const data=await searchPlacesAround(circle.center.lat,circle.center.lng,circle.radiusMeters);
  try {
   const context=await readOrderedFlowContext(access.projectId,'cifa'),criteria=buildPlacesStudyCriteria(context);
   data.reviewAnalysis=await analyzePlacesReviews(data,undefined,async()=>{},criteria??undefined);
   const current=await readOrderedFlowContext(access.projectId,'cifa');
   if(current.fingerprint!==context.fingerprint)data.reviewAnalysis={status:'FAILED',error:'PLACES_STUDY_CONTEXT_CHANGED',reviewStatus:'PENDING_REVIEW'};
  } catch {data.reviewAnalysis={status:'CONTEXT_UNAVAILABLE',error:'PLACES_STUDY_CONTEXT_UNAVAILABLE',reviewStatus:'PENDING_REVIEW'};}
  const fresh=await authorizeInstitutionalProjectAccess({projectId:access.projectId,sessionToken:(await cookies()).get('ceipol_session')?.value,action:'READ'});
  if(!fresh.allowed||fresh.actor.institutionalUserId!==access.actor.institutionalUserId)return reply({error:'PLACES_ACCESS_DENIED'},403);
  return reply(data);
 }catch(error){const code=error instanceof GooglePlacesError?error.code:'PROVIDER_ERROR';return reply({error:code,...(error instanceof GooglePlacesError&&error.diagnostic?{diagnostic:error.diagnostic}:{})},code==='INVALID_QUERY'?400:code==='NOT_CONFIGURED'||code==='QUOTA_ERROR'?503:502);}
}
