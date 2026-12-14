import type {GangMember} from './pandillas.mapper';
import {validateMemberCapture} from './memberCaptureValidation';
function canonical(value:unknown):unknown{
 if(Array.isArray(value))return value.map(canonical);
 if(value&&typeof value==='object')return Object.fromEntries(Object.entries(value).filter(([,v])=>v!==undefined).sort(([a],[b])=>a.localeCompare(b)).map(([k,v])=>[k,canonical(v)]));
 return value;
}
function content(member:GangMember){
 const {previousMemberFingerprint,newMemberRecord,memberRecordId,galleryIdentityKey,sharedProfileId,sharedProfileVersion,gangMemberships,requestedGangMemberships,requestedExistingMember,...data}=validateMemberCapture(member);
 return canonical(data);
}
/** Compare saved content, allowing only server-assigned identity and stripped submission markers. */
export function memberSaveReadbackMatches(submitted:GangMember[],readback:GangMember[]):boolean{
 if(submitted.length!==readback.length)return false;
 try{return submitted.every((member,index)=>{
  const saved=readback[index];
  if(member.memberRecordId!==undefined&&member.memberRecordId!==saved.memberRecordId)return false;
  if(member.galleryIdentityKey!==undefined&&member.galleryIdentityKey!==saved.galleryIdentityKey)return false;
  if(member.sharedProfileId&&member.sharedProfileId!==saved.sharedProfileId)return false;
  if(member.requestedExistingMember&&(!saved.sharedProfileId||!saved.gangMemberships?.some(row=>row.gangId===member.requestedExistingMember!.sourceGangId)))return false;
  if(member.requestedGangMemberships?.length){
   if(!saved.sharedProfileId||!Number.isSafeInteger(saved.sharedProfileVersion))return false;
   for(const request of member.requestedGangMemberships){if(!saved.gangMemberships?.some(row=>row.gangId===request.gangId&&row.rol===request.rol.trim()))return false;}
  }
  return JSON.stringify(content(member))===JSON.stringify(content(saved));
 });}catch{return false;}
}
