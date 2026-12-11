import {NextResponse} from 'next/server';
import {cookies} from 'next/headers';
import {createPandillasReportCrossSourceDraftService} from '@/services/pandillasReportCrossSourceDraftService';
export const runtime='nodejs';export const dynamic='force-dynamic';
export const maxDuration=90;
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{'Cache-Control':'private, no-store',Vary:'Cookie','X-Content-Type-Options':'nosniff'}});
export async function POST(request:Request){try{
 if(request.headers.get('origin')!==new URL(request.url).origin||request.headers.get('sec-fetch-site')==='cross-site')return reply({error:'REPORT_CROSS_SOURCE_DRAFT_DENIED'},403);
 const token=(await cookies()).get('ceipol_session')?.value;if(!token)return reply({error:'REPORT_CROSS_SOURCE_DRAFT_UNAUTHENTICATED'},401);
 if(request.headers.get('content-type')?.split(';')[0]!=='application/json')return reply({error:'REPORT_CROSS_SOURCE_DRAFT_INVALID'},400);
 if(Number(request.headers.get('content-length'))>4096)return reply({error:'REPORT_CROSS_SOURCE_DRAFT_INVALID'},413);
 const reader=request.body?.getReader();if(!reader)return reply({error:'REPORT_CROSS_SOURCE_DRAFT_INVALID'},400);const chunks:Uint8Array[]=[];let size=0;
 try{while(true){const r=await reader.read();if(r.done)break;size+=r.value.byteLength;if(size>4096){await reader.cancel();return reply({error:'REPORT_CROSS_SOURCE_DRAFT_INVALID'},413);}chunks.push(r.value);}}finally{reader.releaseLock();}
 const body=JSON.parse(Buffer.concat(chunks).toString('utf8'));if(!body||(Object.keys(body).sort().join()!==(Object.hasOwn(body,'chapterId')?'chapterId,expectedVersion,projectId,runId,taskIndices':'expectedVersion,projectId,runId,taskIndices')||Object.hasOwn(body,'chapterId')&&(typeof body.chapterId!=='string'||!/^(?:[2-9]|10)$/.test(body.chapterId))))return reply({error:'REPORT_CROSS_SOURCE_DRAFT_INVALID'},400);
 return reply({draft:await createPandillasReportCrossSourceDraftService().prepare(token,body.projectId,body.expectedVersion,body.runId,body.taskIndices,request.signal,body.chapterId)});
 }catch{return reply({error:'REPORT_CROSS_SOURCE_DRAFT_UNAVAILABLE'},503);}}
