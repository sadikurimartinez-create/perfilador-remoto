import {NextResponse} from 'next/server';
import {cookies} from 'next/headers';
import {createPolygonFollowupService} from '@/services/pandillasPolygonFollowupService';
export const runtime='nodejs';export const dynamic='force-dynamic';export const maxDuration=120;
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{'Cache-Control':'private, no-store',Vary:'Cookie','X-Content-Type-Options':'nosniff'}});
function failure(error:unknown){const code=error instanceof Error?error.message:'',suffix=code.replace(/^POLYGON_DIAGNOSTIC_/,''),known=['INVALID','DENIED','NOT_FOUND','CONFLICT','INTEGRITY','CAPACITY'];
 return reply({error:known.includes(suffix)?code:'POLYGON_DIAGNOSTIC_UNAVAILABLE'},suffix==='INVALID'?400:suffix==='DENIED'?403:suffix==='NOT_FOUND'?404:suffix==='CONFLICT'?409:503);}
export async function GET(request:Request){
 const token=(await cookies()).get('ceipol_session')?.value;if(!token)return reply({error:'POLYGON_DIAGNOSTIC_UNAUTHENTICATED'},401);
 try{const q=new URL(request.url).searchParams,keys=[...q.keys()].sort().join();if(!['baselineId,projectId','baselineId,comparisonId,projectId'].includes(keys))return reply({error:'POLYGON_DIAGNOSTIC_INVALID'},400);
  return reply({followup:await createPolygonFollowupService().read(token,q.get('projectId')!,q.get('baselineId')!,q.get('comparisonId')??undefined)});
 }catch(error){return failure(error);}
}
export async function POST(request:Request){
 if(request.headers.get('origin')!==new URL(request.url).origin||request.headers.get('sec-fetch-site')==='cross-site')return reply({error:'POLYGON_DIAGNOSTIC_DENIED'},403);
 const token=(await cookies()).get('ceipol_session')?.value;if(!token)return reply({error:'POLYGON_DIAGNOSTIC_UNAUTHENTICATED'},401);
 if(request.headers.get('content-type')?.split(';')[0].trim()!=='application/json')return reply({error:'POLYGON_DIAGNOSTIC_INVALID'},400);
 let input:unknown;try{const reader=request.body?.getReader();if(!reader)throw Error();const chunks:Uint8Array[]=[];let bytes=0;
  for(;;){const p=await reader.read();if(p.done)break;bytes+=p.value.byteLength;if(bytes>40000){await reader.cancel();throw Error();}chunks.push(p.value);}input=JSON.parse(Buffer.concat(chunks).toString('utf8'));
 }catch{return reply({error:'POLYGON_DIAGNOSTIC_INVALID'},400);}
 try{return reply({followup:await createPolygonFollowupService().execute(token,input)});}catch(error){return failure(error);}
}
