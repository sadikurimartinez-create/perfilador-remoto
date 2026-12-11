import {NextResponse} from 'next/server';
import {cookies} from 'next/headers';
import {createSelectiveSweepService} from '@/services/pandillasSelectiveSweepService';
import {generateSelectiveSweepAnalysis} from '@/services/pandillasSelectiveSweepAnalysis';
import {prepareSelectiveSweepPrint} from '@/services/pandillasSelectiveSweepPrint';
export const runtime='nodejs';export const dynamic='force-dynamic';export const maxDuration=300;
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{'Cache-Control':'private, no-store',Vary:'Cookie','X-Content-Type-Options':'nosniff'}});
export async function POST(req:Request){
 if(req.headers.get('origin')!==new URL(req.url).origin||req.headers.get('sec-fetch-site')==='cross-site')return reply({error:'SELECTIVE_SWEEP_DENIED'},403);
 const token=(await cookies()).get('ceipol_session')?.value;if(!token)return reply({error:'SELECTIVE_SWEEP_UNAUTHENTICATED'},401);
 if(req.headers.get('content-type')?.split(';')[0].trim()!=='application/json')return reply({error:'SELECTIVE_SWEEP_INVALID'},400);
 let body:any;try{
  const reader=req.body?.getReader();if(!reader)throw Error();const chunks:Uint8Array[]=[];let size=0;
  for(;;){const p=await reader.read();if(p.done)break;size+=p.value.byteLength;if(size>16384){await reader.cancel();throw Error();}chunks.push(p.value);}body=JSON.parse(Buffer.concat(chunks).toString('utf8'));
  if(!body||!['QUERY','ANALYZE','PRINT_MAP'].includes(body.action)||Object.keys(body).sort().join()!==(body.action==='QUERY'?'action,input':'action,expectedFingerprint,input')||body.action!=='QUERY'&&!/^[a-f0-9]{64}$/.test(body.expectedFingerprint))throw Error();
 }catch{return reply({error:'SELECTIVE_SWEEP_INVALID'},400);}
 try{
  const service=createSelectiveSweepService();
  const authorized=body.action==='ANALYZE'?await service.scope(token,body.input,true):null;
  const result=await service.query(token,body.input);
  if(body.action==='QUERY')return reply(result);
  if(result.fingerprint!==body.expectedFingerprint)throw Error('SELECTIVE_SWEEP_CONTEXT_CHANGED');
  if(!result.statistics)throw Error('SELECTIVE_SWEEP_SOURCE_UNAVAILABLE');
  const scope=authorized??await service.scope(token,body.input);
  const checkpoint=async()=>{if(req.signal.aborted)throw Error('SELECTIVE_SWEEP_CANCELLED');await scope.checkpoint();};
  const providerFetch:typeof fetch=(url,init)=>fetch(url,{...init,signal:AbortSignal.any([req.signal,...(init?.signal?[init.signal]:[])])});
  const value=body.action==='ANALYZE'?await generateSelectiveSweepAnalysis(result,checkpoint,providerFetch):await prepareSelectiveSweepPrint(result,checkpoint,providerFetch);
  // A model result or map prepared while its statistical basis changes cannot attach to the old map.
  const after=await service.query(token,body.input);if(after.fingerprint!==result.fingerprint)throw Error('SELECTIVE_SWEEP_CONTEXT_CHANGED');
  await checkpoint();return reply(value);
 }catch(error){
  const code=error instanceof Error?error.message:'';
  const safe=/^SELECTIVE_SWEEP_[A-Z_]+$/.test(code)?code:code==='INCIDENCE_CROSS_CONTEXT_CHANGED'?'SELECTIVE_SWEEP_CONTEXT_CHANGED':code.includes('INVALID')?'SELECTIVE_SWEEP_INVALID':code==='INCIDENCE_CROSS_CAPACITY'?'SELECTIVE_SWEEP_CAPACITY':'SELECTIVE_SWEEP_UNAVAILABLE';
  return reply({error:safe},safe==='SELECTIVE_SWEEP_DENIED'||safe==='SELECTIVE_SWEEP_ANALYSIS_DENIED'?403:safe==='SELECTIVE_SWEEP_CONTEXT_CHANGED'?409:safe==='SELECTIVE_SWEEP_INVALID'?400:503);
 }
}
