import {parsePandillasReportPlan,REPORT_SOURCE_CATALOG,type PandillasReportPlan,type ReportSourceId} from './pandillasReportPlan';

export interface ReportAcquisitionRequirement {
  source:ReportSourceId;
  instruction:string;
  requestedPeriod:{from:string;to:string};
  periodMeaning:'EVENT_DATE_WHEN_KNOWN'|'IMAGE_CAPTURE_DATE_WHEN_AVAILABLE'|'DATASET_REFERENCE_YEAR'|'DOCUMENT_DATE_WHEN_KNOWN';
  prerequisites:readonly ('AUTHORIZED_TERRITORY'|'SOURCE_CONFIGURATION'|'REFERENCE_IMAGES'|'AUTHORIZED_DOCUMENTS'|'AUTHORIZED_DOSSIERS'|'OFFENCE_FILTER'|'PENDING_PROVIDER')[];
  planningStatus:'DRAFT_NOT_EXECUTED';
}
/** Acquisition requirements feed existing sweep/report governance later. No parallel
 * certification lifecycle, execution, provider success or evidence is created here. */
export function buildReportAcquisitionRequirements(value:unknown):ReportAcquisitionRequirement[] {
  const plan=parsePandillasReportPlan(value);
  return plan.selectedSources.map(source=>{
    const pending=REPORT_SOURCE_CATALOG.find(item=>item.id===source);
    const prerequisites:ReportAcquisitionRequirement['prerequisites'][number][]=['AUTHORIZED_TERRITORY','SOURCE_CONFIGURATION'];
    if(source==='graffiti')prerequisites.push('REFERENCE_IMAGES');
    if(source==='documents')prerequisites.push('AUTHORIZED_DOCUMENTS');
    if(source==='dossier')prerequisites.push('AUTHORIZED_DOSSIERS');
    if(source==='incidence')prerequisites.push('OFFENCE_FILTER');
    if(pending&&'pending' in pending&&pending.pending)prerequisites.push('PENDING_PROVIDER');
    return {source,instruction:sourceInstruction(plan,source),requestedPeriod:{from:plan.startDate,to:plan.endDate},
      periodMeaning:source==='scince'||source==='denue'?'DATASET_REFERENCE_YEAR':
        source==='streetview'||source==='graffiti'?'IMAGE_CAPTURE_DATE_WHEN_AVAILABLE':
        source==='documents'||source==='dossier'?'DOCUMENT_DATE_WHEN_KNOWN':'EVENT_DATE_WHEN_KNOWN',
      prerequisites,planningStatus:'DRAFT_NOT_EXECUTED'};
  });
}
function sourceInstruction(plan:PandillasReportPlan,source:ReportSourceId):string {
  const extra=plan.sourceInstructions[source]?.trim();
  const clauses=[`Objetivo: ${plan.objective.trim()}`,`Hipótesis a contrastar, no hecho acreditado: ${plan.initialHypothesis.trim()}`];
  if(extra)clauses.push(`Solicitud de fuente: ${extra}`);
  if(source==='incidence')clauses.push(`Delitos solicitados: ${plan.incidenceOffences.trim()}`);
  if(plan.allowAdditionalFactors)clauses.push('Proponer factores adicionales solo con evidencia identificable y revisión humana.');
  clauses.push('Diferenciar fecha del hecho, publicación y adquisición. Conservar las fechas desconocidas como desconocidas.');
  return clauses.join('\n');
}
