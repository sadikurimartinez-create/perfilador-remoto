import 'server-only';
import {signGoogleMapsUrl} from '@/lib/googleMapsUrlSigning';
import {sweepViewport} from '@/modules/pandillas/selectiveSweepMap';
import type {SelectiveSweepResult,SweepPrintMap} from '@/modules/pandillas/selectiveSweep';
export async function prepareSelectiveSweepPrint(result:SelectiveSweepResult,checkpoint:()=>Promise<void>,fetcher:typeof fetch=fetch):Promise<SweepPrintMap>{
 await checkpoint();const viewport=sweepViewport(result);let backgroundDataUrl:string|null=null;
 try{
  const key=process.env.GOOGLE_MAPS_API_KEY?.trim();if(!key)throw Error();
  const url=new URL('https://maps.googleapis.com/maps/api/staticmap');
  url.search=new URLSearchParams({center:viewport.center.lat+','+viewport.center.lng,zoom:String(viewport.zoom),size:'640x480',scale:'2',maptype:'roadmap',key}).toString();
  const response=await fetcher(signGoogleMapsUrl(url),{cache:'no-store',redirect:'error',signal:AbortSignal.timeout(25000)});if(!response.ok||!response.headers.get('content-type')?.startsWith('image/png'))throw Error();
  const reader=response.body?.getReader();if(!reader)throw Error();const chunks:Uint8Array[]=[];let bytes=0;
  try{for(;;){const part=await reader.read();if(part.done)break;bytes+=part.value.byteLength;if(bytes>3000000)throw Error();chunks.push(part.value);}}finally{reader.releaseLock();}
  if(bytes<1000)throw Error();backgroundDataUrl='data:image/png;base64,'+Buffer.concat(chunks).toString('base64');
 }catch{}
 await checkpoint();return {...viewport,fingerprint:result.fingerprint,backgroundDataUrl,backgroundStatus:backgroundDataUrl?'AVAILABLE':'UNAVAILABLE',createdAt:new Date().toISOString()};
}
