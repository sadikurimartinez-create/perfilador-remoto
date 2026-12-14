import {randomUUID,createHash} from 'crypto';
import {legacyMemberFingerprint} from '@/modules/pandillas/photo-evidence/identity';
import {memberGalleryKey} from '@/modules/pandillas/memberGallery';
import type {GangMember} from '@/modules/pandillas/pandillas.mapper';
export async function preserveMemberCaptureIdentities(before:GangMember[],after:GangMember[]) {
 const fingerprints=await Promise.all(before.map(legacyMemberFingerprint));const used=new Set<number>();
 const continuities:Array<{previousFingerprint:string;nextFingerprint:string;nextName:string}>=[];
 const members:GangMember[]=[];
 for(const proposed of after){
  const {previousMemberFingerprint,newMemberRecord,...member}=proposed;
  if(Object.hasOwn(member,'requestedExistingMember')&&!member.requestedExistingMember)throw Error('MEMBER_LINK_INVALID');
  if(member.requestedExistingMember){if(!newMemberRecord||previousMemberFingerprint||member.memberRecordId||member.galleryIdentityKey||member.sharedProfileId||member.sharedProfileVersion||member.gangMemberships)throw Error('MEMBER_LINK_INVALID');members.push(member);continue;}
  if(newMemberRecord){if(previousMemberFingerprint||member.memberRecordId||member.galleryIdentityKey)throw Error('MEMBER_IDENTITY_CHANGED');const id=randomUUID();members.push({...member,memberRecordId:id,galleryIdentityKey:createHash('sha256').update(id).digest('hex')});continue;}
  if(!previousMemberFingerprint){
   if(member.galleryIdentityKey&&!member.memberRecordId)throw Error('MEMBER_IDENTITY_CHANGED');
   if(member.memberRecordId){const matches=before.filter(row=>row.memberRecordId===member.memberRecordId);if(matches.length!==1||matches[0].galleryIdentityKey!==member.galleryIdentityKey)throw Error('MEMBER_IDENTITY_CHANGED');}
   members.push(member);continue;
  }
  const matches=fingerprints.flatMap((value,index)=>value===previousMemberFingerprint?[index]:[]);
  if(matches.length!==1||used.has(matches[0]))throw Error('MEMBER_IDENTITY_VERSION_CONFLICT');used.add(matches[0]);
  const prior=before[matches[0]],id=prior.memberRecordId||randomUUID(),galleryIdentityKey=await memberGalleryKey(prior);
  if(member.memberRecordId&&member.memberRecordId!==prior.memberRecordId)throw Error('MEMBER_IDENTITY_CHANGED');
  const next={...member,memberRecordId:id,galleryIdentityKey};members.push(next);
  continuities.push({previousFingerprint:previousMemberFingerprint,nextFingerprint:await legacyMemberFingerprint(next),nextName:next.nombre});
 }
 if(new Set(members.flatMap(member=>member.memberRecordId?[member.memberRecordId]:[])).size!==members.filter(member=>member.memberRecordId).length)throw Error('MEMBER_IDENTITY_AMBIGUOUS');
 if(new Set(members.flatMap(member=>member.galleryIdentityKey?[member.galleryIdentityKey]:[])).size!==members.filter(member=>member.galleryIdentityKey).length)throw Error('MEMBER_IDENTITY_AMBIGUOUS');
 return {members,continuities};
}
