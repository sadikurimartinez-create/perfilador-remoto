import {NextResponse} from 'next/server';
import {cookies} from 'next/headers';
import {createHash} from 'crypto';
import {getInstitutionalAdminDb} from '@/lib/firebaseAdmin';
import {resolveGangPrimaryPhotoUrls} from '@/services/institutionalPandillasPhotoBoundary';
import {authorizePandillasGangAccess} from '@/services/pandillasCatalogReadAccess';
import {memberGalleryKey} from '@/modules/pandillas/memberGallery';
import {legacyMemberFingerprint} from '@/modules/pandillas/photo-evidence/identity';
export const runtime='nodejs';export const dynamic='force-dynamic';export const maxDuration=60;
const headers={'Cache-Control':'private, no-store',Vary:'Cookie','X-Content-Type-Options':'nosniff'};
export async function GET(request:Request){
 const deny=(status=409)=>NextResponse.json({error:'DOSSIER_IMAGE_UNAVAILABLE'},{status,headers}),token=(await cookies()).get('ceipol_session')?.value;if(!token)return deny(401);
 try{const q=new URL(request.url).searchParams;if([...q.keys()].sort().join()!=='assetId,gangId,memberKey,sha256')return deny(400);const gangId=q.get('gangId')!,assetId=q.get('assetId')!,key=q.get('memberKey')!,expectedSha256=q.get('sha256')!;if(!/^[a-f0-9]{64}$/.test(expectedSha256)||!/^[A-Za-z0-9_-]{1,128}$/.test(gangId)||!/^[A-Za-z0-9_-]{1,128}$/.test(assetId)||!/^[a-f0-9]{64}$/.test(key))return deny(400);
  const db=getInstitutionalAdminDb(),gang=(await db.doc('pandillas/'+gangId).get()).data();if(!gang||gang.deleted||!gang.projectId)return deny(403);
  const grant=await authorizePandillasGangAccess({sessionToken:token,projectId:gang.projectId,gangId,action:'READ'});if(!grant.allowed)return deny(403);
  const members=Array.isArray(gang.integrantes)?gang.integrantes:[],keys=await Promise.all(members.map(memberGalleryKey)),index=keys.indexOf(key);if(index<0||keys.lastIndexOf(key)!==index)return deny(403);
  const fingerprint=await legacyMemberFingerprint(members[index]),result=await resolveGangPrimaryPhotoUrls(token,{projectId:gang.projectId,gangId}),member=result.items.filter(row=>row.memberFingerprint===fingerprint);if(member.length!==1)return deny();
  const photos=[member[0].primaryPhoto,...member[0].additionalPhotos].filter(photo=>photo?.assetId===assetId);if(!photos.length)return deny();const photo=photos[0]!;if(photo.derivedSha256!==expectedSha256)return deny();
  const url=new URL(photo.derivedUrl);if(url.protocol!=='https:'||!(url.hostname==='storage.googleapis.com'||url.hostname.endsWith('.storage.googleapis.com')))return deny();
  const response=await fetch(url,{redirect:'error',cache:'no-store',signal:AbortSignal.timeout(15000)});if(!response.ok||!response.body)return deny();const reader=response.body.getReader(),chunks:Uint8Array[]=[];let size=0;try{for(;;){const value=await reader.read();if(value.done)break;size+=value.value.length;if(size>2*1024*1024){await reader.cancel();return deny();}chunks.push(value.value);}}finally{reader.releaseLock();}const bytes=Buffer.concat(chunks);if(createHash('sha256').update(bytes).digest('hex')!==photo.derivedSha256)return deny();
  const fresh=await authorizePandillasGangAccess({sessionToken:token,projectId:gang.projectId,gangId,action:'READ'});if(!fresh.allowed||fresh.actor.institutionalUserId!==grant.actor.institutionalUserId||(await db.doc('pandillas/'+gangId).get()).data()?.updatedAt!==gang.updatedAt)return deny(403);
  return new Response(bytes,{headers:{...headers,'Content-Type':photo.mimeType}});
 }catch{return deny();}
}
