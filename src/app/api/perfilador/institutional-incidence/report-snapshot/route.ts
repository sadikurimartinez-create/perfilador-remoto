import {NextResponse} from 'next/server';
import {cookies} from 'next/headers';
import {createSharedIncidenceReportSnapshotService} from '@/services/sharedIncidenceReportSnapshotService';
export const runtime='nodejs';export const dynamic='force-dynamic';export const maxDuration=90;
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{'Cache-Control':'private, no-store',Vary:'Cookie','X-Content-Type-Options':'nosniff'}});
export async function GET(req:Request){
  if(req.headers.get('sec-fetch-site')==='cross-site')return reply({error:'SHARED_INCIDENCE_DENIED'},403);
  const token=(await cookies()).get('ceipol_session')?.value;if(!token)return reply({error:'SHARED_INCIDENCE_UNAUTHENTICATED'},401);
  try{return reply(await createSharedIncidenceReportSnapshotService().read(token,new URL(req.url).searchParams.get('projectId')));}
  catch(e){const code=e instanceof Error?e.message:'';return reply({error:code==='SHARED_INCIDENCE_DENIED'?code:code==='SHARED_INCIDENCE_INVALID'?code:'SHARED_INCIDENCE_SNAPSHOT_UNAVAILABLE'},code==='SHARED_INCIDENCE_DENIED'?403:code==='SHARED_INCIDENCE_INVALID'?400:503);}
}
export async function POST(req:Request){
  if(req.headers.get('origin')!==new URL(req.url).origin||req.headers.get('sec-fetch-site')==='cross-site')return reply({error:'SHARED_INCIDENCE_DENIED'},403);
  const token=(await cookies()).get('ceipol_session')?.value;if(!token)return reply({error:'SHARED_INCIDENCE_UNAUTHENTICATED'},401);
  if(req.headers.get('content-type')?.split(';')[0].trim()!=='application/json')return reply({error:'SHARED_INCIDENCE_INVALID'},400);
  let input:unknown;try{const reader=req.body?.getReader();if(!reader)throw Error();const chunks:Uint8Array[]=[];let size=0;
    for(;;){const p=await reader.read();if(p.done)break;size+=p.value.byteLength;if(size>4096){await reader.cancel();throw Error();}chunks.push(p.value);}input=JSON.parse(Buffer.concat(chunks).toString('utf8'));
  }catch{return reply({error:'SHARED_INCIDENCE_INVALID'},400);}
  try{return reply(await createSharedIncidenceReportSnapshotService().save(token,input));}
  catch(e){const code=e instanceof Error?e.message:'';
    const known=['SHARED_INCIDENCE_DENIED','SHARED_INCIDENCE_INVALID','SHARED_INCIDENCE_GEOGRAPHY_REQUIRED','SHARED_INCIDENCE_REPORT_INVALID','SHARED_INCIDENCE_SNAPSHOT_CONTEXT_CHANGED'];
    return reply({error:known.includes(code)?code:'SHARED_INCIDENCE_SNAPSHOT_UNAVAILABLE'},code==='SHARED_INCIDENCE_DENIED'?403:code==='SHARED_INCIDENCE_INVALID'?400:code==='SHARED_INCIDENCE_SNAPSHOT_CONTEXT_CHANGED'?409:503);}
}
