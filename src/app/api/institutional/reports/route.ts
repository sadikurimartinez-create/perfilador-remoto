import {requiresAiDocumentClassification} from '@/utils/documentClassificationReview';
import {requireDocumentClassificationDecision} from '@/services/documentClassificationService';
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { resolveAuthorizedInstitutionalReportSource } from "@/services/institutionalReportSourceService";
import { InstitutionalReportPackageService,rebuildAuthorizedInstitutionalPackage,InstitutionalReportVisualCoverageError } from "@/services/institutionalReportPackageService";
import { AdminInstitutionalReportPackageRepository, AdminInstitutionalReportPackageStorage } from "@/services/institutionalReportAdminRepository";
import { materializeReservedDescriptiveCharts, materializeAuthorizedVisualSnapshot, verifyAuthorizedVisualBytes } from "@/services/institutionalVisualAuthorityService";
import { encodeReportBoundaryValue, decodeReportBoundaryValue } from "@/utils/institutionalReportBoundaryTransport";
import { validAuthorizationId } from "@/services/institutionalAuthorizationProjectionService";
import { executeInstitutionalReportDecision } from "@/services/institutionalReportDecisionBoundary";
import { resolveInstitutionalSessionIdentity } from "@/services/institutionalSessionIdentityService";
import {resolveScinceDocumentPublication} from '@/services/scinceDocumentPublicationService';
import {createPandillasReportFinalSourceService} from '@/services/pandillasReportFinalSourceService';
import {randomUUID} from 'crypto';
import {logReportDiagnostic,safeReportDiagnosticCode,REPORT_DIAGNOSTIC_BOUNDARY_CODES,type ReportDiagnosticStage} from '@/services/scinceContextMaterializationService';
import { ReportInputDuplicateIdentityConflict, safeReportInputSource, reportInputConflictDiagnosticCode } from '@/utils/institutionalReportInputProjection';
import { ReportModelsBoundaryError, REPORT_MODELS_BOUNDARY_CODES } from '@/utils/institutionalGenerationModels';
import { ReportDocumentModelBoundaryError, REPORT_DOCUMENT_MODEL_BOUNDARY_CODES } from '@/utils/executiveGeointReportDocumentModel';
import {acceptPerfiladorWa5V1} from '@/services/perfiladorWa5V1Integration';
import {acceptPerfiladorWa5V1Edition,generatePerfiladorWa5V1Products,previewPerfiladorWa5V1Edition} from '@/services/perfiladorWa5V1ProductPackage';
import {listPerfiladorWa5LocalReviews,reviewPerfiladorWa5Local} from '@/services/perfiladorWa5LocalReview';
import { safeDocumentSemanticDiagnostic,canonicalSemanticValue } from '@/utils/institutionalDocumentSemanticIntegrity';
import {reportMemoryDiagnostic} from '@/services/institutionalReportMemoryDiagnostic';
import {assertDocumentGovernance} from '@/utils/documentGovernance';
import {createDocumentGovernanceService} from '@/services/documentGovernanceService';
import {serverDocumentEmblems} from '@/services/documentPresentationAssets';
import {releaseInstitutionalReportWorkingMemory} from '@/services/institutionalReportMemoryBudget';
import {materializeDocumentaryOriginals} from '@/services/institutionalDocumentaryOriginals';
import {AutomaticProductError} from '@/services/perfiladorAutomaticProductService';
const DOCUMENT_STRUCTURED_CODES = ['P5_BLOCKED', 'CRIME_INCIDENCE_VISUAL_SNAPSHOT_NOT_ADMITTED',
  'SHARED_INCIDENCE_REPORT_INVALID','SHARED_INCIDENCE_REPORT_GEOGRAPHY_MISMATCH',
  'CRIME_INCIDENCE_VISUAL_QUERY_NOT_EXECUTED', 'CRIME_INCIDENCE_VISUAL_ADMISSION_NOT_ACCEPTED',
  'CRIME_INCIDENCE_VISUAL_DATASET_ID_MISSING', 'CRIME_INCIDENCE_VISUAL_LINEAGE_MISSING',
  'CRIME_INCIDENCE_VISUAL_DATASET_IDENTITY_SIMULATED',
  'CRIME_INCIDENCE_VISUAL_TOTAL_INVALID', 'CRIME_INCIDENCE_VISUAL_COUNTS_INCONSISTENT',
  'CRIME_INCIDENCE_VISUAL_PERCENTAGES_INCONSISTENT', 'CRIME_INCIDENCE_VISUAL_PERIOD_MISMATCH',
  'CRIME_INCIDENCE_VISUAL_TEMPORAL_COUNTS_INVALID'] as const;
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function POST(request: Request) {
  let correlationId='diagnostic-unavailable';
  try{correlationId=randomUUID();}catch{/* Constant fallback; correlation failure cannot affect the request. */}
  let stage:ReportDiagnosticStage='REQUEST_VALIDATION';
  const headers:Record<string,string> = { "Cache-Control": "no-store",'X-Report-Correlation-Id':correlationId };
  if (request.headers.get("origin") !== new URL(request.url).origin || request.headers.get("sec-fetch-site") === "cross-site") return NextResponse.json({ error: "INVALID_ORIGIN" }, { status: 403, headers });
  try {
    const reader = request.body?.getReader();
    if (!reader) throw new Error("REPORT_REQUEST_INVALID");
    const parts: Uint8Array[] = []; let size = 0;
    for (;;) { const item = await reader.read(); if (item.done) break;
      size += item.value.byteLength; if (size > 64 * 1024 * 1024) { await reader.cancel(); throw new Error("REPORT_REQUEST_LIMIT"); } parts.push(item.value); }
    const body = JSON.parse(Buffer.concat(parts).toString("utf8"));
    const projectId = body.input?.projectId ?? body.input?.institutionalReportInput?.projectId ?? body.input?.certification?.projectId ?? body.input?.request?.projectId;
    if (!["MATERIALIZE_VISUALS", "GENERATE", "ACCEPT_V1_ANALYSIS", "PREVIEW_V1_EDITION", "ACCEPT_V1_EDITION", "WA5_REVIEW_QUEUE", "WA5_EVALUATE", "REQUEST_CERTIFICATION", "CERTIFY", "REJECT_CERTIFICATION", "REVOKE_CERTIFICATION", "REQUEST_PUBLICATION", "PUBLISH", "FAIL_PUBLICATION", "REVOKE_PUBLICATION"].includes(body.operation) || !validAuthorizationId(projectId) ||
      (body.input.packageId !== undefined && !validAuthorizationId(body.input.packageId))) throw new Error("REPORT_REQUEST_INVALID");
    stage='SESSION_SOURCE';
    const sessionToken = (await cookies()).get("ceipol_session")?.value;
    if (body.operation === 'WA5_REVIEW_QUEUE') {
      if (Object.keys(body.input).sort().join('|') !== 'projectId') throw Error('REPORT_REQUEST_INVALID');
      return NextResponse.json(await listPerfiladorWa5LocalReviews(projectId, sessionToken), {headers});
    }
    if (body.operation === 'WA5_EVALUATE') {
      const reviewInput = decodeReportBoundaryValue(body.input);
      if (Object.keys(reviewInput).sort().join('|') !== 'choice|projectId' || !reviewInput.choice ||
          Object.keys(reviewInput.choice).sort().join('|') !== 'informationValidity|rationale|reportId|spatial|thematic') throw Error('REPORT_REQUEST_INVALID');
      return NextResponse.json(await reviewPerfiladorWa5Local(projectId, sessionToken, reviewInput.choice), {headers});
    }
    if (body.operation === 'ACCEPT_V1_ANALYSIS') {
      const acceptanceInput = decodeReportBoundaryValue(body.input);
      if (!acceptanceInput || Object.keys(acceptanceInput).sort().join('|') !== 'analysisRef|audience|classification|confirm|projectId' ||
        acceptanceInput.confirm !== true || typeof acceptanceInput.analysisRef !== 'string') throw Error('REPORT_REQUEST_INVALID');
      const accepted = await acceptPerfiladorWa5V1({ projectId, session: sessionToken, analysisRef: acceptanceInput.analysisRef,
        audience: acceptanceInput.audience, classification: acceptanceInput.classification, confirm: true });
      return NextResponse.json(accepted, { headers });
    }
    if (body.operation === 'PREVIEW_V1_EDITION') {
      const editionInput=decodeReportBoundaryValue(body.input);
      if(!editionInput||Object.keys(editionInput).sort().join('|')!=='analysisRef|audience|classification|projectId'||
        typeof editionInput.analysisRef!=='string')throw Error('REPORT_REQUEST_INVALID');
      return NextResponse.json(await previewPerfiladorWa5V1Edition({projectId,session:sessionToken,analysisRef:editionInput.analysisRef,
        classification:editionInput.classification,audience:editionInput.audience}),{headers});
    }
    if (body.operation === 'ACCEPT_V1_EDITION') {
      const editionInput=decodeReportBoundaryValue(body.input);
      if(!editionInput||Object.keys(editionInput).sort().join('|')!=='analysisRef|audience|classification|confirm|expectedEditionDigest|projectId'||
        editionInput.confirm!==true||typeof editionInput.analysisRef!=='string')throw Error('REPORT_REQUEST_INVALID');
      return NextResponse.json(await acceptPerfiladorWa5V1Edition({projectId,session:sessionToken,analysisRef:editionInput.analysisRef,
        classification:editionInput.classification,audience:editionInput.audience,confirm:true,expectedEditionDigest:editionInput.expectedEditionDigest}),{headers});
    }
    stage='REPORT_SOURCE';
    let source = await resolveAuthorizedInstitutionalReportSource({ projectId, sessionToken },{diagnosticStage:value=>{stage=value;}});
    stage='REQUEST_VALIDATION';
    const input = decodeReportBoundaryValue(body.input);
    if (body.operation === "MATERIALIZE_VISUALS") {stage='VISUALS';return NextResponse.json(await encodeReportBoundaryValue(await materializeAuthorizedVisualSnapshot(source, input.generatedAt)), { headers });}
    if (body.operation !== "GENERATE") {
      stage='SESSION_SOURCE';
      const actor = await resolveInstitutionalSessionIdentity(sessionToken);
      stage='PACKAGE_PERSISTENCE';
      return NextResponse.json(await executeInstitutionalReportDecision(body.operation, input, actor, source.projectId, source.sourceFingerprint,async()=>{
        const fresh=await resolveAuthorizedInstitutionalReportSource({projectId:source.projectId,sessionToken,includeNativeReviewSources:true});
        if(fresh.projectId!==source.projectId||fresh.action!=='GENERATE_REPORT'||fresh.actor.uid!==`user:${actor.institutionalUserId}`)throw Error('REPORT_DECISION_SNAPSHOT_MISMATCH');return fresh.sourceFingerprint;
      }), { headers });
    }
    if(!source.project?.documentGovernance||typeof input.documentRequestId!=='string')throw Error('DOCUMENT_CLASSIFICATION_REQUIRED');
    assertDocumentGovernance(source.project.documentGovernance);
    if(source.project.documentGovernance.requestId!==input.documentRequestId||source.project.documentGovernance.authorId!==source.actor.uid.slice(5))throw Error('DOCUMENT_CLASSIFICATION_REQUIRED');
    const registeredGovernance=await createDocumentGovernanceService().read(source.project.documentGovernance.module,projectId,source.actor.uid.slice(5),input.documentRequestId);
    if(canonicalSemanticValue(registeredGovernance)!==canonicalSemanticValue(source.project.documentGovernance))throw Error('DOCUMENT_IDENTITY_INVALID');
    if(requiresAiDocumentClassification(registeredGovernance.module)){const review=await requireDocumentClassificationDecision({projectId,module:registeredGovernance.module,actorId:source.actor.uid.slice(5),sessionToken,decisionId:registeredGovernance.classificationReview?.decisionId??'',classification:registeredGovernance.classification});if(canonicalSemanticValue(review)!==canonicalSemanticValue(registeredGovernance.classificationReview))throw Error('CLASSIFICATION_DECISION_REQUIRED');}
    if (input.analysisV1Ref !== undefined) {
      if (typeof input.analysisV1Ref !== 'string' || typeof input.audience !== 'string' ||
        typeof input.classification !== 'string' || input.classification !== registeredGovernance.classification ||
        Object.keys(input).sort().join('|')!=='analysisV1Ref|audience|classification|documentRequestId|projectId')
        throw Error('WA5_V1_ACCEPTANCE_REQUIRED');
      const result=await generatePerfiladorWa5V1Products({projectId,session:sessionToken,analysisRef:input.analysisV1Ref,
        audience:input.audience,classification:input.classification});
      return NextResponse.json(result,{status:result.status==='GENERATED'?200:409,headers});
    }
    if(registeredGovernance.module==='Min'||registeredGovernance.module==='Pan'&&input.contract!=='PANDILLAS_PROJECT_DOCUMENT_GENERATION_V1'||input.contract==='PANDILLAS_PROJECT_DOCUMENT_GENERATION_V1'&&registeredGovernance.module!=='Pan')throw Error('DOCUMENT_MODULE_CONFLICT');
    const admit:NonNullable<Parameters<typeof rebuildAuthorizedInstitutionalPackage>[1]>['admit']=async(projectId,reportGeography)=>{
      const callerStage=stage;stage='SCINCE_ADMISSION';
      const context=await resolveScinceDocumentPublication({projectId,reportGeography,sessionToken,diagnosticCorrelationId:correlationId});
      stage=callerStage;return context;
    };
    if(input.contract==='SERVER_DOCUMENT_GENERATION_V1'||input.contract==='PANDILLAS_PROJECT_DOCUMENT_GENERATION_V1') {
      stage='REQUEST_VALIDATION';
      const pandillas=input.contract==='PANDILLAS_PROJECT_DOCUMENT_GENERATION_V1';
      if(Object.keys(input).sort().join('|')!==(pandillas?'contract|documentRequestId|expectedVersion|format|projectId':'contract|documentRequestId|format|projectId') || !['DOCX','PDF','ALL'].includes(input.format))throw new Error('REPORT_REQUEST_INVALID');
      assertDocumentGovernance(source.project.documentGovernance);
      if(source.project.documentGovernance.requestId!==input.documentRequestId||source.project.documentGovernance.authorId!==source.actor.uid.slice(5))throw Error('DOCUMENT_CLASSIFICATION_REQUIRED');
      let revalidate=async()=>source;
      if(pandillas){
        if(!Number.isSafeInteger(input.expectedVersion)||input.expectedVersion<1||!source.actor.uid.startsWith('user:'))throw new Error('REPORT_REQUEST_INVALID');
        const bound=await createPandillasReportFinalSourceService().prepare(sessionToken,projectId,input.expectedVersion,source.actor.uid.slice(5));
        if(bound.status==='BLOCKED')return NextResponse.json({error:'REPORT_INSTITUTIONAL_INPUT_NOT_READY',scope:bound.scope,artifactsGenerated:false},{status:409,headers});
        source=bound.source;revalidate=bound.revalidate;
        await revalidate();
      }
      stage='REPORT_DOCUMENT_ASSETS';
      const documentEmblems=await serverDocumentEmblems(source.project.documentGovernance.module,source.project.documentGovernance.classification);
      stage='MODELS';
      reportMemoryDiagnostic('PACKAGE_REBUILD_START');
      const rebuilt=await rebuildAuthorizedInstitutionalPackage(source,{originals:materializeDocumentaryOriginals,charts:materializeReservedDescriptiveCharts,admit,documentEmblems,diagnosticStage:reportMemoryDiagnostic,releaseMemory:releaseInstitutionalReportWorkingMemory,visuals:async(models,generatedAt)=>{
        stage='VISUALS';const visual=await materializeAuthorizedVisualSnapshot(source,generatedAt,{models:async()=>models});
        stage='DOCX_PDF';return visual;
      }});
      await revalidate();
      reportMemoryDiagnostic('PACKAGE_REBUILT');
      stage='PACKAGE_PERSISTENCE';
      const service=new InstitutionalReportPackageService(new AdminInstitutionalReportPackageRepository(rebuilt.generationContext),new AdminInstitutionalReportPackageStorage(),
        ()=>new Date().toISOString(),revalidate,admit,value=>{stage=value;reportMemoryDiagnostic(value);},releaseInstitutionalReportWorkingMemory);
      reportMemoryDiagnostic('PACKAGE_PERSIST_START');
      const manifest=await service.persistGeneratedPackage(rebuilt);
      reportMemoryDiagnostic('PACKAGE_PERSISTED');
      if(!pandillas)return NextResponse.json({manifest,downloadStrategy:'STORED_PACKAGE'},{headers});
      return NextResponse.json(await encodeReportBoundaryValue({manifest,scope:'AUTHORIZED_PROJECT_ALL_ADMITTED_INPUTS',draftVersion:input.expectedVersion,artifacts:{
        ...(input.format!=='PDF'?{executiveReport:rebuilt.reportBlob,technicalAnnex:rebuilt.annexBlob}:{}),
        ...(input.format!=='DOCX'?{executivePdf:rebuilt.pdfArtifacts.executive,technicalAnnexPdf:rebuilt.pdfArtifacts.annex}:{})}}),{headers});
    }
    stage='REPORT_SOURCE_RESULT_CONSUMPTION';
    if(source.project.iaAnalysis?.scinceCanonicalSnapshot?.schemaVersion==='SCINCE_COMPACT_SNAPSHOT_V2')throw new Error('SCINCE_SERVER_GENERATION_REQUIRED');
    stage='VISUALS';
    Object.assign(input.generationContext, await verifyAuthorizedVisualBytes(source, input.generationContext));
    stage='PACKAGE_PERSISTENCE';
    const service = new InstitutionalReportPackageService(new AdminInstitutionalReportPackageRepository(input.generationContext), new AdminInstitutionalReportPackageStorage(),
      () => new Date().toISOString(), async () => source,admit,value=>{stage=value;reportMemoryDiagnostic(value);},releaseInstitutionalReportWorkingMemory);
    const manifest = await service.persistGeneratedPackage(input);
    return NextResponse.json(manifest, { headers });
  } catch(error) {
    if(error instanceof AutomaticProductError)return NextResponse.json({error:error.code,message:error.fields[0]?.message,fields:error.fields,artifactsGenerated:false},{status:409,headers});
    if(error instanceof Error&&error.message==='AUTOMATIC_PRODUCT_REQUIRED')return NextResponse.json({error:error.message,message:'Prepara nuevamente el informe con los módulos vigentes. Los datos se conservan.',fields:[{field:'institutional-report-downloads',code:'AUTOMATIC_PRODUCT_REQUIRED'}],artifactsGenerated:false},{status:409,headers});

    if(error instanceof InstitutionalReportVisualCoverageError){
      headers['X-Report-Error-Code']='REPORT_VISUAL_COVERAGE_INCOMPLETE';
      return NextResponse.json({error:'REPORT_VISUAL_COVERAGE_INCOMPLETE',fields:error.fields,artifactsGenerated:false},{status:409,headers});
    }
    const exactCode=error instanceof Error?error.message:'';
    if(['EXECUTIVE_EDITORIAL_PAGE_RANGE','NON_OPERATIONAL_PROSE','EXECUTIVE_MAP_ASSET_REQUIRED','CANONICAL_EXECUTIVE_CONTENT_INCOMPLETE'].includes(exactCode)){
      headers['X-Report-Error-Code']=exactCode;
      return NextResponse.json({error:exactCode,field:exactCode==='CANONICAL_EXECUTIVE_CONTENT_INCOMPLETE'?'canonical-intelligence-cycle':exactCode==='EXECUTIVE_EDITORIAL_PAGE_RANGE'?'executiveReport':exactCode==='EXECUTIVE_MAP_ASSET_REQUIRED'?'executiveMap':'operationalNarrative',artifactsGenerated:false},{status:422,headers});
    }
    if(['TASKING_CONFIRMED_CURRENT_REQUIRED','TASKING_NOT_CONFIRMED','TASKING_ACCESS_DENIED','DOCUMENT_CLASSIFICATION_REQUIRED','DOCUMENT_IDENTITY_INVALID','DOCUMENT_REQUEST_CONFLICT','DOCUMENT_MODULE_CONFLICT','CLASSIFICATION_INPUT_CHANGED','CLASSIFICATION_DECISION_REQUIRED','CLASSIFICATION_AUDIT_INVALID','MULTIMODAL_IMAGE_CHANGED'].includes(exactCode))headers['X-Report-Error-Code']=exactCode;
    // Report only actionable, known WA/tasking states. Unknown failures keep the closed boundary.
    if(error instanceof Error&&['TASKING_CONFIRMED_CURRENT_REQUIRED','TASKING_NOT_CONFIRMED','TASKING_ACCESS_DENIED'].includes(error.message))
      return NextResponse.json({error:error.message,artifactsGenerated:false},{status:error.message==='TASKING_ACCESS_DENIED'?403:409,headers});
    if(error instanceof Error&&['WA5_REVIEW_DENIED','WA5_REVIEW_STALE','WA5_REVIEW_RECORD_NOT_FOUND',
      'WA5_REVIEW_SOURCE_UNAVAILABLE','WA5_REVIEW_RESPONSE_INVALID','WA5_REVIEW_ALREADY_DECIDED','WA5_REVIEW_INVALID'].includes(error.message))
      return NextResponse.json({error:error.message,artifactsGenerated:false},{status:error.message==='WA5_REVIEW_DENIED'?403:
        error.message==='WA5_REVIEW_SOURCE_UNAVAILABLE'||error.message==='WA5_REVIEW_RESPONSE_INVALID'?503:409,headers});
    if(error instanceof Error&&/^WA5_V1_[A-Z0-9_]+$/.test(error.message))
      return NextResponse.json({error:error.message,artifactsGenerated:false},{status:/DENIED|REVOKED/.test(error.message)?403:409,headers});
    if(error instanceof Error&&['CLASSIFICATION_INPUT_CHANGED','CLASSIFICATION_DECISION_REQUIRED','CLASSIFICATION_AUDIT_INVALID','MULTIMODAL_IMAGE_CHANGED'].includes(error.message))return NextResponse.json({error:error.message},{status:409,headers});

    if(error instanceof Error&&['DOCUMENT_CLASSIFICATION_REQUIRED','DOCUMENT_IDENTITY_INVALID','DOCUMENT_REQUEST_CONFLICT','DOCUMENT_MODULE_CONFLICT'].includes(error.message))return NextResponse.json({error:error.message},{status:400,headers});
    const modelsWrapper=error instanceof ReportModelsBoundaryError ? error : null;
    const modelsCause=modelsWrapper ? modelsWrapper.cause : error;
    const documentWrapper=modelsCause instanceof ReportDocumentModelBoundaryError ? modelsCause : null;
    const originalError=documentWrapper ? documentWrapper.cause : modelsCause;
    const known=safeReportDiagnosticCode(originalError);
    const code=known!=='UNKNOWN_INTERNAL_ERROR'?known:Object.hasOwn(REPORT_DIAGNOSTIC_BOUNDARY_CODES,stage)
      ? REPORT_DIAGNOSTIC_BOUNDARY_CODES[stage as keyof typeof REPORT_DIAGNOSTIC_BOUNDARY_CODES] : known;
    const inputConflictCode=reportInputConflictDiagnosticCode(originalError);
    const modelsBoundaryCode=modelsWrapper && REPORT_MODELS_BOUNDARY_CODES.find(value=>value===modelsWrapper.boundaryCode);
    const documentBoundaryCode=documentWrapper && REPORT_DOCUMENT_MODEL_BOUNDARY_CODES.find(value=>value===documentWrapper.boundaryCode);
    let documentStructuredCode: string | undefined;
    try {
      const prefix=originalError instanceof Error ? originalError.message.split(':')[0] : '';
      documentStructuredCode=DOCUMENT_STRUCTURED_CODES.find(value=>value===prefix);
    } catch { /* Unreadable errors retain the closed boundary fallback. */ }
    const directCode=known!=='UNKNOWN_INTERNAL_ERROR' ? null :
      documentStructuredCode ?? inputConflictCode ?? documentBoundaryCode ?? modelsBoundaryCode;
    if(directCode) {
      try {
        if(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(correlationId))
          console.error(`[REPORT DIAGNOSTIC] correlationId=${correlationId} stage=${stage} code=${directCode}${directCode === 'P5_BLOCKED' ? ` rules=${safeDocumentSemanticDiagnostic(originalError) ?? 'UNKNOWN_SEMANTIC_RULE'}` : ''}${originalError instanceof ReportInputDuplicateIdentityConflict
            ? ` leftSource=${safeReportInputSource(originalError.leftSource)} rightSource=${safeReportInputSource(originalError.rightSource)}` : ""}`);
      } catch { /* Diagnostic transport must not affect the public response. */ }
    } else logReportDiagnostic(correlationId,stage,code);
    headers['X-Report-Error-Code']=stage==='REPORT_DOCUMENT_ASSETS'?'REPORT_DOCUMENT_ASSETS_UNAVAILABLE':directCode??code;
    return NextResponse.json({ error: "REPORT_BOUNDARY_DENIED" }, { status: 403, headers });
  }
}
