import {cookies} from 'next/headers';
import {NextResponse} from 'next/server';
import {createInstitutionalIncidencePanelService} from '@/services/institutionalIncidencePanelService';
export const runtime='nodejs';export const dynamic='force-dynamic';export const maxDuration=90;
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{'Cache-Control':'private, no-store',Vary:'Cookie','X-Content-Type-Options':'nosniff'}});
export async function POST(request:Request){
 if(request.headers.get('origin')!==new URL(request.url).origin||request.headers.get('sec-fetch-site')==='cross-site')return reply({error:'INCIDENCE_PANEL_DENIED'},403);
 const token=(await cookies()).get('ceipol_session')?.value;if(!token)return reply({error:'INCIDENCE_PANEL_UNAUTHENTICATED'},401);
 if(request.headers.get('content-type')?.split(';')[0].trim()!=='application/json')return reply({error:'INCIDENCE_PANEL_INVALID'},400);
 let input:unknown;try{const reader=request.body?.getReader();if(!reader)throw Error();let size=0;const parts:Uint8Array[]=[];for(;;){const part=await reader.read();if(part.done)break;size+=part.value.byteLength;if(size>4096){await reader.cancel();throw Error();}parts.push(part.value);}input=JSON.parse(Buffer.concat(parts).toString('utf8'));}catch{return reply({error:'INCIDENCE_PANEL_INVALID'},400);}
 try{return reply(await createInstitutionalIncidencePanelService().query(token,input,request.signal));}catch(error){const code=error instanceof Error?error.message:'';return reply({error:['INCIDENCE_PANEL_DENIED','INCIDENCE_PANEL_INVALID'].includes(code)?code:'INCIDENCE_PANEL_UNAVAILABLE'},code==='INCIDENCE_PANEL_DENIED'?403:code==='INCIDENCE_PANEL_INVALID'?400:503);}
}
