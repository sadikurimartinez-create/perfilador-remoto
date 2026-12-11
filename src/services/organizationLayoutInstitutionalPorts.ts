/** Disconnected MASTER/R4 port. No repositories, SDK, credentials or default source.
 * Production remains BLOCKED BY INFRASTRUCTURE until the injected snapshot and
 * canonical pagination guarantees are demonstrated in an authorized environment.
 */
import {createOrganizationLayoutMasterR4Snapshot,MasterR4SnapshotRejection,
 type ConsistentMasterR4View,type MasterR4SnapshotDependencies} from './organizationLayoutMasterR4Snapshot';
import type {VerifiedOrganizationSelection} from './organizationLayoutInstitutionalReadProvider';
import type {OrganizationMemberPage} from '../modules/pandillas/organizationLayoutPersistenceContract';

export interface OrganizationAtomicSnapshotSource {
 /** All fields must belong to ONE immutable read-only snapshot, never separate reads. */
 runReadOnly<T>(selection:VerifiedOrganizationSelection,inspect:(snapshot:{
  consistency:'ATOMIC_READ_ONLY_SNAPSHOT';snapshotId:string;view:ConsistentMasterR4View;
 })=>Promise<T>):Promise<T>;
}
export interface OrganizationInstitutionalPortsDependencies {
 source:OrganizationAtomicSnapshotSource;
 isCurrent:MasterR4SnapshotDependencies['isCurrent'];now:()=>number;
 /** Actual canonical E25 pagination supplied by the composition root, not recreated here. */
 paginate:(members:readonly {id:string;rol?:string;estatusPandilla?:string}[])=>readonly OrganizationMemberPage[];
}
function shape(value:unknown,required:readonly string[],optional:readonly string[]=[]):boolean{
 if(!value||typeof value!=='object'||Object.getPrototypeOf(value)!==Object.prototype)return false;
 const keys=Reflect.ownKeys(value);
 return required.every(k=>keys.includes(k))&&keys.every(k=>typeof k==='string'&&[...required,...optional].includes(k)
  &&Object.getOwnPropertyDescriptor(value,k)?.enumerable===true&&'value' in Object.getOwnPropertyDescriptor(value,k)!);
}
function copy<T>(value:T):T{
 if(Array.isArray(value))return value.map(copy) as T;
 if(value!==null&&typeof value==='object'){
  if(Object.getPrototypeOf(value)!==Object.prototype)throw new MasterR4SnapshotRejection('R4_INCOMPATIBLE');
  const result:Record<string,unknown>={};
  for(const key of Reflect.ownKeys(value)){
   const descriptor=Object.getOwnPropertyDescriptor(value,key)!;
   if(typeof key!=='string'||!descriptor.enumerable||!('value' in descriptor))throw new MasterR4SnapshotRejection('R4_INCOMPATIBLE');
   Object.defineProperty(result,key,{value:copy(descriptor.value),enumerable:true,writable:true,configurable:true});
  }return result as T;
 }return value;
}
export function createOrganizationLayoutInstitutionalPorts(deps:OrganizationInstitutionalPortsDependencies){
 const fail=(code:ConstructorParameters<typeof MasterR4SnapshotRejection>[0]):never=>{throw new MasterR4SnapshotRejection(code);};
 if(!deps||typeof deps.source?.runReadOnly!=='function'||typeof deps.isCurrent!=='function'||typeof deps.now!=='function'||typeof deps.paginate!=='function')fail('DEPENDENCY_UNAVAILABLE');
 async function current(selection:VerifiedOrganizationSelection){
  const now=deps.now();
  if(!Number.isFinite(now)||selection.state!=='ACTIVE'||selection.expiresAt<=now||selection.sessionExpiresAt<=now
   ||!Number.isFinite(selection.expiresAt)||!Number.isFinite(selection.sessionExpiresAt)||selection.expiresAt>selection.sessionExpiresAt
   ||!await deps.isCurrent(selection))fail('SELECTION_STALE');
 }
 const readConsistent:MasterR4SnapshotDependencies['readConsistent']=async(selection,inspect)=>{
  try{
   await current(selection);
   return await deps.source.runReadOnly(copy(selection),async snapshot=>{
    if(!shape(snapshot,['consistency','snapshotId','view'])||snapshot.consistency!=='ATOMIC_READ_ONLY_SNAPSHOT'
     ||typeof snapshot.snapshotId!=='string'||!snapshot.snapshotId.length||snapshot.snapshotId.length>256)fail('DEPENDENCY_UNAVAILABLE');
    const ticket=snapshot.snapshotId;
    const view=copy(snapshot.view);
    if(!shape(view,['project','master','identities','identityCandidateCount','associationCount','expectedPages'])
     ||!shape(view.project,['documentId'],['deleted','status','estado','lifecycleDeletionPending'])
     ||!shape(view.master,['documentId','data'])||!shape(view.master.data,['projectId','updatedAt','integrantes'],['id','deleted','lifecycleDeletionPending'])
     ||!Array.isArray(view.identities)||view.identities.some(row=>!shape(row,['documentId','identity'])
      ||!shape(row.identity,['id','projectId','gangId','legacyMemberName','legacyMemberFingerprint','gangVersionAtReview','status','version'],
       ['reviewedBy','reviewedAt','createdBy','createdAt','updatedAt'])))fail('R4_INCOMPATIBLE');
    const validate=createOrganizationLayoutMasterR4Snapshot({readConsistent:async(_,visit)=>visit(view),isCurrent:deps.isCurrent,now:deps.now});
    const verified=await validate(selection);
    const members=view.master.data.integrantes.map((member,index)=>{
     if((member.rol!==undefined&&typeof member.rol!=='string')||(member.estatusPandilla!==undefined&&typeof member.estatusPandilla!=='string'))fail('R4_INCOMPATIBLE');
     return {id:verified.expectedMemberIds[index],...(typeof member.rol==='string'?{rol:member.rol}:{}),
      ...(typeof member.estatusPandilla==='string'?{estatusPandilla:member.estatusPandilla}:{})};
    });
    const pages=deps.paginate(members),expected=new Map(verified.expectedPages.map(p=>[p.memberIdentityId,p.page]));
    if(!Array.isArray(pages)||pages.length!==members.length||new Set(pages.map(p=>p.memberIdentityId)).size!==members.length
     ||pages.some(p=>!shape(p,['memberIdentityId','page'])||expected.get(p.memberIdentityId)!==p.page))fail('R4_INCOMPATIBLE');
    const result=await inspect(view);
    if(snapshot.snapshotId!==ticket||snapshot.consistency!=='ATOMIC_READ_ONLY_SNAPSHOT')fail('DEPENDENCY_UNAVAILABLE');
    await current(selection);return result;
   });
  }catch(error){if(error instanceof MasterR4SnapshotRejection)throw error;return fail('DEPENDENCY_UNAVAILABLE');}
 };
 // This projection excludes names, fingerprints, reviewer metadata and member payloads.
 return {readConsistent,snapshot:createOrganizationLayoutMasterR4Snapshot({readConsistent,isCurrent:deps.isCurrent,now:deps.now}),
  productionStatus:'BLOCKED_BY_INFRASTRUCTURE_UNVERIFIED_SNAPSHOT_AND_PAGINATION' as const};
}
