import {NextResponse} from 'next/server';
import {cookies} from 'next/headers';
import {createPandillasReportEvidenceReadService,ReportEvidenceReadError} from '@/services/pandillasReportEvidenceReadService';
export const runtime='nodejs';export const dynamic='force-dynamic';export const maxDuration=60;
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{'Cache-Control':'private, no-store',Vary:'Cookie','X-Content-Type-Options':'nosniff'}});
/** Read committed progress or a single batch. Never dispatches a provider. */
export async function POST(request:Request){
 try{
  if(request.headers.get('origin')!==new URL(request.url).origin||request.headers.get('sec-fetch-site')==='cross-site')return reply({error:'REPORT_EVIDENCE_DENIED'},403);
  if(request.headers.get('content-type')?.split(';')[0].trim().toLowerCase()!=='application/json')return reply({error:'REPORT_EVIDENCE_INVALID'},400);
  if(Number(request.headers.get('content-length'))>4096)return reply({error:'REPORT_EVIDENCE_INVALID'},413);
  const text=await request.text();if(Buffer.byteLength(text)>4096)return reply({error:'REPORT_EVIDENCE_INVALID'},413);
  let body;try{body=JSON.parse(text);}catch{return reply({error:'REPORT_EVIDENCE_INVALID'},400);}
  if(!body||typeof body!=='object'||Array.isArray(body)||Object.keys(body).length!==5||!['projectId','expectedVersion','runId','taskIndex','from'].every(k=>Object.hasOwn(body,k)))return reply({error:'REPORT_EVIDENCE_INVALID'},400);
  return reply({evidence:await createPandillasReportEvidenceReadService().readStreetView((await cookies()).get('ceipol_session')?.value,body.projectId,body.expectedVersion,body.runId,body.taskIndex,body.from)});
 }catch(error){const code=error instanceof ReportEvidenceReadError?error.code:'REPORT_EVIDENCE_UNAVAILABLE';
  return reply({error:code},code==='REPORT_EVIDENCE_INVALID'?400:code==='REPORT_EVIDENCE_UNAUTHENTICATED'?401:code==='REPORT_EVIDENCE_DENIED'?403:code==='REPORT_EVIDENCE_CONFLICT'?409:code==='REPORT_EVIDENCE_NOT_FOUND'?404:503);
 }
}
