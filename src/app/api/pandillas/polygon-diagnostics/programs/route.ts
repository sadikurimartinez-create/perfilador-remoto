import {NextResponse} from 'next/server';
import {cookies} from 'next/headers';
import {createDiagnosticProgramService} from '@/services/pandillasDiagnosticProgramService';
export const runtime='nodejs';export const dynamic='force-dynamic';
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{'Cache-Control':'private, no-store',Vary:'Cookie','X-Content-Type-Options':'nosniff'}});
async function run(request:Request,write:boolean){
 if(write&&(request.headers.get('origin')!==new URL(request.url).origin||request.headers.get('sec-fetch-site')==='cross-site'))return reply({error:'POLYGON_DIAGNOSTIC_DENIED'},403);
 const token=(await cookies()).get('ceipol_session')?.value;if(!token)return reply({error:'POLYGON_DIAGNOSTIC_UNAUTHENTICATED'},401);
 try{const q=new URL(request.url).searchParams;if([...q.keys()].sort().join()!=='diagnosticId,projectId')return reply({error:'PROGRAMS_INVALID'},400);const s=createDiagnosticProgramService();
  let input:unknown;if(write){const reader=request.body?.getReader();if(!reader)throw Error('PROGRAMS_INVALID');const chunks:Uint8Array[]=[];let size=0;try{while(true){const part=await reader.read();if(part.done)break;size+=part.value.byteLength;if(size>300000){await reader.cancel();throw Error('PROGRAMS_INVALID');}chunks.push(part.value);}}finally{reader.releaseLock();}input=JSON.parse(Buffer.concat(chunks).toString('utf8'));}
  return reply(await (write?s.execute(token,q.get('projectId')!,q.get('diagnosticId')!,input):s.read(token,q.get('projectId')!,q.get('diagnosticId')!)));
 }catch(error){const code=error instanceof Error?error.message:'';return reply({error:['PROGRAMS_INVALID','PROGRAMS_CONFLICT','PROGRAMS_UNAVAILABLE','PROGRAMS_CATALOG_INVALID','POLYGON_DIAGNOSTIC_DENIED'].includes(code)?code:'PROGRAMS_UNAVAILABLE'},code==='POLYGON_DIAGNOSTIC_DENIED'?403:code==='PROGRAMS_CONFLICT'?409:code==='PROGRAMS_INVALID'?400:503);}
}
export const GET=(request:Request)=>run(request,false);export const POST=(request:Request)=>run(request,true);
