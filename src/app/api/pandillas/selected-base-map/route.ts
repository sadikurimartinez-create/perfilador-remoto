import {NextResponse} from 'next/server';
import {cookies} from 'next/headers';
import {createPandillasSelectedBaseMapService} from '@/services/pandillasSelectedBaseMapService';
export const runtime='nodejs';export const dynamic='force-dynamic';export const maxDuration=60;
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{'Cache-Control':'private, no-store',Vary:'Cookie','X-Content-Type-Options':'nosniff'}});
export async function POST(request:Request){try{
 if(request.headers.get('origin')!==new URL(request.url).origin||request.headers.get('sec-fetch-site')==='cross-site')return reply({error:'BASE_MAP_DENIED'},403);
 const token=(await cookies()).get('ceipol_session')?.value;if(!token)return reply({error:'BASE_MAP_UNAUTHENTICATED'},401);
 if(request.headers.get('content-type')?.split(';')[0].trim().toLowerCase()!=='application/json')return reply({error:'BASE_MAP_INVALID'},400);
 const reader=request.body?.getReader();if(!reader)return reply({error:'BASE_MAP_INVALID'},400);let bytes=0;const chunks:Uint8Array[]=[];
 try{while(true){const part=await reader.read();if(part.done)break;bytes+=part.value.byteLength;if(bytes>8192){await reader.cancel();return reply({error:'BASE_MAP_INVALID'},413);}chunks.push(part.value);}}finally{reader.releaseLock();}
 const body=JSON.parse(Buffer.concat(chunks).toString('utf8'));if(!body||Object.keys(body).join()!=='gangIds')return reply({error:'BASE_MAP_INVALID'},400);
 return reply({map:await createPandillasSelectedBaseMapService().read(token,body.gangIds)});
}catch(error){const code=error instanceof Error&&/^BASE_MAP_(DENIED|UNAUTHENTICATED|INVALID|LIMIT|CONFLICT)$/.test(error.message)?error.message:'BASE_MAP_UNAVAILABLE';
 return reply({error:code},code==='BASE_MAP_DENIED'?403:code==='BASE_MAP_UNAUTHENTICATED'?401:code==='BASE_MAP_INVALID'?400:code==='BASE_MAP_LIMIT'?413:code==='BASE_MAP_CONFLICT'?409:503);}}
