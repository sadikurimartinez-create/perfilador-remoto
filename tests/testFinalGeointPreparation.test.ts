jest.mock('server-only',()=>({}),{virtual:true});
jest.mock('@/lib/firebaseAdmin',()=>({getInstitutionalAdminDb:jest.fn()}));
jest.mock('@/services/institutionalProjectAccessService',()=>({authorizeInstitutionalProjectAccess:jest.fn()}));
jest.mock('@/services/perfiladorOrderedContext',()=>({readOrderedFlowContext:jest.fn(),flowHash:jest.fn(()=> 'a'.repeat(64))}));
jest.mock('@/services/perfiladorContextGeneration',()=>({generatePerfiladorContext:jest.fn()}));
import {getInstitutionalAdminDb} from '../src/lib/firebaseAdmin';
import {authorizeInstitutionalProjectAccess} from '../src/services/institutionalProjectAccessService';
import {readOrderedFlowContext} from '../src/services/perfiladorOrderedContext';
import {generatePerfiladorContext} from '../src/services/perfiladorContextGeneration';
import {executeOrderedAnalysis} from '../src/services/perfiladorOrderedAnalysis';
import {isPrecedingMultimodalAnalysis} from '../src/utils/perfiladorCumulativeGovernance';
import {readDirectMultimodalContext} from '../src/services/perfiladorDirectMultimodalContext';

beforeEach(()=>{
 jest.clearAllMocks();
 (authorizeInstitutionalProjectAccess as jest.Mock).mockResolvedValue({allowed:true,projectId:'qa',actor:{institutionalUserId:'qa'},project:{}});
 (getInstitutionalAdminDb as jest.Mock).mockReturnValue({doc:jest.fn(()=>({get:jest.fn(async()=>({data:()=>undefined}))}))});
 (readOrderedFlowContext as jest.Mock).mockResolvedValue({schema:'ORDERED_FLOW_CONTEXT_V1',projectId:'qa',stage:'report',fingerprint:'a'.repeat(64),purpose:{kind:'ANALYSIS_OBJECTIVE',text:'Contrastar las fuentes guardadas'},records:['scince','incidence','cifa'].map(step=>({id:step,step,path:step,kind:'PERSISTED_SOURCE',content:JSON.stringify({origin:step,status:'PERSISTED'})})),businesses:[],spatialPairs:[],statuses:{scince:'CURRENT',denue:'PERSISTED'}});
});
test('final synthesis preparation uses the cumulative report stage and makes zero AI calls or writes',async()=>{
 const result=await executeOrderedAnalysis({projectId:'qa',stage:'report',session:'session',operation:'READ'});
 expect(readOrderedFlowContext).toHaveBeenCalledWith('qa','report');expect(result.stage).toBe('report');expect(result.status).toBe('COMPLETED');expect((result as any).preparationMode).toBe('LOCAL_SOURCES_NO_MODEL');expect(result.processedRecords).toBe(3);expect(result.modelRequestBudget.used).toBe(0);expect(generatePerfiladorContext).not.toHaveBeenCalled();
});
test('preparation cannot act as the human review of the final GEOINT proposal',async()=>{
 await expect(executeOrderedAnalysis({projectId:'qa',stage:'report',session:'session',operation:'REVIEW'})).rejects.toThrow('FLOW_PREPARATION_REVIEW_INVALID');expect(generatePerfiladorContext).not.toHaveBeenCalled();
});
test('final quantitative readings retain original DENUE provenance rather than the spatial point view',async()=>{
 const base=await (readOrderedFlowContext as jest.Mock)();
 const pois=[['a','Comercio'],['b','Servicios']].map(([id,activityDescription])=>({id,source:'DENUE',provider:'INEGI_DENUE',territorialStatus:'INSTITUTIONAL',acquisitionMode:'OBSERVED',acquisitionStatus:'ACQUIRED',isSimulated:false,activityDescription}));
 (readOrderedFlowContext as jest.Mock).mockResolvedValue({...base,denueSourceView:pois,businesses:pois.map(p=>({id:p.id,lat:1,lng:2,activityCode:'000000'}))});
 const result=await readDirectMultimodalContext('qa',undefined,'report'),chart=result.quantitativeReadings.find(c=>c.id==='profile-chart-denue');
 expect(chart?.rows.reduce((sum,r)=>sum+r.value,0)).toBe(2);expect(chart?.rows.map(r=>r.label)).toEqual(['Comercio','Servicios']);
});

test('final synthesis cannot feed itself when later input records are otherwise identical',()=>{
 const previous={origin:'PERFILADOR_MULTIMODAL_SWEEP',projectId:'qa',orderedFlowBinding:{schema:'ORDERED_FLOW_CONTEXT_V1',stage:'multimodal',inputFingerprint:'same'}};
 expect(isPrecedingMultimodalAnalysis(previous,'qa','same')).toBe(true);
 expect(isPrecedingMultimodalAnalysis({...previous,orderedFlowBinding:{...previous.orderedFlowBinding,stage:'report'}},'qa','same')).toBe(false);
 expect(isPrecedingMultimodalAnalysis({...previous,projectId:'other'},'qa','same')).toBe(false);
});
