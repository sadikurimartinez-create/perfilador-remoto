import {cookies} from 'next/headers';
import {NextResponse} from 'next/server';
import {createPandillasWhatsappReviewService} from '@/services/pandillasWhatsappReviewService';
import sharp from 'sharp';
export const runtime='nodejs';export const dynamic='force-dynamic';
const headers={'Cache-Control':'private, no-store',Vary:'Cookie','X-Content-Type-Options':'nosniff'};
export async function GET(request:Request){try{
 const token=(await cookies()).get('ceipol_session')?.value;if(!token)return NextResponse.json({error:'AUTHENTICATION_REQUIRED'},{status:401,headers});
 const query=new URL(request.url).searchParams;if([...query.keys()].some(key=>!['assetId','findingId','contextId','photo'].includes(key))||!query.get('assetId')||!query.get('findingId')||query.getAll('assetId').length!==1||query.getAll('findingId').length!==1||query.getAll('contextId').length>1||query.has('photo')&&(query.get('photo')!=='true'||query.getAll('photo').length!==1))return NextResponse.json({error:'WA_REVIEW_INPUT_INVALID'},{status:400,headers});
 const image=await createPandillasWhatsappReviewService().media(token,query.get('findingId')!,query.get('assetId')!,query.get('contextId')??undefined);
 if(query.has('photo')){
  // A gallery-compatible derivative; the WhatsApp original remains untouched.
  const bytes=await sharp(image.bytes,{limitInputPixels:40000000,failOn:'error'}).rotate().flatten({background:'#ffffff'}).resize({width:2400,height:2400,fit:'inside',withoutEnlargement:true}).jpeg({quality:90}).toBuffer();
  if(bytes.length>4194304)throw Error('WA_REVIEW_PHOTO_CAPACITY');
  return new Response(new Uint8Array(bytes),{headers:{...headers,'Content-Type':'image/jpeg'}});
 }
 return new Response(new Uint8Array(image.bytes),{headers:{...headers,'Content-Type':image.mimeType}});
}catch{return NextResponse.json({error:'WA_REVIEW_MEDIA_UNAVAILABLE'},{status:403,headers});}}
