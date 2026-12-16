import {cookies} from 'next/headers';
import {NextResponse} from 'next/server';
import {createHash} from 'node:crypto';
import {createPandillasWhatsappReviewService} from '@/services/pandillasWhatsappReviewService';
import {getInstitutionalAdminDb} from '@/lib/firebaseAdmin';
import {legacyMemberFingerprint} from '@/modules/pandillas/photo-evidence/identity';
import {memberGalleryKey} from '@/modules/pandillas/memberGallery';
import {resolveGangPrimaryPhotoUrls} from '@/services/institutionalPandillasPhotoBoundary';
export const runtime='nodejs';export const dynamic='force-dynamic';
const headers={'Cache-Control':'private, no-store',Vary:'Cookie','X-Content-Type-Options':'nosniff'};
export async function GET(request:Request){try{
 const token=(await cookies()).get('ceipol_session')?.value;if(!token)return NextResponse.json({error:'AUTHENTICATION_REQUIRED'},{status:401,headers});
 await createPandillasWhatsappReviewService().access(token);
 const q=new URL(request.url).searchParams,gangId=q.get('gangId')!,fingerprint=q.get('fingerprint')!;
 if([...q.keys()].sort().join()!=='fingerprint,gangId'||!/^[A-Za-z0-9_-]{1,128}$/.test(gangId)||!/^[a-f0-9]{64}$/.test(fingerprint))throw Error();
 const gang=(await getInstitutionalAdminDb().doc('pandillas/'+gangId).get()).data();if(!gang||gang.deleted||!gang.projectId)throw Error();
 const members=gang.integrantes??[],hashes=await Promise.all(members.map(legacyMemberFingerprint)),index=hashes.indexOf(fingerprint);if(index<0||hashes.lastIndexOf(fingerprint)!==index)throw Error();
 const member=members[index],key=await memberGalleryKey(member);let path:string;
 const match=typeof member.fotografiaUrl==='string'?member.fotografiaUrl.match(/^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=\s]+)$/):null;
 if(match){const bytes=Buffer.from(match[2],'base64');if(bytes.length>4*1024*1024)throw Error();path='/api/pandillas/dossier-legacy-image?'+new URLSearchParams({gangId,legacyId:'member-photo',sha256:createHash('sha256').update(bytes).digest('hex'),memberKey:key});}
 else{const result=await resolveGangPrimaryPhotoUrls(token,{projectId:gang.projectId,gangId}),photo=result.items.find(row=>row.memberFingerprint===fingerprint)?.primaryPhoto;if(!photo)throw Error();path='/api/pandillas/dossier-image?'+new URLSearchParams({gangId,assetId:photo.assetId,memberKey:key,sha256:photo.derivedSha256});}
 return new Response(null,{status:307,headers:{...headers,Location:new URL(path,request.url).toString()}});
}catch{return NextResponse.json({error:'WA_REVIEW_MEMBER_PHOTO_UNAVAILABLE'},{status:404,headers});}}
