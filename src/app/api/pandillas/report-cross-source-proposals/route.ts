import {NextResponse} from 'next/server';import {cookies} from 'next/headers';
import {createPandillasReportCrossSourceProposalReadService} from '@/services/pandillasReportCrossSourceProposalReadService';
export const runtime='nodejs';export const dynamic='force-dynamic';
export const maxDuration=60;
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{'Cache-Control':'private, no-store',Vary:'Cookie','X-Content-Type-Options':'nosniff'}});
export async function POST(request:Request){try{
 if(request.headers.get('origin')!==new URL(request.url).origin||request.headers.get('sec-fetch-site')==='cross-site')return reply({error:'REPORT_CROSS_SOURCE_PROPOSALS_DENIED'},403);
 const token=(await cookies()).get('ceipol_session')?.value;if(!token)return reply({error:'REPORT_CROSS_SOURCE_PROPOSALS_UNAUTHENTICATED'},401);
 if(request.headers.get('content-type')?.split(';')[0]!=='application/json')return reply({error:'REPORT_CROSS_SOURCE_PROPOSALS_INVALID'},400);
 if(Number(request.headers.get('content-length'))>2048)return reply({error:'REPORT_CROSS_SOURCE_PROPOSALS_INVALID'},413);
 const reader=request.body?.getReader();if(!reader)return reply({error:'REPORT_CROSS_SOURCE_PROPOSALS_INVALID'},400);const chunks:Uint8Array[]=[];let size=0;
 try{while(true){const r=await reader.read();if(r.done)break;size+=r.value.byteLength;if(size>2048){await reader.cancel();return reply({error:'REPORT_CROSS_SOURCE_PROPOSALS_INVALID'},413);}chunks.push(r.value);}}finally{reader.releaseLock();}
 const body=JSON.parse(Buffer.concat(chunks).toString('utf8')),keys=body&&Object.keys(body).sort().join();if(keys!=='expectedVersion,projectId'&&keys!=='expectedVersion,projectId,proposalId')return reply({error:'REPORT_CROSS_SOURCE_PROPOSALS_INVALID'},400);
 const service=createPandillasReportCrossSourceProposalReadService();return body.proposalId!==undefined?reply({proposal:await service.read(token,body.projectId,body.expectedVersion,body.proposalId)}):reply({proposals:await service.list(token,body.projectId,body.expectedVersion)});
 }catch{return reply({error:'REPORT_CROSS_SOURCE_PROPOSALS_UNAVAILABLE'},503);}}
