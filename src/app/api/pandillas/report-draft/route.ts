import {NextResponse} from 'next/server';
import {cookies} from 'next/headers';
import {createPandillasReportDraftService,ReportDraftError} from '@/services/pandillasReportDraftService';
export const runtime='nodejs';
export const dynamic='force-dynamic';
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{'Cache-Control':'private, no-store',Vary:'Cookie','X-Content-Type-Options':'nosniff'}});
function failure(error:unknown) {
  const code=error instanceof ReportDraftError?error.code:'REPORT_DRAFT_UNAVAILABLE';
  const status=code==='REPORT_DRAFT_INVALID'?400:code==='REPORT_DRAFT_UNAUTHENTICATED'?401:code==='REPORT_DRAFT_DENIED'?403:code==='REPORT_DRAFT_CONFLICT'?409:503;
  return reply({error:code},status);
}
export async function GET(request:Request) {
  try {
    const url=new URL(request.url),query=url.searchParams;
    if(request.headers.get('sec-fetch-site')==='cross-site')return reply({error:'REPORT_DRAFT_DENIED'},403);
    if([...query.keys()].some(key=>key!=='projectId')||query.getAll('projectId').length!==1)throw new ReportDraftError('REPORT_DRAFT_INVALID');
    const draft=await createPandillasReportDraftService().read((await cookies()).get('ceipol_session')?.value,query.get('projectId')!);
    return reply({draft});
  }catch(error){return failure(error);}
}
export async function PUT(request:Request) {
  try {
    if(request.headers.get('origin')!==new URL(request.url).origin||request.headers.get('sec-fetch-site')==='cross-site')return reply({error:'REPORT_DRAFT_DENIED'},403);
    if(request.headers.get('content-type')?.split(';')[0].trim().toLowerCase()!=='application/json')throw new ReportDraftError('REPORT_DRAFT_INVALID');
    if(Number(request.headers.get('content-length'))>65536)return reply({error:'REPORT_DRAFT_INVALID'},413);
    const text=await request.text();if(Buffer.byteLength(text,'utf8')>65536)return reply({error:'REPORT_DRAFT_INVALID'},413);
    let body;try{body=JSON.parse(text);}catch{throw new ReportDraftError('REPORT_DRAFT_INVALID');}
    if(!body||typeof body!=='object'||Array.isArray(body)||Object.keys(body).length!==4
      ||!['projectId','expectedVersion','plan','selectedGangIds'].every(key=>Object.hasOwn(body,key)))throw new ReportDraftError('REPORT_DRAFT_INVALID');
    const draft=await createPandillasReportDraftService().save((await cookies()).get('ceipol_session')?.value,body.projectId,body.expectedVersion,body.plan,body.selectedGangIds);
    return reply({draft});
  }catch(error){return failure(error);}
}
