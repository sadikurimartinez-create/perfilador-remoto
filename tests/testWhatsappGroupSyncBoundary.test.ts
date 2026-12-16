jest.mock('server-only',()=>({}),{virtual:true});
jest.mock('next/server',()=>({NextResponse:{json:(body:unknown,init:{status:number;headers:unknown})=>({status:init.status,json:async()=>body,headers:init.headers})}}));
jest.mock('next/headers',()=>({cookies:async()=>({get:()=>({value:'synthetic-session'})})}));
const mockIdentity=jest.fn(),mockOperations=jest.fn();
jest.mock('@/services/institutionalSessionIdentityService',()=>({resolveInstitutionalSessionIdentity:(...args:unknown[])=>mockIdentity(...args)}));
jest.mock('@/services/whatsappOperationsClient',()=>({whatsappOperations:(...args:unknown[])=>mockOperations(...args)}));
import {POST} from '../src/app/api/whatsapp-grupos/sync/route';
const request=(origin='https://offline.test')=>new Request('https://offline.test/api/whatsapp-grupos/sync',{method:'POST',headers:{origin,'Content-Type':'application/json'},body:JSON.stringify({requestId:'12345678-1234-1234-1234-123456789012'})});
beforeEach(()=>{jest.clearAllMocks();mockIdentity.mockResolvedValue({role:'ADMIN',institutionalUserId:'synthetic-analyst'});});
test.each(['WHATSAPP_PAIRING_REQUIRED','WHATSAPP_CAPTURE_NOT_CONNECTED'])('disconnected sweep returns 503 with actionable code %s',async code=>{
 mockOperations.mockRejectedValue(new Error(code));const response=await POST(request());expect(response.status).toBe(503);expect(await response.json()).toEqual({ok:false,error:code});
});
test('enqueue acceptance remains 202 and does not invent successful completion',async()=>{
 mockOperations.mockResolvedValue({jobs:[{jobId:'synthetic',coalesced:false}]});const response=await POST(request());expect(response.status).toBe(202);expect(await response.json()).toEqual({jobs:[{jobId:'synthetic',coalesced:false}]});
});
test('cross-origin and non-admin requests cannot enqueue',async()=>{
 expect((await POST(request('https://other.test'))).status).toBe(403);expect(mockOperations).not.toHaveBeenCalled();
 mockIdentity.mockResolvedValue({role:'USER'});expect((await POST(request())).status).toBe(403);expect(mockOperations).not.toHaveBeenCalled();
});
test('expired session and private provider details never leak',async()=>{
 mockIdentity.mockRejectedValueOnce(new Error('PROJECT_ACCESS_UNAUTHENTICATED'));expect((await POST(request())).status).toBe(401);
 mockOperations.mockRejectedValue(new Error('private-provider-details'));const response=await POST(request());expect(response.status).toBe(503);expect(await response.json()).toEqual({ok:false,error:'WA_OPERATIONS_UNAVAILABLE'});
});
