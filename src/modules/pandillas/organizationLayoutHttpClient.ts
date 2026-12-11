/** Explicit local HTTP client; inert until supplied to the existing mount. */
import {validOrganizationTransportRequest,type OrganizationTransportHandler} from './organizationLayoutTransport';
export const ORGANIZATION_LAYOUT_HTTP_PATH='/api/pandillas/dossier/organization-layout';
export function createOrganizationLayoutHttpClient(deps:{origin:string;fetch:typeof fetch}):OrganizationTransportHandler {
 const origin=new URL(deps.origin);
 if(origin.origin!==deps.origin||origin.protocol!=='http:'||origin.hostname!=='127.0.0.1'||origin.username||origin.password||typeof deps.fetch!=='function')throw Error('ISOLATED_HTTP_TARGET_REJECTED');
 return createOrganizationHttpJsonClient(deps,ORGANIZATION_LAYOUT_HTTP_PATH,validOrganizationTransportRequest,(request:any,response:any)=>response?.operation===request.operation);
}
export function createOrganizationHttpJsonClient(deps:{origin:string;fetch:typeof fetch},path:string,valid:(body:any)=>boolean,resultValid:(request:any,result:any)=>boolean,errorCodes:readonly string[]=[]){
 async function json(response:Response){
  if(response.headers.get('content-type')?.split(';')[0].trim()!=='application/json'||response.redirected)throw Error('HTTP_BOUNDARY_REJECTED');
  const reader=response.body?.getReader();if(!reader)throw Error('HTTP_BODY_REJECTED');let bytes=0;const chunks:Uint8Array[]=[];
  while(true){const item=await reader.read();if(item.done)break;bytes+=item.value.length;if(bytes>256*1024){await reader.cancel();throw Error('HTTP_BODY_REJECTED');}chunks.push(item.value);}
  const joined=new Uint8Array(bytes);let offset=0;for(const part of chunks){joined.set(part,offset);offset+=part.length;}
  const body=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(joined));
  if(!response.ok){if(body&&Object.keys(body).join(',')==='status'&&errorCodes.includes(body.status))throw Object.assign(new Error('SELECTION_REJECTED'),{code:body.status});throw Error('HTTP_BOUNDARY_REJECTED');}return body;
 }
 return async(request:any,{signal}:{signal:AbortSignal})=>{
  if(!valid(request)||signal.aborted)throw Error('INVALID_REQUEST');
  const csrf=await json(await deps.fetch(deps.origin+path+'/csrf',
   {method:'GET',credentials:'same-origin',cache:'no-store',redirect:'error',signal,headers:{Accept:'application/json'}}));
  if(!csrf||Object.keys(csrf).join(',')!=='csrf'||typeof csrf.csrf!=='string'||csrf.csrf.length>256)throw Error('CSRF_RESPONSE_REJECTED');
  const response=await json(await deps.fetch(deps.origin+path,
   {method:'POST',credentials:'same-origin',cache:'no-store',redirect:'error',signal,
    headers:{'Content-Type':'application/json',Accept:'application/json','X-Organization-CSRF':csrf.csrf},body:JSON.stringify(request)}));
  if(!resultValid(request,response))throw Error('INVALID_REQUEST');
  // Existing createOrganizationLayoutTransport validates outcome, geometry, revision and generation.
  return response;
 };
}
