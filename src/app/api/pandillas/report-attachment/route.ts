import {NextResponse} from 'next/server';import {cookies} from 'next/headers';
import {createPandillasReportAttachmentService} from '@/services/pandillasReportAttachmentService';
export const runtime='nodejs';export const dynamic='force-dynamic';export const maxDuration=90;
const reply=(v:unknown,status=200)=>NextResponse.json(v,{status,headers:{'Cache-Control':'private, no-store',Vary:'Cookie'}});
export async function GET(request:Request){try{
 if(request.headers.get('sec-fetch-site')==='cross-site')return reply({error:'REPORT_ATTACHMENT_DENIED'},403);
 const token=(await cookies()).get('ceipol_session')?.value;if(!token)return reply({error:'REPORT_ATTACHMENT_UNAUTHENTICATED'},401);
 const q=new URL(request.url).searchParams;if([...q.keys()].sort().join()!=='expectedVersion,projectId')return reply({error:'REPORT_ATTACHMENT_INVALID'},400);
 return reply({receipts:await createPandillasReportAttachmentService().list(token,q.get('projectId')!,Number(q.get('expectedVersion')))});
 }catch{return reply({error:'REPORT_ATTACHMENT_UNAVAILABLE'},409);}}
export async function POST(request:Request){try{
 if(request.headers.get('origin')!==new URL(request.url).origin||request.headers.get('sec-fetch-site')==='cross-site')return reply({error:'REPORT_ATTACHMENT_DENIED'},403);
 const token=(await cookies()).get('ceipol_session')?.value;if(!token)return reply({error:'REPORT_ATTACHMENT_UNAUTHENTICATED'},401);
 if(request.headers.get('content-type')!=='application/octet-stream')return reply({error:'REPORT_ATTACHMENT_INVALID'},400);
 const header=request.headers.get('x-report-attachment');if(!header||header.length>20000)return reply({error:'REPORT_ATTACHMENT_INVALID'},400);
 const body=JSON.parse(decodeURIComponent(header));if(!body||Object.keys(body).sort().join()!=='criteria,expectedVersion,mode,name,projectId')return reply({error:'REPORT_ATTACHMENT_INVALID'},400);
 if(Number(request.headers.get('content-length'))>4194304)return reply({error:'REPORT_ATTACHMENT_SIZE'},413);
 const reader=request.body?.getReader();if(!reader)return reply({error:'REPORT_ATTACHMENT_INVALID'},400);const chunks:Buffer[]=[];let size=0;
 try{for(;;){const chunk=await reader.read();if(chunk.done)break;size+=chunk.value.length;if(size>4194304){await reader.cancel();return reply({error:'REPORT_ATTACHMENT_SIZE'},413);}chunks.push(Buffer.from(chunk.value));}}finally{reader.releaseLock();}
 return reply({receipt:await createPandillasReportAttachmentService().ingest(token,{...body,bytes:Buffer.concat(chunks)})});
 }catch(error){const code=error instanceof Error&&/^REPORT_ATTACHMENT_/.test(error.message)?error.message:'REPORT_ATTACHMENT_UNCONFIRMED';return reply({error:code},409);}}
