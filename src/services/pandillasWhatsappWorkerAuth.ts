import 'server-only';
import {createHmac,timingSafeEqual} from 'node:crypto';
import {waDigest} from './pandillasWhatsappExtraction';
export const WA_WORKER_ROUTE='/api/pandillas/whatsapp-review/worker';
export function signWaWorkerRequest(secret:string,accountId:string,timestamp:string,nonce:string,mode:'TICK'|'RUN'='TICK'){
 return createHmac('sha256',secret).update(JSON.stringify(['PANDILLAS_WA_DAILY_V1','POST',WA_WORKER_ROUTE,accountId,timestamp,nonce,waDigest({mode})])).digest('hex');
}
export function verifyWaWorkerRequest(headers:Headers,body:unknown,now=Date.now(),env:NodeJS.ProcessEnv=process.env){
 const timestamp=headers.get('x-pandillas-wa-timestamp')??'',nonce=headers.get('x-pandillas-wa-nonce')??'',signature=headers.get('x-pandillas-wa-signature')??'';
 const secret=env.WA5_HMAC_SECRET,account=env.WA5_ACCOUNT_ID;
 const mode=(body as {mode?:unknown})?.mode;
 if(!secret||!account||!body||Object.keys(body).join()!=='mode'||(mode!=='TICK'&&mode!=='RUN')||!/^\d{13}$/.test(timestamp)||Math.abs(now-Number(timestamp))>120000||!/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(nonce)||!/^[a-f0-9]{64}$/.test(signature))throw Error('WA_REVIEW_WORKER_UNAUTHENTICATED');
 const expected=signWaWorkerRequest(secret,account,timestamp,nonce,mode);
 if(!timingSafeEqual(Buffer.from(expected,'hex'),Buffer.from(signature,'hex')))throw Error('WA_REVIEW_WORKER_UNAUTHENTICATED');
 return nonce;
}
