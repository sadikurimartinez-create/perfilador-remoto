import {PROJECT_ACCESS_ACTIONS,type InstitutionalActor,type ProjectAccessRelation} from '../types/institutionalProjectAccess';
import type {DiagnosticObservation} from './pandillasWriteDiagnosticTrace';

export const diagnosticFields=['MASTER_CUSTODY_MATCH','WRITE_PROJECT_MATCH','INSTITUTIONAL_IDENTITY_MATCH','RELATION_EXISTS','RELATION_ASSIGNED','RELATION_REVOKED','WRITE_ALLOWED'] as const;
export type DiagnosticResult=Record<typeof diagnosticFields[number],'YES'|'NO'|'UNVERIFIED'>;
export const unverifiedDiagnostic=():DiagnosticResult=>Object.fromEntries(diagnosticFields.map(k=>[k,'UNVERIFIED'])) as DiagnosticResult;
export const diagnosticRejections=['LOCAL_GUARD_REJECTED','CONFIG_GUARD_REJECTED','REQUEST_SECURITY_REJECTED',
  'SESSION_OR_ROLE_REJECTED','MASTER_CUSTODY_REJECTED','INSTITUTIONAL_READ_REJECTED','RELATION_READ_REJECTED',
  'DEPENDENCY_FAILURE','UNCLASSIFIED_REJECTION'] as const;
export type DiagnosticRejection=typeof diagnosticRejections[number];
export class DiagnosticDenied extends Error {
  constructor(public readonly category:DiagnosticRejection='UNCLASSIFIED_REJECTION'){super('DIAGNOSTIC_UNAVAILABLE');}
}
// Only fixed codes from existing contracts are inspected; original messages are never emitted.
export function classifyDiagnosticError(error:unknown):DiagnosticRejection {
  if(error instanceof DiagnosticDenied)return diagnosticRejections.includes(error.category)?error.category:'UNCLASSIFIED_REJECTION';
  if(error instanceof Error&&['INSTITUTIONAL_READ_CONFIGURATION_REQUIRED','INSTITUTIONAL_READ_CONFIGURATION_REJECTED','SELECTION_CONNECTION_REJECTED'].includes(error.message))return 'CONFIG_GUARD_REJECTED';
  const code=(error as {code?:unknown})?.code;
  if(['PROJECT_ACCESS_UNAUTHENTICATED','PROJECT_ACCESS_IDENTITY_NOT_FOUND','PROJECT_ACCESS_ROLE_UNSUPPORTED','SESSION_REJECTED'].includes(code as string))return 'SESSION_OR_ROLE_REJECTED';
  if(['MASTER_UNAVAILABLE','CUSTODY_UNAVAILABLE','MASTER_SCOPE_MISMATCH','MASTER_SCOPE_STALE'].includes(code as string))return 'MASTER_CUSTODY_REJECTED';
  return 'DEPENDENCY_FAILURE';
}
export interface DiagnosticDependencies {
  identity:(token:string)=>Promise<InstitutionalActor>;
  master:(gang:string)=>Promise<{gangId:string;projectId:string;revision:string}>;
  read:(token:string,project:string)=>Promise<{allowed:boolean;projectId?:string;actorId?:string;code?:string}>;
  relation:(project:string,actor:string)=>Promise<ProjectAccessRelation|null>;
  write:(token:string,project:string,actor:InstitutionalActor,relation:ProjectAccessRelation|null)=>Promise<boolean>;
  // Compatibility for disconnected callers only. Cached observations never certify a match.
  trace?:(token:string,gang:string)=>{write?:DiagnosticObservation;selection?:DiagnosticObservation};
  selection?:(token:string,ref:DiagnosticSelection)=>Promise<DiagnosticSelectionState>;
  evaluateWrite?:(token:string,project:string)=>Promise<{allowed:boolean;projectId:string|null;actorId:string|null;code?:string}>;
  now?:()=>number;
}
export type DiagnosticSelection={contextId:string;tabId:string;selectionRevision:number;generation:number};
export type DiagnosticSelectionState={contextId:string;tabId:string;revision:number;state:string;expiresAt:number;
  gangId:string;custodyProjectId:string;masterRevision:string};
export type DiagnosticRequest={gangId:string;writeProjectId:string;selection:DiagnosticSelection};
const identifier=(value:unknown):value is string=>typeof value==='string'&&value===value.trim()&&!!value&&value.length<=200&&!/[\/\x00-\x1f\x7f]/.test(value);
export function validDiagnosticRequest(body:unknown):body is DiagnosticRequest {
  if(!body||typeof body!=='object'||Array.isArray(body)||Object.keys(body).sort().join(',')!=='gangId,selection,writeProjectId')return false;
  const request=body as DiagnosticRequest,ref=request.selection;
  const uuid=(value:unknown)=>typeof value==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
  return identifier(request.gangId)&&identifier(request.writeProjectId)&&!!ref&&typeof ref==='object'&&!Array.isArray(ref)
    &&Object.keys(ref).sort().join(',')==='contextId,generation,selectionRevision,tabId'
    &&uuid(ref.contextId)&&uuid(ref.tabId)&&Number.isSafeInteger(ref.selectionRevision)&&ref.selectionRevision>0
    &&Number.isSafeInteger(ref.generation)&&ref.generation>=0;
}
export function validDiagnosticResult(value:unknown):value is DiagnosticResult {
  if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).length!==diagnosticFields.length)return false;
  return diagnosticFields.every(k=>['YES','NO','UNVERIFIED'].includes((value as DiagnosticResult)[k]));
}
export async function diagnosePandillasWrite(token:string,gang:string,d:DiagnosticDependencies,request?:DiagnosticRequest):Promise<DiagnosticResult> {
  try {
    if(!token)throw new DiagnosticDenied('SESSION_OR_ROLE_REJECTED');
    if(!identifier(gang)||request&&(!validDiagnosticRequest(request)||request.gangId!==gang))throw new DiagnosticDenied('REQUEST_SECURITY_REJECTED');
    const actor=await d.identity(token);
    if(!actor?.institutionalUserId||!['ADMIN','SUPER_ADMIN'].includes(actor.role))throw new DiagnosticDenied('SESSION_OR_ROLE_REJECTED');
    const master=await d.master(gang);
    if(master.gangId!==gang||!master.projectId||!master.revision)throw new DiagnosticDenied('MASTER_CUSTODY_REJECTED');
    const read=await d.read(token,master.projectId);
    const validateRead=(r:Awaited<ReturnType<DiagnosticDependencies['read']>>)=>{
      if(!r.allowed)throw new DiagnosticDenied(r.code==='PROJECT_ACCESS_UNAVAILABLE'?'DEPENDENCY_FAILURE':
        ['PROJECT_ACCESS_UNAUTHENTICATED','PROJECT_ACCESS_IDENTITY_NOT_FOUND','PROJECT_ACCESS_ROLE_UNSUPPORTED'].includes(r.code||'')?'SESSION_OR_ROLE_REJECTED':'INSTITUTIONAL_READ_REJECTED');
      if(r.projectId!==master.projectId)throw new DiagnosticDenied('MASTER_CUSTODY_REJECTED');
      if(r.actorId!==actor.institutionalUserId)throw new DiagnosticDenied('SESSION_OR_ROLE_REJECTED');
    };
    validateRead(read);
    const verifySelection=async()=>{
      if(!request)return;
      if(!d.selection||!d.evaluateWrite)throw new DiagnosticDenied('DEPENDENCY_FAILURE');
      const selected=await d.selection(token,request.selection),ref=request.selection;
      if(!selected||selected.contextId!==ref.contextId||selected.tabId!==ref.tabId||selected.revision!==ref.selectionRevision
        ||selected.state!=='ACTIVE'||!Number.isFinite(selected.expiresAt)||selected.expiresAt<=(d.now||Date.now)()
        ||selected.gangId!==master.gangId||selected.custodyProjectId!==master.projectId||selected.masterRevision!==master.revision)
        throw new DiagnosticDenied('MASTER_CUSTODY_REJECTED');
      // generation is only the client's cancellation lease, never server authority.
    };
    await verifySelection();
    const relation=await d.relation(master.projectId,actor.institutionalUserId);
    if(relation&&(relation.projectId!==master.projectId||relation.institutionalUserId!==actor.institutionalUserId))throw new DiagnosticDenied('RELATION_READ_REJECTED');
    // Only the exact authorized MASTER pair is queried; a different UI project is never enumerated.
    const evaluation=request&&request.writeProjectId===master.projectId?await d.evaluateWrite!(token,request.writeProjectId):undefined;
    if(evaluation?.code==='PROJECT_ACCESS_UNAVAILABLE')throw new DiagnosticDenied('DEPENDENCY_FAILURE');
    const allowed=request?evaluation?.allowed===true:await d.write(token,master.projectId,actor,relation);
    // Revalidate custody/version and READ after all dependent reads; no atomicity claim.
    const last=await d.master(gang),lastRead=await d.read(token,master.projectId);
    if(last.gangId!==gang||last.projectId!==master.projectId||last.revision!==master.revision)throw new DiagnosticDenied('MASTER_CUSTODY_REJECTED');
    validateRead(lastRead);
    await verifySelection();
    if(request){
      const finalRelation=await d.relation(master.projectId,actor.institutionalUserId);
      const state=(value:ProjectAccessRelation|null)=>JSON.stringify(value?
        [value.projectId,value.institutionalUserId,value.relation,value.allowedActions,value.revokedAt]:null);
      if(state(finalRelation)!==state(relation))throw new DiagnosticDenied('RELATION_READ_REJECTED');
    }
    const result=unverifiedDiagnostic();result.MASTER_CUSTODY_MATCH='YES';
    if(request){
      result.WRITE_PROJECT_MATCH=request.writeProjectId!==master.projectId?'NO':evaluation?.projectId?evaluation.projectId===master.projectId?'YES':'NO':'UNVERIFIED';
      result.INSTITUTIONAL_IDENTITY_MATCH=evaluation?.actorId?evaluation.actorId===actor.institutionalUserId?'YES':'NO':'UNVERIFIED';
    }
    result.RELATION_EXISTS=relation?'YES':'NO';
    result.RELATION_ASSIGNED=relation?.relation==='ASSIGNED'?'YES':'NO';
    result.RELATION_REVOKED=relation&&relation.revokedAt!==null?'YES':'NO';
    const valid=!!relation&&relation.relation==='ASSIGNED'&&relation.revokedAt===null&&Array.isArray(relation.allowedActions)
      &&relation.allowedActions.every(a=>PROJECT_ACCESS_ACTIONS.includes(a))&&relation.allowedActions.includes('WRITE');
    result.WRITE_ALLOWED=request&&result.WRITE_PROJECT_MATCH!=='YES'||request&&result.INSTITUTIONAL_IDENTITY_MATCH!=='YES'
      ?'UNVERIFIED':allowed&&valid?'YES':'NO';
    return result;
  } catch(error) {throw new DiagnosticDenied(classifyDiagnosticError(error));}
}
