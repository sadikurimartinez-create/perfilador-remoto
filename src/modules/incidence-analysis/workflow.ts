import type {AnalysisAttachment,AnalysisInput,AnalysisRecord,ProductKind} from './model';
import type {AnalysisRun} from './executionTypes';
import type {CorpusOption} from './corpusSelection';
import {validDataDate} from './temporalSelection';
import {isMiningWorkbook} from './filePolicy';
export type WorkflowStep=1|2|3|4|5;
export type FileInspection={
  format:string;description:string;suggestedRole:'EVENTS'|'CONTEXT';
  sheets:{name:string;rows:number;eventTable:boolean;suggestedRole:'EVENTS'|'CONTEXT'}[];
  recommendedSheet:string|null;
  processingKind?:'MEDIA'|'DOCUMENT';
  processingStatus?:'READY'|'CONVERSION_REQUIRED';
};
export type WorkflowIssue={step:1|2;field:string;attachmentId?:string;text:string};

export function availableWorkflowStep(
  input: AnalysisInput,
  record: AnalysisRecord,
  pending: boolean,
  runs: AnalysisRun[],
  inspections: Record<string, FileInspection> = {},
): WorkflowStep {
  const firstIssue = workflowIssues(input, inspections)[0];
  if (firstIssue) return firstIssue.step;

  const plan = record.plans.at(-1);
  if (pending || record.status !== 'VALIDATED' || !plan?.validatedAt ||
      plan.inputRevision !== record.inputRevision || plan.execution?.blockers.length) return 3;

  return printableReport(runs, plan.id) ? 5 : 4;
}

export function printableReport(runs: AnalysisRun[], planId: string | undefined) {
  const run = runs.find(item => item.planId === planId && item.status === 'COMPLETED' &&
    item.artifacts.some(artifact => artifact.key === 'institutional-pdf' || artifact.key === 'final-product'));
  const artifact = run?.artifacts.find(item => item.key === 'institutional-pdf') ??
    run?.artifacts.find(item => item.key === 'final-product');
  return run && artifact ? {runId: run.id, artifact} : undefined;
}
export function prepareAttachmentDefaults(attachment:AnalysisAttachment,inspection:FileInspection):AnalysisAttachment{
  const prepared={...attachment,type:inspection.processingKind?inspection.format:attachment.type.trim()?attachment.type:inspection.format,
    description:attachment.description.trim()?attachment.description:inspection.description,
    ...(inspection.processingKind&&!isMiningWorkbook(attachment.file?.name||'')?{role:'CONTEXT' as const}:attachment.role===undefined?{role:inspection.suggestedRole}:{})};
  delete prepared.sheetName;
  return prepared;
}
export function chooseCorpusScope(sources:CorpusOption[],ids:string[],previous=''){
  const selected=ids.map(id=>sources.find(source=>source.id===id));
  if(!selected.length||selected.some(source=>!source))return previous;
  const common=selected[0]!.geographicReferences.filter(reference=>selected.every(source=>source!.geographicReferences.includes(reference)));
  return common.includes(previous)?previous:common.length===1?common[0]:'';
}
export function workflowIssues(input:AnalysisInput,inspections:Record<string,FileInspection>={}):WorkflowIssue[]{
  const issues:WorkflowIssue[]=[];
  if(!input.objective.trim())issues.push({step:1,field:'objective',text:'Explica qué quieres conocer con el análisis.'});
  if(!input.from||!input.to)issues.push({step:1,field:'period',text:'Selecciona el inicio y fin del periodo de datos.'});
  else if(!validDataDate(input.from)||!validDataDate(input.to)||input.from>input.to)issues.push({step:1,field:'period',text:'Revisa las fechas del periodo de datos.'});
  if(input.usePlatformCorpus&&(!input.datasetIds?.length||!input.geographicReference))issues.push({step:2,field:'corpus',text:'Selecciona al menos un delito del acervo y, si hay varias opciones, su ámbito.'});
  if(!input.usePlatformCorpus&&!input.usePandillas&&!input.attachments.length)issues.push({step:2,field:'sources',text:'Carga un archivo o selecciona el acervo o Pandillas.'});
  input.attachments.forEach((attachment,index)=>{
    const missing=[!attachment.file&&'cargar el archivo',!attachment.type.trim()&&'indicar el tipo',!attachment.description.trim()&&'describir el contenido',!attachment.purpose.trim()&&'explicar qué quieres obtener'];
    if(missing.some(Boolean))issues.push({step:2,field:'file',attachmentId:attachment.id,text:'Archivo '+(index+1)+': falta '+missing.filter(Boolean).join(', ')+'.'});
    const inspection=inspections[attachment.id];
    if(inspection?.sheets.length&&attachment.role==='EVENTS'&&!inspection.sheets.some(sheet=>sheet.eventTable&&sheet.rows>0))issues.push({step:2,field:'role',attachmentId:attachment.id,text:'Archivo '+(index+1)+': no se detectaron registros con fecha y delito. Úsalo como documento de referencia.'});
  });
  if(input.products.some(product=>!product.purpose.trim()))issues.push({step:2,field:'products',text:'Indica qué deben mostrar los mapas o gráficos elegidos.'});
  if(!input.crossingInstructions.trim())issues.push({step:2,field:'crossing',text:'Indica cómo relacionar las fuentes o utiliza la propuesta de cruce.'});
  return issues;
}
export function suggestedProductPurpose(kind:ProductKind,objective:string){
  const descriptions:Record<ProductKind,string>={bars:'Comparar frecuencias de los registros',pie:'Mostrar la composición de los registros',trend:'Mostrar la evolución mensual de los registros',heatmap:'Mostrar la concentración de registros georreferenciados',points:'Mostrar la ubicación de los registros disponibles',areas:'Comparar registros por cuadrículas espaciales'};
  return (descriptions[kind]+' para atender el objetivo: '+objective).slice(0,12000);
}
export const suggestedCrossing='Comparar por mes y tipo de incidente dentro del periodo seleccionado, conservando cada fuente y canal por separado. Usar los documentos como contexto. Revisar coincidencias y diferencias sin sumar registros que puedan estar repetidos ni inferir causalidad o pertenencia a pandillas.';

export function mayPrepareAutomatically(status:'DRAFT'|'REVIEW'|'VALIDATED',conflicted:boolean){return status!=='VALIDATED'&&!conflicted;}
