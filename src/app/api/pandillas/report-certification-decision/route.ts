import {cookies} from 'next/headers';
import {NextResponse} from 'next/server';
import {createPandillasReportCertificationDecisionService} from '@/services/pandillasReportCertificationDecisionService';
export const runtime='nodejs';export const dynamic='force-dynamic';export const maxDuration=90;
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{'Cache-Control':'private, no-store',Vary:'Cookie','X-Content-Type-Options':'nosniff'}});
export async function POST(request:Request){
 if(request.headers.get('origin')!==new URL(request.url).origin||request.headers.get('sec-fetch-site')==='cross-site')return reply({error:'REPORT_CERTIFICATION_DECISION_DENIED'},403);
 const token=(await cookies()).get('ceipol_session')?.value;if(!token)return reply({error:'REPORT_CERTIFICATION_DECISION_UNAUTHENTICATED'},401);
 if(request.headers.get('content-type')?.split(';')[0].trim()!=='application/json')return reply({error:'REPORT_CERTIFICATION_DECISION_INVALID'},400);
 let body:unknown;
 try{const reader=request.body?.getReader();if(!reader)throw Error();const chunks:Uint8Array[]=[];let bytes=0;for(;;){const part=await reader.read();if(part.done)break;bytes+=part.value.byteLength;if(bytes>8192){await reader.cancel();throw Error();}chunks.push(part.value);}body=JSON.parse(Buffer.concat(chunks).toString('utf8'));}
 catch{return reply({error:'REPORT_CERTIFICATION_DECISION_INVALID'},400);}
 try{return reply(await createPandillasReportCertificationDecisionService().decide(token,body));}
 catch{return reply({error:'REPORT_CERTIFICATION_DECISION_UNCONFIRMED',outcome:'UNCONFIRMED',published:false},503);}
}
