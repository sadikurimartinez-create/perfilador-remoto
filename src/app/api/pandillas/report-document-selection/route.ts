import {NextResponse} from 'next/server';
import {cookies} from 'next/headers';
import {createPandillasReportDocumentSelectionService} from '@/services/pandillasReportDocumentSelectionService';
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{'Cache-Control':'private, no-store',Vary:'Cookie','X-Content-Type-Options':'nosniff'}});
export const runtime='nodejs';export const dynamic='force-dynamic';export const maxDuration=60;
export async function POST(request:Request){try{
 if(request.headers.get('origin')!==new URL(request.url).origin||request.headers.get('sec-fetch-site')==='cross-site')return reply({error:'REPORT_FILE_SELECTION_DENIED'},403);
 const token=(await cookies()).get('ceipol_session')?.value;if(!token)return reply({error:'REPORT_FILE_SELECTION_UNAUTHENTICATED'},401);
 if(request.headers.get('content-type')?.split(';')[0]!=='application/json')return reply({error:'REPORT_FILE_SELECTION_INVALID'},400);
 if(Number(request.headers.get('content-length'))>16384)return reply({error:'REPORT_FILE_SELECTION_INVALID'},413);
 const text=await request.text();if(Buffer.byteLength(text)>16384)return reply({error:'REPORT_FILE_SELECTION_INVALID'},413);
 let body;try{body=JSON.parse(text);}catch{return reply({error:'REPORT_FILE_SELECTION_INVALID'},400);}
 const keys=body&&typeof body==='object'&&!Array.isArray(body)?Object.keys(body).sort().join(','):'';
 if(!(body?.action==='READ'&&keys==='action,expectedVersion,projectId'||body?.action==='SAVE'&&keys==='action,documents,expectedSelectionRevision,expectedVersion,projectId'))return reply({error:'REPORT_FILE_SELECTION_INVALID'},400);
 const service=createPandillasReportDocumentSelectionService();
 const selection=body.action==='READ'?await service.read(token,body.projectId,body.expectedVersion):await service.save(token,body.projectId,body.expectedVersion,body.expectedSelectionRevision,body.documents);
 return reply({selection});
 }catch{return reply({error:'REPORT_FILE_SELECTION_UNCONFIRMED'},503);}}
