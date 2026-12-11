import {NextResponse} from 'next/server';
import {cookies} from 'next/headers';
import {createPandillasEmergencyContextService} from '@/services/pandillasEmergencyContextService';
export const runtime='nodejs';export const dynamic='force-dynamic';export const maxDuration=60;
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{'Cache-Control':'private, no-store',Vary:'Cookie','X-Content-Type-Options':'nosniff'}});
export async function POST(req:Request){
 if(req.headers.get('origin')!==new URL(req.url).origin||req.headers.get('sec-fetch-site')==='cross-site')return reply({error:'INCIDENCE_CROSS_DENIED'},403);
 const token=(await cookies()).get('ceipol_session')?.value;if(!token)return reply({error:'INCIDENCE_CROSS_UNAUTHENTICATED'},401);
 if(req.headers.get('content-type')?.split(';')[0].trim()!=='application/json')return reply({error:'INCIDENCE_CROSS_INVALID'},400);
 let input:unknown;try{const reader=req.body?.getReader();if(!reader)throw Error();const chunks:Uint8Array[]=[];let size=0;for(;;){const part=await reader.read();if(part.done)break;size+=part.value.byteLength;if(size>8192){await reader.cancel();throw Error();}chunks.push(part.value);}input=JSON.parse(Buffer.concat(chunks).toString('utf8'));}catch{return reply({error:'INCIDENCE_CROSS_INVALID'},400);}
 try{return reply(await createPandillasEmergencyContextService().query(token,input));}catch(error){const code=error instanceof Error?error.message:'';const known=['INCIDENCE_CROSS_INVALID','INCIDENCE_CROSS_DENIED','INCIDENCE_CROSS_CAPACITY','INCIDENCE_CROSS_GEOMETRY_INVALID','INCIDENCE_CROSS_CONTEXT_CHANGED'];return reply({error:known.includes(code)?code:'EMERGENCY_CONTEXT_UNAVAILABLE'},code.includes('INVALID')?400:code==='INCIDENCE_CROSS_DENIED'?403:code==='INCIDENCE_CROSS_CONTEXT_CHANGED'?409:503);}
}
