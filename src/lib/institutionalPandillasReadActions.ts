'use server';
import { InstitutionalPandillasRepository } from '@/services/institutionalPandillasRepository';
import type { GangEntity } from '@/modules/pandillas/pandillas.mapper';
import {ProjectAccessError} from '@/types/institutionalProjectAccess';

export async function listInstitutionalMasterGangs() {
  return new InstitutionalPandillasRepository().listMasterGangs();
}
/** Compatibility projection only: existing UI/write contracts still require legacy projectId.
 * Its value is custody, never currentProject or master ownership. No new persistence. */
export async function listInstitutionalPandillasLegacyView(): Promise<GangEntity[]> {
  return (await listInstitutionalMasterGangs()).map(({ scope, custody, ...gang }) => ({
    ...gang, projectId: custody.custodyProjectId,
  }));
}
export async function readInstitutionalMasterMember(gangId: string, legacyMemberName: string) {
  return new InstitutionalPandillasRepository().getMasterMember(gangId, { legacyMemberName });
}
export async function readInstitutionalMasterVersion(gangId: string) {
  return new InstitutionalPandillasRepository().getMasterVersion(gangId);
}
/** Fresh authorized MASTER projection for a deterministic executive sheet. */
export async function readInstitutionalExecutiveGang(gangId:string):Promise<GangEntity|null>{
  if(typeof gangId!=='string'||!/^[-A-Za-z0-9_]{1,1500}$/.test(gangId)||gangId.startsWith('static-gang-'))throw Error('EXECUTIVE_SHEET_INVALID');
  const gang=await new InstitutionalPandillasRepository().getMasterGang(gangId);
  if(!gang)return null;const {scope,custody,...data}=gang;
  return {...data,projectId:custody.custodyProjectId};
}
/** Explicit cartographic context for a sheet; does not change territorial associations. */
export async function readExecutiveColonyMap(gangId:string,choice:unknown){
  const gang=await readInstitutionalExecutiveGang(gangId);
  if(!gang)throw Error('EXECUTIVE_SHEET_DENIED');
  const {readExecutiveColonyGeometry}=await import('@/services/executiveColonyMapService');
  const result=await readExecutiveColonyGeometry(choice);
  if(!await readInstitutionalExecutiveGang(gangId))throw Error('EXECUTIVE_SHEET_DENIED');
  return result;
}
export async function readExecutiveCaptureColony(projectId:string,choice:unknown){
 const {cookies}=await import('next/headers');const {createInfluenceCatalogService}=await import('@/services/pandillasInfluenceSelectionService');const {parseInfluenceChoice}=await import('@/modules/pandillas/pandillasInfluenceSelection');
 const token=(await cookies()).get('ceipol_session')?.value;
 const selected=parseInfluenceChoice(choice);
 const grant=async()=>{const catalog=await createInfluenceCatalogService().listNew(token,projectId,selected.municipalityCode);if(!catalog.items.some(item=>item.cvegeo===selected.cvegeo))throw Error('EXECUTIVE_SHEET_DENIED');};
 await grant();const {readExecutiveColonyGeometry}=await import('@/services/executiveColonyMapService');const colony=await readExecutiveColonyGeometry(choice);await grant();return colony;
}
export async function readInstitutionalMasterMemberPrimaryPhoto(gangId: string, memberIdentityId: string) {
  return new InstitutionalPandillasRepository().resolveMasterMemberPrimaryPhoto(gangId, memberIdentityId);
}
export async function readInstitutionalMasterMemberEvidence(gangId: string, memberIdentityId: string) {
  return new InstitutionalPandillasRepository().resolveMasterMemberEvidence(gangId, memberIdentityId);
}
export type MasterGangPhotoReadResult =
  | {status:'OK';data:NonNullable<Awaited<ReturnType<InstitutionalPandillasRepository['resolveMasterGangEvidence']>>>['result']}
  | {status:'AUTH_REQUIRED'|'READ_DENIED'|'UNAVAILABLE'};
export async function readInstitutionalMasterGangPhotos(gangId: string):Promise<MasterGangPhotoReadResult> {
  try {
    const resolved=await new InstitutionalPandillasRepository().resolveMasterGangEvidence(gangId);
    return resolved?{status:'OK',data:resolved.result}:{status:'UNAVAILABLE'};
  }catch(error){
    // Expected typed denials are domain outcomes; never serialize original errors.
    if(error instanceof ProjectAccessError){
      if(['PROJECT_ACCESS_UNAUTHENTICATED','PROJECT_ACCESS_IDENTITY_NOT_FOUND'].includes(error.code))return {status:'AUTH_REQUIRED'};
      if(['PROJECT_ACCESS_ROLE_UNSUPPORTED','PROJECT_ACCESS_RECONCILIATION_REQUIRED','PROJECT_ACCESS_REVOKED','PROJECT_ACCESS_DENIED',
        'PROJECT_ACCESS_PROJECT_NOT_FOUND','PROJECT_ACCESS_PROJECT_DELETED','PROJECT_ACCESS_PROJECT_INACCESSIBLE'].includes(error.code))return {status:'READ_DENIED'};
    }
    return {status:'UNAVAILABLE'};
  }
}
