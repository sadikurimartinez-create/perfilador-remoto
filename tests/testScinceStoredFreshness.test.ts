jest.mock('server-only',()=>({}),{virtual:true});
jest.mock('@/lib/scinceObservationRepository',()=>({getCurrentScinceRelease:jest.fn(async()=>null)}));
jest.mock('@/lib/osintActions',()=>({getCanonicalScinceData:jest.fn()}));
jest.mock('@/services/institutionalProjectAccessService',()=>({authorizeInstitutionalProjectAccess:jest.fn()}));
jest.mock('next/headers',()=>({cookies:jest.fn(()=>({get:()=>({value:'trusted-cookie'})}))}));
import {getCurrentScinceRelease} from '@/lib/scinceObservationRepository';
import {getScinceContextFreshness} from '@/lib/scinceHumanContextActions';
import {evaluateStoredScinceFreshness} from '@/services/scinceStoredFreshness';
import {authorizeInstitutionalProjectAccess} from '@/services/institutionalProjectAccessService';
import {buildScinceCanonicalSnapshot} from '@/utils/scinceCanonicalSnapshot';
import {fingerprintScinceCanonicalPoint} from '@/utils/scinceGeographyBinding';
import type {CanonicalProjectGeography} from '@/utils/canonicalProjectGeography';

const geography:CanonicalProjectGeography={geographyId:'P1:INDIVIDUAL',type:'INDIVIDUAL',geometry:{type:'Point',coordinates:[-102.291,21.881]},validationStatus:'VALID',source:'MAP_VECTOR',createdAt:1,updatedAt:1};
const project={canonicalGeography:geography};
const snapshot=()=>buildScinceCanonicalSnapshot({success:true,projectId:'P1',geographyId:geography.geographyId,geographyType:'INDIVIDUAL',spatialMode:'CANONICAL_POINT',geographyFingerprint:fingerprintScinceCanonicalPoint(geography),queryCoordinate:{lat:21.881,lng:-102.291},datasetId:'censo',datasetYear:2020,datasetVersion:'v1',geographicLevel:null,demographicGeographicLevel:null,sourceRowKey:null,demographics:null,provenance:null,limitations:[]});
beforeEach(()=>{
 jest.clearAllMocks();jest.mocked(getCurrentScinceRelease).mockResolvedValue(null);
 jest.mocked(authorizeInstitutionalProjectAccess).mockResolvedValue({allowed:true,projectId:'P1',project} as any);
});
test('server-identity QA and the authorized web action use identical catalogue and geography checks',async()=>{
 const saved=snapshot(),expected=await evaluateStoredScinceFreshness('P1',project,saved);
 expect(expected.territorialFreshness).toBe('CURRENT');
 expect(await getScinceContextFreshness('P1',saved)).toEqual({success:true,freshness:expected});
 expect(getCurrentScinceRelease).toHaveBeenCalledWith('censo');
});
test('catalogue failure never promotes stored census data or silently skips release checking',async()=>{
 jest.mocked(getCurrentScinceRelease).mockRejectedValueOnce(Object.assign(Error('PRIVATE DATABASE FAILURE'),{code:'42P01'}));
 expect(await getScinceContextFreshness('P1',snapshot())).toEqual({success:false,code:'UNAVAILABLE'});
});
test('READ denial prevents catalogue lookup',async()=>{
 jest.mocked(authorizeInstitutionalProjectAccess).mockResolvedValue({allowed:false} as any);
 expect(await getScinceContextFreshness('P1',snapshot())).toEqual({success:false,code:'ACCESS_DENIED'});
 expect(getCurrentScinceRelease).not.toHaveBeenCalled();
});
test('local changes cannot promote a stale persisted geometry',async()=>{
 const changed={...project,canonicalGeography:{...geography,geographyId:'different'}};
 expect(await evaluateStoredScinceFreshness('P1',changed,snapshot(),geography)).toMatchObject({territorialFreshness:'STALE'});
 expect(await evaluateStoredScinceFreshness('P1',project,snapshot(),changed.canonicalGeography)).toMatchObject({territorialFreshness:'STALE'});
});
test('another project cannot use the saved snapshot as current',async()=>{
 expect(await evaluateStoredScinceFreshness('OTHER',project,snapshot())).toMatchObject({territorialFreshness:'INVALID',reason:'PROJECT_BINDING_MISMATCH'});
});
