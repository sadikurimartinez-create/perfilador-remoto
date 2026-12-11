import {AnalysisError,type AnalysisInput} from './model';
import type {ExecutionSpec,PreparedAnalysis} from './executionTypes';
import {assertExecutionFeasible,filteredSources} from './mining';
import {parseExecutionSpec} from './executionSpec';

const recoverable=new Set(['MAP_COORDINATES_REQUIRED','POINT_MAP_LIMIT','MAP_SCOPE_TOO_LARGE','MINING_HISTORY_REQUIRED','FORECAST_NO_OBSERVATIONS','FORECAST_HISTORY_INVALID','FORECAST_COVERAGE_REQUIRED','FORECAST_HISTORY_INSUFFICIENT']);
/** An explicit partial delivery retains the frozen sources and every scope limitation. */
export function availableDelivery(input:AnalysisInput,prepared:PreparedAnalysis,original:ExecutionSpec):ExecutionSpec{
 parseExecutionSpec(original,input,prepared);
 const spec:ExecutionSpec={...original,blockers:[],products:[],mining:[],forecast:null,forecasts:[],omittedProducts:[],limitations:[...new Set([...(original.limitations||[]),...original.blockers])]};
 const sources=filteredSources(prepared,original);
 const feasible=(candidate:ExecutionSpec):boolean=>{
  try{assertExecutionFeasible(prepared,candidate);return true;}catch(error){
   if(!(error instanceof AnalysisError)||!recoverable.has(error.code))throw error;
   return false;
  }
 };
 for(const requested of input.products){
  const product=original.products.find(p=>p.kind===requested.kind);
  const sourceIds=product?.sourceIds.filter(id=>sources.some(s=>s.id===id&&s.role==='EVENTS'&&s.rows.length)&&feasible({...spec,products:[{...product,sourceIds:[id]}]}))||[];
  if(product&&sourceIds.length){
   spec.products.push({...product,sourceIds});
   if(sourceIds.length!==product.sourceIds.length)spec.limitations!.push(`El producto ${product.kind} utiliza únicamente las fuentes con datos suficientes; las demás fuentes se excluyeron de esta visualización.`);
  }else spec.omittedProducts!.push({kind:requested.kind,reason:original.omittedProducts?.find(p=>p.kind===requested.kind)?.reason||'No se genera por falta de registros o coordenadas suficientes para la selección y el alcance solicitados.'});
 }
 for(const operation of original.mining||[]){
  if(feasible({...spec,mining:[operation]}))spec.mining!.push(operation);
  else spec.limitations!.push(`No se ejecuta ${operation.kind}: la fuente no reúne los datos necesarios.`);
 }
 for(const forecast of [...(original.forecasts||[]),...(original.forecast?[original.forecast]:[])]){
  if(feasible({...spec,forecasts:[forecast]}))spec.forecasts!.push(forecast);
  else spec.limitations!.push('No se genera la proyección de una fuente porque su histórico no permite sostenerla.');
 }
 // Parsing still enforces source identities, filter values, literal citations and complete accounting of requested products.
 spec.limitations=[...new Set(spec.limitations)];
 const parsed=parseExecutionSpec(spec,input,prepared);
 assertExecutionFeasible(prepared,parsed);
 return parsed;
}
