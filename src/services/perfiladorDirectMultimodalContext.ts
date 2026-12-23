import 'server-only';
import {readOrderedFlowContext,type FlowReadState} from './perfiladorOrderedContext';
import {prepareBoundedFlowContext,PERFILADOR_MAX_ANALYTICAL_TEXT_BYTES} from './perfiladorBoundedContext';
import {buildInstitutionalDescriptiveCharts} from '@/utils/institutionalDescriptiveCharts';
/** The caller authorizes the case. This preparation reads saved sources and
 * performs zero model or external-provider requests. */
export async function readDirectMultimodalContext(projectId:string,expectedFingerprint?:unknown,stage:'multimodal'|'report'='multimodal',state?:FlowReadState){
 const context=await (state?readOrderedFlowContext(projectId,stage,state):readOrderedFlowContext(projectId,stage));
 if(expectedFingerprint!==undefined&&expectedFingerprint!==context.fingerprint)throw Error('FLOW_INPUTS_CHANGED');
 if(!context.purpose)throw Error('FLOW_OBJECTIVE_REQUIRED');
 const compact=prepareBoundedFlowContext(context);if(!compact.withinBudget)throw Error('FLOW_CONTEXT_CAPACITY');
 // Spatial pairs use a small point view. Charts need the original admitted
 // DENUE records: dropping their provenance silently produced zero businesses.
 const quantitativeReadings=stage==='report'?buildInstitutionalDescriptiveCharts(undefined,context.denueSourceView??[],context.incidenceSourceView).map(c=>({id:c.visualId,title:c.title,source:c.source,note:c.note,reading:c.reading??'',rows:c.rows,origin:'SERVER_DERIVED_FROM_ADMITTED_COUNTS',inputFingerprint:context.fingerprint})):[];
 return {schema:'ORDERED_DIRECT_CONTEXT_V2' as const,projectId,stage,inputFingerprint:context.fingerprint,purpose:context.purpose,sourceStatuses:context.statuses,sourceIds:context.records.map(r=>r.id),sourceCount:context.records.length,analyticalRows:compact.analyticalRows,payload:compact.payload,aliases:compact.aliases.map(a=>({alias:a.id,sourceId:a.record.id})),aliasEvidence:compact.aliases.map(a=>({alias:a.id,text:a.record.content,step:a.record.step,path:a.record.path,kind:a.record.kind})),quantitativeReadings,inputSha256:compact.inputSha256,inputBytes:compact.inputBytes,maximumInputBytes:PERFILADOR_MAX_ANALYTICAL_TEXT_BYTES,modelRequests:0 as const,externalProviderQueries:0 as const};
}
