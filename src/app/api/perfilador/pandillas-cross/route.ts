import {NextResponse} from 'next/server';
import {cookies} from 'next/headers';
import {createPerfiladorPandillasCrossService} from '@/services/perfiladorPandillasCrossService';
export const runtime='nodejs';export const dynamic='force-dynamic';export const maxDuration=120;
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{'Cache-Control':'private, no-store',Vary:'Cookie','X-Content-Type-Options':'nosniff'}});
export async function POST(req:Request){
 if(req.headers.get('origin')!==new URL(req.url).origin||req.headers.get('sec-fetch-site')==='cross-site')return reply({error:'PANDILLAS_CROSS_DENIED'},403);
 const token=(await cookies()).get('ceipol_session')?.value;if(!token)return reply({error:'PANDILLAS_CROSS_UNAUTHENTICATED'},401);
 if(req.headers.get('content-type')?.split(';')[0].trim()!=='application/json')return reply({error:'PANDILLAS_CROSS_INVALID'},400);
 let raw:any;
 try{const reader=req.body?.getReader();if(!reader)throw Error();const parts:Uint8Array[]=[];let size=0;
  for(;;){const part=await reader.read();if(part.done)break;size+=part.value.byteLength;if(size>20000){await reader.cancel();throw Error();}parts.push(part.value);}
  raw=JSON.parse(Buffer.concat(parts).toString('utf8'));
  if(!raw||typeof raw!=='object'||Object.keys(raw).some(k=>!['operation','request','expectedFingerprint'].includes(k))||!['QUERY','ATTACH'].includes(raw.operation)||raw.operation==='QUERY'&&raw.expectedFingerprint!==undefined)throw Error();
 }catch{return reply({error:'PANDILLAS_CROSS_INVALID'},400);}
 try{const service=createPerfiladorPandillasCrossService();return reply(raw.operation==='ATTACH'?await service.attach(token,raw.request,raw.expectedFingerprint):await service.query(token,raw.request));}
 catch(error){const code=error instanceof Error?error.message:'',known=['PANDILLAS_CROSS_INVALID','PANDILLAS_CROSS_DENIED','PANDILLAS_CROSS_CHANGED','PANDILLAS_CROSS_CAPACITY'];
  return reply({error:known.includes(code)?code:'PANDILLAS_CROSS_UNAVAILABLE'},code==='PANDILLAS_CROSS_INVALID'?400:code==='PANDILLAS_CROSS_DENIED'?403:code==='PANDILLAS_CROSS_CHANGED'?409:503);
 }
}
