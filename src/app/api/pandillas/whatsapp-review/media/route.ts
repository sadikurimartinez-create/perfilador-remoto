import {cookies} from 'next/headers';
import {NextResponse} from 'next/server';
import {createPandillasWhatsappReviewService} from '@/services/pandillasWhatsappReviewService';
export const runtime='nodejs';export const dynamic='force-dynamic';
const headers={'Cache-Control':'private, no-store',Vary:'Cookie','X-Content-Type-Options':'nosniff'};
export async function GET(request:Request){try{
 const token=(await cookies()).get('ceipol_session')?.value;if(!token)return NextResponse.json({error:'AUTHENTICATION_REQUIRED'},{status:401,headers});
 const query=new URL(request.url).searchParams;if([...query.keys()].sort().join()!=='assetId,findingId')return NextResponse.json({error:'WA_REVIEW_INPUT_INVALID'},{status:400,headers});
 const image=await createPandillasWhatsappReviewService().media(token,query.get('findingId')!,query.get('assetId')!);
 return new Response(new Uint8Array(image.bytes),{headers:{...headers,'Content-Type':image.mimeType}});
}catch{return NextResponse.json({error:'WA_REVIEW_MEDIA_UNAVAILABLE'},{status:403,headers});}}
