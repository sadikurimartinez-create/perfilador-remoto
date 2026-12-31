jest.mock('server-only',()=>({}),{virtual:true});
jest.mock('next/headers',()=>({cookies:async()=>({get:()=>({value:'fixture-session'})})}));
jest.mock('@/lib/firebaseAdmin',()=>({getInstitutionalAdminDb:()=>mockFixture.db}));
jest.mock('@/lib/db',()=>({getPool:()=>({query:mockProfileQuery})}));
jest.mock('@/services/institutionalSessionIdentityService',()=>({resolveInstitutionalSessionIdentity:async()=>({institutionalUserId:'1',username:'fixture',role:'ADMIN'})}));
jest.mock('@/services/institutionalProjectAccessRepository',()=>({institutionalProjectAccessRepository:{findRelation:async()=>null}}));
jest.mock('@/services/institutionalAuthorizationProjectionRepository',()=>({refreshInstitutionalAuthorization:jest.fn()}));
jest.mock('@/services/documentGovernanceService',()=>({createDocumentGovernanceService:()=>({reserve:mockGovernance})}));
jest.mock('@/utils/canonicalProjectGeography',()=>({deserializeCanonicalGeographyFromFirestore:(x:unknown)=>x,rehydrateCanonicalProjectGeography:()=>({validationStatus:'VALID'}),serializeCanonicalGeographyForFirestore:(x:unknown)=>x}));
import {adminFixture} from './helpers/p8InstitutionalAdminFixture';
import {completeInstitutionalProjectCreation} from '../src/lib/institutionalProjectCreationActions';
const mockFixture=adminFixture(),mockProfileQuery=jest.fn(),mockGovernance=jest.fn();
test('maintenance beginning after the availability precheck still prevents the atomic project and folio writes',async()=>{
 const roles=process.env.PLATFORM_OPERATOR_ROLES;process.env.PLATFORM_OPERATOR_ROLES='["ADMIN"]';
 try{
  const now=Date.now();mockFixture.seed('projectCreationReservations/fixture-case',{projectId:'fixture-case',institutionalUserId:'1',reservedAt:now-1,expiresAt:now+60000});
  mockFixture.seed('counters/projects',{count:42});
  mockProfileQuery.mockImplementation(async()=>{mockFixture.seed('institutionalMaintenance/perfilador-data-reset',{active:true});return{rows:[{profile:{perfiladorIniciales:'AA'}}]};});
  await expect(completeInstitutionalProjectCreation('fixture-case',{geometryType:'individual',name:'Fixture',canonicalGeography:{}})).rejects.toThrow('PROJECT_CREATION_MAINTENANCE');
  expect(mockFixture.get('projects/fixture-case')).toBeUndefined();expect(mockFixture.get('counters/projects')).toEqual({count:42});expect(mockGovernance).not.toHaveBeenCalled();expect(mockFixture.entries().some(([key])=>key.startsWith('audit_logs/'))).toBe(false);
 }finally{if(roles===undefined)delete process.env.PLATFORM_OPERATOR_ROLES;else process.env.PLATFORM_OPERATOR_ROLES=roles;}
});
