jest.mock('server-only',()=>({}),{virtual:true});
const session=jest.fn(),image=jest.fn();
jest.mock('next/headers',()=>({cookies:async()=>({get:()=>session()})}));
jest.mock('@/services/pandillasGangGalleryService',()=>({createGangGalleryService:()=>({image})}));
import {GET} from '@/app/api/pandillas/gallery-image/route';
const request=(range?:string)=>new Request('https://synthetic.invalid/api/pandillas/gallery-image?gangId=g&id='+ 'a'.repeat(64),{headers:range?{range}:{}});
beforeEach(()=>{jest.clearAllMocks();session.mockReturnValue({value:'synthetic-session'});image.mockResolvedValue({bytes:Buffer.from('synthetic'),mime:'image/png',name:'photo.png'});});
test('requires a session before accessing private images',async()=>{session.mockReturnValue(undefined);expect((await GET(request())).status).toBe(401);expect(image).not.toHaveBeenCalled();});
test('returns private image bytes with their content type',async()=>{const r=await GET(request());expect(r.status).toBe(200);expect(r.headers.get('cache-control')).toBe('private, no-store');expect(r.headers.get('content-type')).toBe('image/png');expect(await r.text()).toBe('synthetic');});
test('preserves byte ranges for supported media',async()=>{const r=await GET(request('bytes=1-3'));expect(r.status).toBe(206);expect(r.headers.get('content-range')).toBe('bytes 1-3/9');expect(await r.text()).toBe('ynt');});
test('reports a confirmed billing outage as temporary unavailability without leaking internals',async()=>{
 const log=jest.spyOn(console,'error').mockImplementation(()=>{});
 try{image.mockRejectedValue(Object.assign(Error('The billing account for the owning project is disabled in state delinquent PRIVATE_STORAGE_PATH'),{code:403}));const r=await GET(request());expect(r.status).toBe(503);expect(await r.json()).toEqual({error:'GALLERY_STORAGE_UNAVAILABLE'});expect(r.headers.get('cache-control')).toBe('private, no-store');expect(log).toHaveBeenCalledWith('PANDILLAS_GALLERY_STORAGE_UNAVAILABLE',{reason:'BILLING_DISABLED'});expect(JSON.stringify(log.mock.calls)).not.toContain('PRIVATE_STORAGE_PATH');}finally{log.mockRestore();}
});
test.each([Error('GALLERY_DENIED'),Object.assign(Error('Permission denied PRIVATE_DETAIL'),{code:403}),Error('GALLERY_STORAGE_INTEGRITY')])('does not turn authorization or integrity rejection into a billing error: %s',async failure=>{image.mockRejectedValue(failure);const r=await GET(request());expect(r.status).toBe(404);expect(await r.json()).toEqual({error:'GALLERY_IMAGE_UNAVAILABLE'});});
