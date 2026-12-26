import 'server-only';
import {googleApiFailureDiagnostic} from './googleApiFailureDiagnostic';
/** Short connected Google requests reuse their authorized connection and reserve
 * time for another model. The caller validates semantics before success. */
export async function requestGoogleModelWithFailover(input:{endpoint:string;model:string;headers:Record<string,string>;body:unknown;checkpoint?:()=>Promise<void>;signal?:AbortSignal;deadlineMs?:number;maximumAttempts?:number;attemptTimeoutMs?:number;validate?:(response:Response)=>Promise<void>},fetcher:typeof fetch=fetch,wait:(ms:number)=>Promise<void>=ms=>new Promise(resolve=>setTimeout(resolve,ms))){
 const url=new URL(input.endpoint);
 if(url.protocol!=='https:'||url.search||url.hash||!(/^(generativelanguage\.googleapis\.com|(?:[a-z0-9-]+-)?aiplatform\.googleapis\.com)$/.test(url.hostname)))throw Error('GOOGLE_AI_CONNECTION_INVALID');
 const models=[...new Set([input.model,...(process.env.PERFILADOR_AI_ALTERNATE_MODELS??'gemini-3.1-flash-lite,gemini-3.5-flash').split(',').map(s=>s.trim()).filter(Boolean)])].slice(0,3);
 if(models.some(model=>!/^[A-Za-z0-9_.-]+$/.test(model))||!url.pathname.endsWith('/models/'+input.model+':generateContent'))throw Error('GOOGLE_AI_MODEL_INVALID');
 const deadline=Date.now()+Math.max(1000,Math.min(90000,input.deadlineMs??45000)),plan=[...models,models[models.length-1]].slice(0,input.maximumAttempts===undefined?4:Math.max(1,Math.min(4,Math.floor(input.maximumAttempts)))),attempts:Array<{model:string;httpStatus:number;category:string;validationCode?:string;apiFailure?:Awaited<ReturnType<typeof googleApiFailureDiagnostic>>}>=[];
 for(let i=0;i<plan.length;i++){
  if(input.signal?.aborted)throw new DOMException('Cancelled','AbortError');
  if(Date.now()+1000>=deadline)break;
  await input.checkpoint?.();
  const model=plan[i],endpoint=input.endpoint.slice(0,-(input.model+':generateContent').length)+model+':generateContent';
  let retry=true,checkpointFailed=false;
  try{
   const timeout=AbortSignal.timeout(Math.max(1,Math.min(Math.max(1000,Math.min(45000,input.attemptTimeoutMs??25000)),deadline-Date.now()))),signal=input.signal?AbortSignal.any([input.signal,timeout]):timeout;
   const response=await fetcher(endpoint,{method:'POST',headers:input.headers,body:JSON.stringify(input.body),cache:'no-store',redirect:'error',signal});
   if(response.ok){
    try{await input.validate?.(response.clone());}catch(error){const code=error instanceof Error?error.message:'';attempts.push({model,httpStatus:200,category:'INVALID_RESPONSE',...(/^(?:FLOW_|PERFILADOR_AI_|MULTIMODAL_|CLASSIFICATION_|CIFA_|TEMPORAL_)[A-Z_]{1,70}$/.test(code)?{validationCode:code}:{})});throw Error('GOOGLE_AI_INVALID_RESPONSE');}
    try{await input.checkpoint?.();}catch(error){checkpointFailed=true;throw error;}
    attempts.push({model,httpStatus:response.status,category:'SUCCESS'});
    return {response,model,attempts};
   }
   retry=[408,429,500,502,503,504,404].includes(response.status);const secrets=Object.values(input.headers).flatMap(v=>[v,...v.startsWith('Bearer ')?[v.slice(7)]:[]]);const apiFailure=await googleApiFailureDiagnostic(response,secrets);attempts.push({model,httpStatus:response.status,category:retry?'TRANSIENT':'REJECTED',apiFailure});
  }catch(error){
   if(checkpointFailed)throw error;
   if(input.signal?.aborted)throw error;
   if(error instanceof Error&&/^TEMPORAL_ACCESS|^PROJECT_ACCESS|^GOOGLE_AI_CONNECTION|^CLASSIFICATION_INPUT_CHANGED|^CLASSIFICATION_ACCESS_CHANGED/.test(error.message))throw error;
   if(!(error instanceof Error&&error.message==='GOOGLE_AI_INVALID_RESPONSE')){attempts.push({model,httpStatus:0,category:'NETWORK_OR_TIMEOUT'});
    // A transport timeout says nothing about model capacity. Retry the same
    // preferred model once only when a further request remains for an alternate.
    // With a two-request budget, preserve the second slot for the fallback.
    if(i===0&&plan.length>2){const count=plan.length;plan.splice(1,0,model);plan.length=count;}
   }
  }
  if(!retry)break;
  if(i<plan.length-1&&Date.now()+1000<deadline)await wait(500);
 }
 throw Object.assign(Error('GOOGLE_AI_UNAVAILABLE'),{attempts});
}
export interface DiagnosticAiAttempt {model:string;httpStatus:number;category:'QUOTA_LIMIT'|'SHARED_CAPACITY'|'PROVIDER_ERROR'|'TIMEOUT'|'NETWORK';retryAfterSeconds:number}
export class DiagnosticAiUnavailableError extends Error {
 constructor(code:string,public readonly attempts:DiagnosticAiAttempt[]){super(code);this.name='DiagnosticAiUnavailableError';}
}
/** Same Google Cloud project and identity; only the model changes on transient capacity failures. */
export async function requestDiagnosticAi(input:{project:string;model:string;token:string;body:unknown;checkpoint:()=>Promise<void>;deadlineMs?:number},fetcher:typeof fetch=fetch,wait:(ms:number)=>Promise<void>=ms=>new Promise(resolve=>setTimeout(resolve,ms))){
 const preferred=(process.env.PANDILLAS_NARRATIVE_MODEL?.trim()||input.model).replace(/^models\//,'');
 const alternatives=(process.env.PANDILLAS_NARRATIVE_ALTERNATE_MODELS??'gemini-3.5-flash,gemini-3.1-flash-lite').split(',').map(m=>m.trim()).filter(Boolean);
 const models=[...new Set([preferred,...alternatives])].slice(0,3);
 if(models.some(m=>!/^[A-Za-z0-9_.-]+$/.test(m)))throw Error('POLYGON_NARRATIVE_MODEL_INVALID');
 // Reserve time for another authorized model when the first stalls.
 const duration=input.deadlineMs===undefined?240000:Math.max(1000,Math.min(240000,input.deadlineMs));
 const plan=[...models,models[0]],deadline=Date.now()+duration,attempts:DiagnosticAiAttempt[]=[];let last='POLYGON_NARRATIVE_TIMEOUT';
 for(let attempt=0;attempt<plan.length;attempt++){
  const remaining=deadline-Date.now();if(remaining<5000)break;
  await input.checkpoint();
  let retryAfter=0;
  try{
   const model=plan[attempt],response=await fetcher(`https://aiplatform.googleapis.com/v1/projects/${input.project}/locations/global/publishers/google/models/${model}:generateContent`,{method:'POST',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(Math.min(remaining,attempt===0?130000:70000)),headers:{Authorization:`Bearer ${input.token}`,'Content-Type':'application/json','x-goog-user-project':input.project},body:JSON.stringify(input.body)});
   if(response.ok)return {response,model};
   last='POLYGON_NARRATIVE_HTTP_'+response.status;
   const header=response.headers.get('retry-after');if(header){const seconds=Number(header);retryAfter=Number.isFinite(seconds)?seconds*1000:Date.parse(header)-Date.now();}
   const detail=await response.json().catch(()=>null),message=typeof detail?.error?.message==='string'?detail.error.message:'';
   // Persist only an allowlisted classification. Never store provider text, prompts or credentials.
   attempts.push({model,httpStatus:response.status,category:/quota exceeded|quota.*limit|per.minute|per.day/i.test(message)?'QUOTA_LIMIT':response.status===429?'SHARED_CAPACITY':'PROVIDER_ERROR',retryAfterSeconds:Math.max(0,Math.min(60,Math.ceil(retryAfter/1000)))||0});
   if(![408,429,500,502,503,504,404].includes(response.status))throw new DiagnosticAiUnavailableError(last,attempts);
  }catch(error){
   if(error instanceof Error&&/^POLYGON_/.test(error.message))throw error;
   const timedOut=error instanceof Error&&['TimeoutError','AbortError'].includes(error.name);
   last=timedOut?'POLYGON_NARRATIVE_TIMEOUT':'POLYGON_NARRATIVE_NETWORK';
   attempts.push({model:plan[attempt],httpStatus:0,category:timedOut?'TIMEOUT':'NETWORK',retryAfterSeconds:0});
  }
  if(attempt<plan.length-1){await input.checkpoint();const delay=Math.min(60000,Math.max(5000*2**attempt,retryAfter));if(Date.now()+delay+5000>=deadline)break;await wait(delay);}
 }
 throw new DiagnosticAiUnavailableError(last,attempts);
}
