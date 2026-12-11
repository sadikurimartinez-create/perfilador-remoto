import {NextResponse} from 'next/server';
import {cookies} from 'next/headers';
import {reportContextId} from '@/modules/pandillas/pandillasReportDraftContract';
import {createInstitutionalReportReviewContextService} from '@/services/institutionalReportReviewContextService';
export const runtime='nodejs';export const dynamic='force-dynamic';export const maxDuration=90;
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{'Cache-Control':'private, no-store',Vary:'Cookie','X-Content-Type-Options':'nosniff'}});
export async function GET(request:Request){try{
 const url=new URL(request.url),origin=request.headers.get('origin');if(origin&&origin!==url.origin||request.headers.get('sec-fetch-site')==='cross-site')return reply({error:'REPORT_REVIEW_DENIED'},403);
 const token=(await cookies()).get('ceipol_session')?.value;if(!token)return reply({error:'REPORT_REVIEW_UNAUTHENTICATED'},401);
 const projectId=url.searchParams.get('projectId'),packageId=url.searchParams.get('packageId');
 if([...url.searchParams.keys()].sort().join()!=='packageId,projectId'||!reportContextId(projectId)||!reportContextId(packageId))return reply({error:'REPORT_REVIEW_INVALID'},400);
 return reply(await createInstitutionalReportReviewContextService().read(token,projectId!,packageId!));
 }catch{return reply({error:'REPORT_REVIEW_CONTEXT_UNAVAILABLE'},503);}}
