import 'server-only';
import {createHash,createHmac,randomUUID} from 'node:crypto';

export const WA5_ROUTE='/v1/wa5/curate-tasking';
export const WA5_TIMEOUT_MS=12_000;
const MAX_BYTES=16*1024*1024;
type Json=null|boolean|number|string|Json[]|{[key:string]:Json};
export type Wa5Tasking={schema:'INTELLIGENCE_TASKING_V1';tasking_id:string;scope_tags:string[];date_from:string;date_to:string;municipio_key:string|null;colonia:string|null;event_keywords:string[];include_pending:false};
export type Wa5Gap={code:string;count?:number;message:string;source?:'WA5';reason?:string};
export type Wa5Evidence={evidence_ref:string;source_class:string;review_state:'REVIEWED';eligible_for_exploitation:true;source_reliability:'A'|'B'|'C'|'X';handling_code:number;scope_tags:string[];[key:string]:Json};
export type Wa5DocA={tasking:Record<string,Json>;curated_evidence:Wa5Evidence[];intelligence_gaps:Wa5Gap[];technical_annex_ref:string};
export type Wa5DocB=Record<string,Json>&{export_id:string;doc_a_sha256:string;doc_b_sha256:string;included_report_ids:string[]};
export type Wa5Result={status:'AVAILABLE';docA:Wa5DocA;technicalAnnex:Wa5DocB}|{status:'NOT_CONFIGURED'|'API_UNAVAILABLE';intelligence_gaps:Wa5Gap[]};
export type Wa5ClientDependencies={environment?:NodeJS.ProcessEnv;fetcher?:typeof fetch;now?:()=>number;nonce?:()=>string};
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
const hash=(v:string)=>createHash('sha256').update(v,'utf8').digest('hex');
// Exact WA-1 canonical JSON algorithm used by WA-5 signRequest; no locale ordering.
export function wa5Canonical(value:unknown):string {
 if(value===undefined)return 'null';
 if(value===null||typeof value!=='object')return JSON.stringify(value);
 if(Array.isArray(value))return '['+value.map(wa5Canonical).join(',')+']';
 return '{'+Object.keys(value).filter(k=>(value as Record<string,unknown>)[k]!==undefined).sort().map(k=>JSON.stringify(k)+':'+wa5Canonical((value as Record<string,unknown>)[k])).join(',')+'}';
}
export function signWa5Request(secret:string,input:{accountId:string;requestedBy:string;timestamp:string;nonce:string;body:string}) {
 return createHmac('sha256',secret).update(wa5Canonical(['WA5_HTTP_V1','POST',WA5_ROUTE,input.accountId,input.requestedBy,input.timestamp,input.nonce,hash(input.body)])).digest('hex');
}
export function wa5Gap(reason:string):Extract<Wa5Result,{status:'NOT_CONFIGURED'|'API_UNAVAILABLE'}> {
 return {status:reason==='NOT_CONFIGURED'?'NOT_CONFIGURED':'API_UNAVAILABLE',intelligence_gaps:[{source:'WA5',code:reason==='NOT_CONFIGURED'?'NOT_CONFIGURED':'API_UNAVAILABLE',reason,message:reason==='NOT_CONFIGURED'?'La fuente operativa WA no está configurada para este proceso.':'No se incorporaron reportes WA en esta ejecución. La indisponibilidad no demuestra ausencia de antecedentes.'}]};
}
function record(v:unknown):v is Record<string,any>{return !!v&&typeof v==='object'&&!Array.isArray(v);}
function date(v:unknown):v is string {if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(v))return false;const d=new Date(v+'T00:00:00Z');return Number.isFinite(+d)&&d.toISOString().slice(0,10)===v;}
const normalize=(v:string)=>v.normalize('NFKD').replace(/\p{M}/gu,'').replace(/[\u200B-\u200F\u202A-\u202E\u2060\uFEFF]/g,'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim().replace(/\s+/g,' ');
function terms(v:unknown,max:number,required=false):string[]{if(v===undefined&&!required)return [];if(!Array.isArray(v)||v.length>20||v.some(x=>typeof x!=='string'||!x.trim()||x.length>max||/[\x00-\x1f\x7f]/.test(x)||!normalize(x)))throw Error('INVALID_TASKING');return [...new Set(v.map(normalize))].sort();}
export function buildWa5Tasking(active:unknown):Wa5Tasking {
 if(!record(active)||active.schema!=='INTELLIGENCE_TASKING_V1'||typeof active.tasking_id!=='string'||! /^[A-Za-z0-9][A-Za-z0-9_.:-]{0,99}$/.test(active.tasking_id)||!date(active.date_from)||!date(active.date_to)||active.date_from>active.date_to)throw Error('INVALID_TASKING');
 const territorial=(v:unknown)=>{if(v==null)return null;if(typeof v!=='string'||!v.trim()||v.length>120||/[\x00-\x1f\x7f]/.test(v)||!normalize(v))throw Error('INVALID_TASKING');return normalize(v);};
 return {schema:'INTELLIGENCE_TASKING_V1',tasking_id:active.tasking_id,scope_tags:terms(active.scope_tags,40,true),date_from:active.date_from,date_to:active.date_to,municipio_key:territorial(active.municipio_key),colonia:territorial(active.colonia),event_keywords:terms(active.event_keywords,120),include_pending:false};
}
const only=(v:Record<string,unknown>,keys:string[])=>Object.keys(v).every(k=>keys.includes(k));
function noTechnicalText(v:unknown):boolean {
 if(typeof v==='string')return !/(?:\b[a-f0-9]{64,}\b|[A-Za-z]:[\\/]|(?:^|\s)(?:\/opt\/|\/var\/|\.\.?\/|src\/|scripts\/|infrastructure\/)|[{}])/i.test(v);
 if(Array.isArray(v))return v.every(noTechnicalText);
 return !record(v)||Object.values(v).every(noTechnicalText);
}
export function parseWa5Response(value:unknown,tasking:Wa5Tasking):{docA:Wa5DocA;technicalAnnex:Wa5DocB} {
 if(!record(value)||!only(value,['doc_a','doc_b']))throw Error('INVALID_RESPONSE');
 const a=value.doc_a,b=value.doc_b;
 if(!record(a)||!only(a,['tasking','curated_evidence','intelligence_gaps','technical_annex_ref'])||!record(a.tasking)||!only(a.tasking,['schema','tasking_id','scope_tags','date_from','date_to','municipio_key','colonia','event_keywords','include_pending'])||!Array.isArray(a.curated_evidence)||a.curated_evidence.length>5000||!Array.isArray(a.intelligence_gaps)||a.intelligence_gaps.length>100||!noTechnicalText(a))throw Error('INVALID_RESPONSE');
 const t=a.tasking,strings=(v:unknown)=>Array.isArray(v)&&v.length<=20&&v.every(x=>typeof x==='string');
 if(t.schema!=='INTELLIGENCE_TASKING_V1'||typeof t.tasking_id!=='string'||!strings(t.scope_tags)||!strings(t.event_keywords)||t.date_from!==tasking.date_from||t.date_to!==tasking.date_to||t.include_pending!==false||[t.municipio_key,t.colonia].some(v=>v!==null&&typeof v!=='string'))throw Error('INVALID_RESPONSE');
 const fields=['evidence_ref','source_class','review_state','eligible_for_exploitation','source_reliability','handling_code','scope_tags','municipio','colonia','ubicacion','tipo_evento','fecha_hecho','hora_hecho','hora_ambigua','summary'];
 for(const r of a.curated_evidence){if(!record(r)||!only(r,fields)||!uuid.test(r.evidence_ref)||r.source_class!=='REPORTE_OPERATIVO_WA_NO_VALIDADO'||r.review_state!=='REVIEWED'||r.eligible_for_exploitation!==true||!['A','B','C','X'].includes(r.source_reliability)||!Number.isInteger(r.handling_code)||r.handling_code<1||r.handling_code>5||!Array.isArray(r.scope_tags)||r.scope_tags.some((t:unknown)=>typeof t!=='string')||!date(r.fecha_hecho)||r.fecha_hecho<'2015-01-01'||r.fecha_hecho<tasking.date_from||r.fecha_hecho>tasking.date_to||typeof r.summary!=='string'||typeof r.hora_ambigua!=='boolean')throw Error('INVALID_RESPONSE');
 for(const f of ['municipio','colonia','ubicacion','tipo_evento','hora_hecho'])if(r[f]!==null&&typeof r[f]!=='string')throw Error('INVALID_RESPONSE');}
 if(new Set(a.curated_evidence.map((r:Wa5Evidence)=>r.evidence_ref)).size!==a.curated_evidence.length)throw Error('INVALID_RESPONSE');
 for(const g of a.intelligence_gaps)if(!record(g)||!only(g,['code','count','message'])||typeof g.code!=='string'||typeof g.message!=='string'||(g.count!==undefined&&(!Number.isSafeInteger(g.count)||g.count<0)))throw Error('INVALID_RESPONSE');
 if(!record(b)||!uuid.test(b.export_id)||a.technical_annex_ref!=='wa5-export:'+b.export_id||!record(b.tasking)||wa5Canonical(b.tasking)!==wa5Canonical(tasking)||!Array.isArray(b.included_report_ids)||wa5Canonical(b.included_report_ids)!==wa5Canonical(a.curated_evidence.map((r:Wa5Evidence)=>r.evidence_ref))||!Array.isArray(b.source_groups)||!Array.isArray(b.review_states)||!record(b.excluded_records_by_code)||b.hash_contract!=='SHA256_CANONICAL_JSON_UTF8_DOC_B_OMIT_SELF_V1'||!/^[a-f0-9]{64}$/.test(b.doc_a_sha256??'')||!/^[a-f0-9]{64}$/.test(b.doc_b_sha256??''))throw Error('INVALID_RESPONSE');
 const {doc_b_sha256,...body}=b;
 if(hash(wa5Canonical(a))!==b.doc_a_sha256||hash(wa5Canonical(body))!==doc_b_sha256)throw Error('INVALID_RESPONSE');
 return {docA:a as Wa5DocA,technicalAnnex:b as Wa5DocB};
}
async function boundedJson(response:Response,signal:AbortSignal):Promise<unknown>{
 if(!/^application\/json(?:;|$)/i.test(response.headers.get('content-type')??'')||Number(response.headers.get('content-length'))>MAX_BYTES||!response.body)throw Error('INVALID_RESPONSE');
 const reader=response.body.getReader(),parts:Uint8Array[]=[];let bytes=0;
 const abort=()=>{void reader.cancel().catch(()=>{});};signal.addEventListener('abort',abort,{once:true});
 try{for(;;){const item=await reader.read();if(item.done)break;bytes+=item.value.length;if(bytes>MAX_BYTES)throw Error('INVALID_RESPONSE');parts.push(item.value);}try{return JSON.parse(Buffer.concat(parts).toString('utf8'));}catch{throw Error('INVALID_RESPONSE');}}finally{signal.removeEventListener('abort',abort);await reader.cancel().catch(()=>{});reader.releaseLock();}
}
export async function wa5Client(activeTasking:unknown,deps:Wa5ClientDependencies={},signal?:AbortSignal):Promise<Wa5Result>{
 const env=deps.environment??process.env,values=[env.WA5_BRIDGE_URL,env.WA5_HMAC_SECRET,env.WA5_ACCOUNT_ID,env.WA5_REQUESTED_BY];
 if(values.some(v=>!v?.trim()))return wa5Gap('NOT_CONFIGURED');
 let config:{url:URL;secret:string;accountId:string;requestedBy:string};
 try{const [url,secret,accountId,requestedBy]=values.map(v=>v!.trim()),u=new URL(url);if(u.pathname!==WA5_ROUTE||u.search||u.hash||u.username||u.password||!(u.protocol==='https:'||u.protocol==='http:'&&u.hostname==='127.0.0.1'&&u.port==='8789')||!uuid.test(accountId)||!/^[A-Za-z0-9_.:@-]{1,160}$/.test(requestedBy)||!/^[A-Za-z0-9_-]{43,128}$/.test(secret))throw Error();config={url:u,secret,accountId,requestedBy};}catch{return wa5Gap('INVALID_CONFIGURATION');}
 let tasking:Wa5Tasking;try{tasking=buildWa5Tasking(activeTasking);}catch{return wa5Gap('TASKING_UNAVAILABLE');}
 if(signal?.aborted)return wa5Gap('CANCELLED');
 const controller=new AbortController();let timedOut=false;
 const cancel=()=>controller.abort();signal?.addEventListener('abort',cancel,{once:true});
 let timer:ReturnType<typeof setTimeout>|undefined;
 try{
 const body=JSON.stringify(tasking),timestamp=String((deps.now??Date.now)()),nonce=(deps.nonce??randomUUID)();
 if(!/^\d{13}$/.test(timestamp)||!/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(nonce))return wa5Gap('INVALID_REQUEST');
 const signature=signWa5Request(config.secret,{accountId:config.accountId,requestedBy:config.requestedBy,timestamp,nonce,body});
 const response=await Promise.race([
 (async()=>{const r=await(deps.fetcher??fetch)(config.url.href,{method:'POST',headers:{'Content-Type':'application/json','x-wa5-timestamp':timestamp,'x-wa5-nonce':nonce,'x-wa5-signature':signature},body,signal:controller.signal,cache:'no-store',redirect:'error'});if(!r.ok){await r.body?.cancel().catch(()=>{});throw Error(r.status===401?'HTTP_401':r.status===403?'HTTP_403':'HTTP_ERROR');}return parseWa5Response(await boundedJson(r,controller.signal),tasking);})(),
 new Promise<never>((_,reject)=>{timer=setTimeout(()=>{timedOut=true;controller.abort();reject(Error('TIMEOUT'));},WA5_TIMEOUT_MS);})]);
 return {status:'AVAILABLE',...response};
 }catch(e){const code=e instanceof Error?e.message:'';return wa5Gap(timedOut?'TIMEOUT':signal?.aborted?'CANCELLED':['HTTP_401','HTTP_403','HTTP_ERROR','INVALID_RESPONSE'].includes(code)?code:'NETWORK_ERROR');}
 finally{clearTimeout(timer);signal?.removeEventListener('abort',cancel);}
}
