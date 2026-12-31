jest.mock('server-only',()=>({}),{virtual:true});
let mockToken:string|undefined='qa';const mockMedia=jest.fn();
jest.mock('next/headers',()=>({cookies:async()=>({get:()=>mockToken?{value:mockToken}:undefined})}));
jest.mock('@/services/pandillasWhatsappReviewService',()=>({createPandillasWhatsappReviewService:()=>({media:mockMedia})}));
import sharp from 'sharp';
import {GET} from '../src/app/api/pandillas/whatsapp-review/media/route';
const id='a'.repeat(64),asset='33333333-3333-4333-8333-333333333333',context='c'.repeat(64),request=(extra='')=>new Request('https://test.invalid/api/pandillas/whatsapp-review/media?findingId='+id+'&assetId='+asset+extra);
beforeEach(()=>{jest.clearAllMocks();mockToken='qa';});
test('images require a session; context and source authorization remain server responsibilities',async()=>{
 mockToken=undefined;expect((await GET(request('&contextId='+context))).status).toBe(401);expect(mockMedia).not.toHaveBeenCalled();mockToken='qa';mockMedia.mockRejectedValue(Error('WA_REVIEW_ACCESS_DENIED'));expect((await GET(request('&contextId='+context))).status).toBe(403);expect(mockMedia).toHaveBeenCalledWith('qa',id,asset,context);
});
test('rejects duplicate and unexpected selectors before requesting any bytes',async()=>{
 for(const extra of ['&assetId=forged','&findingId=forged','&contextId='+context+'&contextId=forged','&photo=false','&photo=true&photo=true','&url=https://untrusted.invalid/image'])expect((await GET(request(extra))).status).toBe(400);
 expect(mockMedia).not.toHaveBeenCalled();
});
test('gallery derivatives support WhatsApp webp without changing original bytes, dimensions or provenance',async()=>{
 const original=await sharp({create:{width:12,height:8,channels:4,background:{r:10,g:20,b:30,alpha:0.5}}}).webp().toBuffer(),saved=Buffer.from(original);mockMedia.mockResolvedValue({bytes:original,mimeType:'image/webp'});
 const raw=await GET(request('&contextId='+context));expect(raw.headers.get('Content-Type')).toBe('image/webp');expect(Buffer.from(await raw.arrayBuffer())).toEqual(saved);
 const derived=await GET(request('&contextId='+context+'&photo=true'));expect(derived.status).toBe(200);expect(derived.headers.get('Content-Type')).toBe('image/jpeg');expect(derived.headers.get('Cache-Control')).toBe('private, no-store');const bytes=Buffer.from(await derived.arrayBuffer());expect((await sharp(bytes).metadata())).toMatchObject({format:'jpeg',width:12,height:8});expect(original).toEqual(saved);
});
