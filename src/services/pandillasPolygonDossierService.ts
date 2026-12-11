import {createHash} from 'crypto';
import 'server-only';
import {getInstitutionalAdminDb} from '@/lib/firebaseAdmin';
import {authorizePandillasGangAccess} from './pandillasCatalogReadAccess';
import {legacyMemberFingerprint} from '@/modules/pandillas/photo-evidence/identity';
import {memberGalleryKey} from '@/modules/pandillas/memberGallery';
import {projectDiagnosticDossier,type DiagnosticDossierImage} from '@/modules/pandillas/polygonGangDossier';
import {informationReservationText} from '@/modules/pandillas/informationReservation';
import type {GangEntity} from '@/modules/pandillas/pandillas.mapper';
/** Called only after the diagnostic owner has READ over the selected masters.
 * No unrelated master or patient record is queried. Image bytes remain private. */
export async function readDiagnosticGangDossier(token:unknown,gang:GangEntity,overrides:Partial<{database:typeof getInstitutionalAdminDb;authorize:typeof authorizePandillasGangAccess}>={}){
 const d={database:getInstitutionalAdminDb,authorize:authorizePandillasGangAccess,...overrides};
 const check=async()=>{const grant=await d.authorize({sessionToken:token,projectId:gang.projectId!,gangId:gang.id!,action:'READ'});if(!grant.allowed)throw Error('POLYGON_DIAGNOSTIC_DENIED');return grant.actor.institutionalUserId;};
 const actor=await check(),keys=await Promise.all(gang.integrantes.map(memberGalleryKey)),db=d.database(),images:DiagnosticDossierImage[]=[];let status:'READY'|'UNAVAILABLE'='READY';
 const legacy=(url:unknown,id:string,kind:string,name:string,memberKey?:string)=>{if(typeof url!=='string'||!/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=\s]+$/.test(url))return;const sha256=createHash('sha256').update(Buffer.from(url.slice(url.indexOf(',')+1),'base64')).digest('hex');images.push({id:'legacy-'+id,name,kind,...(memberKey?{memberKey}:{}),url:'/api/pandillas/dossier-legacy-image?'+new URLSearchParams({gangId:gang.id!,legacyId:id,sha256,...(memberKey?{memberKey}:{})})});};
 for(const image of gang.imagenesGrafiti??[])legacy(image.url,image.id,'GRAFFITI',image.descripcion||'Grafiti registrado');
 if(gang.grafitiInfo?.imageUrl)legacy(gang.grafitiInfo.imageUrl,'gang-graffiti','GRAFFITI',gang.grafitiInfo.texto||'Grafiti registrado');
 gang.integrantes.forEach((member,index)=>legacy(member.fotografiaUrl,'member-photo','MEMBER_FRONT','Fotografía registrada',keys[index]));
 const legacyCount=images.length;
 try{let cursor:FirebaseFirestore.QueryDocumentSnapshot|undefined;for(;;){let q=db.collection(`projects/${gang.projectId}/pandillasGalleryImages`).where('gangId','==',gang.id!).orderBy('__name__').limit(200);if(cursor)q=q.startAfter(cursor);const rows=await q.get();for(const row of rows.docs){const image=row.data();if(image.deleted||image.gangId!==gang.id||image.projectId!==gang.projectId||!['image/png','image/jpeg','image/gif','image/webp'].includes(image.mime)||image.memberKey&&!keys.includes(image.memberKey))continue;images.push({id:row.id,name:image.name,kind:image.kind,url:'/api/pandillas/gallery-image?'+new URLSearchParams({gangId:gang.id!,id:row.id}),...(image.memberKey?{memberKey:image.memberKey}:{}),...(image.fileDetails?.context?{context:image.fileDetails.context}:{})});}if(rows.docs.length<200)break;cursor=rows.docs.at(-1);if(images.length>5000)throw Error('POLYGON_DIAGNOSTIC_CAPACITY');}}
 catch(error){if(error instanceof Error&&error.message==='POLYGON_DIAGNOSTIC_CAPACITY')throw error;status='UNAVAILABLE';images.length=legacyCount;}
 try{
  const identities=await db.collection(`projects/${gang.projectId}/pandillasMemberIdentities`).where('gangId','==',gang.id!).limit(201).get();
  if(identities.docs.length>200)throw Error('POLYGON_DIAGNOSTIC_CAPACITY');
  const fingerprints=await Promise.all(gang.integrantes.map(legacyMemberFingerprint)),bindings=new Map<string,string>();
  for(const row of identities.docs){const value=row.data(),index=fingerprints.indexOf(value.legacyMemberFingerprint);if(value.status==='ACTIVE'&&index>=0&&fingerprints.lastIndexOf(value.legacyMemberFingerprint)===index)bindings.set(row.id,keys[index]);}
  const associations=await db.collection(`projects/${gang.projectId}/pandillasPhotoAssociations`).where('gangId','==',gang.id!).limit(1001).get();
  if(associations.docs.length>1000)throw Error('POLYGON_DIAGNOSTIC_CAPACITY');
  for(const row of associations.docs){const value=row.data(),key=bindings.get(value.memberIdentityId);if(!key||value.status!=='ACTIVE'||value.associationLevel!=='EXACT'||!['MEMBER_PRIMARY_PHOTO','MEMBER_EVIDENCE_ATTACHMENT'].includes(value.imageType)||!value.documentId)continue;const document=(await db.doc(`projects/${gang.projectId}/documents/${value.documentId}`).get()).data(),sha256=document?.photoAsset?.derived?.sha256;if(!/^[a-f0-9]{64}$/.test(sha256??''))continue;images.push({id:row.id,name:'Fotografía documental registrada',kind:'MEMBER_GENERAL',memberKey:key,url:'/api/pandillas/dossier-image?'+new URLSearchParams({gangId:gang.id!,memberKey:key,assetId:value.documentId,sha256})});}
 }catch{status='UNAVAILABLE';}
 if(await check()!==actor)throw Error('POLYGON_DIAGNOSTIC_DENIED');
 return projectDiagnosticDossier(gang,keys,[...new Map(images.map(image=>[image.url,image])).values()],informationReservationText(gang.informationReservation),status);
}
