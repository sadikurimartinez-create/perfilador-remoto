import {NextResponse} from 'next/server';
import {cookies} from 'next/headers';
import {createPolygonDiagnosticService} from '@/services/pandillasPolygonDiagnosticService';
import {createPolygonReportLibraryService} from '@/services/pandillasPolygonReportLibraryService';
export const runtime='nodejs';export const dynamic='force-dynamic';export const maxDuration=300;
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{'Cache-Control':'private, no-store',Vary:'Cookie','X-Content-Type-Options':'nosniff'}});
function failure(error:unknown){
 const code=error instanceof Error?error.message:'';
 const allowed=['INVALID','DENIED','NOT_FOUND','RUNNING','UNCONFIRMED','CONFLICT','CAPACITY','GEOMETRY_UNAVAILABLE','LABELS_UNAVAILABLE','CONTEXT_CHANGED','INTEGRITY','INITIALS_IN_USE','INITIALS_MISMATCH'];
 const suffix=code.replace(/^POLYGON_DIAGNOSTIC_/,'');
 return reply({error:allowed.includes(suffix)?code:'POLYGON_DIAGNOSTIC_UNAVAILABLE'},suffix==='INVALID'?400:suffix==='DENIED'?403:suffix==='NOT_FOUND'?404:['RUNNING','UNCONFIRMED','CONFLICT','CONTEXT_CHANGED','INITIALS_IN_USE','INITIALS_MISMATCH'].includes(suffix)?409:503);
}
export async function GET(request:Request){
 const token=(await cookies()).get('ceipol_session')?.value;if(!token)return reply({error:'POLYGON_DIAGNOSTIC_UNAUTHENTICATED'},401);
 try{const q=new URL(request.url).searchParams,keys=[...q.keys()].sort().join(),service=createPolygonDiagnosticService(),projectId=q.get('projectId')??'';
  if(keys==='mode'&&q.get('mode')==='destination')return reply(await createPolygonReportLibraryService().destination(token));
  if(keys==='mode'&&q.get('mode')==='history')return reply({diagnostics:await createPolygonReportLibraryService().history(token)});
  if(keys==='municipalityCode,projectId')return reply(await service.catalog(token,projectId,q.get('municipalityCode')!));
  if(keys==='cvegeo,mode,projectId'&&q.get('mode')==='source-health')return reply(await service.sourceHealth(token,projectId,q.get('cvegeo')!));
  if(keys==='id,projectId')return reply({diagnostic:await service.read(token,projectId,q.get('id')!)});
  if(keys==='projectId')return reply({diagnostics:await service.list(token,projectId)});
  return reply({error:'POLYGON_DIAGNOSTIC_INVALID'},400);
 }catch(error){return failure(error);}
}
export async function POST(request:Request){
 if(request.headers.get('origin')!==new URL(request.url).origin||request.headers.get('sec-fetch-site')==='cross-site')return reply({error:'POLYGON_DIAGNOSTIC_DENIED'},403);
 const token=(await cookies()).get('ceipol_session')?.value;if(!token)return reply({error:'POLYGON_DIAGNOSTIC_UNAUTHENTICATED'},401);
 if(request.headers.get('content-type')?.split(';')[0].trim()!=='application/json')return reply({error:'POLYGON_DIAGNOSTIC_INVALID'},400);
 let input:unknown;
 try{const reader=request.body?.getReader();if(!reader)throw Error();const chunks:Uint8Array[]=[];let bytes=0;
  for(;;){const part=await reader.read();if(part.done)break;bytes+=part.value.byteLength;if(bytes>32768){await reader.cancel();throw Error();}chunks.push(part.value);}
  input=JSON.parse(Buffer.concat(chunks).toString('utf8'));
 }catch{return reply({error:'POLYGON_DIAGNOSTIC_INVALID'},400);}
 try{return reply({diagnostic:await createPolygonDiagnosticService().generate(token,input)});}catch(error){return failure(error);}
}
