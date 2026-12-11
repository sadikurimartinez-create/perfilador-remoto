import {NextResponse} from 'next/server';import {cookies} from 'next/headers';import {createPandillasReportMapRequestService} from '@/services/pandillasReportMapRequestService';
export const runtime='nodejs';export const dynamic='force-dynamic';export const maxDuration=90;
const reply=(v:unknown,status=200)=>NextResponse.json(v,{status,headers:{'Cache-Control':'private, no-store',Vary:'Cookie'}});
export async function POST(request:Request){try{
 if(request.headers.get('origin')!==new URL(request.url).origin||request.headers.get('sec-fetch-site')==='cross-site')return reply({error:'REPORT_MAP_REQUEST_DENIED'},403);
 const token=(await cookies()).get('ceipol_session')?.value;if(!token)return reply({error:'REPORT_MAP_REQUEST_UNAUTHENTICATED'},401);
 if(request.headers.get('content-type')?.split(';')[0]!=='application/json')return reply({error:'REPORT_MAP_REQUEST_INVALID'},400);
 const text=await request.text();if(Buffer.byteLength(text)>4096)return reply({error:'REPORT_MAP_REQUEST_INVALID'},400);
 const body=JSON.parse(text);if(!body||Object.keys(body).sort().join()!=='expectedVersion,mapId,projectId')return reply({error:'REPORT_MAP_REQUEST_INVALID'},400);
 return reply({validation:await createPandillasReportMapRequestService().validate(token,body.projectId,body.expectedVersion,body.mapId)});
 }catch{return reply({error:'REPORT_MAP_REQUEST_UNCONFIRMED',retryAutomatically:false},409);}}
