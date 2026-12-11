import {NextResponse} from 'next/server';
import {cookies} from 'next/headers';
import {authorizeInstitutionalProjectAccess} from '@/services/institutionalProjectAccessService';
import {requirePandillasDenueArea} from '@/modules/pandillas/pandillasDenueArea';
import {searchPlacesAround,GooglePlacesError} from '@/lib/googlePlaces';
import {analyzePlacesReviews} from '@/lib/placesReviewAnalysis';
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
  data.reviewAnalysis=await analyzePlacesReviews(data);
  return reply(data);
 }catch(error){const code=error instanceof GooglePlacesError?error.code:'PROVIDER_ERROR';return reply({error:code},code==='INVALID_QUERY'?400:code==='NOT_CONFIGURED'||code==='QUOTA_ERROR'?503:502);}
}
