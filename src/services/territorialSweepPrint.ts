import 'server-only';
import {signGoogleMapsUrl} from '@/lib/googleMapsUrlSigning';
import {readBoundedImageResponse} from '@/lib/boundedImageResponse';
import {territorialHeatViewport} from '@/modules/pandillas/territorialHeatmap';
import type {TerritorialSweepResult} from '@/modules/pandillas/territorialSweep';
/** User explicitly authorized Google Maps center/zoom disclosure in this chat.
 * Only those viewport coordinates are sent; no statistics or report points. */
export async function prepareTerritorialSweepPrint(result:TerritorialSweepResult,checkpoint:()=>Promise<void>,fetcher:typeof fetch=fetch){
 const view=territorialHeatViewport(result);if(!view)throw Error('TERRITORIAL_SWEEP_GEOMETRY_UNAVAILABLE');await checkpoint();let backgroundDataUrl:string|null=null;
 try{const key=process.env.GOOGLE_MAPS_API_KEY?.trim();if(!key)throw Error();const url=new URL('https://maps.googleapis.com/maps/api/staticmap');url.search=new URLSearchParams({center:view.center.lat+','+view.center.lng,zoom:String(view.zoom),size:'640x480',scale:'2',maptype:'roadmap',key}).toString();const r=await fetcher(signGoogleMapsUrl(url),{cache:'no-store',redirect:'error',signal:AbortSignal.timeout(25000)});if(!r.ok||!r.headers.get('content-type')?.startsWith('image/png'))throw Error();const bytes=await readBoundedImageResponse(r,3000000);if(bytes.length<1000)throw Error();backgroundDataUrl='data:image/png;base64,'+Buffer.from(bytes).toString('base64');}catch{}
 await checkpoint();return {fingerprint:result.fingerprint,backgroundDataUrl,backgroundStatus:backgroundDataUrl?'AVAILABLE':'UNAVAILABLE',createdAt:new Date().toISOString()};
}
