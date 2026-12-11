import {NextResponse} from 'next/server';
import {cookies} from 'next/headers';
import {createPandillasReportCreationService} from '@/services/pandillasReportCreationService';
export const runtime='nodejs';export const dynamic='force-dynamic';
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{'Cache-Control':'private, no-store',Vary:'Cookie'}});
export async function POST(request:Request){try{
 if(request.headers.get('origin')!==new URL(request.url).origin||request.headers.get('sec-fetch-site')==='cross-site')return reply({error:'REPORT_CREATE_DENIED'},403);
 if(!(await cookies()).get('ceipol_session')?.value)return reply({error:'REPORT_CREATE_UNAUTHENTICATED'},401);
 if(request.headers.get('content-type')?.split(';')[0]!=='application/json'||Number(request.headers.get('content-length'))>4096)return reply({error:'REPORT_CREATE_INVALID'},400);
 const text=await request.text();if(Buffer.byteLength(text)>4096)return reply({error:'REPORT_CREATE_INVALID'},400);
 const body=JSON.parse(text);if(!body||Array.isArray(body)||Object.keys(body).some(k=>!['projectId','expectedVersion','requestId','initials'].includes(k)))return reply({error:'REPORT_CREATE_INVALID'},400);
 return reply({draft:await createPandillasReportCreationService().create((await cookies()).get('ceipol_session')?.value,body)});
 }catch(error){const code=error instanceof Error?error.message:'';const known=['REPORT_CREATE_DENIED','REPORT_CREATE_INVALID','REPORT_CREATE_CONFLICT','REPORT_INITIALS_REQUIRED','REPORT_INITIALS_IN_USE'].includes(code);
 return reply({error:known?code:'REPORT_CREATE_UNAVAILABLE'},code==='REPORT_CREATE_DENIED'?403:code==='REPORT_CREATE_CONFLICT'?409:known?400:503);}}
