import {NextResponse} from 'next/server';
import {cookies} from 'next/headers';
import {authorizeInstitutionalProjectAccess} from '@/services/institutionalProjectAccessService';
import {requirePandillasDenueArea} from '@/modules/pandillas/pandillasDenueArea';
import {acquireXRecent} from '@/lib/xRecentSearch';
import {buildXTerritorialQuery} from '@/lib/xTerritorialQuery';
import {selectXCirclePosts} from '@/lib/xCircleSelection';
import {analyzeXPosts} from '@/lib/xPostAnalysis';
import {classifyExternalFailure} from '@/utils/externalProviderError';
export const runtime='nodejs';export const maxDuration=180;
export async function POST(request:Request){
 const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{'Cache-Control':'no-store'}});
 try{
  if(request.headers.get('origin')!==new URL(request.url).origin)return reply({error:'X_ORIGIN_DENIED'},403);
  const text=await request.text();if(Buffer.byteLength(text)>16384)return reply({error:'X_QUERY_TOO_LARGE'},413);
  let body:any;try{body=JSON.parse(text);}catch{return reply({error:'X_QUERY_INVALID'},400);}
  const access=await authorizeInstitutionalProjectAccess({projectId:body?.projectId,sessionToken:(await cookies()).get('ceipol_session')?.value,action:'READ'});if(!access.allowed)return reply({error:'X_ACCESS_DENIED'},403);
  let circle,query;try{circle=requirePandillasDenueArea(body.circle);query=buildXTerritorialQuery(circle.colonyName);}catch{return reply({error:'X_QUERY_INVALID'},400);}
  const acquired=await acquireXRecent(query,{maxPages:3}),selection=selectXCirclePosts(acquired,circle);
  const analysis=['DISABLED','NOT_CONFIGURED'].includes(acquired.acquisition.status)?{status:'NOT_RUN',findings:[]}:await analyzeXPosts(selection.posts);
  return reply({...selection,acquisition:acquired.acquisition,analysis,circle,spatialWarning:'Menciones textuales sin coordenadas son contexto no localizado; no acreditan ubicación dentro del radio ni relación con una pandilla.'});
 }catch(error){const failure=classifyExternalFailure(error).failure;return reply({error:failure.technicalCode??'X_QUERY_FAILED',failure:{reason:failure.reason,httpStatus:failure.httpStatus}},failure.reason==='RATE_LIMITED'?429:failure.reason==='AUTH_FAILED'||failure.reason==='ACCESS_RESTRICTED'?503:502);}
}
