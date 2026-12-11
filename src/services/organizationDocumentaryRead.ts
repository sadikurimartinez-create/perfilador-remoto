import 'server-only';
import {createOrganizationLayoutInstitutionalComposition,type InstitutionalOrganizationConfiguration,type InstitutionalOrganizationDependencies} from './organizationLayoutInstitutionalComposition';
import {createOrganizationLayoutOrdinarySelection} from './organizationLayoutOrdinarySelection';
import type {OrganizationDocumentaryDelivery,OrganizationDocumentaryProvider} from '../modules/pandillas/organizationDocumentaryEvidence';
export interface OrganizationDocumentaryReadDependencies extends InstitutionalOrganizationDependencies {
 /** Authorized adapter of existing R4 repository/boundary. No default client. */
 readPhotos:(serverToken:string,gangId:string)=>Promise<unknown>;
}
/** No route, SDK or registration. Reuses the existing institutional gates and READ. */
export function createOrganizationDocumentaryRead(config?:InstitutionalOrganizationConfiguration,d?:OrganizationDocumentaryReadDependencies):OrganizationDocumentaryProvider{
 const layout=createOrganizationLayoutInstitutionalComposition(config,d);
 return async(selection,{signal})=>{
  if(!d||typeof d.readPhotos!=='function'||signal.aborted)throw Error('DOCUMENTARY_DEPENDENCY_UNAVAILABLE');
  const before=await layout({operation:'LOAD',selection},{signal});if(before.operation!=='LOAD'||!before.delivery.outcome.ok)throw Error('DOCUMENTARY_READ_DENIED');
  const session=await d.readSession(),resolve=createOrganizationLayoutOrdinarySelection(d),scope=await resolve(session,selection);
  if(typeof session!=='string'||signal.aborted)throw Error('DOCUMENTARY_SESSION_REJECTED');
  const photos=await d.readPhotos(session,scope.gangId) as any;
  const after=await layout({operation:'LOAD',selection},{signal});if(after.operation!=='LOAD'||!after.delivery.outcome.ok||signal.aborted)throw Error('DOCUMENTARY_READ_DENIED');
  const current=await resolve(session,selection);
  if(current.actorId!==scope.actorId||current.sessionReference!==scope.sessionReference||current.gangId!==scope.gangId||current.custodyProjectId!==scope.custodyProjectId||current.masterRevision!==scope.masterRevision
   ||!photos||photos.gangId!==scope.gangId||photos.projectId!==scope.custodyProjectId||photos.masterUpdatedAt!==scope.masterRevision||!Number.isFinite(photos.expiresAt)||photos.expiresAt<=d.now())throw Error('DOCUMENTARY_SCOPE_REJECTED');
  const result:OrganizationDocumentaryDelivery={selection:{...selection},scope:{gangId:scope.gangId,custodyProjectId:scope.custodyProjectId,masterUpdatedAt:scope.masterRevision},photos,relationSource:'BLOCKED',relationships:[]};
  return result;
 };
}
