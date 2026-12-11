import 'server-only';
import {VertexAI} from '@google-cloud/vertexai';
import {GCP_PROJECT_ID,GCP_CLIENT_EMAIL,GCP_PRIVATE_KEY,GEMINI_MODEL} from '@/lib/geminiEnv';
import {AnalysisError} from './model';
import {safeFailureDetails} from './diagnostics';
export const INCIDENCE_VERTEX_LOCATION='global';
export const INCIDENCE_VERTEX_ENDPOINT='aiplatform.googleapis.com';
export async function generateIncidenceText(prompt:string,inline:{mimeType:string;data:string}[]=[],json=false,timeoutMs=145000){
  const timeout=Math.max(1,Math.min(145000,timeoutMs));
  const parts=[{text:prompt},...inline.map(inlineData=>({inlineData}))];
  const generationConfig={temperature:0.1,maxOutputTokens:10000,...(/^gemini-3(?:[.-]|$)/i.test(GEMINI_MODEL)?{thinkingConfig:{thinkingLevel:'LOW'}}:{}),...(json?{responseMimeType:'application/json'}:{})};
  let candidate;
  try{
    if(GCP_PRIVATE_KEY&&GCP_CLIENT_EMAIL){
      // Same project, credentials and model as before; route to the verified global endpoint.
      const vertex=new VertexAI({project:GCP_PROJECT_ID,location:INCIDENCE_VERTEX_LOCATION,apiEndpoint:INCIDENCE_VERTEX_ENDPOINT,googleAuthOptions:{credentials:{client_email:GCP_CLIENT_EMAIL,private_key:GCP_PRIVATE_KEY}}});
      candidate=(await vertex.getGenerativeModel({model:GEMINI_MODEL},{timeout}).generateContent({contents:[{role:'user',parts}],generationConfig})).response.candidates?.[0];
    }else{
      const key=process.env.GEMINI_API_KEY;if(!key)throw new AnalysisError('AI_NOT_CONFIGURED',503);
      const response=await fetch('https://generativelanguage.googleapis.com/v1beta/models/'+encodeURIComponent(GEMINI_MODEL)+':generateContent',{
        method:'POST',signal:AbortSignal.timeout(timeout),headers:{'Content-Type':'application/json','x-goog-api-key':key},
        body:JSON.stringify({contents:[{role:'user',parts}],generationConfig})});
      if(!response.ok)throw Object.assign(new Error('PROVIDER_HTTP_ERROR'),{status:response.status});
      candidate=(await response.json()).candidates?.[0];
    }
  }catch(error){
    if(error instanceof AnalysisError)throw error;
    const details=safeFailureDetails(error);
    const code=details.upstreamStatus===404?'AI_MODEL_UNAVAILABLE':[401,403].includes(details.upstreamStatus||0)?'AI_ACCESS_DENIED':details.upstreamStatus===429?'AI_CAPACITY_BUSY':details.kind==='TIMEOUT'?'AI_TIMEOUT':'AI_UNAVAILABLE';
    throw Object.assign(new AnalysisError(code,code==='AI_TIMEOUT'?504:code==='AI_CAPACITY_BUSY'?503:502),{cause:error});
  }
  if(candidate?.finishReason!=='STOP')throw new AnalysisError('AI_PLAN_INCOMPLETE',502);
  const text=(candidate.content?.parts||[]).filter((part:{thought?:boolean})=>!part.thought).map((part:{text?:string})=>part.text||'').join('').trim();
  if(!text||text.length>60000)throw new AnalysisError('AI_PLAN_INCOMPLETE',502);
  return {text,model:GEMINI_MODEL};
}
