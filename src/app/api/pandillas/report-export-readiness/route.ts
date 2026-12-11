import {NextResponse} from 'next/server';import {cookies} from 'next/headers';
import {createPandillasReportExportReadinessService} from '@/services/pandillasReportExportReadinessService';
export const runtime='nodejs';export const dynamic='force-dynamic';export const maxDuration=90;
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{'Cache-Control':'private, no-store',Vary:'Cookie','X-Content-Type-Options':'nosniff'}});
export async function POST(request:Request){try{
 if(request.headers.get('origin')!==new URL(request.url).origin||request.headers.get('sec-fetch-site')==='cross-site')return reply({error:'REPORT_EXPORT_READINESS_DENIED'},403);
 const token=(await cookies()).get('ceipol_session')?.value;if(!token)return reply({error:'REPORT_EXPORT_READINESS_UNAUTHENTICATED'},401);
 if(request.headers.get('content-type')?.split(';')[0]!=='application/json')return reply({error:'REPORT_EXPORT_READINESS_INVALID'},400);
 if(Number(request.headers.get('content-length'))>8192)return reply({error:'REPORT_EXPORT_READINESS_INVALID'},413);const reader=request.body?.getReader();if(!reader)return reply({error:'REPORT_EXPORT_READINESS_INVALID'},400);let size=0;const chunks:Uint8Array[]=[];
 try{while(true){const r=await reader.read();if(r.done)break;size+=r.value.byteLength;if(size>8192){await reader.cancel();return reply({error:'REPORT_EXPORT_READINESS_INVALID'},413);}chunks.push(r.value);}}finally{reader.releaseLock();}
 const b=JSON.parse(Buffer.concat(chunks).toString('utf8'));if(!b||Object.keys(b).sort().join()!=='expectedVersion,projectId,selection')return reply({error:'REPORT_EXPORT_READINESS_INVALID'},400);
 return reply({inspection:await createPandillasReportExportReadinessService().inspect(token,b.projectId,b.expectedVersion,b.selection)});
 }catch{return reply({error:'REPORT_EXPORT_READINESS_UNAVAILABLE'},503);}}
