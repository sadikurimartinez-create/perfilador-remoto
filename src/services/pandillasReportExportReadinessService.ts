import 'server-only';
import {createHash} from 'crypto';
import {createPandillasReportJointDraftService,type JointDraftSelection} from './pandillasReportJointDraftService';
import {assessReportReadiness} from '@/utils/reportReadyGovernance';
import {validateDocumentPackage} from '@/utils/documentPackageValidator';
import {authorizeInstitutionalProjectAccess} from './institutionalProjectAccessService';
import {reportContextId} from '@/modules/pandillas/pandillasReportDraftContract';
import {buildInstitutionalReportInput} from '@/utils/institutionalReportPublicationContract';
import {buildInstitutionalFinalDocumentModels} from '@/utils/institutionalFinalDocumentModels';
import {createPandillasReportSelectedSourceBindingService} from './pandillasReportSelectedSourceBindingService';
import {createPandillasReportSelectedFinalBindingService} from './pandillasReportSelectedFinalBindingService';
import type {assessSelectedInstitutionalContracts} from './pandillasReportSelectedInstitutionalContracts';
/** Evaluates the composed draft only. It does not inspect all institutional
 * project records or turn selected files/proposals into governed findings. */
export function createPandillasReportExportReadinessService(overrides:Partial<{drafts:Pick<ReturnType<typeof createPandillasReportJointDraftService>,'prepare'>;authorize:typeof authorizeInstitutionalProjectAccess;sourceBinding:ReturnType<typeof createPandillasReportSelectedSourceBindingService>;finalBinding:ReturnType<typeof createPandillasReportSelectedFinalBindingService>}>={}){
 const deps={drafts:createPandillasReportJointDraftService(),authorize:authorizeInstitutionalProjectAccess,sourceBinding:createPandillasReportSelectedSourceBindingService(),finalBinding:createPandillasReportSelectedFinalBindingService(),...overrides};
 return {async inspect(token:unknown,projectId:string,version:number,selection:JointDraftSelection){try{
  const grant=await deps.authorize({sessionToken:token,projectId,action:'GENERATE_REPORT'});if(!grant.allowed||grant.projectId!==projectId||!reportContextId(grant.actor.institutionalUserId))throw Error();const actor=grant.actor.institutionalUserId;
  const draft=await deps.drafts.prepare(token,projectId,version,selection,actor);
  const checkDraft=(d:typeof draft)=>{if(d.projectId!==projectId||d.documentPackage.projectId!==projectId||d.draftVersion!==version||d.certified!==false||d.published!==false||d.publicationAllowed!==false||d.documentPackage.certification!==null)throw Error();};checkDraft(draft);
  const payload=draft.documentPackage.editorialPayload;if(!payload||typeof payload!=='object')throw Error();
  const structural=validateDocumentPackage(draft.documentPackage),readiness=assessReportReadiness({...payload,projectId});
  // Exercise the same input contract as the institutional exporter, using a
  // detached copy. Never feed pending chapter prose into admitted findings.
  const probe=()=>{try{const input=buildInstitutionalReportInput({...structuredClone(payload),projectId});
    if(input.projectId!==projectId||!readiness.readyForInstitutionalReport||!input.reportReadyAssessment.readyForInstitutionalReport||input.certified!==false||input.published!==false)throw Error();
    const finalModels=buildInstitutionalFinalDocumentModels(input,{projectName:draft.documentPackage.projectName,numeroExpediente:'numeroExpediente' in payload&&typeof payload.numeroExpediente==='string'?payload.numeroExpediente:undefined});
    return {status:'INPUT_BUILT_NOT_AUTHORIZED' as const,modelBuilt:true,publicationAuthorized:false as const,finalDocumentModelBuilt:!!finalModels.documentModel};
   }catch(error){if(error instanceof Error&&error.message==='INSTITUTIONAL_REPORT_INPUT_REJECTED:NOT_READY'&&readiness.status==='NOT_READY')return {status:'BLOCKED_BY_INPUT_READINESS' as const,modelBuilt:false,publicationAuthorized:false as const,finalDocumentModelBuilt:false};throw Error();}};
  const institutionalInputBinding=probe();
  const contracts=('selectedInstitutionalContracts' in payload?payload.selectedInstitutionalContracts:undefined) as ReturnType<typeof assessSelectedInstitutionalContracts>|undefined;
  if(contracts?.assessments.length&&JSON.stringify(contracts.assessments.map(a=>a.reference.source+':'+a.reference.id))!==JSON.stringify((selection.reviewedRefs??[]).map(r=>r.source+':'+r.id)))throw Error();
  const selectedSourceBinding=contracts?.assessments.length?await deps.sourceBinding.inspect(token,projectId,actor,contracts):undefined;
  const selectedFinalBinding=contracts?.assessments.length?await deps.finalBinding.inspect(token,projectId,version,actor,contracts):undefined;
  // This draft contract has no institutional source model, artifact or final
  // admission. A structurally valid DocumentPackage is not export authority.
  const result={schemaVersion:'PANDILLAS_DRAFT_EXPORT_READINESS_V1' as const,projectId,draftVersion:version,scope:'COMPOSED_DRAFT_ONLY' as const,selection:structuredClone(selection),structural,
   readiness,institutionalInputBinding,...(selectedSourceBinding?{selectedSourceBinding}:{}),...(selectedFinalBinding?{selectedFinalBinding}:{}),canDownloadInstitutionalReport:false as const,certified:false as const,published:false as const,
   integrationPending:['INSTITUTIONAL_INPUT_BINDING','FINAL_DOCUMENT_MODEL_BINDING','GOVERNED_GENERATION_BOUNDARY'] as const};
  // No mutable payload or potentially private source text is returned in this diagnostic.
  const fingerprint=(d:typeof draft)=>{const p=d.documentPackage;return createHash('sha256').update(JSON.stringify([d.renderedText,d.selection,p.projectId,p.projectName,p.briefing,p.editorialPayload,p.canonicalChapters,p.chapters,p.evidences,p.visuals,p.certification])).digest('hex');};
  const initialFingerprint=fingerprint(draft),fresh=await deps.drafts.prepare(token,projectId,version,selection,actor);checkDraft(fresh);
  if(fingerprint(fresh)!==initialFingerprint)throw Error();const final=await deps.authorize({sessionToken:token,projectId,action:'GENERATE_REPORT'});if(!final.allowed||final.projectId!==projectId||final.actor.institutionalUserId!==actor)throw Error();return result;
 }catch{throw Error('REPORT_EXPORT_READINESS_UNAVAILABLE');}}};
}
