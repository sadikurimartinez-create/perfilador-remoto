import 'server-only';
import {randomUUID} from 'crypto';
import type {Firestore,Transaction,DocumentData} from 'firebase-admin/firestore';
import type {GangMember} from '@/modules/pandillas/pandillas.mapper';
import {sharedMemberContent,type GangMembership} from '@/modules/pandillas/sharedMemberModel';
import {legacyMemberFingerprint} from '@/modules/pandillas/photo-evidence/identity';
import {memberGalleryKey} from '@/modules/pandillas/memberGallery';
import {planMemberPhotoContinuity} from './pandillasMemberPhotoContinuity';

export const SHARED_MEMBER_ERRORS=['MEMBER_LINK_INVALID','MEMBER_LINK_DENIED','MEMBER_LINK_UNAVAILABLE','MEMBER_LINK_VERSION_CONFLICT','MEMBER_LINK_COLLISION','MEMBER_LINK_METADATA_FORBIDDEN','MEMBER_LINK_REMOVAL_BLOCKED','MEMBER_LINK_CAPACITY'];
export const activeMemberGang=(data:any)=>!!data && !data.deleted && !data.lifecycleDeletionPending && data.estado!=='ARCHIVADO' && data.status!=='ARCHIVADO';
const validId=(id:unknown):id is string=>typeof id==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(id)&&!id.startsWith('static-gang-');
const canonical=(value:unknown):string=>JSON.stringify(value,(_key,item)=>item&&typeof item==='object'&&!Array.isArray(item)?Object.fromEntries(Object.entries(item).filter(([,v])=>v!==undefined).sort(([a],[b])=>a.localeCompare(b))):item);
export type SharedMemberRecord={schema:'PANDILLAS_SHARED_MEMBER_V1';version:number;profile:Omit<GangMember,'rol'|'estatusPandilla'>;memberships:GangMembership[];galleryGangId:string;createdAt:number;updatedAt:number;updatedBy:string};
export function projectSharedMember(id:string,record:SharedMemberRecord,gangId:string):GangMember {
 const membership=record.memberships.find(row=>row.gangId===gangId);
 if(!membership)throw Error('MEMBER_LINK_UNAVAILABLE');
 return {...record.profile,rol:membership.rol,...(membership.estatusPandilla?{estatusPandilla:membership.estatusPandilla}:{}),sharedProfileId:id,sharedProfileVersion:record.version,gangMemberships:record.memberships};
}

/** Reads and validates the entire fan-out before returning any writes. Called only
 * inside the existing gang SAVE transaction, so no partial links or stale copies. */
export async function prepareSharedMemberSave(input:{db:Firestore;tx:Transaction;gangId:string;before:DocumentData;after:DocumentData;now:number;actor:string;authorize:(gangId:string,projectId:string)=>Promise<void>}) {
 const {db,tx,gangId,before,after,now,actor}=input;
 const writes=new Map<string,DocumentData>(),gangs=new Map<string,DocumentData>([[gangId,after]]),originals=new Map<string,DocumentData>([[gangId,before]]);
 const previous:GangMember[]=before.integrantes??[],proposed:GangMember[]=after.integrantes??[];
 if(previous.some(row=>row.sharedProfileId&&!proposed.some(next=>next.memberRecordId===row.memberRecordId)))throw Error('MEMBER_LINK_REMOVAL_BLOCKED');
 const source:GangMember[]=[];
 const touched=new Set<string>();
 async function readGang(id:string){
  if(!gangs.has(id)){
   const row=(await tx.get(db.doc('pandillas/'+id))).data();
   if(!activeMemberGang(row)||!validId(row!.projectId)||!Array.isArray(row!.integrantes))throw Error('MEMBER_LINK_UNAVAILABLE');
   const project=(await tx.get(db.doc('projects/'+row!.projectId))).data();
   if(!activeMemberGang(project))throw Error('MEMBER_LINK_UNAVAILABLE');
   await input.authorize(id,row!.projectId);
   originals.set(id,row!);gangs.set(id,{...row!,integrantes:[...row!.integrantes]});
  }
  return gangs.get(id)!;
 }
 for(const submitted of proposed){
  const {requestedGangMemberships:requests,...clean}=submitted;
  const prior=previous.find(row=>row.memberRecordId&&row.memberRecordId===clean.memberRecordId);
  for(const field of ['sharedProfileId','sharedProfileVersion','gangMemberships'] as const){
   if(canonical(clean[field])!==canonical(prior?.[field]))throw Error('MEMBER_LINK_METADATA_FORBIDDEN');
  }
  if(requests!==undefined&&(!Array.isArray(requests)||requests.length>49))throw Error('MEMBER_LINK_INVALID');
  const seen=new Set<string>();
  for(const request of requests??[]){
   if(!request||Object.keys(request).sort().join()!=='expectedUpdatedAt,gangId,rol'||!validId(request.gangId)||request.gangId===gangId||seen.has(request.gangId)||typeof request.rol!=='string'||!request.rol.trim()||request.rol.length>160||request.expectedUpdatedAt!==null&&!Number.isSafeInteger(request.expectedUpdatedAt))throw Error('MEMBER_LINK_INVALID');
   seen.add(request.gangId);
  }
  if(!prior?.sharedProfileId&&!requests?.length){source.push(clean);continue;}
  if(!clean.memberRecordId||!clean.galleryIdentityKey)throw Error('MEMBER_LINK_INVALID');
  const profileId=prior?.sharedProfileId??randomUUID();
  if(!validId(profileId))throw Error('MEMBER_LINK_INVALID');
  const path='pandillasSharedMembers/'+profileId;
  const stored=(await tx.get(db.doc(path))).data() as SharedMemberRecord|undefined;
  if(prior?.sharedProfileId){
   if(!stored||stored.schema!=='PANDILLAS_SHARED_MEMBER_V1'||!Number.isSafeInteger(stored.version)||stored.version!==prior.sharedProfileVersion||canonical(projectSharedMember(profileId,stored,gangId))!==canonical(prior))throw Error('MEMBER_LINK_VERSION_CONFLICT');
  }else if(stored)throw Error('MEMBER_LINK_COLLISION');
  const memberships:GangMembership[]=stored?stored.memberships.map(row=>({...row})):[{gangId,gangName:after.nombre,projectId:after.projectId,rol:clean.rol,...(clean.estatusPandilla?{estatusPandilla:clean.estatusPandilla}:{})}];
  if(memberships.length>50||new Set(memberships.map(row=>row.gangId)).size!==memberships.length)throw Error('MEMBER_LINK_CAPACITY');
  const own=memberships.find(row=>row.gangId===gangId)!;
  Object.assign(own,{gangName:after.nombre,rol:clean.rol});delete own.estatusPandilla;
  if(clean.estatusPandilla)own.estatusPandilla=clean.estatusPandilla;
  for(const request of requests??[]){
   const target=await readGang(request.gangId);
   if((target.updatedAt??null)!==request.expectedUpdatedAt)throw Error('MEMBER_LINK_VERSION_CONFLICT');
   const existing=memberships.find(row=>row.gangId===request.gangId);
   if(existing){if(existing.rol!==request.rol.trim()){existing.rol=request.rol.trim();existing.estatusPandilla='Otro';}}
   else memberships.push({gangId:request.gangId,projectId:target.projectId,gangName:target.nombre,rol:request.rol.trim(),estatusPandilla:'Otro'});
  }
  if(memberships.length>50)throw Error('MEMBER_LINK_CAPACITY');
  const content=sharedMemberContent(clean);
  // Skip unchanged shared members during a general gang save, preventing stale
  // client projections from becoming a second source of truth.
  if(stored&&canonical(content)===canonical(stored.profile)&&canonical(memberships)===canonical(stored.memberships)){source.push(prior!);continue;}
  for(const membership of memberships){
   if(!validId(membership.gangId)||!validId(membership.projectId))throw Error('MEMBER_LINK_UNAVAILABLE');
   const target=await readGang(membership.gangId);
   if(target.projectId!==membership.projectId)throw Error('MEMBER_LINK_UNAVAILABLE');
   membership.gangName=target.nombre;
   const rows:GangMember[]=target.integrantes;
   const linked=rows.filter(row=>row.sharedProfileId===profileId);
   const existed=stored?.memberships.some(row=>row.gangId===membership.gangId);
   if(membership.gangId!==gangId){
    if(existed){if(linked.length!==1||canonical(linked[0])!==canonical(projectSharedMember(profileId,stored!,membership.gangId)))throw Error('MEMBER_LINK_VERSION_CONFLICT');}
    else {
     const key=await memberGalleryKey(clean);
     if(rows.some(row=>row.memberRecordId===clean.memberRecordId||clean.curp?.trim()&&row.curp?.trim().toUpperCase()===clean.curp.trim().toUpperCase())||(await Promise.all(rows.map(memberGalleryKey))).includes(key))throw Error('MEMBER_LINK_COLLISION');
     if(rows.length>=200)throw Error('MEMBER_LINK_CAPACITY');
    }
   }
  }
  const record:SharedMemberRecord={schema:'PANDILLAS_SHARED_MEMBER_V1',version:(stored?.version??0)+1,profile:content,memberships,galleryGangId:stored?.galleryGangId??gangId,createdAt:stored?.createdAt??now,updatedAt:now,updatedBy:actor};
  writes.set(path,record);
  for(const membership of memberships){
   const projection=projectSharedMember(profileId,record,membership.gangId);
   if(membership.gangId===gangId){source.push(projection);continue;}
   const target=gangs.get(membership.gangId)!;
   const index=target.integrantes.findIndex((row:GangMember)=>row.sharedProfileId===profileId);
   if(index<0)target.integrantes.push(projection);else target.integrantes[index]=projection;
   touched.add(membership.gangId);
  }
 }
 // Continue existing reviewed documentary bindings in every affected master.
 // Their source documents, review status and storage custody remain untouched.
 for(const id of touched){
  const old=originals.get(id)!,target=gangs.get(id)!;
  const rows=await tx.get(db.collection(`projects/${target.projectId}/pandillasMemberIdentities`).where('gangId','==',id).limit(201));
  if(rows.docs.length>200)throw Error('MEMBER_LINK_CAPACITY');
  const explicit=[];
  for(const member of old.integrantes as GangMember[]){
   const next=target.integrantes.find((row:GangMember)=>row.memberRecordId&&row.memberRecordId===member.memberRecordId);
   if(next)explicit.push({previousFingerprint:await legacyMemberFingerprint(member),nextFingerprint:await legacyMemberFingerprint(next),nextName:next.nombre});
  }
  const changes=await planMemberPhotoContinuity(old.integrantes,target.integrantes,rows.docs.map(row=>row.data()).filter(row=>row.projectId===target.projectId&&row.gangId===id) as any,explicit);
  for(const change of changes)writes.set(`projects/${target.projectId}/pandillasMemberIdentities/${change.identity.id}`,{...change.identity,legacyMemberFingerprint:change.fingerprint,...(change.name?{legacyMemberName:change.name}:{}),version:change.identity.version+1,updatedAt:now});
  writes.set('pandillas/'+id,{...target,updatedBy:actor,updatedAt:Math.max(now,(target.updatedAt??0)+1)});
 }
 if(writes.size>440)throw Error('MEMBER_LINK_CAPACITY');
 return {members:source,writes};
}
