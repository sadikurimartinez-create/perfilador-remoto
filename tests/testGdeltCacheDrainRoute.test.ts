jest.mock('../src/lib/gdeltSourceCache',()=>({drainFundedGdeltJobs:jest.fn()}));
import {GET} from '../src/app/api/internal/gdelt-cache-drain/route';
import {drainFundedGdeltJobs} from '../src/lib/gdeltSourceCache';
const previous=process.env.CRON_SECRET;
beforeEach(()=>{jest.clearAllMocks();process.env.CRON_SECRET='fixture-only-cron';});
afterAll(()=>{if(previous===undefined)delete process.env.CRON_SECRET;else process.env.CRON_SECRET=previous;});
test.each([undefined,'Bearer wrong','Bearer fixture-only-cronX'])('does not read case data or construct a provider client for an unauthorized request',async authorization=>{
 const result=await GET(new Request('https://example.test/api/internal/gdelt-cache-drain',{headers:authorization?{authorization}:{}}));expect(result.status).toBe(401);expect(drainFundedGdeltJobs).not.toHaveBeenCalled();
});
test('drains already paid results through the restricted GET-only worker',async()=>{
 (drainFundedGdeltJobs as jest.Mock).mockResolvedValue({drained:1,failed:0,paidQueriesSubmitted:0});
 const result=await GET(new Request('https://example.test/api/internal/gdelt-cache-drain',{headers:{authorization:'Bearer fixture-only-cron'}}));expect(result.status).toBe(200);expect(await result.json()).toEqual({drained:1,failed:0,paidQueriesSubmitted:0});
});
