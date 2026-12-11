/** Local server composition only: no clients, credentials, routes or defaults.
 * A favorable resolution was supplied documentarily; external authenticity,
 * delegated authority and operating conditions remain unverified.
 */
import {createOrganizationLayoutOrdinarySelection,type OrdinarySelectionDependencies} from './organizationLayoutOrdinarySelection';
import {createOrganizationLayoutInstitutionalPorts,type OrganizationAtomicSnapshotSource} from './organizationLayoutInstitutionalPorts';
import {createOrganizationLayoutFirestoreBoundary,type OrganizationFirestoreBoundaryDependencies} from './organizationLayoutFirestoreBoundary';
import {createOrganizationLayoutReadHost} from './organizationLayoutReadHost';
import {createOrganizationLayoutSaveHost,type OrganizationLayoutSaveHostDependencies} from '../modules/pandillas/organizationLayoutSaveHost';
import {createOrganizationLayoutTransportBoundary} from './organizationLayoutTransportBoundary';
import {pagesFor} from '../modules/pandillas/organizationCanonicalPagination';
import type {VerifiedOrganizationSelection} from './organizationLayoutInstitutionalReadProvider';
import type {OrganizationTransportHandler} from '../modules/pandillas/organizationLayoutTransport';

export interface OrganizationLayoutServerCompositionDependencies extends OrdinarySelectionDependencies {
 readSession:()=>Promise<unknown>;
 snapshotSource:OrganizationAtomicSnapshotSource;
 persistence:OrganizationFirestoreBoundaryDependencies;
 designId:OrganizationLayoutSaveHostDependencies['designId'];
 time:OrganizationLayoutSaveHostDependencies['time'];
 digest:OrganizationLayoutSaveHostDependencies['digest'];
 validateAudit:OrganizationLayoutSaveHostDependencies['validateAudit'];
}
export function createOrganizationLayoutServerComposition(deps?:OrganizationLayoutServerCompositionDependencies):OrganizationTransportHandler {
 // Missing ports fail closed through the existing transport boundary, never defaults.
 if(!deps||['readSession','identity','verify','authorize','query','master','now','designId','time','digest','validateAudit']
  .some(key=>typeof deps[key as keyof OrganizationLayoutServerCompositionDependencies]!=='function')
  ||typeof deps.snapshotSource?.runReadOnly!=='function'||typeof deps.persistence?.source?.doc!=='function'
  ||typeof deps.persistence?.source?.runTransaction!=='function'||typeof deps.persistence?.timestamps?.create!=='function'
  ||typeof deps.persistence?.timestamps?.isTimestamp!=='function'||typeof deps.persistence?.timestamps?.components!=='function')
  return createOrganizationLayoutTransportBoundary();
 const resolve=createOrganizationLayoutOrdinarySelection(deps);
 const persistence=createOrganizationLayoutFirestoreBoundary(deps.persistence);
 function ports(session:unknown){
  return createOrganizationLayoutInstitutionalPorts({source:deps!.snapshotSource,now:deps!.now,
   paginate:members=>pagesFor(members).flatMap(page=>page.nodes.map(node=>({memberIdentityId:node.member.id,page:page.number}))),
   isCurrent:async(expected:VerifiedOrganizationSelection)=>{
    const current=await resolve(session,{contextId:expected.contextId,tabId:expected.tabId,
     selectionRevision:expected.selectionRevision,generation:expected.generation});
    return Object.keys(expected).every(key=>current[key as keyof VerifiedOrganizationSelection]===expected[key as keyof VerifiedOrganizationSelection]);
   }});
 }
 return createOrganizationLayoutTransportBoundary({readSession:deps.readSession,resolveSelection:resolve,
  authorize:deps.authorize,now:deps.now,
  load:async(session,reference)=>createOrganizationLayoutReadHost({...deps,readConsistent:ports(session).readConsistent,
   firestore:persistence.firestore,timestamps:persistence.timestamps}).load(session,reference),
  save:async(session,request)=>{
   // Candidate and snapshot guards are operation-local, including concurrent callers.
   let candidate='';const snapshot=ports(session);
   const host=createOrganizationLayoutSaveHost({...deps,readConsistent:snapshot.readConsistent,
    designId:()=>{candidate=deps.designId();return candidate;},
    transaction:{run:async(mode,work)=>{
     const selected=await resolve(session,request.selection);
     const {expectedMemberIds:_,...context}=await snapshot.snapshot(selected);
     return persistence.transaction({scope:{gangId:context.gangId,custodyProjectId:context.custodyProjectId},
      candidateDesignId:candidate,context}).run(mode,work);
    }}});
   return host.save(session,request);
  }});
}
