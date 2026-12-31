jest.mock('server-only',()=>({}),{virtual:true});
let mockToken:string|undefined='synthetic';
const mockAccess=jest.fn(),mockEnqueue=jest.fn(),mockTick=jest.fn(),mockPrepare=jest.fn(),mockApply=jest.fn(),mockList=jest.fn(),mockMemberPhotoTarget=jest.fn(),mockRelatedPhotos=jest.fn();
jest.mock('next/headers',()=>({cookies:async()=>({get:()=>mockToken?{value:mockToken}:undefined})}));
jest.mock('next/server',()=>({NextResponse:{json:(body:unknown,init:any)=>({status:init?.status??200,headers:init?.headers,json:async()=>body})}}));
jest.mock('@/services/pandillasWhatsappReviewService',()=>({createPandillasWhatsappReviewService:()=>({access:mockAccess,prepare:mockPrepare,apply:mockApply,list:mockList,memberPhotoTarget:mockMemberPhotoTarget,relatedPhotos:mockRelatedPhotos})}));
jest.mock('@/services/pandillasWhatsappWorker',()=>({createPandillasWhatsappWorker:()=>({enqueue:mockEnqueue,tick:mockTick})}));
import {POST,GET} from '../src/app/api/pandillas/whatsapp-review/route';
import {POST as worker} from '../src/app/api/pandillas/whatsapp-review/worker/route';
import {signWaWorkerRequest} from '../src/services/pandillasWhatsappWorkerAuth';
const original=process.env;
const request=(body:unknown,origin='https://offline.test')=>new Request('https://offline.test/api/pandillas/whatsapp-review',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify(body)});
beforeEach(()=>{jest.clearAllMocks();mockToken='synthetic';process.env={...original,WA5_HMAC_SECRET:'s'.repeat(43),WA5_ACCOUNT_ID:'synthetic-account'};mockAccess.mockResolvedValue({institutionalUserId:'analyst-a'});mockEnqueue.mockResolvedValue({runId:'manual-test'});mockTick.mockResolvedValue({status:'IDLE'});});
afterEach(()=>{process.env=original;});
test('unauthenticated and cross-origin requests cannot read, enqueue or incorporate',async()=>{
 const body={action:'RUN',requestId:'11111111-1111-4111-8111-111111111111'};
 expect((await POST(request(body,'https://other.test'))).status).toBe(403);mockToken=undefined;
 expect((await POST(request(body))).status).toBe(401);expect((await GET(new Request('https://offline.test/api/pandillas/whatsapp-review'))).status).toBe(401);
 expect(mockEnqueue).not.toHaveBeenCalled();expect(mockApply).not.toHaveBeenCalled();
});
test('manual enqueue uses current server identity and remains accepted, not successful coverage',async()=>{
 const response=await POST(request({action:'RUN',requestId:'11111111-1111-4111-8111-111111111111'}));expect(response.status).toBe(202);expect(mockAccess).toHaveBeenCalledWith('synthetic',true);expect(mockEnqueue).toHaveBeenCalledWith('analyst-a','11111111-1111-4111-8111-111111111111');expect(mockPrepare).not.toHaveBeenCalled();expect(response.headers['Cache-Control']).toBe('private, no-store');
});
test('photo destination comes from the incorporated finding, never a client-supplied gallery identity',async()=>{
 const id='a'.repeat(64);mockMemberPhotoTarget.mockResolvedValue({findingId:id,gangId:'server-gang',memberKey:'c'.repeat(64)});
 const response=await GET(new Request('https://offline.test/api/pandillas/whatsapp-review?findingId='+id+'&memberPhotos=true'));expect(response.status).toBe(200);expect(mockMemberPhotoTarget).toHaveBeenCalledWith('synthetic',id);expect((await response.json()).gangId).toBe('server-gang');expect(response.headers['Cache-Control']).toBe('private, no-store');
 mockMemberPhotoTarget.mockClear();expect((await GET(new Request('https://offline.test/api/pandillas/whatsapp-review?findingId='+id+'&memberPhotos=true&memberKey=forged'))).status).toBe(400);expect(mockMemberPhotoTarget).not.toHaveBeenCalled();
});
test('client cannot submit a canonical record or a transaction callback instead of a reviewed plan',async()=>{
 for(const body of [{action:'APPLY',planId:'test',data:{nombre:'forged'}},{action:'PREVIEW',findingId:'test',expectedVersion:1,choice:{},whatsappReview:true}])expect((await POST(request(body))).status).toBe(400);
 expect(mockApply).not.toHaveBeenCalled();expect(mockPrepare).not.toHaveBeenCalled();
});
test('related images use a private finding-scoped context and reject client group/URL selectors',async()=>{
 const id='a'.repeat(64);mockRelatedPhotos.mockResolvedValue({contextId:'c'.repeat(64),candidates:[],notice:''});
 const response=await GET(new Request('https://offline.test/api/pandillas/whatsapp-review?findingId='+id+'&relatedPhotos=true'));expect(response.status).toBe(200);expect(mockRelatedPhotos).toHaveBeenCalledWith('synthetic',id);expect(response.headers['Cache-Control']).toBe('private, no-store');
 for(const extra of ['&groupId=foreign','&context=true','&relatedPhotos=true'])expect((await GET(new Request('https://offline.test/api/pandillas/whatsapp-review?findingId='+id+'&relatedPhotos=true'+extra))).status).toBe(400);
});
test('a normal user cookie never authenticates the machine worker; oversized input is rejected',async()=>{
 expect((await worker(request({mode:'TICK'}))).status).toBe(401);
 expect((await worker(new Request('https://offline.test/api/pandillas/whatsapp-review/worker',{method:'POST',body:'x'.repeat(1025)}))).status).toBe(413);expect(mockTick).not.toHaveBeenCalled();
});
test('only the bounded HMAC domain can wake the worker, and replay is rejected',async()=>{
 const nonce='22222222-2222-4222-8222-222222222222',timestamp=String(Date.now());
 const make=()=>new Request('https://offline.test/api/pandillas/whatsapp-review/worker',{method:'POST',headers:{'Content-Type':'application/json','x-pandillas-wa-timestamp':timestamp,'x-pandillas-wa-nonce':nonce,'x-pandillas-wa-signature':signWaWorkerRequest('s'.repeat(43),'synthetic-account',timestamp,nonce)},body:JSON.stringify({mode:'TICK'})});
 expect((await worker(make())).status).toBe(200);expect(mockTick).toHaveBeenCalledWith(nonce);mockTick.mockRejectedValue(new Error('WA_REVIEW_REPLAY'));expect((await worker(make())).status).toBe(409);
});

test('a signed recovery run enqueues only private review work and ordinary cookies cannot trigger it',async()=>{
 expect((await worker(request({mode:'RUN'}))).status).toBe(401);expect(mockEnqueue).not.toHaveBeenCalled();
 const nonce='33333333-3333-4333-8333-333333333333',timestamp=String(Date.now());
 const signed=new Request('https://offline.test/api/pandillas/whatsapp-review/worker',{method:'POST',headers:{'Content-Type':'application/json','x-pandillas-wa-timestamp':timestamp,'x-pandillas-wa-nonce':nonce,'x-pandillas-wa-signature':signWaWorkerRequest('s'.repeat(43),'synthetic-account',timestamp,nonce,'RUN')},body:JSON.stringify({mode:'RUN'})});
 expect((await worker(signed)).status).toBe(200);expect(mockEnqueue).toHaveBeenCalledWith('SYSTEM_HMAC_CONNECTION_CHECK',nonce);expect(mockTick).toHaveBeenCalledWith(nonce);expect(mockApply).not.toHaveBeenCalled();
});
