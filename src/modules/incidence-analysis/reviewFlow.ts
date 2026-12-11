import type {AnalysisRecord} from './model';
import type {AnalysisRun} from './executionTypes';
export type ReviewAction='PREPARE'|'LATEST'|'UPDATE'|'RESOLVE'|'VALIDATE'|'GENERATE'|'REFRESH'|'DOWNLOAD';
/** A single explicit acceptance persists validation before starting generation. */
export async function validateSummaryAndGenerate<T>(record:AnalysisRecord,operations:{
 validate:(record:AnalysisRecord)=>Promise<AnalysisRecord>;
 validated:(record:AnalysisRecord)=>void;
 generate:(record:AnalysisRecord)=>Promise<T>;
}):Promise<T>{
 const action=reviewAction(record,false,'',[]);
 if(action.kind!=='VALIDATE'&&action.kind!=='GENERATE')throw Error('Actualiza y revisa el resumen vigente antes de validarlo.');
 const approved=action.kind==='VALIDATE'?await operations.validate(record):record;
 const plan=approved.plans.at(-1),reviewed=record.plans.at(-1)!;
 if(approved.id!==record.id||approved.status!=='VALIDATED'||approved.inputRevision!==record.inputRevision
  ||plan?.id!==reviewed.id||!plan.validatedAt||plan.inputRevision!==approved.inputRevision||plan.snapshotSha256!==reviewed.snapshotSha256)
  throw Error('El resumen cambió; vuelve a revisarlo antes de generar el informe.');
 operations.validated(approved);
 return operations.generate(approved);
}
export function reviewAction(record:AnalysisRecord,pending:boolean,selectedId:string,runs:AnalysisRun[],now=Date.now()):{kind:ReviewAction;label:string}{
 const plan=record.plans.at(-1);
 if(!plan)return {kind:'PREPARE',label:'Preparar resumen'};
 if(selectedId&&selectedId!==plan.id)return {kind:'LATEST',label:'Volver al resumen vigente'};
 if((record.status!=='VALIDATED'&&plan.text.includes('ESPECIFICACIÓN QUE SE EJECUTARÁ'))||pending||plan.inputRevision!==record.inputRevision||!plan.execution||!plan.snapshotId||!plan.snapshotSha256)return {kind:'UPDATE',label:'Actualizar resumen para continuar'};
 if(plan.execution.blockers.length)return {kind:'RESOLVE',label:'Generar informe con resultados disponibles'};
 if(record.status!=='VALIDATED'||!plan.validatedAt)return {kind:'VALIDATE',label:'Validar resumen'};
 const run=runs.find(run=>run.planId===plan.id);
 if(run?.status==='COMPLETED'&&run.artifacts.some(a=>a.key==='institutional-word'||a.key==='institutional-pdf'||a.key==='final-product'))return {kind:'DOWNLOAD',label:'Descargar informe'};
 if(run?.status==='RUNNING'&&Date.parse(run.leaseUntil)>now)return {kind:'REFRESH',label:'Consultar avance'};
 return {kind:'GENERATE',label:run?.status==='FAILED'||run?.status==='RUNNING'?'Retomar generación de productos':'Generar informe y anexos'};
}
