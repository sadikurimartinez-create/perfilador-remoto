import 'server-only';
import {createGoogleWebRuntime} from '@/lib/googleWebRuntime';

/** A configured Cloud project owns the request. A legacy API key is used only
 * in environments without a Cloud project; denials never change authority. */
export async function requestExecutiveProgramAi(body:unknown,checkpoint:()=>Promise<void>,fetcher:typeof fetch=fetch,options:{deadline?:number;preferAlternate?:boolean;requestBudget?:{remaining:number};wait?:(ms:number)=>Promise<void>}={}){
 const key=process.env.GEMINI_API_KEY?.trim(),useCloud=!!process.env.GCP_PROJECT_ID?.trim(),model=(process.env.PANDILLAS_EXECUTIVE_MODEL?.trim()||'gemini-3.1-flash-lite').replace(/^models\//,''),budget=options.requestBudget??{remaining:2};
 const alternatives=(process.env.PANDILLAS_EXECUTIVE_ALTERNATE_MODELS??process.env.PERFILADOR_AI_ALTERNATE_MODELS??'gemini-3.1-flash-lite,gemini-3.5-flash').split(',').map(m=>m.trim().replace(/^models\//,'')).filter(Boolean),models=[...new Set([model,...alternatives])].slice(0,3);
 if(models.some(m=>!/^[A-Za-z0-9_.-]+$/.test(m)))throw Error('EXECUTIVE_PROGRAMS_INVALID');
 if(options.preferAlternate&&models.length>1)models.push(models.shift()!);
 const deadline=options.deadline??Date.now()+90000,wait=options.wait??(ms=>new Promise(resolve=>setTimeout(resolve,ms)));
 const cloud=async(selectedModel:string)=>{
  let timer:ReturnType<typeof setTimeout>|undefined;
  try{const runtime=createGoogleWebRuntime(),remaining=deadline-Date.now();if(remaining<1000)throw Error('EXECUTIVE_PROGRAMS_UNAVAILABLE');const token=await Promise.race([runtime.auth.getAccessToken(),new Promise<never>((_,reject)=>{timer=setTimeout(()=>reject(Error('EXECUTIVE_PROGRAMS_UNAVAILABLE')),Math.min(10000,remaining));})]);if(!token)throw Error('EXECUTIVE_PROGRAMS_UNAVAILABLE');return {endpoint:'https://aiplatform.googleapis.com/v1/projects/'+runtime.project+'/locations/global/publishers/google/models/'+selectedModel+':generateContent',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},provider:'VertexAI_GLOBAL',model:selectedModel};}
  finally{clearTimeout(timer);}
 };
 for(let attempt=0;attempt<2;attempt++){
  await checkpoint();if(budget.remaining<=0||deadline-Date.now()<1000)throw Error('EXECUTIVE_PROGRAMS_TIMEOUT');
  const alternate=models[Math.min(attempt,models.length-1)];
  let target:{endpoint:string;headers:Record<string,string>;provider:string;model:string}|undefined;
  if(useCloud){try{target=await cloud(alternate);}catch{console.warn('EXECUTIVE_PROGRAM_AI_AUTH_UNAVAILABLE',JSON.stringify({provider:'VertexAI_GLOBAL',model:alternate}));throw Error('EXECUTIVE_PROGRAMS_AUTH_UNAVAILABLE');}await checkpoint();}
  else if(key)target={endpoint:'https://generativelanguage.googleapis.com/v1beta/models/'+alternate+':generateContent',headers:{'Content-Type':'application/json','x-goog-api-key':key},provider:'GoogleGenerativeLanguage',model:alternate};
  else throw Error('EXECUTIVE_PROGRAMS_AUTH_UNAVAILABLE');
  const remaining=deadline-Date.now();if(remaining<1000)throw Error('EXECUTIVE_PROGRAMS_UNAVAILABLE');budget.remaining--;
  let response:Response;
  try{response=await fetcher(target.endpoint,{method:'POST',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(Math.min(remaining,40000)),headers:target.headers,body:JSON.stringify(body)});}
  catch{console.warn('EXECUTIVE_PROGRAM_AI_RETRY',JSON.stringify({model:target.model,provider:target.provider,httpStatus:0,attempt:attempt+1,category:'NETWORK_OR_TIMEOUT'}));if(budget.remaining<=0)throw Error('EXECUTIVE_PROGRAMS_TIMEOUT');continue;}
  if(response.ok){await checkpoint();return {response,model:target.model,provider:target.provider};}
  const status=response.status,transient=[408,429,500,502,503,504,404].includes(status),retry=response.headers.get('retry-after'),retryMs=retry?(Number.isFinite(Number(retry))?Number(retry)*1000:Date.parse(retry)-Date.now()):0;
  const detail=await response.json().catch(()=>null),reasons=(Array.isArray(detail?.error?.details)?detail.error.details:[]).map((row:any)=>row?.reason).filter((reason:unknown):reason is string=>typeof reason==='string'&&/^[A-Z0-9_]{1,100}$/.test(reason)).slice(0,5);
  console.warn('EXECUTIVE_PROGRAM_AI_RETRY',JSON.stringify({model:target.model,provider:target.provider,httpStatus:status,attempt:attempt+1,transient,reasons}));
  if(status===402||reasons.some((reason:string)=>/BILLING|PAYMENT|CREDIT_BALANCE/.test(reason)))throw Error('EXECUTIVE_PROGRAMS_BILLING_BLOCKED');
  if(status===401||status===403)throw Error('EXECUTIVE_PROGRAMS_CONNECTION_DENIED');
  if(!transient)throw Error('EXECUTIVE_PROGRAMS_PROVIDER_REJECTED');
  if(budget.remaining<=0)throw Error('EXECUTIVE_PROGRAMS_TEMPORARY_UNAVAILABLE');
  const delay=Math.max(1000,Math.min(5000,Number.isFinite(retryMs)?retryMs:0));if(Date.now()+delay+1000>=deadline)throw Error('EXECUTIVE_PROGRAMS_UNAVAILABLE');await checkpoint();await wait(delay);
 }
 throw Error('EXECUTIVE_PROGRAMS_UNAVAILABLE');
}
