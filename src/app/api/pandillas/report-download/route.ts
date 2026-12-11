import {NextResponse} from 'next/server';import {cookies} from 'next/headers';import {createPandillasReportDownloadService} from '@/services/pandillasReportDownloadService';
import {resolveInstitutionalSessionIdentity} from '@/services/institutionalSessionIdentityService';
import {createDocumentGovernanceService} from '@/services/documentGovernanceService';
export const runtime='nodejs';export const dynamic='force-dynamic';
const headers={'Cache-Control':'private, no-store',Vary:'Cookie','X-Content-Type-Options':'nosniff'};
export async function POST(request:Request){try{
 if(request.headers.get('origin')!==new URL(request.url).origin||request.headers.get('sec-fetch-site')==='cross-site')return NextResponse.json({error:'REPORT_DOWNLOAD_DENIED'},{status:403,headers});
 const token=(await cookies()).get('ceipol_session')?.value;if(!token)return NextResponse.json({error:'REPORT_DOWNLOAD_UNAUTHENTICATED'},{status:401,headers});
 if(request.headers.get('content-type')?.split(';')[0]!=='application/json')return NextResponse.json({error:'REPORT_DOWNLOAD_INVALID'},{status:400,headers});
 const text=await request.text();if(Buffer.byteLength(text)>4096)throw Error();const body=JSON.parse(text);
 if(!body||Object.keys(body).sort().join()!=='documentRequestId,expectedVersion,format,projectId')throw Error();
 const actor=await resolveInstitutionalSessionIdentity(token),governance=await createDocumentGovernanceService().read('Pan',body.projectId,actor.institutionalUserId,body.documentRequestId);
 const result=await createPandillasReportDownloadService().read(token,body.projectId,body.expectedVersion,body.format,governance);
 return new Response(new Uint8Array(result.bytes),{headers:{...headers,'Content-Type':result.mime,'Content-Disposition':`attachment; filename="${result.filename}"`}});
 }catch{return NextResponse.json({error:'REPORT_DOWNLOAD_UNAVAILABLE'},{status:409,headers});}}
