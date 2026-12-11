import {NextResponse} from 'next/server';
import {cookies} from 'next/headers';
import {createPandillasReportPlateReceiptService,ReportPlateReceiptsError} from '@/services/pandillasReportPlateReceiptService';
export const runtime='nodejs';export const dynamic='force-dynamic';export const maxDuration=60;
const privateHeaders={'Cache-Control':'private, no-store',Vary:'Cookie','X-Content-Type-Options':'nosniff'};
const reply=(body:unknown,status:number)=>NextResponse.json(body,{status,headers:privateHeaders});
/** Explicit authenticated image read only. Admission is rechecked server-side;
 * no uploaded SVG, object path, owner identity or authority flags are accepted. */
export async function POST(request:Request){try{
 if(request.headers.get('origin')!==new URL(request.url).origin||request.headers.get('sec-fetch-site')==='cross-site')return reply({error:'REPORT_PLATES_DENIED'},403);
 if(request.headers.get('content-type')?.split(';')[0].trim().toLowerCase()!=='application/json')return reply({error:'REPORT_PLATES_INVALID'},400);
 if(Number(request.headers.get('content-length'))>4096)return reply({error:'REPORT_PLATES_INVALID'},413);
 const text=await request.text();if(Buffer.byteLength(text)>4096)return reply({error:'REPORT_PLATES_INVALID'},413);
 let body;try{body=JSON.parse(text);}catch{return reply({error:'REPORT_PLATES_INVALID'},400);}
 if(!body||typeof body!=='object'||Array.isArray(body)||Object.keys(body).length!==3||!['projectId','expectedVersion','receiptId'].every(k=>Object.hasOwn(body,k)))return reply({error:'REPORT_PLATES_INVALID'},400);
 const artifact=await createPandillasReportPlateReceiptService().readArtifact((await cookies()).get('ceipol_session')?.value,body.projectId,body.expectedVersion,body.receiptId);
 return new NextResponse(artifact.svg,{status:200,headers:{...privateHeaders,'Content-Type':'image/svg+xml; charset=utf-8','Content-Disposition':'inline; filename="territory-draft.svg"',
  'Content-Security-Policy':"default-src 'none'; script-src 'none'; object-src 'none'; sandbox",'X-Artifact-Sha256':artifact.svgSha256,'X-Manifest-Sha256':artifact.manifestSha256,'X-Artifact-Review-Status':'DRAFT_REQUIRES_REVIEW'}});
 }catch(e){const code=e instanceof ReportPlateReceiptsError?e.code:'REPORT_PLATES_UNAVAILABLE';return reply({error:code},code==='REPORT_PLATES_INVALID'?400:code==='REPORT_PLATES_UNAUTHENTICATED'?401:code==='REPORT_PLATES_DENIED'?403:code==='REPORT_PLATES_CONFLICT'?409:503);}}
