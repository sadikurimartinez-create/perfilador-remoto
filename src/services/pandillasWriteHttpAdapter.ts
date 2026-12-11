import 'server-only';
import {NextRequest,NextResponse} from 'next/server';
import {Pool} from 'pg';
import {assertWriteAdministrativeOrigin,createWriteAdministration,validateWriteCapabilityConfiguration,WriteAdministrationError} from '@/services/pandillasWriteAdministration';
import {createWriteSqlBackend} from '@/lib/pandillasWriteSqlBackend';

// Local activation is evaluated per request; it never overrides the production guard.
type Administration=ReturnType<typeof createWriteAdministration>;
export interface WriteHttpDependencies {
 enabled:()=>boolean;
 environment:()=>NodeJS.ProcessEnv;
 administration:()=>Administration;
}
let prepared:Administration|undefined;
function administration():Administration {
 if(prepared)return prepared;
 const registration=validateWriteCapabilityConfiguration(process.env,'REGISTRATION');
 const execution=validateWriteCapabilityConfiguration(process.env,'EXECUTION');
 const pools={registration:new Pool({connectionString:registration,max:2,connectionTimeoutMillis:3000}),
  execution:new Pool({connectionString:execution,max:2,connectionTimeoutMillis:3000})};
 prepared=createWriteAdministration(createWriteSqlBackend(process.env,pools));
 return prepared;
}
const defaults:WriteHttpDependencies={enabled:()=>process.env.WRITE_HTTP_APPROVED==='true',environment:()=>process.env,administration};
const uuid=(v:unknown):v is string=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const text=(v:unknown):v is string=>typeof v==='string'&&v.trim()===v&&v.length>0&&v.length<=100&&!/[\x00-\x1f\x7f]/.test(v);
const headers={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'};
export function createWriteHttpAdapter(overrides:Partial<WriteHttpDependencies>={}) {
 const d={...defaults,...overrides};
 return async(request:NextRequest)=>{
  const respond=(status:string,http:number,approvalReference?:string)=>NextResponse.json(
   approvalReference?{status,approvalReference}:{status},{status:http,headers});
  try{
   if(request.method!=='POST')return respond('METHOD_REJECTED',405);
   // Production is denied independently of the activation gate and credentials.
   if(!d.enabled()||d.environment().NODE_ENV==='production'){
    if(d.environment().NODE_ENV==='development')console.warn('[CAT148_WRITE_BLOCKED] HTTP_ACTIVATION_DISABLED');
    return respond('WRITE_ADMIN_BLOCKED',503);
   }
   try{assertWriteAdministrativeOrigin(request.headers.get('origin'),request.url,request.headers.get('sec-fetch-site'));}
   catch{return respond('ORIGIN_REJECTED',403);}
   const token=request.cookies.get('ceipol_session')?.value;
   if(!token)return respond('WRITE_SESSION_REJECTED',401);
   if(request.headers.get('content-type')?.split(';')[0].trim()!=='application/json')return respond('INVALID_REQUEST',400);
   const reader=request.body?.getReader();if(!reader)return respond('INVALID_REQUEST',400);
   const chunks:Uint8Array[]=[];let size=0;
   while(true){const {done,value}=await reader.read();if(done)break;
    size+=value.byteLength;if(size>4096){await reader.cancel();return respond('INVALID_REQUEST',413);}chunks.push(value);
   }
   let body:Record<string,unknown>;
   try{const parsed:unknown=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(chunks)));
    if(!parsed||typeof parsed!=='object'||Array.isArray(parsed))return respond('INVALID_REQUEST',400);
    body=parsed as Record<string,unknown>;
   }catch{return respond('INVALID_REQUEST',400);}
   const operation=body.operation;
   const fields=operation==='CAPTURE'?['operation','contextId','tabId','expectedRevision']:
    operation==='APPROVE'?['operation','approvalReference','mandateReference','folio','basisReference']:
    operation==='EXECUTE'||operation==='PREPARE_EXECUTION'?['operation','approvalReference','mandateReference']:null;
   if(!fields||Object.keys(body).length!==fields.length||Object.keys(body).some(k=>!fields.includes(k)))return respond('INVALID_REQUEST',400);
   if(operation==='CAPTURE'){
    if(!uuid(body.contextId)||!uuid(body.tabId)||!Number.isSafeInteger(body.expectedRevision)||(body.expectedRevision as number)<1)return respond('INVALID_REQUEST',400);
   }else if(!uuid(body.approvalReference)||!uuid(body.mandateReference)
    ||(operation==='APPROVE'&&(!text(body.folio)||!text(body.basisReference))))return respond('INVALID_REQUEST',400);
   const service=d.administration();
   if(operation==='CAPTURE'){
    const result=await service.capture(token,{contextId:body.contextId as string,tabId:body.tabId as string,revision:body.expectedRevision as number});
    if(result.status!=='PROPOSED'||!uuid(result.approvalReference))throw new WriteAdministrationError('WRITE_OPERATION_REJECTED');
    return respond('PROPOSED',200,result.approvalReference);
   }
   if(operation==='APPROVE'){
    const result=await service.approve(token,body.approvalReference as string,body.mandateReference as string,body.folio as string,
     'PANDILLAS_MEMBER_ADMINISTRATION',body.basisReference as string);
    if(result.status!=='APPROVED'||!uuid(result.approvalReference))throw new WriteAdministrationError('WRITE_OPERATION_REJECTED');
    return respond('APPROVED',200,result.approvalReference);
   }
   if(operation==='PREPARE_EXECUTION'){
    const result=await service.prepareExecution(token,body.approvalReference as string,body.mandateReference as string);
    if(result.status!=='PREPARED'||!uuid(result.eventReference))throw new WriteAdministrationError('WRITE_OPERATION_REJECTED');
    return NextResponse.json({status:'PREPARED',eventReference:result.eventReference},{status:200,headers});
   }
   const result=await service.execute(token,body.approvalReference as string,body.mandateReference as string);
   if(!['APPLIED','UNCHANGED','ALREADY_APPLIED'].includes(result.status))throw new WriteAdministrationError('WRITE_OPERATION_REJECTED');
   return respond(result.status,200);
  }catch(error){
   if(error instanceof WriteAdministrationError){
    const status=error.code;
    if(status==='WRITE_ADMIN_BLOCKED'&&d.environment().NODE_ENV==='development'){
     const stages=['REGISTRATION_CONFIGURATION','EXECUTION_CONFIGURATION','RUNTIME_DESTINATION_MISMATCH','SQL_CAPABILITY_CHECK'];
     console.warn('[CAT148_WRITE_BLOCKED]',stages.includes(error.blockedAt??'')?error.blockedAt:'UNSPECIFIED');
    }
    if(!['WRITE_SESSION_REJECTED','WRITE_READ_DENIED','WRITE_SCOPE_STALE','WRITE_ADMIN_BLOCKED','WRITE_OPERATION_REJECTED'].includes(status))
     return respond('DEPENDENCY_UNAVAILABLE',503);
    const http=status==='WRITE_SESSION_REJECTED'?401:status==='WRITE_READ_DENIED'?403:
     status==='WRITE_SCOPE_STALE'?409:status==='WRITE_ADMIN_BLOCKED'?503:409;
    return respond(status,http);
   }
   return respond('DEPENDENCY_UNAVAILABLE',503);
  }
 };
}
