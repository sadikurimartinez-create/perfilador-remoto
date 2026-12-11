import {NextResponse} from 'next/server';
import {cookies} from 'next/headers';
import {createPandillasReportDocumentCatalogService} from '@/services/pandillasReportDocumentCatalogService';
export const runtime='nodejs';export const dynamic='force-dynamic';
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{'Cache-Control':'private, no-store',Vary:'Cookie','X-Content-Type-Options':'nosniff'}});
export async function POST(request:Request){try{
 if(request.headers.get('origin')!==new URL(request.url).origin||request.headers.get('sec-fetch-site')==='cross-site')return reply({error:'REPORT_CATALOG_DENIED'},403);
 const token=(await cookies()).get('ceipol_session')?.value;if(!token)return reply({error:'REPORT_CATALOG_UNAUTHENTICATED'},401);
 if(request.headers.get('content-type')?.split(';')[0]!=='application/json')return reply({error:'REPORT_CATALOG_INVALID'},400);
 if(Number(request.headers.get('content-length'))>4096)return reply({error:'REPORT_CATALOG_INVALID'},413);const text=await request.text();if(Buffer.byteLength(text)>4096)return reply({error:'REPORT_CATALOG_INVALID'},413);
 const body=JSON.parse(text);if(!body||Object.keys(body).sort().join(',')!=='expectedVersion,projectId')return reply({error:'REPORT_CATALOG_INVALID'},400);
 return reply({catalog:await createPandillasReportDocumentCatalogService().read(token,body.projectId,body.expectedVersion)});
 }catch{return reply({error:'REPORT_CATALOG_UNAVAILABLE'},503);}}
