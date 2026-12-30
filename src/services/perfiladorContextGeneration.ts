import {PERFILADOR_AI_SYSTEM_INSTRUCTION,buildPerfiladorAiGovernance,type PerfiladorAiContext} from './perfiladorAiGovernance';
import 'server-only';
import {createGoogleWebRuntime} from '@/lib/googleWebRuntime';
import {requestDiagnosticAi,requestGoogleModelWithFailover} from '@/lib/diagnosticAiTransport';
/** Existing connected Google transports. Optional bounded failover also supports the configured server API connection. */
export async function generatePerfiladorContext(parts:unknown[],options:{resilient?:boolean;visual?:boolean;preferredModel?:string;fetcher?:typeof fetch;signal?:AbortSignal;checkpoint?:()=>Promise<void>;validateText?:(text:string)=>void;governanceContext?:PerfiladorAiContext;outputSchema?:Record<string,unknown>;maxModelRequests?:number}={}){
 if(options.signal?.aborted)throw new DOMException('Cancelled','AbortError');
 if(options.maxModelRequests!==undefined&&(!options.resilient||!Number.isSafeInteger(options.maxModelRequests)||options.maxModelRequests<1||options.maxModelRequests>8))throw Error('PERFILADOR_AI_REQUEST_BUDGET_INVALID');
 const parse=(data:any)=>{const candidate=data.candidates?.[0];if(!candidate||candidate.finishReason!=='STOP')throw Error('PERFILADOR_AI_OUTPUT_INCOMPLETE');const text=(candidate.content?.parts??[]).filter((p:any)=>typeof p.text==='string'&&!p.thought).map((p:any)=>p.text).join('').trim();if(!text||Buffer.byteLength(text,'utf8')>256*1024)throw Error('PERFILADOR_AI_OUTPUT_INVALID');return text;};
 const body={systemInstruction:{parts:[{text:PERFILADOR_AI_SYSTEM_INSTRUCTION}]},contents:[{role:'user',parts}],generationConfig:{temperature:0.2,responseMimeType:'application/json',maxOutputTokens:8192,thinkingConfig:{thinkingLevel:'LOW'},...(options.outputSchema?{responseSchema:options.outputSchema}:{})}};
 if(options.resilient){
  const key=process.env.GEMINI_API_KEY?.trim(),model=(options.preferredModel?.trim()||(options.visual?(process.env.PERFILADOR_VISUAL_MODEL?.trim()||process.env.PERFILADOR_TEMPORAL_MODEL?.trim()||'gemini-3.5-flash'):(process.env.PERFILADOR_CONTEXT_MODEL?.trim()||'gemini-3.1-flash-lite'))).replace(/^models\//,''),deadline=Date.now()+90000;
  const providerAttempts:Array<{provider:string;model:string;httpStatus:number;category:string;validationCode?:string}>=[];
  const invoke=async(endpoint:string,headers:Record<string,string>,provider:string,duration:number)=>{
   // Reserve a native request for the independently configured Cloud transport.
   // Exhausting both slots on Developer API models made Cloud recovery unreachable.
   const remainingAttempts=options.maxModelRequests===undefined?undefined:Math.max(0,options.maxModelRequests-providerAttempts.length);
   const maximumAttempts=provider==='GoogleGenerativeLanguage'&&remainingAttempts!==undefined&&remainingAttempts>1&&process.env.GCP_PROJECT_ID?.trim()?remainingAttempts-1:remainingAttempts;if(maximumAttempts===0)throw Object.assign(Error('GOOGLE_AI_UNAVAILABLE'),{attempts:providerAttempts});
   const generated=await requestGoogleModelWithFailover({endpoint,model,headers,body,...(maximumAttempts===undefined?{}:{maximumAttempts}),signal:options.signal,checkpoint:options.checkpoint,deadlineMs:duration,...(options.maxModelRequests!==undefined&&options.maxModelRequests<=2?{attemptTimeoutMs:40000}:{}),validate:async response=>{const text=parse(await response.json());options.validateText?.(text);}},options.fetcher);
   return {text:parse(await generated.response.json()),model:generated.model,provider,governance:buildPerfiladorAiGovernance(body,provider,generated.model,options.governanceContext),providerAttempts:[...providerAttempts,...(generated.attempts??[]).map(attempt=>({provider,...attempt}))]};
  };
  let primaryError:unknown;
  // An explicitly configured Cloud service identity is the production route.
  // Keep both native attempts available there instead of spending one on the
  // separate Developer API connection before every saved-context analysis.
  const explicitCloud=!!process.env.GCP_PROJECT_ID?.trim()&&!!process.env.GCP_CLIENT_EMAIL?.trim()&&!!process.env.GCP_PRIVATE_KEY?.trim();
  if(key&&!explicitCloud){try{return await invoke('https://generativelanguage.googleapis.com/v1beta/models/'+model+':generateContent',{'Content-Type':'application/json','x-goog-api-key':key},'GoogleGenerativeLanguage',options.maxModelRequests===2?85000:45000);}catch(error){
   const attempts=(error as any)?.attempts;
   if(options.signal?.aborted||!(error instanceof Error)||error.message!=='GOOGLE_AI_UNAVAILABLE'||!Array.isArray(attempts)||!attempts.length||attempts.some(attempt=>attempt.category==='REJECTED'))throw error;
   primaryError=error;providerAttempts.push(...attempts.map(attempt=>({provider:'GoogleGenerativeLanguage',model:attempt.model,httpStatus:attempt.httpStatus,category:attempt.category,...(attempt.validationCode?{validationCode:attempt.validationCode}:{})})));
  }}
  if(options.maxModelRequests!==undefined&&providerAttempts.length>=options.maxModelRequests)throw primaryError??Error('GOOGLE_AI_UNAVAILABLE');
  // Capacity/timeouts may use the already configured Cloud connection. An
  // authorization denial is terminal; the request never chooses credentials.
  if(options.signal?.aborted)throw new DOMException('Cancelled','AbortError');await options.checkpoint?.();
  const remaining=deadline-Date.now();if(remaining<2000)throw primaryError??Error('GOOGLE_AI_UNAVAILABLE');
  try{
   const runtime=createGoogleWebRuntime();let timer:ReturnType<typeof setTimeout>|undefined,abort:(()=>void)|undefined;
   const token=await Promise.race([runtime.auth.getAccessToken(),new Promise<never>((_resolve,reject)=>{timer=setTimeout(()=>reject(Error('PERFILADOR_AI_AUTH_UNAVAILABLE')),Math.min(10000,remaining-1000));abort=()=>reject(new DOMException('Cancelled','AbortError'));options.signal?.addEventListener('abort',abort,{once:true});})]).finally(()=>{clearTimeout(timer);if(abort)options.signal?.removeEventListener('abort',abort);});
   if(!token)throw Error('PERFILADOR_AI_AUTH_UNAVAILABLE');if(options.signal?.aborted)throw new DOMException('Cancelled','AbortError');await options.checkpoint?.();
   const duration=deadline-Date.now()-500;if(duration<1000)throw Error('GOOGLE_AI_UNAVAILABLE');
   return await invoke('https://aiplatform.googleapis.com/v1/projects/'+runtime.project+'/locations/global/publishers/google/models/'+model+':generateContent',{'Content-Type':'application/json',Authorization:'Bearer '+token},'VertexAI_GLOBAL',duration);
  }catch(error){if(options.signal?.aborted||error instanceof Error&&/^PROJECT_ACCESS|^TEMPORAL_ACCESS|^CLASSIFICATION_|^FLOW_|^CIFA_|^MULTIMODAL_|^PERFILADOR_TASK_CONTEXT_CHANGED/.test(error.message))throw error;if(primaryError)throw Object.assign(Error('GOOGLE_AI_UNAVAILABLE'),{attempts:[...providerAttempts,...((error as any)?.attempts?.map((attempt:any)=>({provider:'VertexAI_GLOBAL',...attempt}))??[{provider:'VertexAI_GLOBAL',model,httpStatus:0,category:'CONNECTION_UNAVAILABLE'}])]});throw error;}
 }
 const runtime=createGoogleWebRuntime(),token=await runtime.auth.getAccessToken();if(!token)throw Error('PERFILADOR_AI_AUTH_UNAVAILABLE');
 const generated=await requestDiagnosticAi({project:runtime.project,model:runtime.model,token,deadlineMs:150000,checkpoint:options.checkpoint||(async()=>{}),body});
 return {text:parse(await generated.response.json()),model:generated.model,provider:'VertexAI_GLOBAL',providerAttempts:[],governance:buildPerfiladorAiGovernance(body,'VertexAI_GLOBAL',generated.model,options.governanceContext)};
}
