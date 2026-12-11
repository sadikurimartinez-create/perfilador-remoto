'use client';
import {useEffect,useRef,useState,useMemo} from 'react';
import type {SimulatedSelection} from './organizationLayoutSimulationService';
const codes=['RELATION_MISSING','RELATION_REVOKED','PROJECT_SCOPE_MISMATCH','WRITE_NOT_GRANTED','WRITE_GRANTED','TECHNICAL_FAILURE',
 'READ_DENIED','SESSION_REJECTED','DIAGNOSTIC_DENIED','MASTER_UNAVAILABLE','CUSTODY_UNAVAILABLE','MASTER_SCOPE_MISMATCH',
 'SESSION_SCOPE_MISMATCH','MASTER_SCOPE_STALE','SELECTION_STALE','SELECTION_CONFLICT','DEPENDENCY_UNAVAILABLE','ORIGIN_REJECTED','INVALID_REQUEST'] as const;
type Code=typeof codes[number]|'PENDING'|'INACTIVE';
type Context={contextId:string;tabId:string;revision:number;expiresAt:string;gangId:string};
type Request={operation:'OPEN'|'CHANGE'|'CLOSE'|'DIAGNOSE';gangId?:string;contextId?:string;tabId?:string;expectedRevision?:number};
export type SelectionTransport=(input:Request)=>Promise<Record<string,unknown>>;
export type CaptureStatus='INACTIVE'|'PENDING'|'PROPOSED'|'WRITE_ADMIN_BLOCKED'|'WRITE_SESSION_REJECTED'|'WRITE_READ_DENIED'|'WRITE_SCOPE_STALE'|'WRITE_OPERATION_REJECTED'|'DEPENDENCY_UNAVAILABLE'|'DISCARDED';
type CaptureRequest={operation:'CAPTURE';contextId:string;tabId:string;expectedRevision:number};
export type CaptureTransport=(input:CaptureRequest)=>Promise<CaptureStatus>;
/** Only opaque selection references travel; the server independently resolves authority. */
export const captureWriteEndpoint:CaptureTransport=async input=>{
 try{
  const response=await fetch('/api/pandillas/dossier/write',{method:'POST',credentials:'same-origin',cache:'no-store',
   headers:{'Content-Type':'application/json'},body:JSON.stringify({operation:'CAPTURE',contextId:input.contextId,tabId:input.tabId,expectedRevision:input.expectedRevision})});
  const body=await response.json();
  if(response.status===200&&body?.status==='PROPOSED'&&uuid.test(body.approvalReference??''))return 'PROPOSED';
  const errors:Record<string,number>={WRITE_ADMIN_BLOCKED:503,WRITE_SESSION_REJECTED:401,WRITE_READ_DENIED:403,WRITE_SCOPE_STALE:409,WRITE_OPERATION_REJECTED:409,DEPENDENCY_UNAVAILABLE:503};
  return !response.ok&&Object.prototype.hasOwnProperty.call(errors,body?.status)&&errors[body.status]===response.status?body.status:'DEPENDENCY_UNAVAILABLE';
 }catch{return 'DEPENDENCY_UNAVAILABLE';}
};
class SelectionFailure extends Error {constructor(readonly code:Code){super(code);}}
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const selectionEndpoint:SelectionTransport=async input=>{
 try{
  const response=await fetch('/api/pandillas/dossier/selection',{method:'POST',credentials:'same-origin',cache:'no-store',
   headers:{'Content-Type':'application/json'},body:JSON.stringify(input),keepalive:input.operation==='CLOSE'});
  const body=await response.json();
  if(!response.ok)throw new SelectionFailure(codes.includes(body?.status)?body.status:'TECHNICAL_FAILURE');
  if(!body||typeof body!=='object')throw new SelectionFailure('TECHNICAL_FAILURE');
  return body;
 }catch(error){throw error instanceof SelectionFailure?error:new SelectionFailure('TECHNICAL_FAILURE');}
};
/** Per-mounted-tab state; serial CAS requests, coalesced selections, no automatic retries. */
export function createMasterSelectionLifecycle(transport:SelectionTransport,emit:(key:string,code:Code)=>void){
 let wanted:{gangId:string|null;key:string;session:unknown}|null=null;
 let context:Context|null=null,owner:unknown=null,generation=0,running=false,scheduled=false,disposed=false,suspended=false;
 let handled=-1,closeRequested=false;
 let captureGeneration=-1;
 let readConfirmed=false;
 let expiryTimer:ReturnType<typeof setTimeout>|undefined;
 const scope=()=>context?{contextId:context.contextId,tabId:context.tabId,expectedRevision:context.revision}:{};
 const close=async()=>{
  if(expiryTimer)clearTimeout(expiryTimer);
  if(!context)return;const request={operation:'CLOSE' as const,...scope()};context=null;owner=null;
  try{await transport(request);}catch{/* SQL expiry bounds abandoned technical contexts. */}
 };
 const active=(body:Record<string,unknown>,gangId:string,expected:number):Context=>{
  if(body.status!=='ACTIVE'||typeof body.contextId!=='string'||!uuid.test(body.contextId)||typeof body.tabId!=='string'||!uuid.test(body.tabId)
   ||body.revision!==expected||typeof body.expiresAt!=='string'||!Number.isFinite(Date.parse(body.expiresAt))||Date.parse(body.expiresAt)<=Date.now())throw new SelectionFailure('SELECTION_STALE');
  if(context&&(body.contextId!==context.contextId||body.tabId!==context.tabId))throw new SelectionFailure('SELECTION_STALE');
  if(expiryTimer)clearTimeout(expiryTimer);
  expiryTimer=setTimeout(()=>{
   if(disposed)return;suspended=true;generation++;closeRequested=true;
   emit(wanted?.key??'','SELECTION_STALE');schedule();
  },Date.parse(body.expiresAt)-Date.now());
  // Node synthetic fixtures must not retain the process; browsers return a numeric timer.
  if(typeof expiryTimer==='object'&&'unref' in expiryTimer)expiryTimer.unref();
  return {contextId:body.contextId,tabId:body.tabId,revision:expected,expiresAt:body.expiresAt,gangId};
 };
 const pump=async()=>{
  if(running)return;running=true;
  try{
   while(closeRequested||disposed||handled!==generation){
    if(closeRequested||disposed||suspended||!wanted?.gangId||!wanted.session){
     closeRequested=false;await close();handled=generation;
     if(disposed||!wanted?.gangId||suspended||!wanted.session)break;
    }
    const target=wanted!;const ticket=generation;
    if(context&&owner!==target.session)await close();
    try{
     if(!context){context=active(await transport({operation:'OPEN',gangId:target.gangId!}),target.gangId!,1);owner=target.session;}
     else if(context.gangId!==target.gangId){context=active(await transport({operation:'CHANGE',...scope(),gangId:target.gangId!}),target.gangId!,context.revision+1);}
     if(ticket!==generation||disposed||suspended||closeRequested)continue;
     const result=await transport({operation:'DIAGNOSE',...scope()});
     if(ticket!==generation||disposed||suspended||closeRequested)continue;
     if(result.revision!==context.revision||Date.parse(context.expiresAt)<=Date.now()||!codes.includes(result.status as any))throw new SelectionFailure('SELECTION_STALE');
     readConfirmed=['WRITE_GRANTED','WRITE_NOT_GRANTED'].includes(String(result.status));
     emit(target.key,result.status as Code);
    }catch(error){
     if(ticket===generation&&!disposed&&!suspended)emit(target.key,error instanceof SelectionFailure?error.code:error instanceof Error&&'code' in error&&codes.includes(error.code as any)?error.code as Code:'TECHNICAL_FAILURE');
     // Never replay an uncertain mutation; close known context best effort.
     await close();
    }
    handled=ticket;
   }
  }finally{running=false;}
 };
 const schedule=()=>{if(scheduled)return;scheduled=true;queueMicrotask(()=>{scheduled=false;void pump();});};
 return {
  /** Opaque correlation references only. Server resolution and grants remain mandatory. */
  reference(key:string,session:unknown):Readonly<SimulatedSelection>|undefined {
   if(disposed||suspended||running||handled!==generation||!readConfirmed||!context||!wanted?.session
    ||wanted.key!==key||wanted.session!==session||owner!==session||context.gangId!==wanted.gangId
    ||Date.parse(context.expiresAt)<=Date.now())return undefined;
   return Object.freeze({contextId:context.contextId,tabId:context.tabId,selectionRevision:context.revision,generation});
  },
  async capture(key:string,session:unknown,transport:CaptureTransport=captureWriteEndpoint):Promise<CaptureStatus>{
   if(disposed||suspended||running||handled!==generation||!context||!wanted?.session||wanted.key!==key||wanted.session!==session
    ||context.gangId!==wanted.gangId||owner!==session||Date.parse(context.expiresAt)<=Date.now())return 'DISCARDED';
   // A failed/uncertain request is never automatically replayed, nor duplicated by clicks.
   if(captureGeneration===generation)return 'DISCARDED';
   const ticket=generation,selected=context;captureGeneration=ticket;
   const result=await transport({operation:'CAPTURE',contextId:selected.contextId,tabId:selected.tabId,expectedRevision:selected.revision});
   return disposed||suspended||ticket!==generation||context!==selected||Date.parse(selected.expiresAt)<=Date.now()?'DISCARDED':result;
  },
  select(gangId:string|null,key:string,session:unknown){
   if(disposed||wanted?.gangId===gangId&&wanted.key===key&&wanted.session===session)return;
   wanted={gangId,key,session};generation++;readConfirmed=false;suspended=false;emit(key,gangId&&session?'PENDING':'INACTIVE');schedule();
  },
  close(){if(disposed)return;suspended=true;generation++;closeRequested=true;emit(wanted?.key??'','INACTIVE');schedule();},
  resume(){if(disposed||!suspended)return;suspended=false;generation++;emit(wanted?.key??'','PENDING');schedule();},
  dispose(){disposed=true;generation++;closeRequested=true;schedule();},
 };
}
export function usePandillasMasterSelection(gangId:string|null,key:string,session:unknown,isolatedTransport?:SelectionTransport){
 const [diagnostic,setDiagnostic]=useState<{key:string;code:Code}>({key:'',code:'INACTIVE'});
 const [captureResult,setCaptureResult]=useState<{key:string;session:unknown;status:CaptureStatus}|null>(null);
 const mounted=useRef(false),lease=useRef(0);
 const submitted=useRef<{key:string;session:unknown}|null>(null);
 const lifecycle=useRef<ReturnType<typeof createMasterSelectionLifecycle>|null>(null);
 const owned=useMemo(()=>createMasterSelectionLifecycle(isolatedTransport ?? selectionEndpoint,(scope,code)=>{if(mounted.current){setDiagnostic({key:scope,code});setCaptureResult(null);}}),[isolatedTransport]);
 lifecycle.current=owned;
 useEffect(()=>{
  mounted.current=true;const current=++lease.current;
  return()=>{mounted.current=false;queueMicrotask(()=>{if(lease.current===current||lifecycle.current!==owned)owned.dispose();});};
 },[owned]);
 useEffect(()=>{submitted.current={key,session};lifecycle.current!.select(gangId,key,session);},[gangId,key,session,owned]);
 const current=diagnostic.key===key&&submitted.current?.key===key&&submitted.current.session===session;
 const captureStatus:CaptureStatus=current&&captureResult?.key===key&&captureResult.session===session?captureResult.status:'INACTIVE';
 const referenceScope=useRef({key,session});referenceScope.current={key,session};
 const referenceAccessor=useRef(()=>{
  const scope=referenceScope.current;
  return mounted.current&&submitted.current?.key===scope.key&&submitted.current.session===scope.session
   ? lifecycle.current?.reference(scope.key,scope.session):undefined;
 });
 return {diagnostic:current?diagnostic.code:'PENDING',captureStatus,
  reference:referenceAccessor.current,
  captureReady:current&&['WRITE_NOT_GRANTED','WRITE_GRANTED','RELATION_MISSING','RELATION_REVOKED','PROJECT_SCOPE_MISMATCH'].includes(diagnostic.code)&&captureStatus==='INACTIVE',
  capture:async()=>{
   setCaptureResult({key,session,status:'PENDING'});
   const status=await lifecycle.current!.capture(key,session,isolatedTransport ? async()=> 'DISCARDED' : captureWriteEndpoint);
   if(mounted.current&&status!=='DISCARDED')setCaptureResult({key,session,status});
  },close:()=>lifecycle.current!.close(),resume:()=>lifecycle.current!.resume()};
}
