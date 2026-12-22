jest.mock('@/services/institutionalVisualAuthorityService',()=>({verifyAuthorizedVisualBytes:jest.fn(async()=>({})),materializeAuthorizedVisualSnapshot:jest.fn(async()=>({}))}));
jest.mock('server-only', () => ({}), { virtual: true });
jest.mock('next/server', () => ({ NextResponse: { json: (body: any, init?: any) => ({ status: init?.status || 200, json: async () => body }) } }));
jest.mock('next/headers', () => ({ cookies: () => ({ get: () => ({ value: 'offline-session' }) }) }));
const mockAuthorize = jest.fn(); const mockPersist = jest.fn(); const mockDecision = jest.fn(); const mockRepository = jest.fn();
const mockWaQueue = jest.fn();
const mockFinalPrepare=jest.fn(),mockRebuild=jest.fn();
const mockDocumentGovernance={policy:'UNIFIED_DOCUMENT_IDENTITY_V1',folio:'TU-171126-01-Pan',module:'Pan',initials:'TU',sequence:1,createdAt:'2026-11-17T15:00:00Z',issuedAt:'2026-11-17T15:00:00Z',version:1,classification:'Reservado',authorId:'1',authorName:'Test User',requestId:'classified-request'};
jest.mock('@/services/documentGovernanceService',()=>({createDocumentGovernanceService:()=>({read:jest.fn(async()=>mockDocumentGovernance)})}));
jest.mock('@/services/documentPresentationAssets',()=>({serverDocumentEmblems:jest.fn(async()=>({}))}));
jest.mock('@/services/pandillasReportFinalSourceService',()=>({createPandillasReportFinalSourceService:()=>({prepare:mockFinalPrepare})}));
jest.mock('@/services/institutionalReportSourceService', () => ({ resolveAuthorizedInstitutionalReportSource: (...args: any[]) => mockAuthorize(...args) }));
jest.mock('@/services/institutionalReportPackageService', () => ({ InstitutionalReportVisualCoverageError:jest.requireActual('@/services/institutionalReportPackageService').InstitutionalReportVisualCoverageError, rebuildAuthorizedInstitutionalPackage:(...args:any[])=>mockRebuild(...args),InstitutionalReportPackageService: jest.fn(function () { return { persistGeneratedPackage: mockPersist }; }) }));
jest.mock('@/services/institutionalReportAdminRepository', () => ({ AdminInstitutionalReportPackageRepository: jest.fn(function () { mockRepository(); }), AdminInstitutionalReportPackageStorage: jest.fn() }));
jest.mock('@/services/institutionalReportDecisionBoundary', () => ({ executeInstitutionalReportDecision: (...args: any[]) => mockDecision(...args) }));
jest.mock('@/services/perfiladorWa5LocalReview', () => ({ listPerfiladorWa5LocalReviews: (...args: any[]) => mockWaQueue(...args), reviewPerfiladorWa5Local: jest.fn() }));
jest.mock('@/services/institutionalSessionIdentityService', () => ({ resolveInstitutionalSessionIdentity: jest.fn(async () => ({ institutionalUserId: '1', username: 'fixture', role: 'USER' })) }));
import { POST } from '../src/app/api/institutional/reports/route';
import { encodeReportBoundaryValue, decodeReportBoundaryValue } from '../src/utils/institutionalReportBoundaryTransport';
function request(operation = 'GENERATE', input: any = { projectId:'A',contract:'PANDILLAS_PROJECT_DOCUMENT_GENERATION_V1',expectedVersion:1,format:'ALL' }, origin = 'https://offline.test') {
 if(operation==='GENERATE'&&!Object.hasOwn(input,'documentRequestId'))input={...input,documentRequestId:'classified-request'};
 return new Request('https://offline.test/api/institutional/reports', { method: 'POST', headers: { origin, 'Content-Type': 'application/json' }, body: JSON.stringify({ operation, input }) });
}
beforeEach(() => {
 jest.clearAllMocks();mockAuthorize.mockReset();mockPersist.mockReset();mockRebuild.mockReset();mockFinalPrepare.mockReset();mockWaQueue.mockReset();
 const source={projectId:'A',actor:{uid:'user:1'},project:{documentGovernance:mockDocumentGovernance},sourceFingerprint:'offline-authoritative-source'};
 mockAuthorize.mockResolvedValue(source);mockFinalPrepare.mockResolvedValue({status:'BOUND_FOR_GOVERNED_GENERATION',source,revalidate:jest.fn(async()=>source)});
 mockRebuild.mockResolvedValue({generationContext:{},reportBlob:new Blob(['word']),annexBlob:new Blob(['annex']),pdfArtifacts:{executive:new Blob(['pdf']),annex:new Blob(['pdf annex'])}});
 mockPersist.mockResolvedValue({state:'GENERATED'});mockDecision.mockResolvedValue({state:'REQUESTED'});
});
test('cross-origin report generation never reaches authority or persistence', async () => { expect((await POST(request('GENERATE', {}, 'https://foreign.test'))).status).toBe(403); expect(mockAuthorize).not.toHaveBeenCalled(); expect(mockPersist).not.toHaveBeenCalled(); });
test.each(['MISSING_GRANT', 'REVOKED_GRANT', 'PG_UNAVAILABLE', 'ARCHIVED_PROJECT'])('denied authority %s prevents Admin persistence', async reason => { mockAuthorize.mockRejectedValue(new Error(reason)); expect((await POST(request())).status).toBe(403); expect(mockRepository).not.toHaveBeenCalled(); expect(mockPersist).not.toHaveBeenCalled(); expect(mockDecision).not.toHaveBeenCalled(); });
test('malformed project path is denied before authority', async () => { expect((await POST(request('GENERATE', { projectId: 'A/other' }))).status).toBe(403); expect(mockAuthorize).not.toHaveBeenCalled(); });
test('unknown operation is denied before authority', async () => { expect((await POST(request('WRITE_GRANTS'))).status).toBe(403); expect(mockAuthorize).not.toHaveBeenCalled(); });
test('generation resolves its source before constructing persistence', async () => { expect((await POST(request())).status).toBe(200); expect(mockAuthorize).toHaveBeenCalledWith({ projectId: 'A', sessionToken: 'offline-session' }, {diagnosticStage:expect.any(Function)}); expect(mockAuthorize.mock.invocationCallOrder[0]).toBeLessThan(mockRepository.mock.invocationCallOrder[0]); expect(mockPersist).toHaveBeenCalledTimes(1); });

test('missing classification selection and forged request identifiers cannot generate or persist',async()=>{
 for(const documentRequestId of [undefined,'forged-request']){
  const response=await POST(request('GENERATE',{projectId:'A',generationContext:{},documentRequestId}));
  expect(response.status).toBe(400);expect(await response.json()).toEqual({error:'DOCUMENT_CLASSIFICATION_REQUIRED'});
 }
 expect(mockPersist).not.toHaveBeenCalled();expect(mockRebuild).not.toHaveBeenCalled();
});
test('human decision receives the fresh server identity, not client role', async () => { const input = { projectId: 'A', certifierIdentity: { id: 'evil', role: 'SUPER_ADMIN' } }; expect((await POST(request('CERTIFY', input))).status).toBe(200); expect(mockDecision).toHaveBeenCalledWith('CERTIFY', input, { institutionalUserId: '1', username: 'fixture', role: 'USER' }, 'A', 'offline-authoritative-source',expect.any(Function)); });
test('persistence rejection returns denial without successful state', async () => { mockPersist.mockRejectedValueOnce(new Error('LINEAGE_MISMATCH')); const response = await POST(request()); expect(response.status).toBe(403); expect(await response.json()).toEqual({ error: 'REPORT_BOUNDARY_DENIED' }); });
test.each([
 ['TASKING_CONFIRMED_CURRENT_REQUIRED',409],['TASKING_ACCESS_DENIED',403],['WA5_REVIEW_DENIED',403],['WA5_REVIEW_RESPONSE_INVALID',503],
])('WA5 queue returns actionable %s without disclosing source data', async(code,status)=>{
 mockWaQueue.mockRejectedValueOnce(Error(String(code)));
 const response=await POST(request('WA5_REVIEW_QUEUE',{projectId:'A'}));
 expect(response.status).toBe(status);
 expect(await response.json()).toEqual({error:code,artifactsGenerated:false});
 expect(mockAuthorize).not.toHaveBeenCalled();
});
test('nested binary report transport preserves bytes and MIME', async () => { const value = { blob: new Blob([Uint8Array.from([0, 5, 255])], { type: 'application/pdf' }), bytes: Uint8Array.from([1, 2]) }; const decoded = decodeReportBoundaryValue(await encodeReportBoundaryValue(value)); expect(Array.from(new Uint8Array(await decoded.blob.arrayBuffer()))).toEqual([0, 5, 255]); expect(decoded.blob.type).toBe('application/pdf'); expect(Array.from(decoded.bytes)).toEqual([1, 2]); });
test.each([[-1], [256], [1.5], ['1'], null])('malformed binary payload %j is rejected', bytes => { expect(() => decodeReportBoundaryValue({ $binary: bytes })).toThrow('BINARY_INVALID'); });

test.each(['invalid!','A===','AAAA=','AB=='])('malformed base64 %s is rejected',data=>{expect(()=>decodeReportBoundaryValue({$binaryBase64:data})).toThrow('BINARY_INVALID');});
test('compact transport preserves a large fixture without recursive-regex overflow',async()=>{const bytes=new Uint8Array(2*1024*1024);bytes[bytes.length-1]=255;const encoded=await encodeReportBoundaryValue(bytes);expect(JSON.stringify(encoded).length).toBeLessThan(3*1024*1024);expect(decodeReportBoundaryValue(encoded)).toEqual(bytes);});

const pandillasInput={projectId:'A',contract:'PANDILLAS_PROJECT_DOCUMENT_GENERATION_V1',expectedVersion:1,format:'ALL'};
test('blocked Pandillas final inputs never materialize or persist artifacts',async()=>{
 mockAuthorize.mockResolvedValue({projectId:'A',project:{documentGovernance:mockDocumentGovernance},actor:{uid:'user:1'}});mockFinalPrepare.mockResolvedValue({status:'BLOCKED',scope:'AUTHORIZED_PROJECT_ALL_ADMITTED_INPUTS'});
 const response=await POST(request('GENERATE',pandillasInput));expect(response.status).toBe(409);
 expect(await response.json()).toEqual({error:'REPORT_INSTITUTIONAL_INPUT_NOT_READY',scope:'AUTHORIZED_PROJECT_ALL_ADMITTED_INPUTS',artifactsGenerated:false});
 expect(mockFinalPrepare).toHaveBeenCalledWith('offline-session','A',1,'1');expect(mockRebuild).not.toHaveBeenCalled();expect(mockPersist).not.toHaveBeenCalled();
});
test.each([{expectedVersion:0},{draftText:'INJECTED'},{selection:[]},{format:'HTML'}])('Pandillas generation rejects invalid version or supplied content %j',async patch=>{
 mockAuthorize.mockResolvedValue({projectId:'A',actor:{uid:'user:1'}});await POST(request('GENERATE',{...pandillasInput,...patch}));expect(mockFinalPrepare).not.toHaveBeenCalled();expect(mockRebuild).not.toHaveBeenCalled();expect(mockPersist).not.toHaveBeenCalled();
});
test('Pandillas generation reuses the server generator and revalidates around materialization',async()=>{
 const source={projectId:'A',project:{documentGovernance:mockDocumentGovernance},actor:{uid:'user:1'},sourceFingerprint:'sha256:'+'a'.repeat(64)},revalidate=jest.fn(async()=>source);
 mockAuthorize.mockResolvedValue(source);mockFinalPrepare.mockResolvedValue({status:'BOUND_FOR_GOVERNED_GENERATION',source,revalidate});
 mockRebuild.mockResolvedValue({generationContext:{},reportBlob:new Blob(['word']),annexBlob:new Blob(['annex']),pdfArtifacts:{executive:new Blob(['pdf']),annex:new Blob(['pdf annex'])}});
 const response=await POST(request('GENERATE',pandillasInput));expect(response.status).toBe(200);expect(mockRebuild.mock.calls[0][0]).toEqual(source);expect(revalidate).toHaveBeenCalledTimes(2);expect(mockPersist).toHaveBeenCalledTimes(1);
});
test('late source or draft changes prevent persistence after materialization',async()=>{
 const source={projectId:'A',project:{documentGovernance:mockDocumentGovernance},actor:{uid:'user:1'}},revalidate=jest.fn().mockResolvedValueOnce(source).mockRejectedValue(Error('CHANGED'));
 mockAuthorize.mockResolvedValue(source);mockFinalPrepare.mockResolvedValue({status:'BOUND_FOR_GOVERNED_GENERATION',source,revalidate});mockRebuild.mockResolvedValue({generationContext:{}});
 expect((await POST(request('GENERATE',pandillasInput))).status).toBe(403);expect(mockPersist).not.toHaveBeenCalled();
});

test('selected decision source is re-resolved with native projections and the current session',async()=>{mockAuthorize.mockResolvedValue({projectId:'A',project:{},actor:{uid:'user:1'},action:'GENERATE_REPORT',sourceFingerprint:'offline-authoritative-source'});mockDecision.mockImplementation(async(_op:any,_input:any,_actor:any,_project:any,_fingerprint:any,resolve:any)=>{await resolve();return {state:'REQUESTED'};});expect((await POST(request('REQUEST_CERTIFICATION',{projectId:'A'}))).status).toBe(200);expect(mockAuthorize).toHaveBeenLastCalledWith({projectId:'A',sessionToken:'offline-session',includeNativeReviewSources:true});});
