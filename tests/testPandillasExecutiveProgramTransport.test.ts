jest.mock('server-only',()=>({}),{virtual:true});
const mockToken=jest.fn();
jest.mock('@/lib/googleWebRuntime',()=>({createGoogleWebRuntime:()=>({project:'project-fixture',auth:{getAccessToken:mockToken}})}));
import {requestExecutiveProgramAi} from '../src/services/pandillasExecutiveProgramTransport';
const original=process.env;
beforeEach(()=>{process.env={...original,GCP_PROJECT_ID:'project-fixture',GEMINI_API_KEY:'blocked-api-key',PANDILLAS_EXECUTIVE_MODEL:'gemini-3.1-flash-lite',PANDILLAS_EXECUTIVE_ALTERNATE_MODELS:'gemini-3.5-flash'};mockToken.mockReset().mockResolvedValue('fixture-token');jest.spyOn(console,'warn').mockImplementation(()=>{});});
afterEach(()=>{process.env=original;jest.restoreAllMocks();});
const ok=()=>new Response('{}',{status:200});
test('a configured Cloud project selects Vertex even when an API key is present',async()=>{
 const fetcher=jest.fn().mockResolvedValue(ok()),checkpoint=jest.fn().mockResolvedValue(undefined);
 const result=await requestExecutiveProgramAi({fixture:true},checkpoint,fetcher);
 expect(result.provider).toBe('VertexAI_GLOBAL');expect(fetcher).toHaveBeenCalledTimes(1);expect(fetcher.mock.calls[0][0]).toContain('aiplatform.googleapis.com/v1/projects/project-fixture/');expect(fetcher.mock.calls[0][1].headers.Authorization).toBe('Bearer fixture-token');expect(fetcher.mock.calls[0][1].headers['x-goog-api-key']).toBeUndefined();expect(checkpoint).toHaveBeenCalled();
});
test.each([401,403,402])('HTTP %s stops without switching projects or falling back to the API key',async status=>{
 const fetcher=jest.fn().mockResolvedValue(new Response(JSON.stringify({error:{details:[{reason:status===402?'BILLING_DISABLED':'ACCESS_DENIED'}]}}),{status}));
 await expect(requestExecutiveProgramAi({},async()=>{},fetcher)).rejects.toThrow(status===402?'EXECUTIVE_PROGRAMS_BILLING_BLOCKED':'EXECUTIVE_PROGRAMS_CONNECTION_DENIED');expect(fetcher).toHaveBeenCalledTimes(1);expect(JSON.stringify(jest.mocked(console.warn).mock.calls)).not.toContain('blocked-api-key');
});
test('transient capacity recovery remains on Vertex and respects the shared native-call budget',async()=>{
 const fetcher=jest.fn().mockResolvedValueOnce(new Response('{}',{status:429,headers:{'retry-after':'3'}})).mockResolvedValueOnce(ok()),wait=jest.fn().mockResolvedValue(undefined),budget={remaining:2};
 const result=await requestExecutiveProgramAi({},async()=>{},fetcher,{requestBudget:budget,wait});expect(result.provider).toBe('VertexAI_GLOBAL');expect(fetcher.mock.calls[1][0]).toContain('gemini-3.5-flash');expect(fetcher.mock.calls.every(call=>String(call[0]).startsWith('https://aiplatform.googleapis.com/'))).toBe(true);expect(budget.remaining).toBe(0);expect(wait).toHaveBeenCalledWith(3000);
});
test('Cloud authentication failure cannot silently change to a legacy credential',async()=>{
 mockToken.mockRejectedValue(Error('Private credential diagnostics must not be printed'));const fetcher=jest.fn();await expect(requestExecutiveProgramAi({},async()=>{},fetcher)).rejects.toThrow('EXECUTIVE_PROGRAMS_AUTH_UNAVAILABLE');expect(fetcher).not.toHaveBeenCalled();expect(JSON.stringify(jest.mocked(console.warn).mock.calls)).not.toContain('Private credential');
});
test('a billing reason in HTTP 403 is classified without logging the raw provider error',async()=>{
 const fetcher=jest.fn().mockResolvedValue(new Response(JSON.stringify({error:{message:'Private provider diagnostics',details:[{reason:'BILLING_DISABLED'}]}}),{status:403}));
 await expect(requestExecutiveProgramAi({},async()=>{},fetcher)).rejects.toThrow('EXECUTIVE_PROGRAMS_BILLING_BLOCKED');expect(fetcher).toHaveBeenCalledTimes(1);expect(JSON.stringify(jest.mocked(console.warn).mock.calls)).not.toContain('Private provider diagnostics');
});
test('a legacy key-only environment preserves explicit billing errors',async()=>{
 delete process.env.GCP_PROJECT_ID;const fetcher=jest.fn().mockResolvedValue(new Response('{}',{status:402}));await expect(requestExecutiveProgramAi({},async()=>{},fetcher)).rejects.toThrow('EXECUTIVE_PROGRAMS_BILLING_BLOCKED');expect(mockToken).not.toHaveBeenCalled();expect(fetcher.mock.calls[0][0]).toContain('generativelanguage.googleapis.com');
});
test('an expired deadline and a revoked authorization prevent a provider request',async()=>{
 const fetcher=jest.fn();await expect(requestExecutiveProgramAi({},async()=>{},fetcher,{deadline:Date.now()-1})).rejects.toThrow('EXECUTIVE_PROGRAMS_TIMEOUT');await expect(requestExecutiveProgramAi({},async()=>{throw Error('EXECUTIVE_SHEET_DENIED');},fetcher)).rejects.toThrow('EXECUTIVE_SHEET_DENIED');expect(fetcher).not.toHaveBeenCalled();
});
