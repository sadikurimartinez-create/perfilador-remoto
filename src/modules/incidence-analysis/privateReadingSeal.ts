import 'server-only';
import {createHmac,timingSafeEqual} from 'crypto';
import {AnalysisError} from './model';
function secret(){const value=process.env.MINING_CACHE_SEAL_SECRET||process.env.FIREBASE_ADMIN_PRIVATE_KEY;if(!value?.trim())throw new AnalysisError('ANALYSIS_PROCESSING_NOT_CONFIGURED',503);return value.trim().replace(/\\n/g,'\n').replace(/\r\n/g,'\n');}
const signature=(owner:string,id:string,key:string,payload:unknown)=>createHmac('sha256',secret()).update(JSON.stringify(['MINING_PRIVATE_READING_SEAL_V1',owner,id,key,payload])).digest('hex');
/** A user-uploaded JSON file cannot impersonate an internal processing receipt. */
export function sealPrivateReading(owner:string,id:string,key:string,payload:unknown){return Buffer.from(JSON.stringify({version:'MINING_PRIVATE_READING_SEAL_V1',payload,signature:signature(owner,id,key,JSON.parse(JSON.stringify(payload)))}));}
export function openPrivateReading(owner:string,id:string,key:string,content:Buffer):any|null{let value:any;try{value=JSON.parse(content.toString('utf8'));}catch{return null;}if(value?.version!=='MINING_PRIVATE_READING_SEAL_V1'||typeof value.signature!=='string'||!/^[a-f0-9]{64}$/.test(value.signature))return null;const expected=signature(owner,id,key,value.payload);return timingSafeEqual(Buffer.from(expected,'hex'),Buffer.from(value.signature,'hex'))?value.payload:null;}
