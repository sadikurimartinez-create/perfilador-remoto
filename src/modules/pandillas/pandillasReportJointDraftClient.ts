import type {JointDraftSelection} from '@/services/pandillasReportJointDraftService';
/** Sends references only. File text, maps and report content are resolved server-side. */
export async function requestReportJointDraft(projectId:string,version:number,selection:JointDraftSelection,signal:AbortSignal):Promise<string>{
 const snapshot=structuredClone(selection),r=await fetch('/api/pandillas/report-joint-draft',{method:'POST',credentials:'same-origin',cache:'no-store',signal,headers:{'Content-Type':'application/json'},body:JSON.stringify({projectId,expectedVersion:version,selection:snapshot})});
 const body=await r.json(),d=body?.draft;
 if(!r.ok)throw Error('No se pudo componer el borrador conjunto. Compruebe sus accesos y los insumos seleccionados.');
 if(!d||d.schemaVersion!=='PANDILLAS_JOINT_DOCUMENT_DRAFT_V1'||d.projectId!==projectId||d.draftVersion!==version||JSON.stringify(d.selection)!==JSON.stringify(snapshot)||d.reviewStatus!=='PENDING_REVIEW'||d.certified!==false||d.published!==false||d.publicationAllowed!==false||typeof d.renderedText!=='string'||d.renderedText.length>4*1024*1024||d.documentPackage?.certification!==null||d.documentPackage?.canonicalChapters?.CAP_09_ANEXOS_TECNICOS?.contentText!==d.renderedText)throw Error('Borrador conjunto no verificable.');
 return d.renderedText;
}
