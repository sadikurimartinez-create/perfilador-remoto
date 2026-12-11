import {PERFILADOR_FLOW_STEPS,type PerfiladorFlowStep} from './perfiladorWorkflow';
export interface WorkflowStepReadiness {step:PerfiladorFlowStep;basis:string;pending:string[];canConfirm:boolean;confirmed:boolean;confirmedAt?:string;confirmedBy?:string;optional:boolean;resultCount:number}
export interface WorkflowReadiness {projectId:string;writable:boolean;steps:WorkflowStepReadiness[];reportReady:boolean;contextVersions:Array<{locator:string;sha256:string}>}
export function readinessStepForDomain(domain:string):PerfiladorFlowStep{
 if(domain==='GEOGRAPHY')return 'geography';if(domain==='HYPOTHESIS')return 'objective';if(['EVIDENCE','FINDING','ANALYSIS','LINEAGE','HUMAN_VALIDATION','FORENSIC_INTEGRITY'].includes(domain))return 'album';return 'report';
}
export function workflowPendingMessage(domain:string){
 const step=readinessStepForDomain(domain);
 return step==='geography'?'Confirma la geografía del expediente.':step==='objective'?'Guarda el objetivo del análisis.':step==='album'?'Revisa el contexto, las evidencias y su incorporación al informe.':'Revisa los requisitos pendientes del informe y las fuentes utilizadas.';
}
export function isPerfiladorWorkflowStep(value:unknown):value is PerfiladorFlowStep{return PERFILADOR_FLOW_STEPS.some(s=>s.id===value);}
