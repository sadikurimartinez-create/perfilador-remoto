import 'server-only';
import {findMemberNameMatches,type ExistingMemberLink} from '@/modules/pandillas/pandillasMemberNameMatch';
import type {GangEntity} from '@/modules/pandillas/pandillas.mapper';
import {legacyMemberFingerprint} from '@/modules/pandillas/photo-evidence/identity';
import {memberGalleryKey} from '@/modules/pandillas/memberGallery';
import {createGangGalleryService} from './pandillasGangGalleryService';
import {resolveGangPrimaryPhotoUrls} from './institutionalPandillasPhotoBoundary';

const validId=(v:unknown):v is string=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(v)&&!v.startsWith('static-gang-');
/** The catalog supplier must perform the normal institutional READ authorization.
 * No search or client decision grants WRITE access or establishes identity. */
export function createMemberMatchReadService(deps:{list:()=>Promise<GangEntity[]>;photo?:(token:unknown,gang:GangEntity,member:any)=>Promise<string|null>}){
 return {async read(token:unknown,input:any){
  if(!input||typeof input!=='object'||Array.isArray(input))throw Error('MEMBER_MATCH_INVALID');
  if(input.action==='SEARCH'){
   if(Object.keys(input).sort().join()!=='action,currentGangId,name'||typeof input.name!=='string'||input.name.trim().length<3||input.name.length>120||!validId(input.currentGangId))throw Error('MEMBER_MATCH_INVALID');
   const gangs=await deps.list();
   if(gangs.filter(row=>row.id===input.currentGangId).length!==1)throw Error('MEMBER_MATCH_DENIED');
   return {matches:await findMemberNameMatches(gangs,input.name,input.currentGangId)};
  }
  if(!['SOURCE','PHOTO'].includes(input.action)||Object.keys(input).sort().join()!=='action,source')throw Error('MEMBER_MATCH_INVALID');
  const source=input.source as ExistingMemberLink;
  if(!source||Object.keys(source).sort().join()!=='expectedSourceVersion,memberFingerprint,sourceGangId'||!validId(source.sourceGangId)||!/^[a-f0-9]{64}$/.test(source.memberFingerprint)||source.expectedSourceVersion!==null&&!Number.isSafeInteger(source.expectedSourceVersion))throw Error('MEMBER_MATCH_INVALID');
  const gangs=(await deps.list()).filter(row=>row.id===source.sourceGangId);
  if(gangs.length!==1)throw Error('MEMBER_MATCH_DENIED');
  const gang=gangs[0];if((gang.updatedAt??null)!==source.expectedSourceVersion)throw Error('MEMBER_MATCH_CHANGED');
  const custodyProjectId=gang.projectId;if(!validId(custodyProjectId))throw Error('MEMBER_MATCH_DENIED');
  const hashes=await Promise.all(gang.integrantes.map(legacyMemberFingerprint)),index=hashes.indexOf(source.memberFingerprint);
  if(index<0||hashes.lastIndexOf(source.memberFingerprint)!==index)throw Error('MEMBER_MATCH_CHANGED');
  const member=gang.integrantes[index];
  if(input.action==='SOURCE')return {member,source};
  if(deps.photo)return {url:await deps.photo(token,gang,member)};
  const key=await memberGalleryKey(member);
  try{
   const images=await createGangGalleryService().list(token,gang.id!,'MEMBER_FRONT',key);
   const chosen=images.sort((a,b)=>(b.frontSelectionOrder??0)-(a.frontSelectionOrder??0)||(b.captureOrder??0)-(a.captureOrder??0))[0];
   if(chosen)return {url:chosen.url};
  }catch{}
  try{const result=await resolveGangPrimaryPhotoUrls(token,{projectId:custodyProjectId,gangId:gang.id!}),photo=result.items.find(row=>row.memberFingerprint===source.memberFingerprint)?.derivedUrl;if(photo)return {url:photo};}catch{}
  const historical=member.fotografiaUrl;
  if(historical&&/^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/=\s]+$/.test(historical)&&historical.length<6*1024*1024)return {url:historical};
  if(historical){try{const url=new URL(historical,'https://local.invalid');if(url.origin==='https://local.invalid'&&url.pathname==='/api/pandillas/gallery-image'||url.protocol==='https:'&&['storage.googleapis.com','firebasestorage.googleapis.com'].includes(url.hostname)&&!url.username&&!url.password)return {url:historical};}catch{}}
  return {url:null};
 }};
}
