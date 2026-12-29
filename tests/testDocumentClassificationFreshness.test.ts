jest.mock('server-only',()=>({}),{virtual:true});
const mockResolve=jest.fn(),mockImages=jest.fn(),mockHistory=jest.fn();
jest.mock('../src/services/institutionalReportSourceService',()=>({resolveAuthorizedInstitutionalReportSource:(...args:any[])=>mockResolve(...args)}));
jest.mock('../src/services/perfiladorStoredSweepImage',()=>({assertStoredSweepImagesCurrent:(...args:any[])=>mockImages(...args)}));
jest.mock('../src/services/documentClassificationHistoryImage',()=>({assertClassificationHistoryCurrent:(...args:any[])=>mockHistory(...args)}));
import {assertClassificationBasisCurrent,classificationSourceFingerprint} from '../src/services/documentClassificationBasis';
const project={name:'Synthetic case',objective:'Saved objective',serverAutomaticProduct:{binding:{productId:'saved-product'}}};
const fingerprint=classificationSourceFingerprint(project,'analyst');
beforeEach(()=>{mockResolve.mockReset();mockImages.mockReset().mockResolvedValue(undefined);mockHistory.mockReset().mockResolvedValue(undefined);});
test('freshness reuses a matching saved product without admitting another generation',async()=>{
 let generations=0;mockResolve.mockImplementation(async input=>{if(input.prepareAutomaticProduct)generations++;return {projectId:'fixture',project,actor:{uid:'user:analyst'}};});
 await expect(assertClassificationBasisCurrent('fixture','synthetic','analyst',fingerprint,[])).resolves.toMatchObject({project});
 expect(generations).toBe(0);expect(mockImages).toHaveBeenCalledTimes(1);expect(mockHistory).toHaveBeenCalledTimes(1);
});
test('changed inputs reject the previous basis instead of generating replacement analysis during a check',async()=>{
 let generations=0;mockResolve.mockImplementation(async input=>{if(input.prepareAutomaticProduct)generations++;return {projectId:'fixture',project:{...project,objective:'Changed objective',serverAutomaticProduct:undefined},actor:{uid:'user:analyst'}};});
 await expect(assertClassificationBasisCurrent('fixture','synthetic','analyst',fingerprint,[])).rejects.toThrow('CLASSIFICATION_INPUT_CHANGED');
 expect(generations).toBe(0);expect(mockImages).not.toHaveBeenCalled();
});
test('a changed institutional actor is rejected before image checks or any model admission',async()=>{
 mockResolve.mockResolvedValue({projectId:'fixture',project,actor:{uid:'user:another'}});
 await expect(assertClassificationBasisCurrent('fixture','synthetic','analyst',fingerprint,[])).rejects.toThrow('CLASSIFICATION_ACCESS_CHANGED');expect(mockImages).not.toHaveBeenCalled();
});
