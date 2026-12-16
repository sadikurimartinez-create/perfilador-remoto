import 'server-only';
import {createHash,createHmac,randomUUID} from 'node:crypto';
import {wa5Canonical} from './wa5Client';

const route='/v1/wa-operations/query';
export async function whatsappOperations(input:Record<string,unknown>) {
  const {WA5_BRIDGE_URL,WA5_HMAC_SECRET,WA5_ACCOUNT_ID,WA5_REQUESTED_BY}=process.env;
  if(!WA5_BRIDGE_URL||!WA5_HMAC_SECRET||!WA5_ACCOUNT_ID||!WA5_REQUESTED_BY)throw Error('WA_OPERATIONS_NOT_CONFIGURED');
  const url=new URL(route,WA5_BRIDGE_URL);
  if(url.protocol!=='https:'&&!(url.protocol==='http:'&&url.hostname==='127.0.0.1'))throw Error('WA_OPERATIONS_CONFIGURATION_INVALID');
  const body=wa5Canonical(input),timestamp=String(Date.now()),nonce=randomUUID();
  const signature=createHmac('sha256',WA5_HMAC_SECRET).update(wa5Canonical(['WA5_HTTP_V1','POST',route,WA5_ACCOUNT_ID,WA5_REQUESTED_BY,timestamp,nonce,createHash('sha256').update(body).digest('hex')])).digest('hex');
  let response:Response;
  try{response=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json','x-wa5-timestamp':timestamp,'x-wa5-nonce':nonce,'x-wa5-signature':signature},body,cache:'no-store',redirect:'error',signal:AbortSignal.timeout(20000)});}
  catch{throw Error('WA_OPERATIONS_UNAVAILABLE');}
  if(!response.ok){
    const failure=await response.json().catch(()=>null);
    const code=failure?.code;
    throw Error(['WHATSAPP_PAIRING_REQUIRED','WHATSAPP_CAPTURE_NOT_CONNECTED'].includes(code)?code:'WA_OPERATIONS_UNAVAILABLE');
  }
  return response.json();
}
