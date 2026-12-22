jest.mock('server-only',()=>({}),{virtual:true});
import {filterCurrentOrderedAnalyses,type OrderedAnalysisExclusion} from '../src/services/perfiladorOrderedContext';

const row={id:'analysis-qa',projectId:'qa',reviewed:true,origin:'PERFILADOR_MULTIMODAL_SWEEP',orderedFlowBinding:{schema:'ORDERED_FLOW_CONTEXT_V1',stage:'report',inputFingerprint:'current'}};
test('a current final GEOINT synthesis is eligible under the same source freshness checks',async()=>{
 const exclusions:OrderedAnalysisExclusion[]=[],read=jest.fn(async()=>({fingerprint:'current'}));
 expect(await filterCurrentOrderedAnalyses('qa',[row],read as any,r=>exclusions.push(r))).toEqual([row]);expect(exclusions).toEqual([]);expect(read).toHaveBeenCalledWith('qa','report',undefined);
});
test.each(['changed','unavailable'] as const)('%s sources retain a precise exclusion instead of silently discarding reviewed AI',async state=>{
 const exclusions:OrderedAnalysisExclusion[]=[],read=jest.fn(async()=>{if(state==='unavailable')throw Error('SERVICE_UNAVAILABLE');return {fingerprint:'changed'};});
 expect(await filterCurrentOrderedAnalyses('qa',[row],read as any,r=>exclusions.push(r))).toEqual([]);
 expect(exclusions).toEqual([{id:row.id,stage:'report',reason:state==='changed'?'INPUTS_CHANGED':'BASIS_UNAVAILABLE'}]);expect(row.reviewed).toBe(true);
});
test('superseded results cannot be revived and failing diagnostics cannot change admission',async()=>{
 expect(await filterCurrentOrderedAnalyses('qa',[{...row,supersededBy:'successor'}],(async()=>({fingerprint:'current'})) as any,()=>{throw Error('DIAGNOSTIC_FAILED');})).toEqual([]);
});
