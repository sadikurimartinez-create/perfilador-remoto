import {NextResponse} from 'next/server';
import {cookies} from 'next/headers';
import {createPandillasReportDocumentIngestionService} from '@/services/pandillasReportDocumentIngestionService';
import {reportContextId} from '@/modules/pandillas/pandillasReportDraftContract';
export const runtime='nodejs';export const dynamic='force-dynamic';export const maxDuration=60;
const MAX=4*1024*1024;
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{'Cache-Control':'private, no-store',Vary:'Cookie','X-Content-Type-Options':'nosniff'}});
/** Binary, bounded body; no multipart parser, paths, ownership or client hashes. */
export async function POST(request:Request){try{
 if(request.headers.get('origin')!==new URL(request.url).origin||request.headers.get('sec-fetch-site')==='cross-site')return reply({error:'REPORT_UPLOAD_DENIED'},403);
 const token=(await cookies()).get('ceipol_session')?.value;if(!token)return reply({error:'REPORT_UPLOAD_UNAUTHENTICATED'},401);
 if(request.headers.get('content-type')!=='application/octet-stream')return reply({error:'REPORT_UPLOAD_INVALID'},400);
 const encoded=request.headers.get('x-report-upload');if(!encoded||encoded.length>4096)return reply({error:'REPORT_UPLOAD_INVALID'},400);
 let data;try{const text=decodeURIComponent(encoded);if(Buffer.byteLength(text)>2048)throw Error();data=JSON.parse(text);}catch{return reply({error:'REPORT_UPLOAD_INVALID'},400);}
 if(!data||typeof data!=='object'||Array.isArray(data)||Object.keys(data).sort().join(',')!=='expectedVersion,mimeType,name,operationId,projectId'
  ||!reportContextId(data.projectId)||!Number.isSafeInteger(data.expectedVersion)||data.expectedVersion<1||typeof data.operationId!=='string'||!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(data.operationId)
  ||typeof data.name!=='string'||!data.name.trim()||data.name.length>180||/[\\/\u0000-\u001f\u007f]/.test(data.name)||!['text/plain','application/pdf','application/vnd.openxmlformats-officedocument.wordprocessingml.document'].includes(data.mimeType))return reply({error:'REPORT_UPLOAD_INVALID'},400);
 const declared=request.headers.get('content-length');if(declared!==null&&(!/^[1-9][0-9]*$/.test(declared)||Number(declared)>MAX))return reply({error:'REPORT_UPLOAD_SIZE'},413);
 if(!request.body)return reply({error:'REPORT_UPLOAD_INVALID'},400);
 const reader=request.body.getReader(),chunks:Buffer[]=[];let size=0;
 try{while(true){if(request.signal.aborted)throw Error();const next=await reader.read();if(next.done)break;size+=next.value.byteLength;if(size>MAX){await reader.cancel();return reply({error:'REPORT_UPLOAD_SIZE'},413);}chunks.push(Buffer.from(next.value));}}finally{reader.releaseLock();}
 if(!size||declared!==null&&Number(declared)!==size)return reply({error:'REPORT_UPLOAD_INVALID'},400);if(request.signal.aborted)throw Error();
 return reply({receipt:await createPandillasReportDocumentIngestionService().ingest(token,{...data,bytes:Buffer.concat(chunks,size)})});
 }catch{return reply({error:'REPORT_UPLOAD_UNCONFIRMED'},503);}}
