import {parseReviewedInputRefs,type ReviewedInputRef} from './pandillasReportReviewedInputContract';
export const SELECTED_FINAL_BINDING_LABELS={
 FINAL_PROJECT_INPUT_NOT_READY:'La entrada institucional del expediente todavía no reúne los requisitos.',
 CHANNEL_NOT_BOUND:'Este canal aún no tiene un vínculo final explícito.',
 SELECTED_CONTRACT_INCOMPLETE:'Falta completar el contrato nativo, originales o linaje.',
 PERSISTED_FIELDS_NOT_MATCHED:'Los campos seleccionados no coinciden con un registro activo de su canal autorizado.',
 FINAL_EVIDENCE_NOT_FOUND:'El registro seleccionado no figura entre las evidencias institucionales elegibles.',
 FINAL_EVIDENCE_AMBIGUOUS:'La entrada institucional contiene una identidad ambigua.',
 FINAL_EVIDENCE_CHANGED:'La evidencia final tiene campos o elegibilidad diferentes.',
 MATCHED_EXISTING_ELIGIBLE_EVIDENCE:'Coincide con una evidencia que ya figura como elegible en la entrada institucional.',
 FINDING_SUPPORT_NOT_BOUND:'Falta vincular todos los soportes seleccionados con evidencias finales y sus originales verificados.',
 FINAL_FINDING_NOT_FOUND:'El hallazgo seleccionado no figura entre los hallazgos institucionales elegibles.',
 FINAL_FINDING_AMBIGUOUS:'La entrada institucional contiene una identidad de hallazgo ambigua.',
 FINAL_FINDING_CHANGED:'El hallazgo final tiene campos o elegibilidad diferentes.',
 MATCHED_EXISTING_ELIGIBLE_FINDING:'Coincide con un hallazgo ya elegible y con sus soportes seleccionados vinculados.',
} as const;
export type SelectedFinalBindingStatus=keyof typeof SELECTED_FINAL_BINDING_LABELS;
export interface SelectedFinalBindingView{
 schemaVersion:'PANDILLAS_SELECTED_FINAL_BINDING_V1';projectId:string;draftVersion:number;scope:'SELECTED_EXISTING_FINAL_INPUTS_ONLY';
 items:Array<{reference:ReviewedInputRef;status:SelectedFinalBindingStatus}>;allMatchedExistingEligibleInput:boolean;
 independentOriginAuthentication:false;newAdmissionsCreated:0;selectionPromoted:false;publicationAllowed:false;
}
export function parseSelectedFinalBinding(value:any,projectId:string,version:number,references:ReviewedInputRef[]):SelectedFinalBindingView{
 const refs=parseReviewedInputRefs(references);
 if(!value||Object.keys(value).sort().join()!=='allMatchedExistingEligibleInput,draftVersion,independentOriginAuthentication,items,newAdmissionsCreated,projectId,publicationAllowed,schemaVersion,scope,selectionPromoted'
  ||value.schemaVersion!=='PANDILLAS_SELECTED_FINAL_BINDING_V1'||value.projectId!==projectId||value.draftVersion!==version||value.scope!=='SELECTED_EXISTING_FINAL_INPUTS_ONLY'
  ||value.independentOriginAuthentication!==false||value.newAdmissionsCreated!==0||value.selectionPromoted!==false||value.publicationAllowed!==false
  ||!Array.isArray(value.items)||!value.items.length||value.items.length!==refs.length||value.items.some((i:any)=>!i||Object.keys(i).sort().join()!=='reference,status'||!Object.hasOwn(SELECTED_FINAL_BINDING_LABELS,i.status))
  ||JSON.stringify(parseReviewedInputRefs(value.items.map((i:any)=>i.reference)))!==JSON.stringify(refs)
  ||value.items.some((i:any)=>i.status==='MATCHED_EXISTING_ELIGIBLE_FINDING'&&i.reference.source!=='STREETVIEW_FINDING'||i.status==='MATCHED_EXISTING_ELIGIBLE_EVIDENCE'&&!['PHOTO','DOCUMENT_PHOTO'].includes(i.reference.source))
  ||value.allMatchedExistingEligibleInput!==value.items.every((i:any)=>['MATCHED_EXISTING_ELIGIBLE_EVIDENCE','MATCHED_EXISTING_ELIGIBLE_FINDING'].includes(i.status)))throw Error('REPORT_SELECTED_FINAL_BINDING_INVALID');
 return value;
}
