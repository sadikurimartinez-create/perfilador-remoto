import {parseIncidenceCrossRequest,type IncidenceCrossRequest,type IncidenceCrossResult} from './incidenceCross';
export async function queryPandillasIncidence(request:IncidenceCrossRequest,signal?:AbortSignal):Promise<IncidenceCrossResult>{
 const input=parseIncidenceCrossRequest(request);
 const controller=new AbortController();
 const cancel=()=>controller.abort();signal?.addEventListener('abort',cancel,{once:true});if(signal?.aborted)cancel();
 const timeout=setTimeout(cancel,35000);
 try{
 const response=await fetch('/api/pandillas/incidence-crosses',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify(input),signal:controller.signal});
 const result=await response.json();if(!response.ok)throw Error(typeof result.error==='string'?result.error:'INCIDENCE_CROSS_UNAVAILABLE');
 if(!['SUCCESS','EMPTY','NO_GEOGRAPHY','UNAVAILABLE'].includes(result.status)||JSON.stringify(parseIncidenceCrossRequest(result.request))!==JSON.stringify(input)||result.attribution!=='NOT_PERFORMED'||!Array.isArray(result.targets)||!Array.isArray(result.limitations))throw Error('INCIDENCE_CROSS_RESPONSE_INVALID');
 return result;
 }finally{clearTimeout(timeout);signal?.removeEventListener('abort',cancel);}
}
