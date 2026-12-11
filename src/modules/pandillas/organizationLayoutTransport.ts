/** Disconnected transport. Explicit handlers only: no fetch, URL, SDK or defaults. */
import type {OrganizationLoadProvider, OrganizationSaveProvider} from './pandillas.ui';
import type {SimulatedSelection, SimulatedSaveRequest} from './organizationLayoutSimulationService';
import {isOrganizationOperationId, isOrganizationDesignId, ORGANIZATION_REASON_CODES, validateOrganizationLoadResult,
  validateOrganizationSaveResult, sanitizedOrganizationError} from './organizationLayoutPersistenceContract';
import {validateOrganizationInitialContext} from './organizationLayoutInitialContext';
import type {OrganizationSaveObservation} from './organizationLayoutPersistenceContract';
export function safeOrganizationSaveObservation(value:unknown):OrganizationSaveObservation|undefined{
 const known:readonly OrganizationSaveObservation[]=['REJECTED_BEFORE_COMMIT','RESULT_UNCERTAIN','COMMITTED','REPLAYED',
  'COMMITTED_AUTHORIZATION_CHANGED','COMMITTED_POSTCHECK_UNAVAILABLE','OPERATION_CONFLICT'];
 return known.find(item=>item===value);
}

export type OrganizationTransportRequest = {operation:'LOAD';selection:SimulatedSelection}
  | {operation:'SAVE';request:SimulatedSaveRequest};
export type OrganizationTransportResponse = {operation:'LOAD';delivery:Awaited<ReturnType<OrganizationLoadProvider>>}
  | {operation:'SAVE';outcome:Awaited<ReturnType<OrganizationSaveProvider>>};
export type OrganizationTransportHandler = (request:OrganizationTransportRequest, options:{signal:AbortSignal}) => Promise<OrganizationTransportResponse>;
const natural=(value:unknown):value is number=>typeof value==='number'&&Number.isSafeInteger(value)&&value>=0;
const opaque=(value:unknown):value is string=>typeof value==='string'&&/^[-A-Za-z0-9_]{1,128}$/.test(value);
function record(value:unknown,required:readonly string[],optional:readonly string[]=[]):value is Record<string,unknown>{
 if(!value||typeof value!=='object'||Object.getPrototypeOf(value)!==Object.prototype)return false;
 const keys=Reflect.ownKeys(value);
 return required.every(key=>keys.includes(key))&&keys.every(key=>typeof key==='string'&&[...required,...optional].includes(key)
  &&Object.getOwnPropertyDescriptor(value,key)?.enumerable===true&&'value' in Object.getOwnPropertyDescriptor(value,key)!);
}
export function validOrganizationSelectionReference(value:unknown):value is SimulatedSelection{
 const uuid=(id:unknown)=>typeof id==='string'&&/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id);
 return record(value,['contextId','tabId','selectionRevision','generation'])&&uuid(value.contextId)&&uuid(value.tabId)
  &&natural(value.selectionRevision)&&value.selectionRevision>0&&natural(value.generation);
}
export function validOrganizationTransportRequest(value:unknown):value is OrganizationTransportRequest{
 try{
  if(!record(value,['operation'],['selection','request']))return false;
  if(value.operation==='LOAD')return record(value,['operation','selection'])&&validOrganizationSelectionReference(value.selection);
  if(value.operation!=='SAVE'||!record(value,['operation','request']))return false;
  const r=value.request;
  if(!record(r,['selection','expectedRevision','operationId','expectedMasterRevision','expectedMembers','positions','reasonCode'],['expectedDesignReference'])
   ||!validOrganizationSelectionReference(r.selection)||!natural(r.expectedRevision)||!natural(r.expectedMasterRevision)
   ||!isOrganizationOperationId(r.operationId)||!ORGANIZATION_REASON_CODES.some(code=>code===r.reasonCode)
   ||!Array.isArray(r.expectedMembers)||!Array.isArray(r.positions)||!r.positions.length||r.positions.length>200
   ||r.positions.length!==r.expectedMembers.length)return false;
  if(r.expectedRevision===0?Object.hasOwn(r,'expectedDesignReference')||r.reasonCode!=='INITIAL_LAYOUT'
   :!isOrganizationDesignId(r.expectedDesignReference))return false;
  const ids=new Set<string>(),positionIds=new Set<string>();
  for(const m of r.expectedMembers){if(!record(m,['memberIdentityId','identityVersion'])||!opaque(m.memberIdentityId)
   ||!natural(m.identityVersion)||m.identityVersion<1||ids.has(m.memberIdentityId))return false;ids.add(m.memberIdentityId);}
  for(const p of r.positions){if(!record(p,['memberIdentityId','page','x','y'])||!opaque(p.memberIdentityId)||!ids.has(p.memberIdentityId)
   ||positionIds.has(p.memberIdentityId)||!natural(p.page)||p.page>=200||typeof p.x!=='number'||typeof p.y!=='number'
   ||!Number.isFinite(p.x)||!Number.isFinite(p.y)||p.x<0||p.y<0||p.x+172>930||p.y+144>554)return false;positionIds.add(p.memberIdentityId);}
  return new TextEncoder().encode(JSON.stringify(value)).length<=256*1024;
 }catch{return false;}
}
const same=(a:SimulatedSelection,b:SimulatedSelection)=>a.contextId===b.contextId&&a.tabId===b.tabId
 &&a.selectionRevision===b.selectionRevision&&a.generation===b.generation;
const copy=<T>(value:T):T=>(Array.isArray(value)?value.map(copy):value!==null&&typeof value==='object'
 ?Object.fromEntries(Object.entries(value).map(([key,item])=>[key,copy(item)])):value) as T;

export function createOrganizationLayoutTransport(deps:{handler?:OrganizationTransportHandler;selection:()=>Readonly<SimulatedSelection>|undefined}){
 if(typeof deps.handler!=='function'||typeof deps.selection!=='function')return undefined;
 const handler=deps.handler;
 async function dispatch(request:OrganizationTransportRequest,signal:AbortSignal){
  const reference=request.operation==='LOAD'?request.selection:request.request.selection;
  const current=()=>{const selected=deps.selection();return !signal.aborted&&validOrganizationSelectionReference(selected)&&same(reference,selected);};
  if(!validOrganizationTransportRequest(request)||!current())throw Error('SELECTION_STALE');
  const response=await handler(copy(request),{signal});
  if(!current())throw Error('SELECTION_STALE');
  if(response?.operation!==request.operation)throw Error('INVALID_REQUEST');
  return response;
 }
 const providers:{load:OrganizationLoadProvider;save:OrganizationSaveProvider}={
  async load(opening,{signal}){
   try{
    const reference=deps.selection();
    if(!validOrganizationSelectionReference(reference)||reference.generation!==opening.selectionGeneration)return {outcome:{ok:false,code:'SELECTION_STALE'}};
    const response=await dispatch({operation:'LOAD',selection:{...reference}},signal);
    if(response.operation!=='LOAD')return {outcome:{ok:false,code:'INVALID_REQUEST'}};
    const delivery=response.delivery;
    if(delivery?.outcome?.ok!==true)return {outcome:{ok:false,code:sanitizedOrganizationError(delivery?.outcome?.code).code}};
    if(!validateOrganizationLoadResult(delivery.outcome.result,delivery.validationContext).valid
     ||delivery.outcome.result.selectionGeneration!==reference.generation
     ||(delivery.initialContext!==undefined&&(delivery.outcome.result.status!=='ABSENT'||!validateOrganizationInitialContext(delivery.initialContext).valid)))
     return {outcome:{ok:false,code:'INVALID_REQUEST'}};
    return copy(delivery);
   }catch(error){return {outcome:{ok:false,code:error instanceof Error&&error.message==='SELECTION_STALE'?'SELECTION_STALE':'DEPENDENCY_UNAVAILABLE'}};}
  },
  async save(opening,proposal,{signal}){
   try{
    const reference=deps.selection();
    if(!validOrganizationSelectionReference(reference)||reference.generation!==opening.selectionGeneration)return {ok:false,code:'SELECTION_STALE',observation:'REJECTED_BEFORE_COMMIT'};
    const request:OrganizationTransportRequest={operation:'SAVE',request:{...proposal,selection:{...reference}}};
    if(!validOrganizationTransportRequest(request))return {ok:false,code:'INVALID_REQUEST',observation:'REJECTED_BEFORE_COMMIT'};
    const response=await dispatch(request,signal);
    if(response.operation!=='SAVE')return {ok:false,code:'INVALID_REQUEST',observation:'RESULT_UNCERTAIN'};
    const outcome=response.outcome;
    if(outcome?.ok!==true)return {ok:false,code:sanitizedOrganizationError(outcome?.code).code,observation:safeOrganizationSaveObservation(outcome?.observation)};
    if(!validateOrganizationSaveResult(outcome.result).valid||outcome.result.selectionGeneration!==reference.generation
     ||outcome.result.revision!==proposal.expectedRevision+1
     ||(proposal.expectedDesignReference!==undefined&&outcome.result.designReference!==proposal.expectedDesignReference))
     return {ok:false,code:'INVALID_REQUEST',observation:'RESULT_UNCERTAIN'};
    return copy(outcome);
   }catch(error){return {ok:false,code:error instanceof Error&&error.message==='SELECTION_STALE'?'SELECTION_STALE':'DEPENDENCY_UNAVAILABLE',observation:'RESULT_UNCERTAIN'};}
  },
 };
 return providers;
}
