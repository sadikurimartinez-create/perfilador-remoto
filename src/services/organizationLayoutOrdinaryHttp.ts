import 'server-only';
import {createOrganizationDocumentaryRead} from './organizationDocumentaryRead';
import {createOrdinarySelectionExecutor,OrdinarySelectionExecutionError} from './organizationLayoutOrdinarySelectionExecutor';
import {createOrganizationHttpSecurity} from './organizationLayoutHttpSecurity';
import {createOrganizationLayoutInstitutionalComposition,REQUIRED_INSTITUTIONAL_CONDITIONS,type InstitutionalOrganizationConfiguration,type InstitutionalOrganizationDependencies} from './organizationLayoutInstitutionalComposition';
import {validOrganizationTransportRequest,validOrganizationSelectionReference} from '../modules/pandillas/organizationLayoutTransport';
import {validateOrganizationLoadResult,validateOrganizationSaveResult} from '../modules/pandillas/organizationLayoutPersistenceContract';
import {validateOrganizationInitialContext} from '../modules/pandillas/organizationLayoutInitialContext';
import type {SelectionRequest} from './pandillasSelectionService';
/** Explicit ordinary CAT124 executor; no diagnostic authorization or clients. */
export interface OrdinaryOrganizationHttpDependencies {
 origin:string;csrfKey:Buffer;now:()=>number;
 configuration:InstitutionalOrganizationConfiguration;
 dependencies:InstitutionalOrganizationDependencies;
 readVerifiedSession:(request:Request)=>Promise<string|null>;
 readPhotos?:(serverToken:string,gangId:string)=>Promise<unknown>;
 selectionUuid:()=>string;
}
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function validOrdinarySelectionRequest(value:unknown):value is SelectionRequest {
 if(!value||typeof value!=='object'||Array.isArray(value))return false;
 const b=value as Record<string,unknown>,open=b.operation==='OPEN',gang=open||b.operation==='CHANGE';
 if(!['OPEN','CHANGE','CLOSE','DIAGNOSE'].includes(String(b.operation)))return false;
 const keys=['operation',...(open?[]:['contextId','tabId','expectedRevision']),...(gang?['gangId']:[])];
 if(Object.keys(b).length!==keys.length||Object.keys(b).some(k=>!keys.includes(k)))return false;
 return (!gang||(typeof b.gangId==='string'&&!!b.gangId&&b.gangId.trim()===b.gangId&&!/[\/\x00-\x1f\x7f]/.test(b.gangId)&&Buffer.byteLength(b.gangId)<=1500))
 &&(open||(typeof b.contextId==='string'&&uuid.test(b.contextId)&&typeof b.tabId==='string'&&uuid.test(b.tabId)&&Number.isSafeInteger(b.expectedRevision)&&Number(b.expectedRevision)>=1));
}
export function createOrdinaryOrganizationHttp(d:OrdinaryOrganizationHttpDependencies){
 const origin=new URL(d.origin);
 if(origin.origin!==d.origin||origin.protocol!=='https:'||origin.username||origin.password||['localhost','127.0.0.1','[::1]'].includes(origin.hostname)
 ||typeof d.selectionUuid!=='function'||!d.dependencies||!d.configuration||d.configuration.audience!=='INSTITUTIONAL'
 ||d.configuration.firestore.emulatorHost!==null||d.configuration.sql.user==='postgres'
 ||/synthetic|e259|e25[_.-]?9|restorecheck|(?:^|[_-])test(?:$|[_-])|^demo-/i.test([d.configuration.environmentId,d.configuration.sql.database,d.configuration.sql.user,d.configuration.firestore.projectId].join('|')))
 throw Error('ORDINARY_DEPENDENCIES_REJECTED');
 async function readiness(){
  const proof=await d.dependencies.readVerifiedReadiness();
  if(proof.audience!=='INSTITUTIONAL'||proof.environmentId!==d.configuration.environmentId||!Number.isFinite(proof.expiresAt)||proof.expiresAt<=d.now()
   ||REQUIRED_INSTITUTIONAL_CONDITIONS.some(k=>proof.conditions[k]?.status!=='VERIFIED'||!proof.conditions[k]?.evidenceReference?.trim()))throw Error('INSTITUTIONAL_NOT_ACCREDITED');
 }
 async function session(request:Request){
  await readiness();
  const token=await d.readVerifiedSession(request);if(!token||await d.dependencies.sessionState(token)!=='ACTIVE')return null;
  const issued=d.dependencies.verify(token)?.createdAt,now=d.now();
  if(typeof issued!=='number'||!Number.isFinite(issued)||issued>now||now-issued>=7200000)return null;
  const identity=await d.dependencies.identity(token);if(!identity?.institutionalUserId||!identity.username)return null;
  return token;
 }
 async function ready(token:string){
  const proof=await d.dependencies.readVerifiedReadiness();
  if(proof.audience!=='INSTITUTIONAL'||proof.environmentId!==d.configuration.environmentId||!Number.isFinite(proof.expiresAt)||proof.expiresAt<=d.now()
   ||REQUIRED_INSTITUTIONAL_CONDITIONS.some(k=>proof.conditions[k]?.status!=='VERIFIED'||!proof.conditions[k]?.evidenceReference?.trim())
   ||await d.dependencies.sessionState(token)!=='ACTIVE')throw Error('INSTITUTIONAL_NOT_ACCREDITED');
  const resources=await d.dependencies.verifyResources(d.configuration);
  if(resources.status!=='AUTHORIZED'||resources.audience!=='INSTITUTIONAL'||resources.environmentId!==d.configuration.environmentId
   ||resources.snapshotSource!==d.dependencies.snapshotSource||resources.persistence!==d.dependencies.persistence
   ||JSON.stringify(resources.sql)!==JSON.stringify(d.configuration.sql)||JSON.stringify(resources.firestore)!==JSON.stringify(d.configuration.firestore))throw Error('RESOURCES_NOT_ACCREDITED');
  const latest=await d.dependencies.readVerifiedReadiness();
  if(latest.audience!=='INSTITUTIONAL'||latest.environmentId!==d.configuration.environmentId||!Number.isFinite(latest.expiresAt)||latest.expiresAt<=d.now()
    ||REQUIRED_INSTITUTIONAL_CONDITIONS.some(k=>latest.conditions[k]?.status!=='VERIFIED'||!latest.conditions[k]?.evidenceReference?.trim())
    ||await d.dependencies.sessionState(token)!=='ACTIVE')throw Error('INSTITUTIONAL_NOT_ACCREDITED');
 }
 const executeOrdinarySelection=createOrdinarySelectionExecutor({...d.dependencies,uuid:d.selectionUuid,assertReady:ready});
 const common={origin:d.origin,csrfKey:d.csrfKey,now:d.now,readVerifiedSession:session};
 const layout=createOrganizationHttpSecurity({...common,path:'/api/pandillas/dossier/organization-layout-ordinary',limit:256*1024,
  validRequest:validOrganizationTransportRequest,
  invoke:(token,body,signal)=>createOrganizationLayoutInstitutionalComposition(d.configuration,{...d.dependencies,readSession:async()=>token})(body,{signal}),
  validResponse:(body:any,result:any)=>{
   if(!result||result.operation!==body.operation)return false;
   if(result.operation==='LOAD'&&result.delivery.outcome.ok)return validateOrganizationLoadResult(result.delivery.outcome.result,result.delivery.validationContext).valid
    &&(result.delivery.initialContext===undefined||validateOrganizationInitialContext(result.delivery.initialContext).valid);
   return result.operation!=='SAVE'||!result.outcome.ok||validateOrganizationSaveResult(result.outcome.result).valid;
  }});
 const statuses=['RELATION_MISSING','RELATION_REVOKED','PROJECT_SCOPE_MISMATCH','WRITE_NOT_GRANTED','WRITE_GRANTED','TECHNICAL_FAILURE','READ_DENIED','SESSION_REJECTED','MASTER_UNAVAILABLE','CUSTODY_UNAVAILABLE','MASTER_SCOPE_MISMATCH','SESSION_SCOPE_MISMATCH','MASTER_SCOPE_STALE','SELECTION_STALE','SELECTION_CONFLICT','DEPENDENCY_UNAVAILABLE'];
 const selection=createOrganizationHttpSecurity({...common,
  failureResponse:error=>error instanceof OrdinarySelectionExecutionError&&statuses.includes(error.code)?{body:{status:error.code},status:error.status}:undefined,
  path:'/api/pandillas/dossier/organization-selection',limit:4096,validRequest:validOrdinarySelectionRequest,
  invoke:async(token,body,signal)=>{if(signal.aborted)throw Error('CANCELLED');await ready(token);if(signal.aborted)throw Error('CANCELLED');return executeOrdinarySelection(token,body,signal);},
  validResponse:(body:any,result:any)=>{
   if(!result||typeof result.status!=='string')return false;
   if(body.operation==='OPEN'||body.operation==='CHANGE')return result.status==='ACTIVE'&&uuid.test(result.contextId??'')&&uuid.test(result.tabId??'')&&result.revision===(body.operation==='OPEN'?1:body.expectedRevision+1)&&typeof result.expiresAt==='string'&&Date.parse(result.expiresAt)>d.now();
   if(body.operation==='CLOSE')return result.status==='CLOSED';
   return statuses.includes(result.status)&&result.revision===body.expectedRevision;
  }});
 const documentary=typeof d.readPhotos==='function'?createOrganizationHttpSecurity({...common,path:'/api/pandillas/dossier/organization-documentary',limit:4096,
  validRequest:validOrganizationSelectionReference,
  invoke:(token,body,signal)=>createOrganizationDocumentaryRead(d.configuration,{...d.dependencies,readSession:async()=>token,readPhotos:d.readPhotos!})(body,{signal}),
  validResponse:(request:any,result:any)=>!!result&&Object.keys(result).sort().join(',')==='photos,relationSource,relationships,scope,selection'
    &&validOrganizationSelectionReference(result.selection)&&Object.keys(request).every(k=>request[k]===result.selection[k])&&result.relationSource==='BLOCKED'&&Array.isArray(result.relationships)&&result.relationships.length===0,
 }):undefined;
 return Object.freeze({layout,selection,documentary});
}
