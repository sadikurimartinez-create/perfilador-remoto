import {NextResponse} from 'next/server';import {cookies} from 'next/headers';
import {createPandillasReportProposalReviewService} from '@/services/pandillasReportProposalReviewService';
export const runtime='nodejs';export const dynamic='force-dynamic';export const maxDuration=90;
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{'Cache-Control':'private, no-store',Vary:'Cookie','X-Content-Type-Options':'nosniff'}});
export async function POST(request:Request){try{
 if(request.headers.get('origin')!==new URL(request.url).origin||request.headers.get('sec-fetch-site')==='cross-site')return reply({error:'REPORT_PROPOSAL_REVIEW_DENIED'},403);
 const token=(await cookies()).get('ceipol_session')?.value;if(!token)return reply({error:'REPORT_PROPOSAL_REVIEW_UNAUTHENTICATED'},401);
 if(request.headers.get('content-type')?.split(';')[0]!=='application/json')return reply({error:'REPORT_PROPOSAL_REVIEW_INVALID'},400);
 if(Number(request.headers.get('content-length'))>10000)return reply({error:'REPORT_PROPOSAL_REVIEW_INVALID'},413);const reader=request.body?.getReader();if(!reader)return reply({error:'REPORT_PROPOSAL_REVIEW_INVALID'},400);const chunks:Uint8Array[]=[];let size=0;
 try{while(true){const r=await reader.read();if(r.done)break;size+=r.value.byteLength;if(size>10000){await reader.cancel();return reply({error:'REPORT_PROPOSAL_REVIEW_INVALID'},413);}chunks.push(r.value);}}finally{reader.releaseLock();}
 const b=JSON.parse(Buffer.concat(chunks).toString('utf8')),keys=b&&Object.keys(b).sort().join(),service=createPandillasReportProposalReviewService();
 if(keys==='expectedVersion,projectId,proposalId')return reply({reviews:await service.list(token,b.projectId,b.expectedVersion,b.proposalId)});
 if(keys==='expectedVersion,kind,note,operationId,projectId,proposalId,relationReview')return reply({receipt:await service.save(token,b.projectId,b.expectedVersion,b.proposalId,b.operationId,b.kind,b.note,b.relationReview)});
 if(keys==='expectedVersion,kind,note,operationId,projectId,proposalId')return reply({receipt:await service.save(token,b.projectId,b.expectedVersion,b.proposalId,b.operationId,b.kind,b.note)});
 return reply({error:'REPORT_PROPOSAL_REVIEW_INVALID'},400);
 }catch{return reply({error:'REPORT_PROPOSAL_REVIEW_UNAVAILABLE'},503);}}
