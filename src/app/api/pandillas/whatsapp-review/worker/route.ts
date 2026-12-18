import {NextResponse} from 'next/server';
import {verifyWaWorkerRequest} from '@/services/pandillasWhatsappWorkerAuth';
import {createPandillasWhatsappWorker} from '@/services/pandillasWhatsappWorker';
export const runtime='nodejs';export const dynamic='force-dynamic';export const maxDuration=800;
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});
export async function POST(request:Request){
 try{
  if(Number(request.headers.get('content-length')??0)>1024)return reply({error:'REQUEST_TOO_LARGE'},413);
  const reader=request.body?.getReader();if(!reader)return reply({error:'WA_REVIEW_WORKER_UNAUTHENTICATED'},401);
  const parts:Uint8Array[]=[];let size=0;for(;;){const part=await reader.read();if(part.done)break;size+=part.value.length;if(size>1024){await reader.cancel();return reply({error:'REQUEST_TOO_LARGE'},413);}parts.push(part.value);}
  const raw=Buffer.concat(parts).toString();
  const body=JSON.parse(raw),nonce=verifyWaWorkerRequest(request.headers,body),worker=createPandillasWhatsappWorker();
  if(body.mode==='RUN')await worker.enqueue('SYSTEM_HMAC_CONNECTION_CHECK',nonce);
  return reply(await worker.tick(nonce));
 }catch(error){
  const code=error instanceof Error?error.message:'';
  if(code==='WA_REVIEW_REPLAY')return reply({error:code},409);
  if(code==='WA_REVIEW_WORKER_UNAUTHENTICATED'||error instanceof SyntaxError)return reply({error:'WA_REVIEW_WORKER_UNAUTHENTICATED'},401);
  return reply({error:'WA_REVIEW_WORKER_UNAVAILABLE'},503);
 }
}
