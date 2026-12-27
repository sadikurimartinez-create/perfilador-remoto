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
import {cutProject,summaryFixture} from './helpers/cycleSummaryFixture';
import {buildInstitutionalCut,calendarCut,institutionalCut} from '../src/utils/perfiladorInstitutionalCut';
const request=(query='from=2026-12-01&to=2026-12-31')=>new Request('https://qa.test/api/summary?'+query);
function setup(projects=[cutProject('allowed'),cutProject('denied')]){
 const f=summaryFixture(projects);(getInstitutionalAdminDb as jest.Mock).mockReturnValue(f.db);(cookies as jest.Mock).mockReturnValue({get:()=>({value:'TEST_ONLY'})});
 (resolveInstitutionalSessionIdentity as jest.Mock).mockResolvedValue({institutionalUserId:'qa',role:'ADMIN'});
 (authorizeInstitutionalProjectAccess as jest.Mock).mockImplementation(async({projectId}:any)=>({allowed:projectId!=='denied',actor:{institutionalUserId:'qa',role:'ADMIN'}}));return f;
}
beforeEach(()=>jest.clearAllMocks());
test('the entire authorized cut is consolidated across more than one page; no denied data or writes',async()=>{
 const projects=Array.from({length:31},(_,i)=>cutProject('p'+String(i).padStart(2,'0'))),privateCase=cutProject('denied');privateCase.feedback[0].lessons='PRIVATE_DENIED_CASE';
 const f=setup([...projects,privateCase]),before=structuredClone([...f.values]);const response=await GET(request()),body=await response.json();
 expect(response.status).toBe(200);expect(body.partial).toBe(false);expect(body.rows).toHaveLength(31);expect(body.totals.evaluatedCycles).toBe(31);expect(body.totals.actionabilityBasis).toEqual({numerator:31,denominator:31});
 expect(f.reads.filter(p=>p==='projects')).toHaveLength(2);expect(f.reads.some(p=>p.startsWith('projects/denied/'))).toBe(false);expect(JSON.stringify(body)).not.toContain('PRIVATE_DENIED_CASE');expect([...f.values]).toEqual(before);expect(body.causalEffectEstablished).toBe(false);
});
test('no session or ordinary account cannot scan institutional data; supervisor revocation discards the cut',async()=>{
 setup();(cookies as jest.Mock).mockReturnValue({get:()=>undefined});expect((await GET(request())).status).toBe(401);expect(getInstitutionalAdminDb).not.toHaveBeenCalled();
 setup();(resolveInstitutionalSessionIdentity as jest.Mock).mockResolvedValue({institutionalUserId:'qa',role:'USER'});expect((await GET(request())).status).toBe(403);expect(getInstitutionalAdminDb).not.toHaveBeenCalled();
 setup();(resolveInstitutionalSessionIdentity as jest.Mock).mockResolvedValueOnce({institutionalUserId:'qa',role:'ADMIN'}).mockResolvedValueOnce({institutionalUserId:'qa',role:'USER'});expect((await GET(request())).status).toBe(403);
});
test('a project grant revoked after reading yields no partial data',async()=>{
 setup([cutProject()]);(authorizeInstitutionalProjectAccess as jest.Mock).mockResolvedValueOnce({allowed:true,actor:{institutionalUserId:'qa',role:'ADMIN'}}).mockResolvedValueOnce({allowed:false});
 const response=await GET(request());expect(response.status).toBe(403);expect(await response.json()).not.toHaveProperty('rows');
});
test.each(['from=2026-02-31&to=2026-12-31','from=2026-12-31&to=2026-12-01','from=2026-12-01&to=2026-12-31&cursor=old','from=2026-12-01&from=2026-12-02&to=2026-12-31'])('invalid cut %s identifies its field before any project read',async q=>{setup();const response=await GET(request(q));expect(response.status).toBe(400);expect(await response.json()).toHaveProperty('fields');expect(getInstitutionalAdminDb).not.toHaveBeenCalled();});
test('calendar cuts respect Mexico City midnight, including historical DST, and complete quarters',()=>{
 expect(calendarCut('QUARTER',2026,4)).toEqual({from:'2026-10-01',to:'2026-12-31'});expect(calendarCut('MONTH',2024,2).to).toBe('2024-02-29');
 expect(institutionalCut('2026-12-01','2026-12-31','2027-01-02T00:00:00.000Z')).toMatchObject({fromInclusive:'2026-12-01T06:00:00.000Z',toExclusive:'2027-01-01T06:00:00.000Z'});
 expect(institutionalCut('2021-06-01','2021-06-30','2027-01-02T00:00:00.000Z').fromInclusive).toBe('2021-06-01T05:00:00.000Z');
});
test('global rates weight actual denominators, de-duplicate cycles per project and retain histories',()=>{
 const a=cutProject('a'),b=cutProject('b');a.feedback[0].actions[0].status='NOT_ADOPTED';a.feedback[0].clarity=1;
 for(let i=1;i<3;i++){b.deliveries.push({...b.deliveries[0],id:'delivery-'+i,cycleId:'cycle-'+i});b.downloads.push({...b.downloads[0],id:'release-'+i,deliveryId:'delivery-'+i,cycleId:'cycle-'+i});b.feedback.push({...structuredClone(b.feedback[0]),id:'feedback-'+i,deliveryId:'delivery-'+i,cycleId:'cycle-'+i});}
 b.feedback.push({...structuredClone(b.feedback[0]),id:'latest',at:'2026-12-26T12:00:00.000Z',clarity:5});const before=structuredClone([a,b]);
 const cut=buildInstitutionalCut([a,b],institutionalCut('2026-12-01','2026-12-31','2027-01-02T00:00:00.000Z'));
 expect(cut.totals.actionability).toBe(.75);expect(cut.totals.actionabilityBasis).toEqual({numerator:3,denominator:4});expect(cut.totals.evaluations).toBe(5);expect(cut.totals.evaluatedCycles).toBe(4);expect([a,b]).toEqual(before);
});
test('authorization is distinct from release; unverified feedback remains outside metrics and conditioned lessons stay private',()=>{
 const p=cutProject();p.downloads=[];const cut=institutionalCut('2026-12-01','2026-12-31','2027-01-02T00:00:00.000Z');
 const missing=buildInstitutionalCut([p],cut);expect(missing.totals.evaluatedCycles).toBe(0);expect(missing.totals.unverifiedFeedback).toBe(1);expect(missing.totals.authorizedDeliveries).toBe(1);expect(missing.totals.actionability).toBeNull();
 const restricted=cutProject();restricted.deliveries[0].handlingCode=5;restricted.feedback[0].lessons='PRIVATE_CONDITIONED_LESSON';const result=buildInstitutionalCut([restricted],cut);expect(result.totals.restrictedLessons).toBe(1);expect(JSON.stringify(result)).not.toContain('PRIVATE_CONDITIONED_LESSON');
 const pending=cutProject();pending.feedback=[];expect(buildInstitutionalCut([pending],cut).totals.pendingFeedbackCycles).toBe(1);
});

test('capacity failure returns no partial metrics or rows',async()=>{
 const p=cutProject();p.feedback=Array.from({length:2001},(_,i)=>({...p.feedback[0],id:'f'+i}));setup([p]);
 const response=await GET(request()),body=await response.json();expect(response.status).toBe(422);expect(body.fields).toHaveProperty('capacity');expect(body).not.toHaveProperty('totals');expect(body).not.toHaveProperty('rows');
});

test('a forged release binding is excluded while distinct impact cuts survive later evaluations',()=>{
 const p=cutProject(),cut=institutionalCut('2026-12-01','2026-12-31','2027-01-02T00:00:00.000Z');
 p.feedback[0].releaseBasis={downloadId:'release',at:p.downloads[0].at,artifactHash:'sha256:'+'f'.repeat(64)};
 expect(buildInstitutionalCut([p],cut).totals.unverifiedFeedback).toBe(1);
 delete p.feedback[0].releaseBasis;
 for(const [i,days]of [15,30,60].entries())p.feedback.push({...p.feedback[0],id:'impact-'+i,at:'2026-12-26T12:00:00.000Z',impact:{days} as any,impactResult:{comparable:true} as any});
 p.feedback.push({...p.feedback[1],id:'impact-repeated'});
 const result=buildInstitutionalCut([p],cut);expect(result.totals.evaluatedCycles).toBe(1);expect(result.totals.comparableImpactCuts).toBe(3);expect(result.causalEffectEstablished).toBe(false);
});
