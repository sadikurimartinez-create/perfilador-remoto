import 'server-only';
import {createHash} from 'crypto';
import {createCanvas,loadImage} from '@napi-rs/canvas';
import {getInstitutionalAdminDb} from '@/lib/firebaseAdmin';
import {authorizePandillasGangAccess} from './pandillasCatalogReadAccess';
import {resolveInstitutionalSessionIdentity} from './institutionalSessionIdentityService';
import {createGangGalleryService} from './pandillasGangGalleryService';
import {resolveGangPrimaryPhotoUrls} from './institutionalPandillasPhotoBoundary';
import {memberGalleryKey,memberGalleryKinds} from '@/modules/pandillas/memberGallery';
import {legacyMemberFingerprint} from '@/modules/pandillas/photo-evidence/identity';
import {excludePrivateDossierData} from '@/modules/pandillas/dossierPrivateAddress';
import {buildMemberDossierView} from '@/modules/pandillas/memberDossierView';
import type {MemberSheetImage,MemberSheetSource} from '@/modules/pandillas/memberSheet';
import {canonicalSemanticValue} from '@/utils/institutionalDocumentSemanticIntegrity';
export const memberSheetHash=(value:unknown)=>createHash('sha256').update(canonicalSemanticValue(value)).digest('hex');
const bytesHash=(value:Uint8Array)=>createHash('sha256').update(value).digest('hex');
async function storedHistoricalImage(value:string){
 const url=new URL(value);if(url.protocol!=='https:'||url.username||url.password||!['storage.googleapis.com','firebasestorage.googleapis.com'].includes(url.hostname)||url.port)throw Error('MEMBER_SHEET_HISTORICAL_IMAGE_UNAVAILABLE');
 const response=await fetch(url,{redirect:'error',cache:'no-store',signal:AbortSignal.timeout(15000)}),mime=(response.headers.get('content-type')??'').split(';')[0];if(!response.ok||!['image/jpeg','image/png','image/gif','image/webp'].includes(mime))throw Error('MEMBER_SHEET_HISTORICAL_IMAGE_UNAVAILABLE');const reader=response.body?.getReader();if(!reader)throw Error('MEMBER_SHEET_HISTORICAL_IMAGE_UNAVAILABLE');const chunks:Uint8Array[]=[];let size=0;try{for(;;){const item=await reader.read();if(item.done)break;size+=item.value.length;if(size>4*1024*1024){await reader.cancel();throw Error('MEMBER_SHEET_HISTORICAL_IMAGE_UNAVAILABLE');}chunks.push(item.value);}}finally{reader.releaseLock();}return {bytes:Buffer.concat(chunks),mime};
}
export async function readMemberSheetSource(token:unknown,gangId:string,memberKey:string):Promise<MemberSheetSource>{
 if(!/^[A-Za-z0-9_-]{1,128}$/.test(gangId)||gangId.startsWith('static-gang-')||!/^[a-f0-9]{64}$/.test(memberKey))throw Error('MEMBER_SHEET_INVALID');
 const db=getInstitutionalAdminDb(),gang=(await db.doc('pandillas/'+gangId).get()).data();if(!gang||gang.deleted||gang.lifecycleDeletionPending||!Array.isArray(gang.integrantes)||!gang.projectId)throw Error('MEMBER_SHEET_DENIED');
 const grant=await authorizePandillasGangAccess({sessionToken:token,projectId:gang.projectId,gangId,action:'READ'});if(!grant.allowed)throw Error('MEMBER_SHEET_DENIED');
 const parent=(await db.doc('projects/'+gang.projectId).get()).data();if(!parent||parent.deleted||parent.lifecycleDeletionPending||parent.estado==='ARCHIVADO'||parent.status==='ARCHIVADO')throw Error('MEMBER_SHEET_DENIED');
 const keys=await Promise.all(gang.integrantes.map(memberGalleryKey)),index=keys.indexOf(memberKey);if(index<0||keys.lastIndexOf(memberKey)!==index)throw Error('MEMBER_SHEET_CHANGED');
 const original=gang.integrantes[index],member=excludePrivateDossierData(original),view=buildMemberDossierView(member,gang.nombre,{additional:[]},gang.informationReservation);
 const gallery=createGangGalleryService(),groups=await Promise.all(Object.keys(memberGalleryKinds).map(async kind=>({kind,rows:await gallery.list(token,gangId,kind,memberKey)})));
 const r4=await resolveGangPrimaryPhotoUrls(token,{projectId:gang.projectId,gangId}),r4key=await legacyMemberFingerprint(original),matches=r4.items.filter(item=>item.memberFingerprint===r4key);if(matches.length!==1)throw Error('MEMBER_SHEET_CHANGED');
 const row=matches[0],certified=[...(row.primaryPhoto?[row.primaryPhoto]:[]),...row.additionalPhotos];
 const attachments=groups.flatMap(group=>group.rows.map(item=>({id:item.id,kind:group.kind,name:item.name,mime:item.mime,createdAt:item.createdAt,frontSelectionOrder:item.frontSelectionOrder,fileDetails:item.fileDetails??null})));
 const images:MemberSheetImage[]=[];
 const append=async(id:string,label:string,bytes:Uint8Array,mime:string,expectedHash?:string,certified=false)=>{
  if(!['image/jpeg','image/png','image/gif','image/webp'].includes(mime)||!bytes.length||bytes.length>4*1024*1024)throw Error('MEMBER_SHEET_IMAGE_UNAVAILABLE');
  const sha256=bytesHash(bytes);if(expectedHash&&sha256!==expectedHash)throw Error('MEMBER_SHEET_IMAGE_UNAVAILABLE');
  const bitmap=await loadImage(Buffer.from(bytes));if(!bitmap.width||!bitmap.height||bitmap.width*bitmap.height>40000000)throw Error('MEMBER_SHEET_IMAGE_UNAVAILABLE');
  const scale=Math.min(1,1400/Math.max(bitmap.width,bitmap.height)),canvas=createCanvas(Math.max(1,Math.round(bitmap.width*scale)),Math.max(1,Math.round(bitmap.height*scale)));canvas.getContext('2d').fillStyle='#ffffff';canvas.getContext('2d').fillRect(0,0,canvas.width,canvas.height);canvas.getContext('2d').drawImage(bitmap,0,0,canvas.width,canvas.height);
  images.push({id,label,sha256,mime:'image/jpeg',width:canvas.width,height:canvas.height,data:new Uint8Array(canvas.toBuffer('image/jpeg',85)),certified});
 };
 for(const group of groups)for(const item of group.rows)if(item.mime.startsWith('image/')){const image=await gallery.image(token,gangId,item.id);await append(item.id,memberGalleryKinds[group.kind as keyof typeof memberGalleryKinds]+' — '+item.name,image.bytes,image.mime);}
 for(const photo of certified){const url=new URL(photo.derivedUrl);if(url.protocol!=='https:'||!['storage.googleapis.com','storage.cloud.google.com'].includes(url.hostname))throw Error('MEMBER_SHEET_IMAGE_UNAVAILABLE');const response=await fetch(url,{redirect:'error',cache:'no-store',signal:AbortSignal.timeout(15000)});if(!response.ok)throw Error('MEMBER_SHEET_IMAGE_UNAVAILABLE');const reader=response.body?.getReader();if(!reader)throw Error('MEMBER_SHEET_IMAGE_UNAVAILABLE');const chunks:Uint8Array[]=[];let size=0;try{for(;;){const value=await reader.read();if(value.done)break;size+=value.value.length;if(size>4*1024*1024){await reader.cancel();throw Error('MEMBER_SHEET_IMAGE_UNAVAILABLE');}chunks.push(value.value);}}finally{reader.releaseLock();}await append(photo.assetId,'Fotografía certificada R4',Buffer.concat(chunks),photo.mimeType,photo.derivedSha256,true);}
 // A saved historical image is data, never an arbitrary server-side URL capability.
 if(member.fotografiaUrl&&/^data:image\/(png|jpeg);base64,/.test(member.fotografiaUrl)){const [header,data]=member.fotografiaUrl.split(',');await append('historical','Fotografía histórica incorporada',Buffer.from(data,'base64'),header.includes('png')?'image/png':'image/jpeg');}
 else if(member.fotografiaUrl&&/^https:\/\/(?:storage|firebasestorage)\.googleapis\.com\//.test(member.fotografiaUrl)){const image=await storedHistoricalImage(member.fotografiaUrl);await append('historical','Fotografía histórica incorporada',image.bytes,image.mime);}
 else if(member.fotografiaUrl&&!/^(?:\/avatars\/|\/images\/avatar|https:\/\/ui-avatars\.com\/)/.test(member.fotografiaUrl)){
  let incorporated=false;try{const url=new URL(member.fotografiaUrl,'https://local.invalid');incorporated=url.origin==='https://local.invalid'&&url.pathname==='/api/pandillas/gallery-image'&&url.searchParams.get('gangId')===gangId&&images.some(image=>image.id===url.searchParams.get('id'));}catch{}
  if(!incorporated)throw Error('MEMBER_SHEET_HISTORICAL_IMAGE_UNAVAILABLE');
 }
 view.photos=[];
 if(attachments.length)view.sections.push({title:'Archivos incorporados al dossier',fields:attachments.map((item,i)=>({label:`Archivo ${i+1}`,value:[memberGalleryKinds[item.kind as keyof typeof memberGalleryKinds],item.name,item.mime,item.createdAt,item.fileDetails?.context].filter(Boolean).join('\n')}))});
 const manifest={schema:'MEMBER_SHEET_SOURCE_V1',gangId,projectId:gang.projectId,memberKey,view,attachments,images:images.map(({data,...image})=>image),r4:certified.map(({derivedUrl,...photo})=>photo)};
 return {gangId,projectId:gang.projectId,memberKey,actorId:grant.actor.institutionalUserId,view,images,fingerprint:memberSheetHash(manifest),manifest};
}
export async function assertMemberSheetCurrent(token:unknown,source:MemberSheetSource){const fresh=await readMemberSheetSource(token,source.gangId,source.memberKey),actor=await resolveInstitutionalSessionIdentity(token);if(fresh.fingerprint!==source.fingerprint||fresh.actorId!==source.actorId||actor.institutionalUserId!==source.actorId)throw Error('MEMBER_SHEET_CHANGED');return fresh;}
