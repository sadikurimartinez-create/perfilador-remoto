import {NextResponse} from 'next/server';
import {cookies} from 'next/headers';
import {createPolygonSupplementService} from '@/services/pandillasPolygonSupplementService';
export const runtime='nodejs';export const dynamic='force-dynamic';export const maxDuration=300;
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{'Cache-Control':'private, no-store',Vary:'Cookie','X-Content-Type-Options':'nosniff'}});
function failure(error:unknown){const code=error instanceof Error?error.message:'',known=['INVALID','DENIED','NOT_FOUND','RUNNING','UNCONFIRMED','CONFLICT','CAPACITY','GEOMETRY_UNAVAILABLE','INTEGRITY'],suffix=code.replace(/^POLYGON_DIAGNOSTIC_/,'');
 return reply({error:known.includes(suffix)?code:'POLYGON_DIAGNOSTIC_UNAVAILABLE'},suffix==='INVALID'?400:suffix==='DENIED'?403:suffix==='NOT_FOUND'?404:['RUNNING','UNCONFIRMED','CONFLICT'].includes(suffix)?409:503);}
export async function GET(request:Request){
 const token=(await cookies()).get('ceipol_session')?.value;if(!token)return reply({error:'POLYGON_DIAGNOSTIC_UNAUTHENTICATED'},401);
 try{const q=new URL(request.url).searchParams;if([...q.keys()].sort().join()!=='diagnosticId,projectId')return reply({error:'POLYGON_DIAGNOSTIC_INVALID'},400);
  return reply({supplements:await createPolygonSupplementService().read(token,q.get('projectId')!,q.get('diagnosticId')!)});
 }catch(error){return failure(error);}
}
export async function POST(request:Request){
 if(request.headers.get('origin')!==new URL(request.url).origin||request.headers.get('sec-fetch-site')==='cross-site')return reply({error:'POLYGON_DIAGNOSTIC_DENIED'},403);
 const token=(await cookies()).get('ceipol_session')?.value;if(!token)return reply({error:'POLYGON_DIAGNOSTIC_UNAUTHENTICATED'},401);
 if(request.headers.get('content-type')?.split(';')[0].trim()!=='application/json')return reply({error:'POLYGON_DIAGNOSTIC_INVALID'},400);
 let input:unknown;try{const reader=request.body?.getReader();if(!reader)throw Error();const chunks:Uint8Array[]=[];let count=0;
  for(;;){const p=await reader.read();if(p.done)break;count+=p.value.byteLength;if(count>8192){await reader.cancel();throw Error();}chunks.push(p.value);}input=JSON.parse(Buffer.concat(chunks).toString('utf8'));
 }catch{return reply({error:'POLYGON_DIAGNOSTIC_INVALID'},400);}
 try{return reply({supplements:await createPolygonSupplementService().execute(token,input)});}catch(error){return failure(error);}
}
