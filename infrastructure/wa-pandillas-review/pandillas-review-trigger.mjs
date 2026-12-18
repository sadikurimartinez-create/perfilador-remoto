import fs from 'node:fs';
import {createHash,createHmac,randomUUID} from 'node:crypto';
import {loadPrivateKeys,loadRuntimeConfig} from '../src/wa1/secrets.mjs';
// Install in the collector's scripts/ directory. No credentials are copied to Vercel.
const env=new URL('../.env',import.meta.url);if(fs.existsSync(env))process.loadEnvFile(env);
const emit=value=>process.stdout.write(JSON.stringify({...value,secretsPrinted:false})+'\n');
async function main(){
 if(!process.argv.includes('--live'))throw Error('EXPLICIT_LIVE_REQUIRED');
 const config=loadRuntimeConfig(loadPrivateKeys()),bridge=config.wa5;
 if(!bridge?.hmacSecret||!bridge.accountId)throw Error('REVIEW_TRIGGER_NOT_CONFIGURED');
 const route='/api/pandillas/whatsapp-review/worker',url='https://perfilador-remoto.vercel.app'+route;
 const once=process.argv.includes('--daily');
 for(let i=0;i<(once?1:20);i++){
  const body=JSON.stringify({mode:process.argv.includes('--manual')&&i===0?'RUN':'TICK'});
  const timestamp=String(Date.now()),nonce=randomUUID();
  const signature=createHmac('sha256',bridge.hmacSecret).update(JSON.stringify(['PANDILLAS_WA_DAILY_V1','POST',route,bridge.accountId,timestamp,nonce,createHash('sha256').update(body).digest('hex')])).digest('hex');
  const response=await fetch(url,{method:'POST',redirect:'error',cache:'no-store',headers:{'Content-Type':'application/json','x-pandillas-wa-timestamp':timestamp,'x-pandillas-wa-nonce':nonce,'x-pandillas-wa-signature':signature},body,signal:AbortSignal.timeout(700000)});
  const result=await response.json();
  if(!response.ok){emit({status:'PANDILLAS_REVIEW_TRIGGER_REJECTED',httpStatus:response.status,code:/^[A-Z0-9_]+$/.test(result.error??'')?result.error:'REVIEW_TRIGGER_UNAVAILABLE'});process.exitCode=1;return;}
  emit({status:'PANDILLAS_REVIEW_TICK',result:result.status,...(result.runId?{runId:result.runId}:{}),...(result.errorCode?{code:result.errorCode}:{}),...Object.fromEntries(['messages','findings','pending'].filter(key=>Number.isSafeInteger(result[key])).map(key=>[key,result[key]]))});
  if(result.status!=='CONTINUE')return;
 }
}
main().catch(()=>{emit({status:'PANDILLAS_REVIEW_TRIGGER_UNAVAILABLE'});process.exitCode=1;});
