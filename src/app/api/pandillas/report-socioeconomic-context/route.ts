import {NextResponse} from 'next/server';
import {cookies} from 'next/headers';
import {createPandillasSocioeconomicContextService} from '@/services/pandillasSocioeconomicContextService';
export const runtime='nodejs';export const dynamic='force-dynamic';export const maxDuration=90;
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{'Cache-Control':'private, no-store',Vary:'Cookie'}});
export async function POST(request:Request){try{
 if(request.headers.get('origin')!==new URL(request.url).origin||request.headers.get('sec-fetch-site')==='cross-site')return reply({error:'REPORT_CONTEXT_DENIED'},403);
 if(!(await cookies()).get('ceipol_session')?.value)return reply({error:'REPORT_CONTEXT_UNAUTHENTICATED'},401);
 if(request.headers.get('content-type')?.split(';')[0]!=='application/json'||Number(request.headers.get('content-length'))>4096)return reply({error:'REPORT_CONTEXT_INVALID'},400);
 const text=await request.text();if(Buffer.byteLength(text)>4096)return reply({error:'REPORT_CONTEXT_INVALID'},400);
 const body=JSON.parse(text);if(!body||Array.isArray(body)||Object.keys(body).sort().join()!=='expectedVersion,operation,projectId'||!['READ','GENERATE'].includes(body.operation))return reply({error:'REPORT_CONTEXT_INVALID'},400);
 const service=createPandillasSocioeconomicContextService();
 return reply({context:await (body.operation==='GENERATE'?service.generate:service.read)((await cookies()).get('ceipol_session')?.value,body.projectId,body.expectedVersion)});
 }catch(error){const code=error instanceof Error?error.message:'';const known=/^REPORT_CONTEXT_(SAVE_REQUIRED|CLASSIFICATION_REQUIRED|DENIED|AREA_NOT_AUTHORIZED|SOURCE_UNAVAILABLE|PREVIOUS_ATTEMPT_UNCONFIRMED|INTEGRITY|CONFLICT)$/.test(code);
 return reply({error:known?code:'REPORT_CONTEXT_UNAVAILABLE'},code==='REPORT_CONTEXT_DENIED'?403:409);}}
