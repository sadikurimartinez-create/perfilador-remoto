import {NextResponse} from 'next/server';
import {cookies} from 'next/headers';
import {createPandillasReportJointDraftService} from '@/services/pandillasReportJointDraftService';
export const runtime='nodejs';export const dynamic='force-dynamic';
export const maxDuration=90;
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{'Cache-Control':'private, no-store',Vary:'Cookie','X-Content-Type-Options':'nosniff'}});
export async function POST(request:Request){try{
 if(request.headers.get('origin')!==new URL(request.url).origin||request.headers.get('sec-fetch-site')==='cross-site')return reply({error:'REPORT_JOINT_DRAFT_DENIED'},403);
 const token=(await cookies()).get('ceipol_session')?.value;if(!token)return reply({error:'REPORT_JOINT_DRAFT_UNAUTHENTICATED'},401);
 if(request.headers.get('content-type')?.split(';')[0]!=='application/json')return reply({error:'REPORT_JOINT_DRAFT_INVALID'},400);
 const invalid=()=>reply({error:'REPORT_JOINT_DRAFT_INVALID'},413);
 if(Number(request.headers.get('content-length'))>8192)return invalid();
 const reader=request.body?.getReader();if(!reader)return reply({error:'REPORT_JOINT_DRAFT_INVALID'},400);
 let size=0;const chunks:Uint8Array[]=[];
 try{while(true){const r=await reader.read();if(r.done)break;size+=r.value.byteLength;if(size>8192){await reader.cancel();return invalid();}chunks.push(r.value);}}finally{reader.releaseLock();}
 const body=JSON.parse(Buffer.concat(chunks).toString('utf8'));
 if(!body||Object.keys(body).sort().join()!=='expectedVersion,projectId,selection')return reply({error:'REPORT_JOINT_DRAFT_INVALID'},400);
 return reply({draft:await createPandillasReportJointDraftService().prepare(token,body.projectId,body.expectedVersion,body.selection)});
 }catch{return reply({error:'REPORT_JOINT_DRAFT_UNAVAILABLE'},503);}}
