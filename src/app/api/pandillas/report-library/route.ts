import {NextResponse} from 'next/server';
import {cookies} from 'next/headers';
import {listPandillasReportProjects} from '@/lib/pandillasReportProjectActions';
import {createPandillasReportLibraryService} from '@/services/pandillasReportLibraryService';
import {createPandillasReportDraftService,ReportDraftError} from '@/services/pandillasReportDraftService';
export const runtime='nodejs';export const dynamic='force-dynamic';
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{'Cache-Control':'private, no-store',Vary:'Cookie'}});
export async function GET(request:Request){try{
 if(request.headers.get('sec-fetch-site')==='cross-site'||new URL(request.url).search)return reply({error:'REPORT_LIBRARY_DENIED'},403);
 const token=(await cookies()).get('ceipol_session')?.value;if(!token)return reply({error:'REPORT_LIBRARY_UNAUTHENTICATED'},401);
 const projects=await listPandillasReportProjects();return reply({reports:await createPandillasReportLibraryService().list(token,projects.map(p=>p.id))});
 }catch{return reply({error:'REPORT_LIBRARY_UNAVAILABLE'},503);}}
export async function POST(request:Request){try{
 if(request.headers.get('origin')!==new URL(request.url).origin||request.headers.get('sec-fetch-site')==='cross-site')return reply({error:'REPORT_LIBRARY_DENIED'},403);
 const token=(await cookies()).get('ceipol_session')?.value;if(!token)return reply({error:'REPORT_LIBRARY_UNAUTHENTICATED'},401);
 if(request.headers.get('content-type')?.split(';')[0]!=='application/json')return reply({error:'REPORT_LIBRARY_INVALID'},400);
 const text=await request.text();if(Buffer.byteLength(text)>4096)return reply({error:'REPORT_LIBRARY_INVALID'},400);
 const body=JSON.parse(text);if(!body||Object.keys(body).sort().join()!=='expectedVersion,projectId,reportId')return reply({error:'REPORT_LIBRARY_INVALID'},400);
 return reply({draft:await createPandillasReportDraftService().open(token,body.projectId,body.reportId,body.expectedVersion)});
 }catch(error){return reply({error:error instanceof ReportDraftError?error.code:'REPORT_LIBRARY_UNAVAILABLE'},error instanceof ReportDraftError&&error.code==='REPORT_DRAFT_DENIED'?403:409);}}
