jest.mock('server-only',()=>({}),{virtual:true});
jest.mock('next/headers',()=>({cookies:jest.fn()}));
jest.mock('next/server',()=>({NextResponse:{json:(body:any,init:any={})=>({status:init.status??200,json:async()=>body})}}));
jest.mock('@/lib/firebaseAdmin',()=>({getInstitutionalAdminDb:jest.fn()}));
jest.mock('@/services/institutionalProjectAccessService',()=>({authorizeInstitutionalProjectAccess:jest.fn()}));
jest.mock('@/services/institutionalSessionIdentityService',()=>({resolveInstitutionalSessionIdentity:jest.fn()}));
import {cookies} from 'next/headers';
import {getInstitutionalAdminDb} from '../src/lib/firebaseAdmin';
import {authorizeInstitutionalProjectAccess} from '../src/services/institutionalProjectAccessService';
import {resolveInstitutionalSessionIdentity} from '../src/services/institutionalSessionIdentityService';
import {GET} from '../src/app/api/institutional/intelligence-cycle-summary/route';
import {adminFixture} from './helpers/p8InstitutionalAdminFixture';
function setup(){const row={id:'qa',projectId:'allowed',cycleId:'cycle',at:'2026-12-20T12:00:00Z',answersObjective:'PARTIAL',timeliness:'ON_TIME',clarity:4,actions:[{status:'IN_PROGRESS'}],gaps:[{result:'OPEN'}],impactResult:null,lessons:'Se necesita ampliar la comprobación de campo.'};const db=adminFixture({'projects/allowed':{},'projects/denied':{},'projects/allowed/intelligence_cycle_feedback/f':row,'projects/denied/intelligence_cycle_feedback/f':{...row,projectId:'denied',lessons:'PRIVATE_DENIED_CASE'}});(getInstitutionalAdminDb as jest.Mock).mockReturnValue(db.db);(cookies as jest.Mock).mockReturnValue({get:()=>({value:'TEST_ONLY'})});(resolveInstitutionalSessionIdentity as jest.Mock).mockResolvedValue({institutionalUserId:'qa',role:'ADMIN'});(authorizeInstitutionalProjectAccess as jest.Mock).mockImplementation(async({projectId}:any)=>({allowed:projectId==='allowed',actor:{institutionalUserId:'qa',role:'ADMIN'}}));return db;}
const request=()=>new Request('https://qa.test/api/summary?from=2026-12-01&to=2026-12-31');
beforeEach(()=>jest.clearAllMocks());
test('monthly summaries include only individually authorized projects and never claim causal effects',async()=>{setup();const response=await GET(request()),body=await response.json();expect(response.status).toBe(200);expect(body.rows).toHaveLength(1);expect(body.rows[0]).toMatchObject({projectId:'allowed',evaluatedCycles:1,averageClarity:4});expect(JSON.stringify(body)).not.toContain('PRIVATE_DENIED_CASE');expect(body.causalEffectEstablished).toBe(false);});
test('ordinary users and changed supervisor identities cannot read institutional cuts',async()=>{setup();(resolveInstitutionalSessionIdentity as jest.Mock).mockResolvedValue({institutionalUserId:'qa',role:'USER'});expect((await GET(request())).status).toBe(403);expect(getInstitutionalAdminDb).not.toHaveBeenCalled();(resolveInstitutionalSessionIdentity as jest.Mock).mockResolvedValueOnce({institutionalUserId:'qa',role:'ADMIN'}).mockResolvedValueOnce({institutionalUserId:'qa',role:'USER'});expect((await GET(request())).status).toBe(403);});
test('invalid calendar dates are rejected before querying the projects',async()=>{setup();expect((await GET(new Request('https://qa.test/api?from=2026-02-31&to=2026-12-31'))).status).toBe(403);expect(getInstitutionalAdminDb).not.toHaveBeenCalled();});
