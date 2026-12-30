jest.mock('server-only',()=>({}),{virtual:true});
const mockDecisionSource=jest.fn(),mockList=jest.fn(),mockResolve=jest.fn(),mockAudit=jest.fn();
jest.mock('next/headers',()=>({cookies:async()=>({get:()=>({value:'synthetic-session'})})}));
jest.mock('../src/services/documentClassificationService',()=>({requireDocumentClassificationDecisionSource:(...args:any[])=>mockDecisionSource(...args)}));
jest.mock('../src/services/institutionalSessionIdentityService',()=>({resolveInstitutionalSessionIdentity:async()=>({institutionalUserId:'analyst'})}));
jest.mock('../src/services/institutionalReportSourceService',()=>({resolveAuthorizedInstitutionalReportSource:(...args:any[])=>mockResolve(...args)}));
jest.mock('../src/services/institutionalReportAdminRepository',()=>({AdminInstitutionalReportPackageRepository:class {list(...args:any[]){return mockList(...args);}}}));
jest.mock('../src/services/institutionalReportPackageService',()=>({isCompleteInstitutionalReportPackage:(m:any)=>m.complete===true}));
jest.mock('../src/lib/firebaseAdmin',()=>({getInstitutionalAdminDb:()=>({doc:(path:string)=>({path}),runTransaction:async(fn:any)=>fn({get:async()=>({exists:false}),create:(...args:any[])=>mockAudit(...args)})})}));
import {POST} from '../src/app/api/institutional/reports/reuse/route';
import {DOCUMENT_CLASSIFICATION_REVIEW_POLICY} from '../src/utils/documentClassificationReview';
const review={schema:'DOCUMENT_CLASSIFICATION_REVIEW_V1',policy:DOCUMENT_CLASSIFICATION_REVIEW_POLICY,policySha256:'a'.repeat(64),decisionId:'11111111-1111-4111-8111-111111111111',proposalId:'b'.repeat(64),inputFingerprint:'c'.repeat(64),proposedClassification:'Confidencial',finalClassification:'Confidencial',proposedReason:'Contiene información operativa de prueba.',finalReason:'Contiene información operativa de prueba.',mode:'ACCEPT',validatedBy:'analyst',validatedAt:'2026-12-30T00:00:00Z',model:'synthetic-model',provider:'synthetic'};
const source={projectId:'fixture',project:{documentGovernance:{module:'Per'}},actor:{uid:'user:analyst',displayName:'Synthetic analyst'},sourceFingerprint:'sha256:current',action:'GENERATE_REPORT'};
const request=(origin='https://fixture.test')=>new Request('https://fixture.test/api/institutional/reports/reuse',{method:'POST',headers:{origin,'content-type':'application/json'},body:JSON.stringify({projectId:'fixture',module:'Per',classification:'Confidencial',classificationDecisionId:review.decisionId})});
const manifest=()=>({projectId:'fixture',packageId:'package',version:1,complete:true,deliveryContract:'DUAL_DOCUMENT_V1',annexPrintProfile:'CONSULTATION_WITH_COMPLETE_BACKING_V1',editorialContract:'INSTITUTIONAL_CHAPTERS_V5',renderingContract:'DOCTRINAL_EXECUTIVE_8_12_V1',documentGovernance:{classification:'Confidencial',classificationReview:review},lineage:{contract:{authorizedSourceFingerprint:'sha256:current'}}});
beforeEach(()=>{mockDecisionSource.mockReset().mockResolvedValue({review,source});mockList.mockReset().mockResolvedValue([]);mockResolve.mockReset().mockRejectedValue(Error('DUPLICATE_SOURCE_READ'));mockAudit.mockReset();});

test('a first emission returns no stored package using the source already verified with the human decision',async()=>{
 const response=await POST(request());expect(response.status).toBe(200);expect(await response.json()).toEqual({manifest:null});
 expect(mockDecisionSource).toHaveBeenCalledTimes(1);expect(mockDecisionSource).toHaveBeenCalledWith(expect.objectContaining({actorId:'analyst',sessionToken:'synthetic-session',decisionId:review.decisionId}));expect(mockResolve).not.toHaveBeenCalled();expect(mockList).toHaveBeenCalledWith('fixture');expect(response.headers.get('cache-control')).toBe('private, no-store');expect(mockAudit).not.toHaveBeenCalled();
});
test('a changed source or revoked decision stops reuse before reading any stored package',async()=>{
 mockDecisionSource.mockRejectedValue(Error('CLASSIFICATION_INPUT_CHANGED'));const response=await POST(request());expect(response.status).toBe(409);expect(mockList).not.toHaveBeenCalled();expect(mockResolve).not.toHaveBeenCalled();expect(mockAudit).not.toHaveBeenCalled();
});
test('a different source seal never reuses an old immutable report',async()=>{
 mockList.mockResolvedValue([{...manifest(),lineage:{contract:{authorizedSourceFingerprint:'sha256:old'}}}]);const response=await POST(request());expect(await response.json()).toEqual({manifest:null});expect(mockResolve).not.toHaveBeenCalled();expect(mockAudit).not.toHaveBeenCalled();
});
test('only a complete matching package is returned and linked to the actual decision',async()=>{
 const m=manifest();mockList.mockResolvedValue([m]);const response=await POST(request());expect(await response.json()).toEqual({manifest:m});expect(mockAudit).toHaveBeenCalledWith(expect.anything(),expect.objectContaining({actorId:'analyst',decisionId:review.decisionId,packageId:'package',action:'HUMAN_CLASSIFICATION_REVIEW_REUSED_IMMUTABLE_REPORT'}));expect(mockResolve).not.toHaveBeenCalled();
});
test('foreign-origin calls never reach the decision or repository',async()=>{
 expect((await POST(request('https://foreign.test'))).status).toBe(403);expect(mockDecisionSource).not.toHaveBeenCalled();expect(mockList).not.toHaveBeenCalled();
});
