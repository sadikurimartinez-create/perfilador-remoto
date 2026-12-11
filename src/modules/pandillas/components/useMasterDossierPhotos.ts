'use client';
import {memberFrontPhotos} from '../memberFrontPhoto';
import { useEffect, useState } from 'react';
import { readInstitutionalMasterGangPhotos, type MasterGangPhotoReadResult } from '@/lib/institutionalPandillasReadActions';
import { legacyMemberFingerprint } from '../photo-evidence/identity';
import { bindDossierPhotos, type DossierPhotos } from '../photo-evidence/dossierPhotoDisplay';
import type { GangMember } from '../pandillas.mapper';
import { bindInstitutionalOrganizationMembers } from '../organizationInstitutionalBindings';
type PhotoReadFailureStatus='AUTH_REQUIRED'|'READ_DENIED'|'UNAVAILABLE';
export class MasterPhotoReadFailure extends Error {
  constructor(public readonly status:PhotoReadFailureStatus){super(status);}
}
async function readAuthorizedPhotos(gangId:string){
  let result:MasterGangPhotoReadResult;
  try{result=await readInstitutionalMasterGangPhotos(gangId);}catch{throw new MasterPhotoReadFailure('UNAVAILABLE');}
  if(!result||!['OK','AUTH_REQUIRED','READ_DENIED','UNAVAILABLE'].includes(result.status))throw new MasterPhotoReadFailure('UNAVAILABLE');
  if(result.status!=='OK')throw new MasterPhotoReadFailure(result.status);
  if(!result.data||result.data.gangId!==gangId)throw new MasterPhotoReadFailure('UNAVAILABLE');
  return result.data;
}
export async function loadMasterOrganizationEvidence(gangId: string, members: GangMember[], expected: {custodyProjectId: string; masterUpdatedAt: number}) {
  const data = await readAuthorizedPhotos(gangId);
  const fingerprints = await Promise.all(members.map(legacyMemberFingerprint));
  return {photos: bindDossierPhotos(data.projectId, gangId, fingerprints, data),
    bindings: await bindInstitutionalOrganizationMembers(members, {gangId, ...expected}, data)};
}
/** Only gang identity enters this adapter. Legacy custody is resolved on the server. */
export async function loadMasterDossierPhotos(gangId: string, members: GangMember[], strict = false): Promise<DossierPhotos[]> {
  const data = await readAuthorizedPhotos(gangId);
  const fingerprints = await Promise.all(members.map(legacyMemberFingerprint));
  const photos=bindDossierPhotos(data.projectId, gangId, fingerprints, data);
  try{const fronts=await memberFrontPhotos(gangId,members);return members.map((_,index)=>({...photos[index],additional:photos[index]?.additional||[],frontUrl:fronts[index]}));}catch(error){if(strict)throw error;return photos;}
}
export function useMasterDossierPhotos(gangId: string, members: GangMember[], enabled: boolean, username: string) {
  const [state, setState] = useState<{ gangId: string; members: GangMember[]; username: string;
    status:'OK'|PhotoReadFailureStatus;photos: DossierPhotos[] } | null>(null);
  useEffect(() => {
    setState(null);
    if (!enabled || !username || !gangId || gangId.startsWith('static-gang-')) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;
    const resolve = async () => {
      clearTimeout(timer);
      try {
        const photos=await loadMasterDossierPhotos(gangId,members);
        if(!cancelled){setState({gangId,members,username,status:'OK',photos});timer=setTimeout(resolve,90000);}
      }catch(error){
        if(!cancelled)setState({gangId,members,username,status:error instanceof MasterPhotoReadFailure?error.status:'UNAVAILABLE',photos:[]});
        // No automatic retry on denial or technical failure. A new view/scope/session triggers a new effect.
      }
    };
    void resolve();window.addEventListener('pandillas-gallery-updated',resolve);
    return () => { cancelled = true; clearTimeout(timer);window.removeEventListener('pandillas-gallery-updated',resolve); };
  }, [gangId, members, enabled, username]);
  return enabled && state?.status==='OK' && state.gangId === gangId && state.members === members && state.username === username ? state.photos : [];
}
