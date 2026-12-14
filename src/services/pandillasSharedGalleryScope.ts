import 'server-only';
import type {Firestore} from 'firebase-admin/firestore';
import {memberGalleryKey} from '@/modules/pandillas/memberGallery';
import {legacyMemberFingerprint} from '@/modules/pandillas/photo-evidence/identity';
import {activeMemberGang,projectSharedMember,type SharedMemberRecord} from './pandillasSharedMemberService';

/** Resolves only a server-recorded link, never a client-supplied storage pointer.
 * Callers authorize both the requested gang and the returned evidence custody. */
export async function resolveSharedGalleryScope(db:Firestore,gangId:string,memberKey:string){
 const gang=(await db.doc('pandillas/'+gangId).get()).data();
 if(!activeMemberGang(gang))throw Error('GALLERY_DENIED');
 const members=Array.isArray(gang!.integrantes)?gang!.integrantes:[],keys=await Promise.all(members.map(memberGalleryKey)),index=keys.indexOf(memberKey);
 if(index<0||keys.lastIndexOf(memberKey)!==index)throw Error('GALLERY_MEMBER_STALE');
 const member=members[index];
 if(!member.sharedProfileId)return {gangId,projectId:gang!.projectId as string,member};
 if(!/^[A-Za-z0-9_-]{1,128}$/.test(member.sharedProfileId))throw Error('GALLERY_DENIED');
 const profile=(await db.doc('pandillasSharedMembers/'+member.sharedProfileId).get()).data() as SharedMemberRecord|undefined;
 if(!profile||profile.schema!=='PANDILLAS_SHARED_MEMBER_V1'||profile.version!==member.sharedProfileVersion||!profile.memberships.some(row=>row.gangId===gangId&&row.projectId===gang!.projectId)||!/^[A-Za-z0-9_-]{1,128}$/.test(profile.galleryGangId)||await legacyMemberFingerprint(projectSharedMember(member.sharedProfileId,profile,gangId))!==await legacyMemberFingerprint(member))throw Error('GALLERY_MEMBER_STALE');
 const origin=(await db.doc('pandillas/'+profile.galleryGangId).get()).data(),membership=profile.memberships.find(row=>row.gangId===profile.galleryGangId);
 if(!activeMemberGang(origin)||!membership||membership.projectId!==origin!.projectId)throw Error('GALLERY_DENIED');
 const matches=origin!.integrantes?.filter((row:any)=>row.sharedProfileId===member.sharedProfileId)??[];
 if(matches.length!==1||await legacyMemberFingerprint(matches[0])!==await legacyMemberFingerprint(projectSharedMember(member.sharedProfileId,profile,profile.galleryGangId)))throw Error('GALLERY_MEMBER_STALE');
 return {gangId:profile.galleryGangId,projectId:origin!.projectId as string,member:matches[0]};
}
