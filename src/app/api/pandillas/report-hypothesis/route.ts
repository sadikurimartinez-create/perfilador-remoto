import {NextResponse} from 'next/server';
import {cookies} from 'next/headers';
import {createPandillasReportHypothesisService} from '@/services/pandillasReportHypothesisService';
import {reportContextId} from '@/modules/pandillas/pandillasReportDraftContract';
export const runtime='nodejs';export const dynamic='force-dynamic';export const maxDuration=60;
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{'Cache-Control':'private, no-store',Vary:'Cookie','X-Content-Type-Options':'nosniff'}});
export async function POST(request:Request){try{
 if(request.headers.get('origin')!==new URL(request.url).origin||request.headers.get('sec-fetch-site')==='cross-site')return reply({error:'REPORT_HYPOTHESIS_DENIED'},403);
 const token=(await cookies()).get('ceipol_session')?.value;if(!token)return reply({error:'REPORT_HYPOTHESIS_UNAUTHENTICATED'},401);
 if(request.headers.get('content-type')?.split(';')[0]!=='application/json')return reply({error:'REPORT_HYPOTHESIS_INVALID'},400);
 const reader=request.body?.getReader();if(!reader)return reply({error:'REPORT_HYPOTHESIS_INVALID'},400);let size=0;const chunks:Uint8Array[]=[];
 try{while(true){const r=await reader.read();if(r.done)break;size+=r.value.byteLength;if(size>2048){await reader.cancel();return reply({error:'REPORT_HYPOTHESIS_INVALID'},413);}chunks.push(r.value);}}finally{reader.releaseLock();}
 const b=JSON.parse(Buffer.concat(chunks).toString('utf8'));
 if(!b||Object.keys(b).sort().join()!=='action,expectedVersion,projectId'||!['READ','FORMULATE'].includes(b.action)||!reportContextId(b.projectId)||!Number.isSafeInteger(b.expectedVersion)||b.expectedVersion<1)return reply({error:'REPORT_HYPOTHESIS_INVALID'},400);
 const service=createPandillasReportHypothesisService();
 return reply({hypothesis:b.action==='READ'?await service.read(token,b.projectId,b.expectedVersion):await service.formulate(token,b.projectId,b.expectedVersion)});
 }catch{return reply({error:'REPORT_HYPOTHESIS_UNAVAILABLE'},503);}}
