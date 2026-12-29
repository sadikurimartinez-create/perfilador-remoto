jest.mock('server-only',()=>({}),{virtual:true});
const mockSource=jest.fn();
jest.mock('next/headers',()=>({cookies:async()=>({get:()=>({value:'synthetic-session'})})}));
jest.mock('../src/services/institutionalReportSourceService',()=>({resolveAuthorizedInstitutionalReportSource:(...args:any[])=>mockSource(...args)}));
jest.mock('../src/services/perfiladorAutomaticProductService',()=>({AutomaticProductError:class extends Error{}}));
jest.mock('../src/services/perfiladorNativeWaSource',()=>({registerNativeWaProductSource:jest.fn()}));
import {POST} from '../src/app/api/expedientes/[id]/automatic-product/route';
const request=(origin='https://fixture.test')=>new Request('https://fixture.test/api/expedientes/fixture/automatic-product',{method:'POST',headers:{'content-type':'application/json',origin},body:'{}'});
beforeEach(()=>{mockSource.mockReset();jest.spyOn(console,'error').mockImplementation(()=>{});});
afterEach(()=>jest.restoreAllMocks());
test('a deadline reports the exact preparation phase without exposing a private cause or invalid draft',async()=>{
 const failure=Object.assign(new DOMException('PRIVATE_MODEL_TEXT','TimeoutError'),{generationAudit:{rejections:[{code:'MULTIMODAL_GEOINT_SCOPE_EXCEEDED',text:'PRIVATE_DRAFT'}]}});mockSource.mockRejectedValue(failure);
 const response=await POST(request(),{params:Promise.resolve({id:'fixture'})}),body=await response.json();
 expect(response.status).toBe(503);expect(body.error).toBe('AUTOMATIC_PRODUCT_TIMEOUT');expect(body.message).toContain('comprobación automática del análisis');expect(body.message).toContain('Tus datos se conservan');expect(JSON.stringify(body)).not.toContain('PRIVATE_');expect(response.headers.get('X-Report-Correlation-Id')).toBe(body.correlationId);
});
test('changed inputs ask for the current saved capture without calling them incomplete or accepting an old result',async()=>{
 mockSource.mockRejectedValue(Error('FLOW_INPUTS_CHANGED'));const response=await POST(request(),{params:Promise.resolve({id:'fixture'})}),body=await response.json();expect(response.status).toBe(409);expect(body.error).toBe('FLOW_INPUTS_CHANGED');expect(body.message).toContain('Los insumos del expediente cambiaron');expect(body).not.toHaveProperty('binding');
});
test('cross-origin requests remain rejected before resolving institutional sources',async()=>{
 expect((await POST(request('https://another.test'),{params:Promise.resolve({id:'fixture'})})).status).toBe(403);expect(mockSource).not.toHaveBeenCalled();
});
