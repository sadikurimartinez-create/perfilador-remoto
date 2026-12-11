import {NextResponse} from 'next/server';
import {cookies} from 'next/headers';
import {createPandillasReportPreparationService,ReportPreparationError} from '@/services/pandillasReportPreparationService';
export const runtime='nodejs';export const dynamic='force-dynamic';
export const maxDuration=60;
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{'Cache-Control':'private, no-store',Vary:'Cookie','X-Content-Type-Options':'nosniff'}});
export async function POST(request:Request){
  try{
    if(request.headers.get('origin')!==new URL(request.url).origin||request.headers.get('sec-fetch-site')==='cross-site')return reply({error:'REPORT_PREPARATION_DENIED'},403);
    if(request.headers.get('content-type')?.split(';')[0].trim().toLowerCase()!=='application/json')return reply({error:'REPORT_PREPARATION_INVALID'},400);
    if(Number(request.headers.get('content-length'))>4096)return reply({error:'REPORT_PREPARATION_INVALID'},413);
    const text=await request.text();if(Buffer.byteLength(text,'utf8')>4096)return reply({error:'REPORT_PREPARATION_INVALID'},413);
    let body;try{body=JSON.parse(text);}catch{return reply({error:'REPORT_PREPARATION_INVALID'},400);}
    if(!body||typeof body!=='object'||Array.isArray(body)||Object.keys(body).length!==2
      ||!['projectId','expectedVersion'].every(k=>Object.hasOwn(body,k)))return reply({error:'REPORT_PREPARATION_INVALID'},400);
    const preparation=await createPandillasReportPreparationService().prepare((await cookies()).get('ceipol_session')?.value,body.projectId,body.expectedVersion);
    return reply({preparation});
  }catch(e){const code=e instanceof ReportPreparationError?e.code:'REPORT_PREPARATION_UNAVAILABLE';
    const status=code==='REPORT_PREPARATION_INVALID'?400:code==='REPORT_PREPARATION_UNAUTHENTICATED'?401:code==='REPORT_PREPARATION_DENIED'?403:code==='REPORT_PREPARATION_CONFLICT'?409:code==='REPORT_PREPARATION_NOT_FOUND'?404:503;
    return reply({error:code},status);
  }
}
