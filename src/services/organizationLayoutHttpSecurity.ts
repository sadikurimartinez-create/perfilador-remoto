import {createHash,createHmac,randomBytes,timingSafeEqual} from 'crypto';
/** Shared existing Origin/CSRF/session/body security; never creates clients. */
export interface OrganizationHttpSecurityDependencies {
 failureResponse?:(error:unknown)=>{body:unknown;status:number}|undefined;
 origin:string;csrfKey:Buffer;now:()=>number;path:string;limit:number;
 readVerifiedSession:(request:Request)=>Promise<string|null>;
 validRequest:(body:unknown)=>boolean;
 validResponse:(request:unknown,response:unknown)=>boolean;
 invoke:(session:string,body:any,signal:AbortSignal)=>Promise<unknown>;
}
export function createOrganizationHttpSecurity(deps:OrganizationHttpSecurityDependencies){
 const origin=new URL(deps.origin);
 if(origin.origin!==deps.origin||origin.username||origin.password||!['http:','https:'].includes(origin.protocol)
 ||!Buffer.isBuffer(deps.csrfKey)||deps.csrfKey.length<32||!Number.isSafeInteger(deps.limit)||deps.limit<1||deps.limit>256*1024
 ||!/^\/api\/pandillas\/dossier\/[a-z-]+$/.test(deps.path)
 ||['now','readVerifiedSession','validRequest','validResponse','invoke'].some(k=>typeof deps[k as keyof typeof deps]!=='function'))throw Error('HTTP_DEPENDENCIES_REJECTED');
 const key=Buffer.from(deps.csrfKey),path=deps.path;
 const headers={'Content-Type':'application/json','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Vary':'Cookie, Origin'};
 const reply=(value:unknown,status=200)=>new Response(JSON.stringify(value),{status,headers});
 const mac=(token:string,issued:string,nonce:string)=>createHmac('sha256',key).update(createHash('sha256').update(token).digest('hex')+'|'+deps.origin+'|'+issued+'|'+nonce).digest('hex');
 const csrfValid=(value:string|null,session:string)=>{
  if(!value||value.length>256)return false;const parts=value.split('.');if(parts.length!==3||!/^\d{13}$/.test(parts[0])||!/^([a-f0-9]{32})$/.test(parts[1])||!/^([a-f0-9]{64})$/.test(parts[2]))return false;
  const now=deps.now(),issued=Number(parts[0]);if(!Number.isFinite(now)||issued>now||now-issued>=300000)return false;
  return timingSafeEqual(Buffer.from(parts[2],'hex'),Buffer.from(mac(session,parts[0],parts[1]),'hex'));
 };
 return async(request:Request)=>{
  try{
   const url=new URL(request.url),csrfRoute=url.pathname===path+'/csrf';
   if(url.origin!==deps.origin||url.search||(!csrfRoute&&url.pathname!==path))return reply({error:'DESTINATION_REJECTED'},403);
   if(request.headers.get('sec-fetch-site')!=='same-origin')return reply({error:'ORIGIN_REJECTED'},403);
   const suppliedOrigin=request.headers.get('origin');
   if(suppliedOrigin!==null&&suppliedOrigin!==deps.origin)return reply({error:'ORIGIN_REJECTED'},403);
   if(csrfRoute){
    if(request.method!=='GET')return reply({error:'METHOD_REJECTED'},405);
    const referer=request.headers.get('referer');if(!referer||new URL(referer).origin!==deps.origin)return reply({error:'ORIGIN_REJECTED'},403);
   }else if(request.method!=='POST')return reply({error:'METHOD_REJECTED'},405);
   else if(suppliedOrigin!==deps.origin)return reply({error:'ORIGIN_REJECTED'},403);
   const session=await deps.readVerifiedSession(request);if(!session)return reply({error:'SESSION_REJECTED'},401);
   if(csrfRoute){const now=deps.now();if(!Number.isSafeInteger(now)||!/^\d{13}$/.test(String(now)))return reply({error:'DEPENDENCY_UNAVAILABLE'},503);const issued=String(now),nonce=randomBytes(16).toString('hex');return reply({csrf:issued+'.'+nonce+'.'+mac(session,issued,nonce)});}
   if(!csrfValid(request.headers.get('x-organization-csrf'),session))return reply({error:'CSRF_REJECTED'},403);
   if(request.headers.get('content-type')?.split(';')[0].trim()!=='application/json')return reply({error:'INVALID_REQUEST'},400);
   const reader=request.body?.getReader();if(!reader)return reply({error:'INVALID_REQUEST'},400);let length=0;const chunks:Uint8Array[]=[];
   while(true){const item=await reader.read();if(item.done)break;length+=item.value.length;if(length>deps.limit){await reader.cancel();return reply({error:'BODY_LIMIT_REJECTED'},413);}chunks.push(item.value);}
   let body:unknown;try{body=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(chunks)));}catch{return reply({error:'INVALID_REQUEST'},400);}
   if(!deps.validRequest(body))return reply({error:'INVALID_REQUEST'},400);
   const result=await deps.invoke(session,body,request.signal);
   if(!deps.validResponse(body,result))return reply({error:'INVALID_RESPONSE'},503);
   return reply(result);
  }catch(error){const known=deps.failureResponse?.(error);if(known)return reply(known.body,known.status);return reply({error:'DEPENDENCY_UNAVAILABLE'},503);}
 };
}
