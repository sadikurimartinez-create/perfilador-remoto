import {isInstitutionalDataGrant} from '@/utils/platformOperatorPolicy';
/** Pure preparation of a SERVER boundary. No endpoint, cookies, SDK or default dependencies. */
import {validOrganizationTransportRequest,safeOrganizationSaveObservation, type OrganizationTransportHandler, type OrganizationTransportResponse}
 from '../modules/pandillas/organizationLayoutTransport';
import type {OrganizationLoadProvider, OrganizationSaveProvider} from '../modules/pandillas/pandillas.ui';
import type {SimulatedSelection, SimulatedSaveRequest} from '../modules/pandillas/organizationLayoutSimulationService';
import type {VerifiedOrganizationSelection} from './organizationLayoutInstitutionalReadProvider';
import type {authorizeInstitutionalProjectAccess} from './institutionalProjectAccessService';
import {validateOrganizationLoadResult,validateOrganizationSaveResult,sanitizedOrganizationError,type OrganizationErrorCode}
 from '../modules/pandillas/organizationLayoutPersistenceContract';
import {validateOrganizationInitialContext} from '../modules/pandillas/organizationLayoutInitialContext';

/** Verifiable checklist for a FUTURE HTTP adapter; none is operational here. */
export const ORGANIZATION_HTTP_PREREQUISITES=Object.freeze({
 status:'NO EJECUTADO — SIN ENDPOINT',session:'Validated HttpOnly server cookie; no body token or caller actor',
 origin:'Exact approved origin; reject cross-site',csrf:'Institutionally approved CSRF verification required',
 cacheControl:'private, no-store',maxBodyBytes:256*1024,activation:'Separate D02/D07 authorization; no route registered',
});
export interface OrganizationTransportBoundaryDependencies{
 readSession:()=>Promise<unknown>;
 /** Supply createOrganizationLayoutOrdinarySelection(deps); never browser authority. */
 resolveSelection:(session:unknown,reference:SimulatedSelection)=>Promise<VerifiedOrganizationSelection>;
 authorize:typeof authorizeInstitutionalProjectAccess;
 load:(session:unknown,reference:SimulatedSelection)=>Promise<Awaited<ReturnType<OrganizationLoadProvider>>>;
 save:(session:unknown,request:SimulatedSaveRequest)=>Promise<Awaited<ReturnType<OrganizationSaveProvider>>>;
 now:()=>number;
}
class BoundaryRejected extends Error{constructor(readonly code:OrganizationErrorCode){super(code);}}
function failure(operation:'LOAD'|'SAVE',code:OrganizationErrorCode,after=false):OrganizationTransportResponse{
 return operation==='LOAD'?{operation,delivery:{outcome:{ok:false,code}}}
  :{operation,outcome:{ok:false,code,observation:after?'RESULT_UNCERTAIN':'REJECTED_BEFORE_COMMIT'}};
}
export function createOrganizationLayoutTransportBoundary(deps?:OrganizationTransportBoundaryDependencies):OrganizationTransportHandler{
 return async(input,options)=>{
  const operation=input&&typeof input==='object'&&Object.getOwnPropertyDescriptor(input,'operation')?.value==='SAVE'?'SAVE':'LOAD';let after=false,committed=false;
  try{
   if(!validOrganizationTransportRequest(input))throw new BoundaryRejected('INVALID_REQUEST');
   if(!deps||['readSession','resolveSelection','authorize','load','save','now'].some(key=>typeof deps[key as keyof OrganizationTransportBoundaryDependencies]!=='function'))
    throw new BoundaryRejected('DEPENDENCY_UNAVAILABLE');
   if(options.signal.aborted)throw new BoundaryRejected('SELECTION_CLOSED');
   const reference=input.operation==='LOAD'?input.selection:input.request.selection;
   const session=await deps.readSession();
   if(typeof session!=='string'||!session)throw new BoundaryRejected('SESSION_REJECTED');
   async function resolve(){
    const selected=await deps!.resolveSelection(session,{...reference}),now=deps!.now();
    if(!selected||['contextId','tabId','selectionRevision','generation'].some(key=>selected[key as keyof SimulatedSelection]!==reference[key as keyof SimulatedSelection])
     ||selected.state!=='ACTIVE'||!selected.actorId||!selected.sessionReference||!selected.gangId||!selected.custodyProjectId
     ||!Number.isFinite(now)||!Number.isFinite(selected.expiresAt)||!Number.isFinite(selected.sessionExpiresAt)
     ||selected.expiresAt<=now||selected.sessionExpiresAt<=now||selected.expiresAt>selected.sessionExpiresAt)throw new BoundaryRejected('SELECTION_STALE');
    return selected;
   }
   const selected=await resolve(),action=input.operation==='LOAD'?'READ':'WRITE';
   async function checkGrant(){
   const grant=await deps!.authorize({sessionToken:session,projectId:selected.custodyProjectId,action});
   if(!grant.allowed)throw new BoundaryRejected(grant.code==='PROJECT_ACCESS_UNAVAILABLE'?'DEPENDENCY_UNAVAILABLE'
    :grant.code==='PROJECT_ACCESS_UNAUTHENTICATED'||grant.code==='PROJECT_ACCESS_IDENTITY_NOT_FOUND'?'SESSION_REJECTED':action==='READ'?'READ_DENIED':'WRITE_DENIED');
   if(grant.actor.institutionalUserId!==selected.actorId||grant.projectId!==selected.custodyProjectId||grant.action!==action
    ||!isInstitutionalDataGrant(grant))throw new BoundaryRejected(action==='READ'?'READ_DENIED':'WRITE_DENIED');
   }
   await checkGrant();
   if(options.signal.aborted)throw new BoundaryRejected('SELECTION_CLOSED');
   let result:OrganizationTransportResponse;
   if(input.operation==='LOAD'){
    const delivery=await deps.load(session,{...reference});
    if(delivery?.outcome?.ok!==true)return failure('LOAD',sanitizedOrganizationError(delivery?.outcome?.code).code);
    if(!validateOrganizationLoadResult(delivery.outcome.result,delivery.validationContext).valid
     ||delivery.outcome.result.selectionGeneration!==reference.generation
     ||(delivery.initialContext!==undefined&&(delivery.outcome.result.status!=='ABSENT'||!validateOrganizationInitialContext(delivery.initialContext).valid)))throw new BoundaryRejected('INVALID_REQUEST');
    const context=delivery.outcome.result.status==='FOUND'?delivery.validationContext:delivery.initialContext;
    if(context&&(context.gangId!==selected.gangId||context.custodyProjectId!==selected.custodyProjectId))throw new BoundaryRejected('CUSTODY_MISMATCH');
    if(context&&context.masterRevision!==selected.masterRevision)throw new BoundaryRejected('MASTER_STALE');
    result={operation:'LOAD',delivery};
   }else{
    after=true;
    const outcome=await deps.save(session,input.request);
    if(outcome?.ok!==true)return {operation:'SAVE',outcome:{ok:false,code:sanitizedOrganizationError(outcome?.code).code,observation:safeOrganizationSaveObservation(outcome?.observation)}};
    if(!validateOrganizationSaveResult(outcome.result).valid||outcome.result.selectionGeneration!==reference.generation
     ||outcome.result.revision!==input.request.expectedRevision+1
     ||(input.request.expectedDesignReference!==undefined&&outcome.result.designReference!==input.request.expectedDesignReference))throw new BoundaryRejected('INVALID_REQUEST');
    committed=true;result={operation:'SAVE',outcome};
   }
   const current=await resolve();
   if(options.signal.aborted||['actorId','sessionReference','gangId','custodyProjectId','masterRevision'].some(key=>current[key as keyof VerifiedOrganizationSelection]!==selected[key as keyof VerifiedOrganizationSelection]))
    throw new BoundaryRejected('SELECTION_STALE');
   await checkGrant();
   return result;
  }catch(error){
   const code=error instanceof BoundaryRejected?error.code:
    error!==null&&typeof error==='object'&&'code' in error?sanitizedOrganizationError(error.code).code:'DEPENDENCY_UNAVAILABLE';
   if(operation==='SAVE'&&committed&&(code==='WRITE_DENIED'||code==='READ_DENIED'))return {operation:'SAVE',outcome:{ok:false,
    code:'AUTHORIZATION_CHANGED',observation:'COMMITTED_AUTHORIZATION_CHANGED'}};
   if(operation==='SAVE'&&committed&&code==='DEPENDENCY_UNAVAILABLE')return {operation:'SAVE',outcome:{ok:false,
    code,observation:'COMMITTED_POSTCHECK_UNAVAILABLE'}};
   return failure(operation,code,after);
  }
 };
}
