import 'server-only';
import {createHash} from 'crypto';
import {getInstitutionalAdminDb,getInstitutionalAdminBucket} from '@/lib/firebaseAdmin';
import {authorizePandillasGangAccess} from './pandillasCatalogReadAccess';
import {memberGalleryKey} from '@/modules/pandillas/memberGallery';
import {legacyMemberFingerprint} from '@/modules/pandillas/photo-evidence/identity';
import {primarySelectionId,photoStoragePath} from '@/modules/pandillas/photo-evidence/storagePaths';

export type MemberTransferInput={operationId:string;sourceGangId:string;targetGangId:string;expectedSourceVersion:number;expectedTargetVersion:number;memberFingerprint:string};
const hash=(v:Buffer|string)=>createHash('sha256').update(v).digest('hex');
const canonical=(v:any):string=>JSON.stringify(v,(_key,value)=>value&&typeof value==='object'&&!Array.isArray(value)&&Object.getPrototypeOf(value)===Object.prototype?Object.fromEntries(Object.entries(value).sort(([a],[b])=>a.localeCompare(b))):value);
const validId=(v:unknown):v is string=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(v)&&!v.startsWith('static-gang-');
const active=(v:any)=>v&&(v.deleted===undefined||v.deleted===false)&&!v.lifecycleDeletionPending&&v.status!=='ARCHIVADO'&&v.estado!=='ARCHIVADO';

/** Two masters, attachment metadata and audit receipt commit together. Binary copies
 * are staged privately first; a failed transaction never removes source content. */
export function createMemberTransferService(overrides:Partial<{database:typeof getInstitutionalAdminDb;bucket:typeof getInstitutionalAdminBucket;authorize:typeof authorizePandillasGangAccess}>={}){
 const d={database:getInstitutionalAdminDb,bucket:getInstitutionalAdminBucket,authorize:authorizePandillasGangAccess,...overrides};
 return {async transfer(token:unknown,input:MemberTransferInput){
  if(!input||Object.keys(input).sort().join()!=='expectedSourceVersion,expectedTargetVersion,memberFingerprint,operationId,sourceGangId,targetGangId'||!validId(input.sourceGangId)||!validId(input.targetGangId)||input.sourceGangId===input.targetGangId||!/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(input.operationId)||!/^[a-f0-9]{64}$/.test(input.memberFingerprint)||![input.expectedSourceVersion,input.expectedTargetVersion].every(Number.isSafeInteger))throw Error('TRANSFER_INVALID');
  const db=d.database(),sourceRef=db.doc('pandillas/'+input.sourceGangId),targetRef=db.doc('pandillas/'+input.targetGangId),receiptRef=db.doc('audit_logs/member-transfer-'+input.operationId);
  const source=(await sourceRef.get()).data(),target=(await targetRef.get()).data();
  if(!active(source)||!active(target)||!validId(source!.projectId)||!validId(target!.projectId))throw Error('TRANSFER_SCOPE_UNAVAILABLE');
  let actor='';
  const authorize=async()=>{for(const gang of [{id:input.sourceGangId,data:source!},{id:input.targetGangId,data:target!}])for(const action of ['READ','WRITE'] as const){const grant=await d.authorize({sessionToken:token,projectId:gang.data.projectId,gangId:gang.id,action});if(!grant.allowed||grant.projectId!==gang.data.projectId||!['USER','ADMIN','SUPER_ADMIN'].includes(grant.actor.role)||actor&&actor!==grant.actor.institutionalUserId)throw Error('TRANSFER_DENIED');actor=grant.actor.institutionalUserId;}};
  await authorize();
  const digest=hash(canonical(input)),oldReceipt=(await receiptRef.get()).data();
  if(oldReceipt){if(oldReceipt.digest!==digest||oldReceipt.actorInstitutionalUserId!==actor)throw Error('TRANSFER_OPERATION_CONFLICT');return {status:'ALREADY_TRANSFERRED',targetGangId:input.targetGangId};}
  if(source!.updatedAt!==input.expectedSourceVersion||target!.updatedAt!==input.expectedTargetVersion)throw Error('TRANSFER_VERSION_CONFLICT');
  if(!Array.isArray(source!.integrantes)||!Array.isArray(target!.integrantes))throw Error('TRANSFER_SCOPE_UNAVAILABLE');
  const fingerprints=await Promise.all(source!.integrantes.map(legacyMemberFingerprint)),index=fingerprints.indexOf(input.memberFingerprint);
  if(index<0||fingerprints.lastIndexOf(input.memberFingerprint)!==index)throw Error('TRANSFER_MEMBER_CHANGED');
  if(source!.integrantes[index].sharedProfileId)throw Error('TRANSFER_SHARED_MEMBER_LINKED');
  const member=source!.integrantes[index],key=await memberGalleryKey(member);
  if((await Promise.all(target!.integrantes.map(memberGalleryKey))).includes(key)||target!.integrantes.some((m:any)=>m.nombre?.normalize('NFC').trim().toLowerCase()===member.nombre?.normalize('NFC').trim().toLowerCase()))throw Error('TRANSFER_MEMBER_COLLISION');
  const sp=source!.projectId as string,tp=target!.projectId as string,queries:any[]=[];
  const queryRows=async(collection:string,field:string,value:string,limit=401)=>{const query=db.collection(collection).where(field,'==',value).limit(limit),snapshot=await query.get();if(snapshot.docs.length>=limit)throw Error('TRANSFER_CAPACITY');queries.push({query,signature:canonical(snapshot.docs.map(r=>[r.id,r.data()]).sort(([a],[b])=>String(a).localeCompare(String(b))))});return snapshot.docs;};
  const images=(await queryRows(`projects/${sp}/pandillasGalleryImages`,'gangId',input.sourceGangId)).filter(row=>row.data().memberKey===key&&!row.data().deleted);
  const identities=(await queryRows(`projects/${sp}/pandillasMemberIdentities`,'gangId',input.sourceGangId)).filter(row=>row.data().legacyMemberFingerprint===input.memberFingerprint||row.data().legacyMemberName===member.nombre);
  if(identities.length>1||identities.some(r=>r.data().legacyMemberFingerprint!==input.memberFingerprint))throw Error('TRANSFER_IDENTITY_AMBIGUOUS');
  const identityIds=new Set(identities.map(r=>r.id));
  const associations=(await queryRows(`projects/${sp}/pandillasPhotoAssociations`,'gangId',input.sourceGangId)).filter(r=>identityIds.has(r.data().memberIdentityId));
  const selections=(await queryRows(`projects/${sp}/pandillasPrimarySelections`,'gangId',input.sourceGangId)).filter(r=>identityIds.has(r.data().memberIdentityId));
  const writes=new Map<string,{ref:FirebaseFirestore.DocumentReference;data:any;source?:FirebaseFirestore.DocumentSnapshot}>(),deletes:FirebaseFirestore.DocumentReference[]=[],expected=new Map<string,FirebaseFirestore.DocumentSnapshot>();
  const write=(path:string,data:any,old?:FirebaseFirestore.DocumentSnapshot)=>{writes.set(path,{ref:db.doc(path),data,source:old});if(old)expected.set(old.ref.path,old);};
  const now=Date.now();
  const copy=async(from:string,to:string,sha:string,generation?:string,mime='application/octet-stream')=>{
   if(!/^[a-f0-9]{64}$/.test(sha))throw Error('TRANSFER_FILE_INTEGRITY');
   const [bytes]=await d.bucket().file(from,generation?{generation}:undefined).download({validation:'crc32c'});if(hash(bytes)!==sha)throw Error('TRANSFER_FILE_INTEGRITY');
   const dest=d.bucket().file(to);try{await dest.save(bytes,{resumable:false,validation:'crc32c',preconditionOpts:{ifGenerationMatch:0},metadata:{contentType:mime,cacheControl:'private, no-store',metadata:{sha256:sha}}});}catch(e){if(Number((e as any).code)!==412)throw e;}
   const [meta]=await dest.getMetadata(),[readback]=await d.bucket().file(to,{generation:String(meta.generation)}).download({validation:'crc32c'});if(hash(readback)!==sha)throw Error('TRANSFER_FILE_INTEGRITY');return String(meta.generation);
  };
  // Preserve the complete raw member; stable gallery key survives future edits.
  const moved={...member,galleryIdentityKey:key},movedFingerprint=await legacyMemberFingerprint(moved);
  for(const row of images){const image=row.data(),from=`projects/${sp}/gang-gallery/${input.sourceGangId}/${image.kind}/${key}/${image.sha256}.bin`;if(image.objectPath!==from)throw Error('TRANSFER_FILE_INTEGRITY');const objectPath=`projects/${tp}/gang-gallery/${input.targetGangId}/${image.kind}/${key}/${image.sha256}.bin`,identity=[input.targetGangId,image.kind,key,image.sha256];if(image.fileDetails)identity.push(image.fileDetails.contentCategory,image.fileDetails.context);const id=hash(JSON.stringify(identity)),generation=await copy(from,objectPath,image.sha256,image.generation);
   write(`projects/${tp}/pandillasGalleryImages/${id}`,{...image,id,gangId:input.targetGangId,projectId:tp,objectPath,generation,transferredAt:now,transferredFrom:{gangId:input.sourceGangId,projectId:sp,imageId:row.id}},row);
   write(row.ref.path,{...image,deleted:true,transferredTo:{gangId:input.targetGangId,projectId:tp,imageId:id},transferredAt:now},row);
  }
  for(const kind of new Set(images.map(r=>r.data().kind))){const rows=images.filter(r=>r.data().kind===kind),path=`projects/${sp}/pandillasGalleryCounters/${input.sourceGangId}-${kind}-${key}`,old=await db.doc(path).get();expected.set(path,old);write(path,{...(old.data()??{}),count:0});write(`projects/${tp}/pandillasGalleryCounters/${input.targetGangId}-${kind}-${key}`,{count:rows.length,lastOrder:Math.max(...rows.map(r=>r.data().captureOrder??0),rows.length)});}
  for(const row of identities){const value=row.data();if(value.id!==row.id||value.projectId!==sp)throw Error('TRANSFER_IDENTITY_AMBIGUOUS');write(`projects/${tp}/pandillasMemberIdentities/${row.id}`,{...value,projectId:tp,gangId:input.targetGangId,legacyMemberFingerprint:movedFingerprint,version:value.version+1,updatedAt:now},row);if(tp!==sp)deletes.push(row.ref);}
  for(const row of associations){const value=row.data();write(`projects/${tp}/pandillasPhotoAssociations/${row.id}`,{...value,projectId:tp,gangId:input.targetGangId,version:value.version+1,updatedAt:now},row);if(tp!==sp)deletes.push(row.ref);}
  for(const row of selections){const value=row.data(),id=primarySelectionId(input.targetGangId,value.memberIdentityId);write(`projects/${tp}/pandillasPrimarySelections/${id}`,{...value,id,projectId:tp,gangId:input.targetGangId,version:value.version+1},row);deletes.push(row.ref);}
  if(tp!==sp)for(const id of new Set(associations.map(r=>r.data().documentId))){if(!validId(id))throw Error('TRANSFER_DOCUMENT_INVALID');const row=await db.doc(`projects/${sp}/documents/${id}`).get(),document=row.data();if(!document||document.projectId!==sp||!document.photoAsset)throw Error('TRANSFER_DOCUMENT_INVALID');const asset={...document.photoAsset,projectId:tp};for(const field of ['original','derived'] as const){const file=asset[field];if(!file)continue;const ext=file.mimeType==='image/png'?'png':'jpg',from=photoStoragePath({projectId:sp,assetId:asset.id,sha256:file.sha256,ext,...(field==='derived'?{recipeVersion:file.recipeVersion}:{})});if(from!==file.storagePath)throw Error('TRANSFER_FILE_INTEGRITY');const to=photoStoragePath({projectId:tp,assetId:asset.id,sha256:file.sha256,ext,...(field==='derived'?{recipeVersion:file.recipeVersion}:{})});await copy(from,to,file.sha256,undefined,file.mimeType);asset[field]={...file,storagePath:to};}write(`projects/${tp}/documents/${id}`,{...document,projectId:tp,...(document.expedienteId?{expedienteId:tp}:{}),photoAsset:asset,...(document.multimodalEvidence?{multimodalEvidence:{...document.multimodalEvidence,expedienteId:tp}}:{}),transferOrigin:{projectId:sp,documentId:id,operationId:input.operationId}},row);}
  if(writes.size+deletes.length+3>450)throw Error('TRANSFER_CAPACITY');
  await authorize();
  return db.runTransaction(async tx=>{
   const receipt=await tx.get(receiptRef);if(receipt.exists){if(receipt.data()?.digest!==digest||receipt.data()?.actorInstitutionalUserId!==actor)throw Error('TRANSFER_OPERATION_CONFLICT');return {status:'ALREADY_TRANSFERRED',targetGangId:input.targetGangId};}
   const s=(await tx.get(sourceRef)).data(),t=(await tx.get(targetRef)).data();if(canonical(s)!==canonical(source)||canonical(t)!==canonical(target))throw Error('TRANSFER_VERSION_CONFLICT');
   for(const project of new Set([sp,tp]))if(!active((await tx.get(db.doc('projects/'+project))).data()))throw Error('TRANSFER_SCOPE_UNAVAILABLE');
   for(const {query,signature} of queries){const snapshot=await tx.get(query);if(canonical(snapshot.docs.map((r:any)=>[r.id,r.data()]).sort(([a]:any,[b]:any)=>String(a).localeCompare(String(b))))!==signature)throw Error('TRANSFER_VERSION_CONFLICT');}
   for(const row of expected.values())if(canonical((await tx.get(row.ref)).data())!==canonical(row.data()))throw Error('TRANSFER_VERSION_CONFLICT');
   const reuse=new Set<string>();
   for(const [path,row] of writes)if(!expected.has(path)){const prior=await tx.get(row.ref);if(prior.exists){const old=prior.data()!;if(path.includes('/pandillasGalleryImages/')&&old.deleted===true&&old.memberKey===key&&old.sha256===row.data.sha256)continue;if(path.includes('/pandillasGalleryCounters/')&&old.count===0)continue;if(path.includes('/documents/')&&old.photoAsset?.id===row.data.photoAsset?.id&&old.photoAsset?.original?.sha256===row.data.photoAsset?.original?.sha256&&old.photoAsset?.derived?.sha256===row.data.photoAsset?.derived?.sha256&&active(old)){reuse.add(path);continue;}throw Error('TRANSFER_TARGET_COLLISION');}}
   await authorize();
   const updatedAt=Math.max(now,source!.updatedAt+1,target!.updatedAt+1);
   tx.update(sourceRef,{integrantes:source!.integrantes.filter((_:unknown,i:number)=>i!==index),updatedAt,updatedBy:actor});tx.update(targetRef,{integrantes:[...target!.integrantes,moved],updatedAt,updatedBy:actor});
   for(const [path,row] of writes)if(!reuse.has(path))tx.set(row.ref,row.data);for(const ref of deletes)tx.delete(ref);
   tx.create(receiptRef,{action:'MEMBER_TRANSFER',source:'SERVER',actorInstitutionalUserId:actor,digest,sourceGangId:input.sourceGangId,targetGangId:input.targetGangId,sourceProjectId:sp,targetProjectId:tp,memberKey:key,images:images.length,identities:identities.length,timestamp:now});
   return {status:'TRANSFERRED',targetGangId:input.targetGangId};
  });
 }};
}
