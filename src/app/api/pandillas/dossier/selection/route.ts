import {NextRequest,NextResponse} from 'next/server';
import {executePandillasSelection,SelectionError,type SelectionRequest} from '@/services/pandillasSelectionService';
export const runtime='nodejs';
const headers={'Cache-Control':'private, no-store'};
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export async function POST(request:NextRequest){
 const respond=(status:string,http:number)=>NextResponse.json({status},{status:http,headers});
 try{
  const target=new URL(request.url);
  if(!['localhost','127.0.0.1','[::1]'].includes(target.hostname)||request.headers.get('origin')!==target.origin||request.headers.get('sec-fetch-site')==='cross-site')return respond('ORIGIN_REJECTED',403);
  if(request.headers.get('content-type')?.split(';')[0].trim()!=='application/json')return respond('INVALID_REQUEST',400);
  const reader=request.body?.getReader();if(!reader)return respond('INVALID_REQUEST',400);
  const chunks:Uint8Array[]=[];let size=0;
  while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>4096){await reader.cancel();return respond('INVALID_REQUEST',400);}chunks.push(value);}
  let body:any;try{body=JSON.parse(Buffer.concat(chunks).toString('utf8'));}catch{return respond('INVALID_REQUEST',400);}
  if(!body||typeof body!=='object'||Array.isArray(body)||!['OPEN','CHANGE','CLOSE','DIAGNOSE'].includes(body.operation))return respond('INVALID_REQUEST',400);
  const open=body.operation==='OPEN',gang=open||body.operation==='CHANGE';
  const allowed=['operation',...(open?[]:['contextId','tabId','expectedRevision']),...(gang?['gangId']:[])];
  if(Object.keys(body).some(k=>!allowed.includes(k))||(gang&&(typeof body.gangId!=='string'||!body.gangId||body.gangId.trim()!==body.gangId||/[\/\x00-\x1f\x7f]/.test(body.gangId)||Buffer.byteLength(body.gangId)>1500))
   ||(!open&&(!uuid.test(body.contextId)||!uuid.test(body.tabId)||!Number.isSafeInteger(body.expectedRevision)||body.expectedRevision<1)))return respond('INVALID_REQUEST',400);
  const result=await executePandillasSelection(request.cookies.get('ceipol_session')?.value,body as SelectionRequest);
  return NextResponse.json(result,{headers});
 }catch(error){return error instanceof SelectionError?respond(error.code,error.status):respond('DEPENDENCY_UNAVAILABLE',503);}
}
