import 'server-only';
import {createOrganizationLayoutServerComposition, type OrganizationLayoutServerCompositionDependencies} from './organizationLayoutServerComposition';
import {validOrganizationTransportRequest, type OrganizationTransportHandler, type OrganizationTransportResponse} from '../modules/pandillas/organizationLayoutTransport';
import type {OrganizationErrorCode} from '../modules/pandillas/organizationLayoutPersistenceContract';

/** PROPOSAL ONLY. No clients, environment lookup, bootstrap, routes or defaults.
 * Evidence/active-session/resource verifiers must be supplied by authorized SERVER
 * mechanisms. This module does not authenticate documents or implement revocation.
 * Existing E25.9 request, response, CAS, replay and audit contracts are unchanged. */
export const REQUIRED_INSTITUTIONAL_CONDITIONS = [
  'operations', 'environment', 'd03', 'd04', 'd05', 'd06', 'd08',
  'sessionRevocation', 'storage', 'effectivePermissions',
] as const;
type Condition = typeof REQUIRED_INSTITUTIONAL_CONDITIONS[number];
export type InstitutionalConditionEvidence = Readonly<{status:'UNVERIFIED'|'VERIFIED';evidenceReference:string|null}>;
export const UNACCREDITED_INSTITUTIONAL_CONDITIONS: Readonly<Record<Condition, InstitutionalConditionEvidence>> =
  Object.freeze(Object.fromEntries(REQUIRED_INSTITUTIONAL_CONDITIONS.map(key=>
    [key,Object.freeze({status:'UNVERIFIED' as const,evidenceReference:null})])) as Record<Condition,InstitutionalConditionEvidence>);
export interface InstitutionalOrganizationConfiguration {
  audience:'INSTITUTIONAL';environmentId:string;
  sql:Readonly<{host:string;port:number;database:string;user:string}>;
  firestore:Readonly<{projectId:string;emulatorHost:null}>;
}
export interface InstitutionalReadiness {
  audience:'INSTITUTIONAL';environmentId:string;expiresAt:number;
  conditions:Readonly<Record<Condition,InstitutionalConditionEvidence>>;
}
export interface InstitutionalResourceVerification {
  status:'AUTHORIZED';audience:'INSTITUTIONAL';environmentId:string;
  sql:InstitutionalOrganizationConfiguration['sql'];firestore:InstitutionalOrganizationConfiguration['firestore'];
  snapshotSource:OrganizationLayoutServerCompositionDependencies['snapshotSource'];
  persistence:OrganizationLayoutServerCompositionDependencies['persistence'];
}
export interface InstitutionalOrganizationDependencies extends OrganizationLayoutServerCompositionDependencies {
  readVerifiedReadiness:()=>Promise<InstitutionalReadiness>;
  sessionState:(serverToken:string)=>Promise<'ACTIVE'|'REVOKED'|'UNKNOWN'>;
  /** Read-only effective identity/ACL/target check bound to THESE actual ports.
   * No client construction on import; never accept browser accreditation. */
  verifyResources:(configuration:Readonly<InstitutionalOrganizationConfiguration>)=>Promise<InstitutionalResourceVerification>;
}
class InstitutionalCompositionRejection extends Error {
  constructor(readonly code:OrganizationErrorCode){super(code);}
}
const reject=(code:OrganizationErrorCode):never=>{throw new InstitutionalCompositionRejection(code);};
function record(value:unknown,keys:readonly string[]):value is Record<string,unknown>{
  if(!value||typeof value!=='object'||Object.getPrototypeOf(value)!==Object.prototype)return false;
  const own=Reflect.ownKeys(value);
  return own.length===keys.length&&own.every(key=>typeof key==='string'&&keys.includes(key)
    &&Object.getOwnPropertyDescriptor(value,key)?.get===undefined&&Object.getOwnPropertyDescriptor(value,key)?.set===undefined);
}
const name=(value:unknown):value is string=>typeof value==='string'&&/^[-A-Za-z0-9_.]{1,128}$/.test(value);
const synthetic=(value:string)=>/synthetic|e259|e25[_.-]?9|restorecheck|(?:^|[_-])test(?:$|[_-])|^demo-/i.test(value);
function configurationValid(value:unknown):value is InstitutionalOrganizationConfiguration{
  if(!record(value,['audience','environmentId','sql','firestore'])||value.audience!=='INSTITUTIONAL'
    ||!name(value.environmentId)||synthetic(value.environmentId)||!record(value.sql,['host','port','database','user'])
    ||!record(value.firestore,['projectId','emulatorHost']))return false;
  const sql=value.sql,firestore=value.firestore;
  return name(sql.host)&&Number.isSafeInteger(sql.port)&&Number(sql.port)>0&&Number(sql.port)<=65535
    &&name(sql.database)&&name(sql.user)&&!synthetic(sql.database)&&!synthetic(sql.user)&&sql.user!=='postgres'
    &&name(firestore.projectId)&&!synthetic(firestore.projectId)&&firestore.emulatorHost===null;
}
function dependenciesValid(d:InstitutionalOrganizationDependencies|undefined):d is InstitutionalOrganizationDependencies{
  return !!d&&['readSession','identity','verify','authorize','query','master','now','designId','time','digest','validateAudit',
    'readVerifiedReadiness','sessionState','verifyResources'].every(k=>typeof d[k as keyof InstitutionalOrganizationDependencies]==='function')
    &&typeof d.snapshotSource?.runReadOnly==='function'&&typeof d.persistence?.source?.doc==='function'
    &&typeof d.persistence?.source?.runTransaction==='function'&&typeof d.persistence?.timestamps?.create==='function'
    &&typeof d.persistence?.timestamps?.isTimestamp==='function'&&typeof d.persistence?.timestamps?.components==='function';
}
function failure(operation:'LOAD'|'SAVE',code:OrganizationErrorCode,delegated=false):OrganizationTransportResponse{
  return operation==='LOAD'?{operation,delivery:{outcome:{ok:false,code}}}
    :{operation,outcome:{ok:false,code,observation:delegated?'RESULT_UNCERTAIN':'REJECTED_BEFORE_COMMIT'}};
}
export function createOrganizationLayoutInstitutionalComposition(
  config?:InstitutionalOrganizationConfiguration,deps?:InstitutionalOrganizationDependencies,
):OrganizationTransportHandler{
  // Preparing/importing the factory never calls any injected dependency.
  const eligible=typeof window==='undefined'&&configurationValid(config)&&dependenciesValid(deps);
  const approved=eligible?Object.freeze({...config!,sql:Object.freeze({...config!.sql}),firestore:Object.freeze({...config!.firestore})}):undefined;
  return async(request,options)=>{
    const operation=request?.operation==='SAVE'?'SAVE':'LOAD';let delegated=false;
    try{
      if(!eligible||!approved||!deps)reject('DEPENDENCY_UNAVAILABLE');
      const d=deps!;
      if(!validOrganizationTransportRequest(request))reject('INVALID_REQUEST');
      if(options.signal.aborted)reject('SELECTION_CLOSED');
      async function gate(){
        const ready=await d.readVerifiedReadiness(),now=d.now();
        if(!record(ready,['audience','environmentId','expiresAt','conditions'])||ready.audience!=='INSTITUTIONAL'
          ||ready.environmentId!==approved!.environmentId||!Number.isFinite(now)||!Number.isFinite(ready.expiresAt)
          ||ready.expiresAt<=now||!record(ready.conditions,REQUIRED_INSTITUTIONAL_CONDITIONS))reject('DEPENDENCY_UNAVAILABLE');
        for(const key of REQUIRED_INSTITUTIONAL_CONDITIONS){const e=ready.conditions[key];
          if(!record(e,['status','evidenceReference'])||e.status!=='VERIFIED'||typeof e.evidenceReference!=='string'
            ||!e.evidenceReference.trim()||e.evidenceReference.length>256)reject('DEPENDENCY_UNAVAILABLE');}
      }
      async function sessionActive(value:unknown):Promise<string>{
        if(typeof value!=='string'||!value)reject('SESSION_REJECTED');const token=value as string;
        let issued:number|undefined;try{issued=d.verify(token)?.createdAt;}catch{return reject('SESSION_REJECTED');}const now=d.now();
        if(typeof issued!=='number'||!Number.isFinite(issued)||!Number.isFinite(now)||issued>now||now-issued>=7200000
          ||await d.sessionState(token)!=='ACTIVE')reject('SESSION_REJECTED');return token;
      }
      await gate();
      const token=await sessionActive(await d.readSession());
      const identity:InstitutionalOrganizationDependencies['identity']=async(value,overrides)=>{
        await gate();await sessionActive(value);const actor=await d.identity(value,overrides);
        if(!actor||!name(actor.institutionalUserId)||typeof actor.username!=='string'||!actor.username.trim()||!['USER','ADMIN','SUPER_ADMIN'].includes(actor.role))reject('SESSION_REJECTED');
        return actor;
      };
      await identity(token);
      const resources=await d.verifyResources(approved!);
      if(!resources||resources.status!=='AUTHORIZED'||resources.audience!=='INSTITUTIONAL'||resources.environmentId!==approved!.environmentId
        ||!record(resources.sql,['host','port','database','user'])||!record(resources.firestore,['projectId','emulatorHost'])
        ||Object.keys(approved!.sql).some(k=>resources.sql[k as keyof typeof resources.sql]!==approved!.sql[k as keyof InstitutionalOrganizationConfiguration['sql']])
        ||Object.keys(approved!.firestore).some(k=>resources.firestore[k as keyof typeof resources.firestore]!==approved!.firestore[k as keyof InstitutionalOrganizationConfiguration['firestore']])
        ||resources.snapshotSource!==d.snapshotSource||resources.persistence!==d.persistence)reject('DEPENDENCY_UNAVAILABLE');
      await gate();await sessionActive(token);
      const authorize:InstitutionalOrganizationDependencies['authorize']=async(input,overrides)=>{
        await identity(input.sessionToken);return d.authorize(input,overrides);
      };
      const handler=createOrganizationLayoutServerComposition({...d,readSession:async()=>token,identity,authorize});
      delegated=true;
      // Preserve all ordinary rejections and postcommit/uncertain observations.
      return await handler(request,options);
    }catch(error){
      const code=error instanceof InstitutionalCompositionRejection?error.code:'DEPENDENCY_UNAVAILABLE';
      return failure(operation,code,operation==='SAVE'&&delegated);
    }
  };
}