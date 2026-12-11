import {NextResponse} from 'next/server';
import {cookies} from 'next/headers';
import {createPolygonAnalysisService} from '@/services/pandillasPolygonAnalysisService';
export const runtime='nodejs';export const dynamic='force-dynamic';export const maxDuration=300;
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{'Cache-Control':'private, no-store',Vary:'Cookie','X-Content-Type-Options':'nosniff'}});
async function run(request:Request,write:boolean){
 if(write&&(request.headers.get('origin')!==new URL(request.url).origin||request.headers.get('sec-fetch-site')==='cross-site'))return reply({error:'POLYGON_DIAGNOSTIC_DENIED'},403);
 const token=(await cookies()).get('ceipol_session')?.value;if(!token)return reply({error:'POLYGON_DIAGNOSTIC_UNAUTHENTICATED'},401);
 try{const q=new URL(request.url).searchParams;if([...q.keys()].sort().join()!=='diagnosticId,projectId')return reply({error:'POLYGON_DIAGNOSTIC_INVALID'},400);
  const service=createPolygonAnalysisService();const p=q.get('projectId')!,id=q.get('diagnosticId')!;return reply(write?{analysis:await service.execute(token,p,id)}:await service.receipt(token,p,id));
 }catch(error){const code=error instanceof Error?error.message:'';const safe=/^(POLYGON_NARRATIVE|POLYGON_ANALYSIS|GOOGLE_WEB|REPORT_CROSS_SOURCE)[A-Z0-9_]*$/.test(code)||['POLYGON_DIAGNOSTIC_DENIED','POLYGON_DIAGNOSTIC_INVALID','POLYGON_DIAGNOSTIC_CONFLICT','POLYGON_DIAGNOSTIC_UNCONFIRMED','POLYGON_DIAGNOSTIC_INTEGRITY','POLYGON_DIAGNOSTIC_NOT_FOUND'].includes(code)?code:'POLYGON_ANALYSIS_UNAVAILABLE';return reply({error:safe},safe==='POLYGON_DIAGNOSTIC_DENIED'?403:safe==='POLYGON_DIAGNOSTIC_INVALID'?400:safe==='POLYGON_DIAGNOSTIC_NOT_FOUND'?404:['POLYGON_ANALYSIS_RUNNING','POLYGON_DIAGNOSTIC_CONFLICT','POLYGON_DIAGNOSTIC_UNCONFIRMED'].includes(safe)?409:503);}
}
export const GET=(request:Request)=>run(request,false);
export const POST=(request:Request)=>run(request,true);
