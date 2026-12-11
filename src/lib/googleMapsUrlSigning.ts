import 'server-only';
import {createHmac} from 'crypto';

/** Sign the final encoded URL on the server; neither key nor secret leaves the proxy. */
export function signGoogleMapsUrl(url:URL,secret=process.env.GOOGLE_MAPS_URL_SIGNING_SECRET?.trim()):URL {
 if(url.hostname!=='maps.googleapis.com'||!['/maps/api/staticmap','/maps/api/streetview'].includes(url.pathname))throw Error('GOOGLE_MAPS_SIGNING_URL_INVALID');
 url.searchParams.delete('signature');
 if(!secret){if(url.pathname==='/maps/api/staticmap')throw Error('GOOGLE_MAPS_SIGNING_SECRET_UNAVAILABLE');return url;}
 if(!/^[A-Za-z0-9_-]+={0,2}$/.test(secret))throw Error('GOOGLE_MAPS_SIGNING_SECRET_INVALID');
 const key=Buffer.from(secret,'base64url');
 if(key.length<16)throw Error('GOOGLE_MAPS_SIGNING_SECRET_INVALID');
 const signature=createHmac('sha1',key).update(url.pathname+url.search).digest('base64').replace(/\+/g,'-').replace(/\//g,'_');
 // Appending directly preserves the exact encoding of the signed query.
 return new URL(url.toString()+'&signature='+signature);
}
