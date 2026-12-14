import 'server-only';
import {resolveSharedGalleryScope} from './pandillasSharedGalleryScope';
import {createHash,randomUUID} from 'crypto';
import {getInstitutionalAdminDb,getInstitutionalAdminBucket} from '@/lib/firebaseAdmin';
import {authorizeInstitutionalProjectAccess} from './institutionalProjectAccessService';
import {authorizePandillasGangAccess} from './pandillasCatalogReadAccess';
import {validatePandillasPhotoBytes} from './institutionalPandillasPhotoAssetService';
import {isMemberGalleryKind,memberGalleryKey} from '@/modules/pandillas/memberGallery';
import {reportContextId} from '@/modules/pandillas/pandillasReportDraftContract';
import {validateMemberFileDetails,type MemberFileDetails} from '@/modules/pandillas/memberFileDetails';
import {galleryFileMime} from './pandillasGalleryFileMime';
const hash=(v:Buffer|string)=>createHash('sha256').update(v).digest('hex');
export function createGangGalleryService(overrides:Partial<{database:typeof getInstitutionalAdminDb;bucket:typeof getInstitutionalAdminBucket;authorize:typeof authorizeInstitutionalProjectAccess;validate:typeof validatePandillasPhotoBytes}>={}){
 const d={database:getInstitutionalAdminDb,bucket:getInstitutionalAdminBucket,authorize:authorizeInstitutionalProjectAccess,validate:validatePandillasPhotoBytes,...overrides};
 async function scope(token:unknown,gangId:string,write=false){if(!reportContextId(gangId)||gangId.startsWith('static-gang-'))throw Error('GALLERY_INVALID');const db=d.database(),gang=(await db.doc('pandillas/'+gangId).get()).data();if(!gang||gang.deleted||!reportContextId(gang.projectId))throw Error('GALLERY_DENIED');const parent=(await db.doc('projects/'+gang.projectId).get()).data();if(!parent||parent.deleted||parent.estado==='ARCHIVADO'||parent.status==='ARCHIVADO')throw Error('GALLERY_DENIED');let actor='';for(const action of write?['READ','WRITE'] as const:['READ'] as const){const grant:Awaited<ReturnType<typeof authorizeInstitutionalProjectAccess>>=await (overrides.authorize?d.authorize({sessionToken:token,projectId:gang.projectId,action}):authorizePandillasGangAccess({sessionToken:token,projectId:gang.projectId,gangId,action}));if(!grant.allowed||grant.projectId!==gang.projectId||actor&&actor!==grant.actor.institutionalUserId)throw Error('GALLERY_DENIED');actor=grant.actor.institutionalUserId;}return {projectId:gang.projectId as string,actor};}
 async function memberScope(token:unknown,gangId:string,kind:string,memberKey?:string,write=false){
  if(!['GRAFFITI','GROUP','ANNEX'].includes(kind)&&!isMemberGalleryKind(kind))throw Error('GALLERY_INVALID');
  if(isMemberGalleryKind(kind)!==!!memberKey||memberKey&&!/^[a-f0-9]{64}$/.test(memberKey))throw Error('GALLERY_MEMBER_REQUIRED');
  const s=await scope(token,gangId,write);
  if(memberKey){const gang=(await d.database().doc('pandillas/'+gangId).get()).data();const members=gang?.integrantes;if(!Array.isArray(members))throw Error('GALLERY_MEMBER_REQUIRED');const keys=await Promise.all(members.map((member:any)=>memberGalleryKey(member)));if(keys.filter(key=>key===memberKey).length!==1)throw Error('GALLERY_MEMBER_STALE');}
  return s;
 }
 // Selecting a front photo is separate from certifying documentary evidence.
 // Originals and R4 identities/associations remain unchanged.
 async function selectFront(token:unknown,gangId:string,memberKey:string,id:string){
  const s=await memberScope(token,gangId,'MEMBER_FRONT',memberKey,true),db=d.database(),ref=db.doc(`projects/${s.projectId}/pandillasGalleryImages/${id}`),counterRef=db.doc(`projects/${s.projectId}/pandillasGalleryCounters/${gangId}-MEMBER_FRONT-${memberKey}`);
  return db.runTransaction(async tx=>{const [image,counter,master,parent]=await Promise.all([tx.get(ref),tx.get(counterRef),tx.get(db.doc('pandillas/'+gangId)),tx.get(db.doc('projects/'+s.projectId))]),row=image.data(),c=counter.data(),g=master.data(),p=parent.data();if(!row||row.deleted||row.id!==id||row.projectId!==s.projectId||row.gangId!==gangId||row.kind!=='MEMBER_FRONT'||row.memberKey!==memberKey||!g||g.deleted||g.projectId!==s.projectId||!p||p.deleted||p.lifecycleDeletionPending||p.estado==='ARCHIVADO'||p.status==='ARCHIVADO')throw Error('GALLERY_DENIED');const keys=await Promise.all((g.integrantes??[]).map((m:any)=>memberGalleryKey(m)));if(keys.filter(k=>k===memberKey).length!==1)throw Error('GALLERY_MEMBER_STALE');if(c?.primaryImageId===id&&Number.isSafeInteger(row.frontSelectionOrder)&&row.frontSelectionOrder>0)return row;const order=(c?.lastFrontSelectionOrder??0)+1;if(!Number.isSafeInteger(order)||order<1)throw Error('GALLERY_INVALID');const selectedAt=new Date().toISOString(),next={...row,frontSelectionOrder:order};tx.update(ref,{frontSelectionOrder:order});tx.set(counterRef,{...c,lastFrontSelectionOrder:order,primaryImageId:id});tx.create(db.doc('audit_logs/gallery-front-selection-'+randomUUID()),{action:'GANG_MEMBER_FRONT_SELECTED',projectId:s.projectId,entityId:gangId,memberKey,imageId:id,previousImageId:c?.primaryImageId??null,selectionOrder:order,actorInstitutionalUserId:s.actor,timestamp:selectedAt,source:'SERVER'});return next;});
 }
 const view=(row:any)=>({id:row.id,kind:row.kind,name:row.name,mime:row.mime,bytes:row.bytes,createdAt:row.createdAt,captureOrder:row.captureOrder??0,frontSelectionOrder:row.frontSelectionOrder??0,...(row.memberKey?{memberKey:row.memberKey}:{}),...(row.kind==='MEMBER_FILE'&&row.fileDetails?{fileDetails:row.fileDetails}:{}),url:'/api/pandillas/gallery-image?'+new URLSearchParams({gangId:row.gangId,id:row.id})});
 const local={async fronts(token:unknown,gangId:string){const s=await scope(token,gangId),rows=await d.database().collection(`projects/${s.projectId}/pandillasGalleryImages`).where('gangId','==',gangId).where('kind','==','MEMBER_FRONT').limit(2001).get();if(rows.docs.length>2000)throw Error('GALLERY_CAPACITY');await scope(token,gangId);return rows.docs.filter(row=>!row.data().deleted).map(row=>view(row.data())).sort((a,b)=>a.createdAt.localeCompare(b.createdAt)||a.captureOrder-b.captureOrder||a.id.localeCompare(b.id));},async list(token:unknown,gangId:string,kind:string,memberKey?:string){const s=await memberScope(token,gangId,kind,memberKey);let query=d.database().collection(`projects/${s.projectId}/pandillasGalleryImages`).where('gangId','==',gangId).where('kind','==',kind);if(memberKey)query=query.where('memberKey','==',memberKey);const rows=await query.limit(101).get();if(rows.docs.length>100)throw Error('GALLERY_CAPACITY');await memberScope(token,gangId,kind,memberKey);return rows.docs.filter(r=>!r.data().deleted).map(r=>view(r.data())).sort((a,b)=>a.createdAt.localeCompare(b.createdAt)||a.captureOrder-b.captureOrder||a.id.localeCompare(b.id));},
 async ingest(token:unknown,input:{gangId:string;kind:string;name:string;bytes:Buffer;memberKey?:string;fileDetails?:MemberFileDetails}){const {gangId,kind,name,bytes,memberKey}=input;
 if(!['GRAFFITI','GROUP','ANNEX'].includes(kind)&&!isMemberGalleryKind(kind)||typeof name!=='string'||!name.trim()||name.length>180||/[\/\\\x00-\x1f]/.test(name)||!Buffer.isBuffer(bytes)||bytes.length<1||bytes.length>4*1024*1024)throw Error('GALLERY_INVALID');
 const fileDetails=kind==='MEMBER_FILE'?validateMemberFileDetails(input.fileDetails):undefined;
 const s=await memberScope(token,gangId,kind,memberKey,true),sha=hash(bytes),mime=galleryFileMime(bytes,name);const documentKind=kind==='ANNEX'||kind==='MEMBER_FILE';if(!['image/png','image/jpeg'].includes(mime)&&!documentKind)throw Error('GALLERY_IMAGE_REQUIRED');if(mime==='image/png'||mime==='image/jpeg')await d.validate({bytes,mimeType:mime,sha256:sha},false);
 const identity=memberKey?[gangId,kind,memberKey,sha]:[gangId,kind,sha];if(fileDetails)identity.push(fileDetails.contentCategory,fileDetails.context);
 const id=hash(JSON.stringify(identity)),ref=d.database().doc(`projects/${s.projectId}/pandillasGalleryImages/${id}`),prior=(await ref.get()).data();if(prior&&!prior.deleted){await memberScope(token,gangId,kind,memberKey,true);return view(kind==='MEMBER_FRONT'?await selectFront(token,gangId,memberKey!,id):prior);}
 const objectPath=`projects/${s.projectId}/gang-gallery/${gangId}/${kind}/${memberKey?memberKey+'/':''}${sha}.bin`,file=d.bucket().file(objectPath);
 await memberScope(token,gangId,kind,memberKey,true);try{await file.save(bytes,{resumable:false,validation:'crc32c',preconditionOpts:{ifGenerationMatch:0},metadata:{contentType:'application/octet-stream',cacheControl:'private, no-store',metadata:{sha256:sha}}});}catch(e){if(Number((e as any)?.code)!==412)throw e;}
 const [meta]=await file.getMetadata(),generation=String(meta.generation);if(!/^[1-9][0-9]*$/.test(generation)||String(meta.size)!==String(bytes.length))throw Error('GALLERY_STORAGE_INTEGRITY');const [stored]=await d.bucket().file(objectPath,{generation}).download({validation:'crc32c'});if(hash(stored)!==sha)throw Error('GALLERY_STORAGE_INTEGRITY');
 const fresh=await memberScope(token,gangId,kind,memberKey,true);if(fresh.actor!==s.actor||fresh.projectId!==s.projectId)throw Error('GALLERY_DENIED');
 const row={id,gangId,projectId:s.projectId,kind,...(memberKey?{memberKey}:{}),...(fileDetails?{fileDetails}:{}),name,bytes:bytes.length,captureOrder:0,sha256:sha,mime,objectPath,generation,createdAt:new Date().toISOString(),createdBy:s.actor};
 await d.database().runTransaction(async tx=>{const counterRef=d.database().doc(`projects/${s.projectId}/pandillasGalleryCounters/${gangId}-${kind}${memberKey?'-'+memberKey:''}`),current=await tx.get(ref),counter=(await tx.get(counterRef)).data(),master=(await tx.get(d.database().doc('pandillas/'+gangId))).data();if(!master||master.projectId!==s.projectId||master.deleted)throw Error('GALLERY_DENIED');if(memberKey){const keys=await Promise.all((master.integrantes??[]).map((member:any)=>memberGalleryKey(member)));if(keys.filter(key=>key===memberKey).length!==1)throw Error('GALLERY_MEMBER_STALE');}if(current.exists&&!current.data()?.deleted)return;const count=counter?.count??0;if(!Number.isSafeInteger(count)||count>=100)throw Error('GALLERY_CAPACITY');row.captureOrder=(counter?.lastOrder??count)+1;tx.set(counterRef,{...counter,count:count+1,lastOrder:row.captureOrder});tx.set(ref,row);tx.create(d.database().doc('audit_logs/gallery-'+id+'-'+Date.now()),{projectId:s.projectId,entityId:gangId,action:'GANG_GALLERY_UPLOAD',actorInstitutionalUserId:s.actor,kind,imageId:id,timestamp:row.createdAt,source:'SERVER'});});return view(kind==='MEMBER_FRONT'?await selectFront(token,gangId,memberKey!,id):row);
 },async remove(token:unknown,gangId:string,id:string){
  if(!/^[a-f0-9]{64}$/.test(id))throw Error('GALLERY_INVALID');const s=await scope(token,gangId,true),db=d.database(),ref=db.doc(`projects/${s.projectId}/pandillasGalleryImages/${id}`),row=(await ref.get()).data();
  if(!row||row.gangId!==gangId||row.projectId!==s.projectId)throw Error('GALLERY_DENIED');await memberScope(token,gangId,row.kind,row.memberKey,true);
  await db.runTransaction(async tx=>{const current=(await tx.get(ref)).data(),counterRef=db.doc(`projects/${s.projectId}/pandillasGalleryCounters/${gangId}-${row.kind}${row.memberKey?'-'+row.memberKey:''}`),counter=(await tx.get(counterRef)).data();if(!current||current.deleted)return;tx.update(ref,{deleted:true,deletedAt:new Date().toISOString(),deletedBy:s.actor});tx.set(counterRef,{...counter,count:Math.max(0,(counter?.count||1)-1)});tx.create(db.doc('audit_logs/gallery-delete-'+id+'-'+Date.now()),{projectId:s.projectId,entityId:gangId,action:'GANG_GALLERY_DELETE',actorInstitutionalUserId:s.actor,imageId:id,source:'SERVER',timestamp:new Date().toISOString()});});return {deleted:true};
 },async image(token:unknown,gangId:string,id:string){if(!/^[a-f0-9]{64}$/.test(id))throw Error('GALLERY_INVALID');const s=await scope(token,gangId),row=(await d.database().doc(`projects/${s.projectId}/pandillasGalleryImages/${id}`).get()).data();
 if(!row||row.deleted||row.id!==id||row.gangId!==gangId||row.projectId!==s.projectId||!['GRAFFITI','GROUP','ANNEX'].includes(row.kind)&&!isMemberGalleryKind(row.kind)||!['image/png','image/jpeg','image/gif','image/webp','video/mp4','video/webm','text/plain','application/octet-stream'].includes(row.mime)||row.objectPath!==`projects/${s.projectId}/gang-gallery/${gangId}/${row.kind}/${row.memberKey?row.memberKey+'/':''}${row.sha256}.bin`||!Number.isSafeInteger(row.bytes)||row.bytes<1||row.bytes>4*1024*1024)throw Error('GALLERY_DENIED');
 await memberScope(token,gangId,row.kind,row.memberKey);
 const [bytes]=await d.bucket().file(row.objectPath,{generation:row.generation}).download({validation:'crc32c'});if(bytes.length!==row.bytes||hash(bytes)!==row.sha256)throw Error('GALLERY_STORAGE_INTEGRITY');await memberScope(token,gangId,row.kind,row.memberKey);return {bytes,mime:galleryFileMime(bytes,row.name),name:row.name};}};
 // Shared member files remain in their original, authorized evidence custody.
 // Every access validates the requested membership and the canonical origin.
 const requestedView=(gangId:string,row:any)=>({...row,url:'/api/pandillas/gallery-image?'+new URLSearchParams({gangId,id:row.id})});
 const memberLocation=async(token:unknown,gangId:string,key:string,write=false)=>{
  await memberScope(token,gangId,'MEMBER_FRONT',key,write);
  const resolved=await resolveSharedGalleryScope(d.database(),gangId,key);
  await memberScope(token,resolved.gangId,'MEMBER_FRONT',key,write);
  return resolved;
 };
 const imageLocation=async(token:unknown,gangId:string,id:string,write=false)=>{
  if(!/^[a-f0-9]{64}$/.test(id))throw Error('GALLERY_INVALID');
  const s=await scope(token,gangId,write),db=d.database();
  const direct=(await db.doc(`projects/${s.projectId}/pandillasGalleryImages/${id}`).get()).data();
  if(direct&&direct.gangId===gangId)return gangId;
  const gang=(await db.doc('pandillas/'+gangId).get()).data(),members=gang?.integrantes??[];
  if(members.length>200)throw Error('GALLERY_CAPACITY');
  for(const member of members){
   if(!member.sharedProfileId)continue;
   const key=await memberGalleryKey(member),origin=await memberLocation(token,gangId,key,write);
   if(origin.gangId===gangId)continue;
   const row=(await db.doc(`projects/${origin.projectId}/pandillasGalleryImages/${id}`).get()).data();
   if(row&&row.gangId===origin.gangId&&row.memberKey===key&&isMemberGalleryKind(row.kind))return origin.gangId;
  }
  throw Error('GALLERY_DENIED');
 };
 return {
  async list(token:unknown,gangId:string,kind:string,memberKey?:string){
   if(!isMemberGalleryKind(kind)||!memberKey)return local.list(token,gangId,kind,memberKey);
   const origin=await memberLocation(token,gangId,memberKey);
   const rows=await local.list(token,origin.gangId,kind,memberKey);
   await memberLocation(token,gangId,memberKey);
   return rows.map(row=>requestedView(gangId,row));
  },
  async fronts(token:unknown,gangId:string){
   const rows=await local.fronts(token,gangId),gang=(await d.database().doc('pandillas/'+gangId).get()).data();
   const members=gang?.integrantes??[];if(members.length>200)throw Error('GALLERY_CAPACITY');
   for(const member of members){if(!member.sharedProfileId)continue;const key=await memberGalleryKey(member),origin=await memberLocation(token,gangId,key);if(origin.gangId===gangId)continue;const shared=await local.list(token,origin.gangId,'MEMBER_FRONT',key);rows.push(...shared.map(row=>requestedView(gangId,row)));}
   await scope(token,gangId);return rows;
  },
  async ingest(token:unknown,input:Parameters<typeof local.ingest>[1]){
   const origin=isMemberGalleryKind(input.kind)&&input.memberKey?await memberLocation(token,input.gangId,input.memberKey,true):null;
   const result=await local.ingest(token,{...input,gangId:origin?.gangId??input.gangId});
   return requestedView(input.gangId,result);
  },
  async remove(token:unknown,gangId:string,id:string){return local.remove(token,await imageLocation(token,gangId,id,true),id);},
  async image(token:unknown,gangId:string,id:string){const origin=await imageLocation(token,gangId,id),result=await local.image(token,origin,id);await scope(token,gangId);return result;},
 };
}
