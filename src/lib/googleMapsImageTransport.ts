import 'server-only';
import {get} from 'https';
import {Readable} from 'stream';
/** Send the final signed URL unchanged; preserve TLS verification and reject redirects. */
export function fetchSignedGoogleMapsImage(url:URL,signal:AbortSignal):Promise<Response>{
 if(url.protocol!=='https:'||url.hostname!=='maps.googleapis.com'||!['/maps/api/staticmap','/maps/api/streetview'].includes(url.pathname)||url.username||url.password||url.port)throw Error('GOOGLE_MAPS_TRANSPORT_URL_INVALID');
 return new Promise((resolve,reject)=>{
  const request=get(url.toString(),{signal},incoming=>{
   const headers=new Headers();for(const name of ['content-type','content-length']){const value=incoming.headers[name];if(value!==undefined)headers.set(name,Array.isArray(value)?value.join(','):value);}
   resolve(new Response(Readable.toWeb(incoming) as ReadableStream<Uint8Array>,{status:incoming.statusCode??502,headers}));
  });request.once('error',reject);
 });
}
