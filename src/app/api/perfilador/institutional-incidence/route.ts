import {NextResponse} from 'next/server';
import {cookies} from 'next/headers';
import {createPerfiladorInstitutionalIncidenceService} from '@/services/perfiladorInstitutionalIncidenceService';
export const runtime='nodejs'; export const dynamic='force-dynamic'; export const maxDuration=90;
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{'Cache-Control':'private, no-store',Vary:'Cookie','X-Content-Type-Options':'nosniff'}});
export async function POST(req:Request){
  if(req.headers.get('origin')!==new URL(req.url).origin||req.headers.get('sec-fetch-site')==='cross-site')return reply({error:'SHARED_INCIDENCE_DENIED'},403);
  const token=(await cookies()).get('ceipol_session')?.value;
  if(!token)return reply({error:'SHARED_INCIDENCE_UNAUTHENTICATED'},401);
  if(req.headers.get('content-type')?.split(';')[0].trim()!=='application/json')return reply({error:'SHARED_INCIDENCE_INVALID'},400);
  let input:unknown;
  try{
    const reader=req.body?.getReader();if(!reader)throw Error();const chunks:Uint8Array[]=[];let size=0;
    for(;;){const part=await reader.read();if(part.done)break;size+=part.value.byteLength;if(size>4096){await reader.cancel();throw Error();}chunks.push(part.value);}
    input=JSON.parse(Buffer.concat(chunks).toString('utf8'));
  }catch{return reply({error:'SHARED_INCIDENCE_INVALID'},400);}
  try{return reply(await createPerfiladorInstitutionalIncidenceService().query(token,input));}
  catch(error){const code=error instanceof Error?error.message:'';
    const known=['SHARED_INCIDENCE_INVALID','SHARED_INCIDENCE_DENIED','SHARED_INCIDENCE_GEOGRAPHY_REQUIRED','SHARED_INCIDENCE_CONTEXT_CHANGED'];
    return reply({error:known.includes(code)?code:'SHARED_INCIDENCE_UNAVAILABLE'},code==='SHARED_INCIDENCE_INVALID'?400:code==='SHARED_INCIDENCE_DENIED'?403:code==='SHARED_INCIDENCE_CONTEXT_CHANGED'?409:503);
  }
}
