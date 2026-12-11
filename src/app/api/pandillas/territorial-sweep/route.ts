import {NextResponse} from 'next/server';
import {cookies} from 'next/headers';
import {createTerritorialSweepService} from '@/services/territorialSweepService';
import {generateTerritorialSweepAnalysis} from '@/services/territorialSweepAnalysis';
import {prepareTerritorialSweepPrint} from '@/services/territorialSweepPrint';
export const runtime='nodejs';export const dynamic='force-dynamic';export const maxDuration=300;
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{'Cache-Control':'private, no-store',Vary:'Cookie','X-Content-Type-Options':'nosniff'}});
export async function POST(req:Request){
 if(req.headers.get('origin')!==new URL(req.url).origin||req.headers.get('sec-fetch-site')==='cross-site')return reply({error:'TERRITORIAL_SWEEP_DENIED'},403);
 const token=(await cookies()).get('ceipol_session')?.value;if(!token)return reply({error:'TERRITORIAL_SWEEP_UNAUTHENTICATED'},401);
 if(req.headers.get('content-type')?.split(';')[0].trim()!=='application/json')return reply({error:'TERRITORIAL_SWEEP_INVALID'},400);
 let body:any;try{const reader=req.body?.getReader();if(!reader)throw Error();let bytes=0;const chunks:Uint8Array[]=[];try{for(;;){const p=await reader.read();if(p.done)break;bytes+=p.value.byteLength;if(bytes>65536){await reader.cancel();return reply({error:'TERRITORIAL_SWEEP_INVALID'},413);}chunks.push(p.value);}}finally{reader.releaseLock();}body=JSON.parse(Buffer.concat(chunks).toString('utf8'));if(!body||!['CATALOG','QUERY','ANALYZE','PRINT_MAP'].includes(body.action)||Object.keys(body).sort().join()!==(body.action==='CATALOG'?'action,gangIds':body.action==='QUERY'?'action,input':'action,expectedFingerprint,input')||['ANALYZE','PRINT_MAP'].includes(body.action)&&!/^[a-f0-9]{64}$/.test(body.expectedFingerprint))throw Error();}catch{return reply({error:'TERRITORIAL_SWEEP_INVALID'},400);}
 try{const service=createTerritorialSweepService();if(body.action==='CATALOG')return reply(await service.catalog(token,body.gangIds));const result=await service.query(token,body.input,body.action==='ANALYZE');if(body.action==='QUERY')return reply(result);if(result.fingerprint!==body.expectedFingerprint)throw Error('TERRITORIAL_SWEEP_CONTEXT_CHANGED');
  const scope=await service.scope(token,result.input.gangIds,body.action==='ANALYZE'),checkpoint=async()=>{if(req.signal.aborted)throw Error('TERRITORIAL_SWEEP_CANCELLED');await scope.checkpoint();};
  const providerFetch:typeof fetch=(url,init)=>fetch(url,{...init,signal:AbortSignal.any([req.signal,...(init?.signal?[init.signal]:[])])});
  const value=body.action==='ANALYZE'?await generateTerritorialSweepAnalysis(result,checkpoint):await prepareTerritorialSweepPrint(result,checkpoint,providerFetch);
  const after=await service.query(token,body.input,body.action==='ANALYZE');if(after.fingerprint!==result.fingerprint)throw Error('TERRITORIAL_SWEEP_CONTEXT_CHANGED');await checkpoint();return reply(value);
 }catch(e){const raw=e instanceof Error?e.message:'',code=/^TERRITORIAL_SWEEP_[A-Z_]+$/.test(raw)?raw:/DENIED|REVOKED|UNAUTH/.test(raw)?'TERRITORIAL_SWEEP_DENIED':/CAPACITY|LIMIT/.test(raw)?'TERRITORIAL_SWEEP_CAPACITY':'TERRITORIAL_SWEEP_UNAVAILABLE';return reply({error:code},/DENIED/.test(code)?403:/CONTEXT_CHANGED/.test(code)?409:/INVALID/.test(code)?400:/CAPACITY/.test(code)?413:503);}
}
