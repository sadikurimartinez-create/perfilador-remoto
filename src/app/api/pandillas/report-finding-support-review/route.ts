import {NextResponse} from 'next/server';import {cookies} from 'next/headers';
import {createPandillasReportFindingSupportReviewService} from '@/services/pandillasReportFindingSupportReviewService';
export const runtime='nodejs';export const dynamic='force-dynamic';export const maxDuration=90;
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{'Cache-Control':'private, no-store',Vary:'Cookie','X-Content-Type-Options':'nosniff'}});
export async function POST(request:Request){try{
 if(request.headers.get('origin')!==new URL(request.url).origin||request.headers.get('sec-fetch-site')==='cross-site')return reply({error:'REPORT_SUPPORT_REVIEW_DENIED'},403);
 const token=(await cookies()).get('ceipol_session')?.value;if(!token)return reply({error:'REPORT_SUPPORT_REVIEW_UNAUTHENTICATED'},401);
 if(request.headers.get('content-type')?.split(';')[0]!=='application/json')return reply({error:'REPORT_SUPPORT_REVIEW_INVALID'},400);
 const reader=request.body?.getReader();if(!reader)return reply({error:'REPORT_SUPPORT_REVIEW_INVALID'},400);let size=0;const chunks:Uint8Array[]=[];
 try{while(true){const r=await reader.read();if(r.done)break;size+=r.value.byteLength;if(size>32768){await reader.cancel();return reply({error:'REPORT_SUPPORT_REVIEW_INVALID'},413);}chunks.push(r.value);}}finally{reader.releaseLock();}
 const b=JSON.parse(Buffer.concat(chunks).toString('utf8')),base=['action','projectId','expectedVersion','references','findingId','claimField'];
 const extras=b?.action==='PREPARE'?[]:b?.action==='READ'?['reviewId']:b?.action==='SAVE'?['expectedFingerprint','operationId','decision','note','originalsConsulted']:null;
 if(!b||!extras||Object.keys(b).sort().join()!==[...base,...extras].sort().join())return reply({error:'REPORT_SUPPORT_REVIEW_INVALID'},400);
 const s=createPandillasReportFindingSupportReviewService(),args=[token,b.projectId,b.expectedVersion,b.references,b.findingId,b.claimField] as const;
 if(b.action==='PREPARE')return reply({context:await s.prepare(...args)});
 if(b.action==='READ')return reply({review:await s.read(...args,b.reviewId)});
 return reply({receipt:await s.save(...args,b.expectedFingerprint,b.operationId,b.decision,b.note,b.originalsConsulted)});
 }catch{return reply({error:'REPORT_SUPPORT_REVIEW_UNAVAILABLE'},503);}}
