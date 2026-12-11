import {reportContextId,parseReportGangIds} from './pandillasReportDraftContract';
import {REPORT_SOURCE_CATALOG,type ReportSourceId} from './pandillasReportPlan';
export const REPORT_PREPARATION_BLOCKERS={
  PLAN_INCOMPLETE:'Complete objetivo, hipótesis, periodo y los criterios requeridos.',
  GANG_SELECTION_REQUIRED:'Seleccione y guarde las pandillas del informe.',
  TERRITORY_REFERENCE_REQUIRED:'Falta una referencia territorial estructurada de la pandilla.',
  TERRITORY_REFERENCE_PENDING:'La referencia de colonia sigue pendiente de revisión.',
  TERRITORY_VISUAL_ONLY:'La colonia está confirmada para el visor; falta autorizar su uso y radio para el barrido.',
  TERRITORY_REFERENCE_INVALID:'La referencia territorial requiere revisión de sus datos.',
  TERRITORY_VERSION_BINDING_REQUIRED:'Hay referencias sin vínculo guardado con una versión exacta del catálogo.',
  TERRITORY_VERSION_CONFLICT:'Hay referencias a una versión distinta del candidato territorial disponible.',
  TERRITORY_GEOMETRY_REVIEW_REQUIRED:'Revise las colonias del borrador para comprobar sus polígonos y resolver los pendientes; esta preparación solo inspecciona referencias guardadas.',
  TERRITORY_SOURCE_NOT_ADMITTED:'El lector territorial actual no dispone de geometrías admitidas para este análisis.',
  SCINCE_ACTION_REQUIRED:'SCINCE requiere el permiso independiente ANALYZE_SCINCE.',
  INCIDENCE_DATASET_CHECK_REQUIRED:'Falta verificar disponibilidad, cobertura y admisión del dataset de incidencia para esta consulta.',
  DOSSIER_DOCUMENTARY_EVIDENCE_REQUIRED:'El dossier aporta un inventario de campos; falta vincular evidencia documental explícita y revisada para el análisis.',
  DOCUMENT_SELECTION_VERIFICATION_REQUIRED:'Falta comprobar la selección guardada de archivos y sus versiones antes de adquirir texto.',
  SOURCE_PENDING:'Esta fuente permanece pendiente de habilitación.',
  INPUT_BINDING_REQUIRED:'Faltan insumos o referencias autorizadas para esta fuente.',
  SOURCE_ADAPTER_BINDING_REQUIRED:'Falta conectar los criterios del informe con el ejecutor de esta fuente.',
  EXECUTION_NOT_ACTIVATED:'La coordinación del plan con los ejecutores de fuentes todavía no está activada.',
} as const;
export type ReportPreparationBlocker={code:keyof typeof REPORT_PREPARATION_BLOCKERS;gangId:string|null;source:ReportSourceId|null};
export interface ReportPreparationView {
  schemaVersion:'PANDILLAS_REPORT_PREPARATION_V1';inspectionId:string;checkedAt:string;projectId:string;draftVersion:number;
  status:'BLOCKED';canExecute:false;providerCalls:0;selectedGangIds:string[];
  sourceRequests:Array<{source:ReportSourceId;criteriaFingerprint:string|null}>;blockers:ReportPreparationBlocker[];
}
const exact=(v:any,keys:string[])=>!!v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
export function parseReportPreparationView(value:unknown,projectId:string,version:number):ReportPreparationView {
  const v=value as ReportPreparationView,fail=():never=>{throw Error('REPORT_PREPARATION_UNAVAILABLE');};
  if(!exact(v,['schemaVersion','inspectionId','checkedAt','projectId','draftVersion','status','canExecute','providerCalls','selectedGangIds','sourceRequests','blockers'])
    ||v.schemaVersion!=='PANDILLAS_REPORT_PREPARATION_V1'||v.projectId!==projectId||!reportContextId(projectId)
    ||v.draftVersion!==version||!Number.isSafeInteger(version)||version<1||v.status!=='BLOCKED'||v.canExecute!==false||v.providerCalls!==0
    ||typeof v.inspectionId!=='string'||!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(v.inspectionId)
    ||typeof v.checkedAt!=='string'||!Number.isFinite(Date.parse(v.checkedAt)))return fail();
  try{parseReportGangIds(v.selectedGangIds);}catch{return fail();}
  if(!Array.isArray(v.sourceRequests)||v.sourceRequests.length>REPORT_SOURCE_CATALOG.length
    ||v.sourceRequests.some(r=>!exact(r,['source','criteriaFingerprint'])||!REPORT_SOURCE_CATALOG.some(s=>s.id===r.source)
      ||r.criteriaFingerprint!==null&&(typeof r.criteriaFingerprint!=='string'||!/^[a-f0-9]{64}$/.test(r.criteriaFingerprint)))
    ||new Set(v.sourceRequests.map(r=>r.source)).size!==v.sourceRequests.length
    ||!Array.isArray(v.blockers)||!v.blockers.length||v.blockers.length>700
    ||!v.blockers.some(b=>b?.code==='EXECUTION_NOT_ACTIVATED')
    ||v.blockers.some(b=>!exact(b,['code','gangId','source'])||typeof b.code!=='string'||!Object.hasOwn(REPORT_PREPARATION_BLOCKERS,b.code)
      ||b.gangId!==null&&!v.selectedGangIds.includes(b.gangId)||b.source!==null&&!v.sourceRequests.some(r=>r.source===b.source)))return fail();
  return structuredClone(v);
}
