jest.mock('next/headers', () => ({ cookies: jest.fn(() => ({ get: jest.fn(() => ({ value: 'fixture-session' })) })) }));
jest.mock('@/services/institutionalSessionIdentityService', () => ({ resolveInstitutionalSessionIdentity: jest.fn() }));
jest.mock('@/services/pandillasDcahCatalogService', () => ({
  listPandillasDcahMunicipalities: jest.fn(),
  createPandillasDcahCatalogService: jest.fn(),
}));
import { NextRequest } from 'next/server';
import { GET as municipalities } from '../src/app/api/pandillas/territorio/municipios/route';
import { GET as settlements } from '../src/app/api/pandillas/territorio/asentamientos/route';
import { resolveInstitutionalSessionIdentity } from '../src/services/institutionalSessionIdentityService';
import { listPandillasDcahMunicipalities, createPandillasDcahCatalogService } from '../src/services/pandillasDcahCatalogService';
import { ProjectAccessError } from '../src/types/institutionalProjectAccess';
const identity = resolveInstitutionalSessionIdentity as jest.Mock;
const municipalReader = listPandillasDcahMunicipalities as jest.Mock;
const factory = createPandillasDcahCatalogService as jest.Mock;
const list = jest.fn();
const request = (query = '') => new NextRequest('https://example.invalid/api/pandillas/territorio/test' + query);
const valid = '?municipalityCode=001&limit=10';
beforeEach(() => {
  jest.clearAllMocks();
  identity.mockResolvedValue({ institutionalUserId: 'fixture-user' });
  municipalReader.mockReturnValue([{ code: '001', name: 'Example', secret: 'OMIT' }]);
  factory.mockReturnValue({ listSettlements: list });
  list.mockResolvedValue({ status: 'RESOLVED', value: { items: [], nextAfterCvegeo: null } });
});
async function check(response: Response, status: number) {
  expect(response.status).toBe(status);
  expect(response.headers.get('Cache-Control')).toBe('private, no-store');
  expect(response.headers.get('Vary')).toBe('Cookie');
  expect(response.headers.get('X-Content-Type-Options')).toBe('nosniff');
  expect(response.headers.get('Access-Control-Allow-Origin')).toBeNull();
  return response.json();
}
test('municipal catalog has explicit projection and follows identity resolution', async () => {
  expect(await check(await municipalities(request()), 200)).toEqual({ items: [{ code: '001', name: 'Example' }] });
  expect(identity).toHaveBeenCalledWith('fixture-session');
  expect(identity.mock.invocationCallOrder[0]).toBeLessThan(municipalReader.mock.invocationCallOrder[0]);
  expect(factory).not.toHaveBeenCalled();
});
test.each(['?unknown=1', '?code=001&code=002'])('municipal query rejected %s', async query => {
  await check(await municipalities(request(query)), 400); expect(municipalReader).not.toHaveBeenCalled();
});
test.each(['PROJECT_ACCESS_UNAUTHENTICATED', 'PROJECT_ACCESS_IDENTITY_NOT_FOUND', 'PROJECT_ACCESS_ROLE_UNSUPPORTED', 'PROJECT_ACCESS_UNAVAILABLE'] as const)('identity rejection %s never reads catalog', async code => {
  identity.mockRejectedValue(new ProjectAccessError(code));
  const status = code === 'PROJECT_ACCESS_ROLE_UNSUPPORTED' ? 403 : code === 'PROJECT_ACCESS_UNAVAILABLE' ? 503 : 401;
  await check(await municipalities(request()), status);
  await check(await settlements(request(valid)), status);
  expect(municipalReader).not.toHaveBeenCalled(); expect(factory).not.toHaveBeenCalled(); expect(list).not.toHaveBeenCalled();
});
test.each(['', '?municipalityCode=012&limit=1', '?municipalityCode=001', '?municipalityCode=001&limit=0',
  '?municipalityCode=001&limit=101', '?municipalityCode=001&limit=01', '?municipalityCode=001&limit=1.0',
  '?municipalityCode=001&limit=1e1', '?municipalityCode=001&limit=%201', '?municipalityCode=001&limit=+1',
  valid+'&limit=10', valid+'&datasetVersionId=2025', valid+'&projectId=fixture', valid+'&afterCvegeo=',
  valid+'&afterCvegeo=0100200010001', valid+'&afterCvegeo=0100100010001&afterCvegeo=0100100010002'])('rejects malformed query %s', async query => {
  await check(await settlements(request(query)), 400); expect(factory).not.toHaveBeenCalled();
});
test('cursor, pagination, nominal projection and restrictions preserved', async () => {
  list.mockResolvedValue({ status: 'RESOLVED', value: { items: [{
    cvegeo:'0100100010002', municipalityCode:'001', name:'Example', originalSettlementType:'COLONIA',
    updatedAtSource:null, institution:null, provenance:{status:'UNACCREDITED',datasetVersionId:null,packageSha256:null,secret:'OMIT'},
    visualizationEligibility:'BLOCKED',analysisEligibility:'BLOCKED',institutionalReviewStatus:'PENDING',
    geometry:{type:'Polygon'},secret:'OMIT',
  }], nextAfterCvegeo:'0100100010002' } });
  const body = await check(await settlements(request(valid+'&afterCvegeo=0100100010001')), 200);
  expect(list).toHaveBeenCalledWith({municipalityCode:'001',limit:10,afterCvegeo:'0100100010001'});
  expect(identity.mock.invocationCallOrder[0]).toBeLessThan(list.mock.invocationCallOrder[0]);
  expect(Object.keys(body.items[0])).toEqual(['cvegeo','municipalityCode','name','originalSettlementType','updatedAtSource','institution','provenance','visualizationEligibility','analysisEligibility','institutionalReviewStatus']);
  expect(JSON.stringify(body)).not.toMatch(/OMIT|Polygon/);
  expect(body.nextAfterCvegeo).toBe('0100100010002');
});
test.each([1,100])('accepts limit boundary %i and empty page',async limit=>{
  expect(await check(await settlements(request('?municipalityCode=011&limit='+limit)),200)).toEqual({items:[],nextAfterCvegeo:null});
});
test.each([['INVALID_REFERENCE',400],['NO_COVERAGE',404],['AMBIGUOUS',409],['VERSION_CONFLICT',409],['TECHNICAL_FAILURE',503]] as const)('maps service failure %s',async(status,http)=>{
  list.mockResolvedValue({status});await check(await settlements(request(valid)),http);
});
test('unexpected exceptions are sanitized in both routes',async()=>{
  municipalReader.mockImplementation(()=>{throw new Error('INTERNAL_FIXTURE_DETAIL');});
  list.mockRejectedValue(new Error('INTERNAL_FIXTURE_DETAIL'));
  expect(await check(await municipalities(request()),503)).toEqual({error:'DCAH_UNAVAILABLE'});
  expect(await check(await settlements(request(valid)),503)).toEqual({error:'DCAH_UNAVAILABLE'});
});
