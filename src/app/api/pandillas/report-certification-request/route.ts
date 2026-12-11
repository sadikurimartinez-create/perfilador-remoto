import {cookies} from 'next/headers';
import {NextResponse} from 'next/server';
import {createPandillasReportCertificationRequestService} from '@/services/pandillasReportCertificationRequestService';
import {createPandillasReportCertificationStatusService} from '@/services/pandillasReportCertificationStatusService';
import {reportContextId} from '@/modules/pandillas/pandillasReportDraftContract';
export const runtime='nodejs';export const dynamic='force-dynamic';export const maxDuration=90;
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{'Cache-Control':'private, no-store',Vary:'Cookie','X-Content-Type-Options':'nosniff'}});
export async function GET(request:Request){try{
 const url=new URL(request.url),origin=request.headers.get('origin');
 if(origin&&origin!==url.origin||request.headers.get('sec-fetch-site')==='cross-site')return reply({error:'REPORT_CERTIFICATION_REQUEST_DENIED'},403);
 const token=(await cookies()).get('ceipol_session')?.value;if(!token)return reply({error:'REPORT_CERTIFICATION_REQUEST_UNAUTHENTICATED'},401);
 const p=url.searchParams.get('projectId'),id=url.searchParams.get('packageId');
 if([...url.searchParams.keys()].sort().join()!=='packageId,projectId'||!reportContextId(p)||!reportContextId(id))return reply({error:'REPORT_CERTIFICATION_REQUEST_INVALID'},400);
 return reply(await createPandillasReportCertificationStatusService().read(token,p,id));
 }catch{return reply({error:'REPORT_CERTIFICATION_STATUS_UNAVAILABLE'},503);}}
export async function POST(request:Request){
 if(request.headers.get('origin')!==new URL(request.url).origin||request.headers.get('sec-fetch-site')==='cross-site')return reply({error:'REPORT_CERTIFICATION_REQUEST_DENIED'},403);
 const token=(await cookies()).get('ceipol_session')?.value;if(!token)return reply({error:'REPORT_CERTIFICATION_REQUEST_UNAUTHENTICATED'},401);
 if(request.headers.get('content-type')?.split(';')[0].trim()!=='application/json')return reply({error:'REPORT_CERTIFICATION_REQUEST_INVALID'},400);
 let body:unknown;
 try{const reader=request.body?.getReader();if(!reader)throw Error();const chunks:Uint8Array[]=[];let bytes=0;for(;;){const part=await reader.read();if(part.done)break;bytes+=part.value.byteLength;if(bytes>4096){await reader.cancel();throw Error();}chunks.push(part.value);}body=JSON.parse(Buffer.concat(chunks).toString('utf8'));}
 catch{return reply({error:'REPORT_CERTIFICATION_REQUEST_INVALID'},400);}
 try{return reply(await createPandillasReportCertificationRequestService().request(token,body));}
 catch{return reply({error:'REPORT_CERTIFICATION_REQUEST_UNCONFIRMED',certified:false,published:false},503);}
}
