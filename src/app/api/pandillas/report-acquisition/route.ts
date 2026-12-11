import {NextResponse} from 'next/server';
import {cookies} from 'next/headers';
import {createPandillasReportAcquisitionCoordinator} from '@/services/pandillasReportAcquisitionCoordinator';
import {reportContextId} from '@/modules/pandillas/pandillasReportDraftContract';
export const runtime='nodejs';export const dynamic='force-dynamic';export const maxDuration=90;
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{'Cache-Control':'private, no-store',Vary:'Cookie','X-Content-Type-Options':'nosniff'}});
/** Explicit acquisition entry point. The coordinator owns authorization, current
 * draft/admission, attempt journal and private payload storage. Never replay. */
export async function POST(request:Request){try{
 if(request.headers.get('origin')!==new URL(request.url).origin||request.headers.get('sec-fetch-site')==='cross-site')return reply({error:'REPORT_ACQUISITION_DENIED'},403);
 const token=(await cookies()).get('ceipol_session')?.value;if(!token)return reply({error:'REPORT_ACQUISITION_UNAUTHENTICATED'},401);
 if(request.headers.get('content-type')?.split(';')[0].trim().toLowerCase()!=='application/json')return reply({error:'REPORT_ACQUISITION_INVALID'},400);
 if(Number(request.headers.get('content-length'))>2048)return reply({error:'REPORT_ACQUISITION_INVALID'},413);
 const reader=request.body?.getReader();if(!reader)return reply({error:'REPORT_ACQUISITION_INVALID'},400);let size=0;const chunks:Uint8Array[]=[];
 try{while(true){const part=await reader.read();if(part.done)break;size+=part.value.byteLength;if(size>2048){await reader.cancel();return reply({error:'REPORT_ACQUISITION_INVALID'},413);}chunks.push(part.value);}}finally{reader.releaseLock();}
 let body:any;try{body=JSON.parse(Buffer.concat(chunks).toString('utf8'));}catch{return reply({error:'REPORT_ACQUISITION_INVALID'},400);}
 if(!body||Object.keys(body).sort().join()!=='expectedVersion,projectId'||!reportContextId(body.projectId)||!Number.isSafeInteger(body.expectedVersion)||body.expectedVersion<1)return reply({error:'REPORT_ACQUISITION_INVALID'},400);
 const result=await createPandillasReportAcquisitionCoordinator().acquire(token,body.projectId,body.expectedVersion,request.signal);
 if(result.status==='BLOCKED')return reply({acquisition:{status:'BLOCKED',sourceInvocations:0,preparation:result.preparation}});
 // Source payloads remain private; authorized receipt/evidence readers expose
 // selected results. Do not return the coordinator's items or snapshot key.
 return reply({acquisition:{status:result.status,projectId:result.projectId,draftVersion:result.draftVersion,runId:result.runId,
  startedAt:result.startedAt,finishedAt:result.finishedAt,sourceInvocations:result.sourceInvocations,taskCount:result.items.length,
  receiptPersistence:result.receiptPersistence,evidencePersistence:result.evidencePersistence,reviewStatus:result.reviewStatus,publicationAllowed:false}});
 }catch(error){const code=error instanceof Error?error.message:'';
  if(['REPORT_CONTEXT_REQUIRED','REPORT_SCINCE_CONTEXT_DUPLICATE','REPORT_SCINCE_INDICATOR_INVALID'].includes(code))return reply({error:code,providerCalls:0,retryAutomatically:false},409);
  return reply({error:'REPORT_ACQUISITION_UNAVAILABLE',retryAutomatically:false},503);}}
