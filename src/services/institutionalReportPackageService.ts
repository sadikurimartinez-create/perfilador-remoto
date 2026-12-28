import type {ANALYSIS_OBJECTIVE_NARRATIVE_EDITION} from '@/types/analysisObjective';
import {projectOperationalExecutive,operationalBackingReferences} from '@/utils/operationalExecutiveProjection';
import {executiveDescriptiveCharts} from '@/utils/institutionalDescriptiveCharts';
import {embedInstitutionalTechnicalBacking,createInstitutionalTechnicalBacking,COMPACT_ANNEX_PROFILE} from '@/utils/institutionalTechnicalBacking';
import type {materializeDocumentaryOriginals,DocumentaryOriginal} from './institutionalDocumentaryOriginals';
import {InstitutionalReportVisualCoverageError} from '@/utils/reportVisualCoverageError';
export {InstitutionalReportVisualCoverageError} from '@/utils/reportVisualCoverageError';
import {canonicalJsonChunks} from "@/utils/canonicalJsonChunks";
import {
  collection,
  doc,
  getDoc,
  getDocs,
  runTransaction,
  type Firestore,
} from "firebase/firestore";
import {rebuildSelectedInstitutionalModels} from '@/utils/pandillasSelectedInstitutionalModels';
import {governDocx,type DocumentEmblems} from '@/utils/unifiedReportPresentation';
import {assertDocumentGovernance,type DocumentGovernance} from '@/utils/documentGovernance';
import {
  getBlob,
  getMetadata,
  ref,
  uploadBytes,
  type FirebaseStorage,
} from "firebase/storage";
import { getDb, getStorageInstance } from "@/lib/firebase";
import { sanitizeExpedienteFilePart } from "@/utils/documentIdentity";
import type { GovernedCartographicScale } from "@/utils/governedCartographicScale";
import { getAuthorizedInstitutionalReportSource } from "@/lib/institutionalReportSourceActions";
import type { AuthorizedInstitutionalReportSource } from "@/services/institutionalReportSourceService";
import { buildInstitutionalGenerationModels } from "@/utils/institutionalGenerationModels";
import { enrichInstitutionalPayloadWithCrimeIncidenceVisuals } from "@/utils/crimeIncidenceInstitutionalPayloadBridge";
import { assertReconciledDocumentSemanticAudit, reconcileDocumentSemanticAudit, reconcileMaterializedDocument, canonicalSemanticValue, equalCanonicalSemanticValues } from "@/utils/institutionalDocumentSemanticIntegrity";
import { buildExecutiveGeointTechnicalAnnexModel,type ExecutiveGeointTechnicalAnnexModel } from "@/utils/executiveGeointTechnicalAnnexModel";
import {attachAcceptedRssReportSupport,attachAutomaticRssReportSupport} from '@/utils/rssReportSupport';
import { renderExecutiveGeointWordDocument } from "@/utils/executiveGeointWordRenderer";
import { renderExecutiveGeointTechnicalAnnexWordDocument } from "@/utils/executiveGeointTechnicalAnnexWordRenderer";
import { assertInstitutionalDocxPhysicalParity, renderInstitutionalPdfFromDocx, institutionalAnnexRequiredVisualIds } from "@/utils/institutionalPdfRenderer";
import { Packer } from "docx";
import { invokeInstitutionalReportBoundary } from "@/utils/institutionalReportBoundaryTransport";
import { getScinceDocumentContext } from '@/lib/scinceDocumentActions';
type ScinceAdmission=NonNullable<Parameters<typeof buildInstitutionalGenerationModels>[5]>;
type PackageDiagnosticStage='PACKAGE_REAUTHORIZATION'|'PACKAGE_SOURCE_AUTHORITY'|'PACKAGE_LINEAGE_VALIDATION'|'PACKAGE_LINEAGE_INPUT_COMPARISON'|'PACKAGE_HASHING'|'PACKAGE_RESERVATION'|'PACKAGE_DOCX_STORAGE'|'PACKAGE_PDF_STORAGE'|'PACKAGE_MANIFEST_UPDATE'|'PACKAGE_FINALIZATION'|'PACKAGE_IDEMPOTENCY';
type PackageDiagnostic=(stage:PackageDiagnosticStage)=>void;

export type InstitutionalReportPackageState = "GENERATING" | "GENERATED" | "FAILED" | "CERTIFIED" | "PUBLISHED";
export type InstitutionalReportArtifactState = "PENDING" | "STORED" | "FAILED";
export type InstitutionalReportArtifactKind = "EXECUTIVE_REPORT" | "TECHNICAL_ANNEX" | "EXECUTIVE_PDF" | "TECHNICAL_ANNEX_PDF" | "TECHNICAL_DATA";
export type InstitutionalReportArtifactKey = "executiveReport" | "technicalAnnex" | "executivePdf" | "technicalAnnexPdf" | "technicalData";
export type ReportPackageStage =
  | "RESOLVE_ACTOR"
  | "BUILD_SNAPSHOT_HASHES"
  | "RESERVE_PACKAGE"
  | "STORE_EXECUTIVE_REPORT"
  | "SAVE_EXECUTIVE_REPORT_STATE"
  | "STORE_TECHNICAL_ANNEX"
  | "SAVE_TECHNICAL_ANNEX_STATE"
  | "MARK_GENERATED"
  | "MARK_FAILED"
  | "DOWNLOAD_EXECUTIVE"
  | "DOWNLOAD_TECHNICAL_ANNEX"
  | "VERIFY_DOWNLOAD_HASHES";

export interface ReportPackageErrorDiagnostic {
  stage: ReportPackageStage | null;
  code: string;
  message: string;
}

const REPORT_PACKAGE_ERROR_PREFIX = "REPORT_PACKAGE_STAGE_FAILED";
const REPORT_PACKAGE_STAGES = new Set<ReportPackageStage>([
  "RESOLVE_ACTOR",
  "BUILD_SNAPSHOT_HASHES",
  "RESERVE_PACKAGE",
  "STORE_EXECUTIVE_REPORT",
  "SAVE_EXECUTIVE_REPORT_STATE",
  "STORE_TECHNICAL_ANNEX",
  "SAVE_TECHNICAL_ANNEX_STATE",
  "MARK_GENERATED",
  "MARK_FAILED",
  "DOWNLOAD_EXECUTIVE",
  "DOWNLOAD_TECHNICAL_ANNEX",
  "VERIFY_DOWNLOAD_HASHES",
]);

function sanitizeDiagnosticText(value: unknown, fallback: string): string {
  const text = String(value ?? fallback)
    .replace(/https?:\/\/\S+/gi, "[REDACTED_URL]")
    .replace(/\b(token|cookie|credential|authorization|password|api[_ -]?key)\s*[=:]\s*\S+/gi, "$1=[REDACTED]")
    .replace(/[\r\n\t]+/g, " ")
    .replace(/\s{2,}/g, " ")
    .trim();
  return (text || fallback).slice(0, 300);
}

function errorCode(error: unknown): string {
  const source = error && typeof error === "object" ? error as Record<string, unknown> : null;
  const explicit = source?.code;
  if (typeof explicit === "string" && explicit.trim()) {
    return sanitizeDiagnosticText(explicit, "UNKNOWN").replace(/[^a-zA-Z0-9_./-]/g, "_").slice(0, 80);
  }
  const message = error instanceof Error ? error.message : String(error ?? "");
  return /^[A-Z][A-Z0-9_/-]+$/.test(message) ? message.slice(0, 80) : "UNKNOWN";
}

export class ReportPackageStageError extends Error {
  readonly name = "ReportPackageStageError";

  constructor(
    readonly stage: ReportPackageStage,
    readonly code: string,
    readonly originalMessage: string
  ) {
    super(`${REPORT_PACKAGE_ERROR_PREFIX}:${stage}:${code}:${originalMessage}`);
  }
}

function toStageError(stage: ReportPackageStage, error: unknown): ReportPackageStageError {
  if (error instanceof ReportPackageStageError) return error;
  const message = error instanceof Error ? error.message : String(error ?? "UNKNOWN_ERROR");
  return new ReportPackageStageError(
    stage,
    errorCode(error),
    sanitizeDiagnosticText(message, "UNKNOWN_ERROR")
  );
}

function logStageError(error: ReportPackageStageError, secondary = false) {
  console.error(secondary ? "[REPORT PACKAGE SECONDARY ERROR]" : "[REPORT PACKAGE ERROR]", {
    stage: error.stage,
    code: error.code,
    message: error.originalMessage,
  });
}

async function runReportPackageStage<T>(stage: ReportPackageStage, operation: () => Promise<T> | T): Promise<T> {
  console.info(`[REPORT PACKAGE] stage=${stage} status=START`);
  try {
    const result = await operation();
    console.info(`[REPORT PACKAGE] stage=${stage} status=OK`);
    return result;
  } catch (error) {
    const stageError = toStageError(stage, error);
    logStageError(stageError);
    throw stageError;
  }
}

export function getReportPackageErrorDiagnostic(error: unknown): ReportPackageErrorDiagnostic {
  if (error instanceof ReportPackageStageError) {
    return { stage: error.stage, code: error.code, message: error.originalMessage };
  }
  const rawMessage = error instanceof Error ? error.message : String(error ?? "UNKNOWN_ERROR");
  const sanitized = sanitizeDiagnosticText(rawMessage, "UNKNOWN_ERROR");
  const match = sanitized.match(/REPORT_PACKAGE_STAGE_FAILED:([^:]+):([^:]+):(.+)$/);
  const stage = match?.[1] && REPORT_PACKAGE_STAGES.has(match[1] as ReportPackageStage)
    ? match[1] as ReportPackageStage
    : null;
  return {
    stage,
    code: match?.[2] || errorCode(error),
    message: match?.[3] || sanitized,
  };
}

export interface InstitutionalReportPackageActor {
  uid: string;
  displayName?: string | null;
  email?: string | null;
}

export interface InstitutionalReportPackageArtifact {
  kind: InstitutionalReportArtifactKind;
  filename: string;
  storagePath: string;
  sha256: string;
  sizeBytes: number;
  state: InstitutionalReportArtifactState;
}

export interface InstitutionalReportPackageManifest {
  annexPrintProfile?:typeof COMPACT_ANNEX_PROFILE;
  analyticalCycleBinding?:ReturnType<typeof import('@/utils/canonicalCycleDocument').canonicalCycleBinding>;
  automaticProductBinding?:import('@/utils/perfiladorAutomaticProductDocument').AutomaticProductBinding;
  objectiveNarrativeEdition?:typeof ANALYSIS_OBJECTIVE_NARRATIVE_EDITION;
  documentGovernance?:DocumentGovernance;
  deliveryContract?:'SINGLE_DOCUMENT_V1'|'DUAL_DOCUMENT_V1';
  editorialContract?:'INSTITUTIONAL_CHAPTERS_V2'|'INSTITUTIONAL_CHAPTERS_V3'|'INSTITUTIONAL_CHAPTERS_V4'|'INSTITUTIONAL_CHAPTERS_V5';
  renderingContract?:'COMPACT_LOSSLESS_TRACE_V1'|'DECISION_SUMMARY_V2'|'OPERATIONAL_EXECUTIVE_V1'|'FULL_INSTITUTIONAL_V1'|'DOCTRINAL_EXECUTIVE_8_12_V1';
  generationScope?:AuthorizedInstitutionalReportSource['reportScope'];
  packageId: string;
  projectId: string;
  numeroExpediente: string;
  version: number;
  generatedAt: string;
  generatedBy: InstitutionalReportPackageActor;
  state: InstitutionalReportPackageState;
  snapshotHash: string;
  createdAt: string;
  updatedAt: string;
  artifacts: {
    executiveReport: InstitutionalReportPackageArtifact;
    technicalAnnex: InstitutionalReportPackageArtifact;
    executivePdf?: InstitutionalReportPackageArtifact;
    technicalAnnexPdf?: InstitutionalReportPackageArtifact;
    technicalData?: InstitutionalReportPackageArtifact;
  };
  formatContract?: "DOCX_ONLY" | "DOCX_PDF";
  pdfParity?: { status: "PASS" | "FAILED"; sourceDocxHashes: string[]; reason?: string };
  lineage: {
    contract?: Awaited<ReturnType<typeof buildInstitutionalPackageLineage>>;
    reportSnapshotId: string | null;
    institutionalReportInputId: string | null;
    documentModelId: string | null;
  };
  cartographicSnapshot?: {
    algorithmVersion: string;
    mapSpecHash: string;
    geographyId: string;
    geometryType: string;
    center: { lat: number; lng: number };
    bounds: unknown;
    zoom: number;
    logicalWidth: number;
    logicalHeight: number;
    staticMapScale: number;
    cartographicScale: GovernedCartographicScale;
  };
  failureReason?: string | null;
}

export interface InstitutionalReportPackageRepository {
  reserve(
    projectId: string,
    packageId: string,
    createManifest: (version: number) => InstitutionalReportPackageManifest
  ): Promise<InstitutionalReportPackageManifest>;
  get(projectId: string, packageId: string): Promise<InstitutionalReportPackageManifest | null>;
  list(projectId: string): Promise<InstitutionalReportPackageManifest[]>;
  saveArtifact(
    projectId: string,
    packageId: string,
    key: InstitutionalReportArtifactKey,
    artifact: InstitutionalReportPackageArtifact,
    updatedAt: string
  ): Promise<InstitutionalReportPackageManifest>;
  markGenerated(projectId: string, packageId: string, updatedAt: string): Promise<InstitutionalReportPackageManifest>;
  markFailed(projectId: string, packageId: string, reason: string, updatedAt: string): Promise<InstitutionalReportPackageManifest>;
}

export interface InstitutionalReportPackageStorage {
  storeImmutable(path: string, blob: Blob, metadata: { sha256: string; packageId: string; version: number; kind: InstitutionalReportArtifactKind }): Promise<void>;
  get(path: string): Promise<Blob>;
}

function packageCollection(db: Firestore, projectId: string) {
  return collection(db, "projects", projectId, "reportPackages");
}

function packageDoc(db: Firestore, projectId: string, packageId: string) {
  return doc(db, "projects", projectId, "reportPackages", packageId);
}

function versionAllocatorDoc(db: Firestore, projectId: string) {
  return doc(db, "projects", projectId, "reportPackageSystem", "versionAllocator");
}

export class FirestoreInstitutionalReportPackageRepository implements InstitutionalReportPackageRepository {
  constructor(private readonly db: Firestore = getDb()) {}

  async reserve(projectId: string, packageId: string, createManifest: (version: number) => InstitutionalReportPackageManifest) {
    return runTransaction(this.db, async (transaction) => {
      const manifestRef = packageDoc(this.db, projectId, packageId);
      const existing = await transaction.get(manifestRef);
      if (existing.exists()) return existing.data() as InstitutionalReportPackageManifest;

      const allocatorRef = versionAllocatorDoc(this.db, projectId);
      const allocator = await transaction.get(allocatorRef);
      const version = Number(allocator.data()?.lastVersion || 0) + 1;
      const manifest = createManifest(version);
      transaction.set(allocatorRef, { lastVersion: version, updatedAt: manifest.createdAt }, { merge: true });
      transaction.set(manifestRef, manifest);
      return manifest;
    });
  }

  async get(projectId: string, packageId: string) {
    const snapshot = await getDoc(packageDoc(this.db, projectId, packageId));
    return snapshot.exists() ? snapshot.data() as InstitutionalReportPackageManifest : null;
  }

  async list(projectId: string) {
    const snapshot = await getDocs(packageCollection(this.db, projectId));
    return snapshot.docs
      .map((item) => item.data() as InstitutionalReportPackageManifest)
      .sort((a, b) => b.version - a.version);
  }

  async saveArtifact(projectId: string, packageId: string, key: InstitutionalReportArtifactKey, artifact: InstitutionalReportPackageArtifact, updatedAt: string) {
    return runTransaction(this.db, async (transaction) => {
      const refValue = packageDoc(this.db, projectId, packageId);
      const snapshot = await transaction.get(refValue);
      if (!snapshot.exists()) throw new Error("REPORT_PACKAGE_NOT_FOUND");
      const manifest = snapshot.data() as InstitutionalReportPackageManifest;
      const saved = {
        ...manifest,
        artifacts: { ...manifest.artifacts, [key]: artifact },
        updatedAt,
      };
      transaction.set(refValue, saved);
      return saved;
    });
  }

  async markGenerated(projectId: string, packageId: string, updatedAt: string) {
    return runTransaction(this.db, async (transaction) => {
      const refValue = packageDoc(this.db, projectId, packageId);
      const snapshot = await transaction.get(refValue);
      if (!snapshot.exists()) throw new Error("REPORT_PACKAGE_NOT_FOUND");
      const manifest = snapshot.data() as InstitutionalReportPackageManifest;
      const complete = manifest.artifacts.executiveReport.state === "STORED"
        && manifest.artifacts.technicalAnnex.state === "STORED"
        && Boolean(manifest.artifacts.executiveReport.sha256)
        && Boolean(manifest.artifacts.technicalAnnex.sha256);
      const pdfComplete = manifest.formatContract !== "DOCX_PDF" || (manifest.pdfParity?.status === "PASS" &&
        manifest.artifacts.executivePdf?.state === "STORED" && manifest.artifacts.technicalAnnexPdf?.state === "STORED" &&
        Boolean(manifest.artifacts.executivePdf.sha256) && Boolean(manifest.artifacts.technicalAnnexPdf.sha256));
      if (!complete || !pdfComplete || (manifest.formatContract === "DOCX_PDF" && !isCompleteInstitutionalReportPackage({ ...manifest, state: "GENERATED" }))) throw new Error("REPORT_PACKAGE_INCOMPLETE");
      const generated = { ...manifest, state: "GENERATED" as const, updatedAt, failureReason: null };
      transaction.set(refValue, generated);
      return generated;
    });
  }

  async markFailed(projectId: string, packageId: string, reason: string, updatedAt: string) {
    return runTransaction(this.db, async (transaction) => {
      const refValue = packageDoc(this.db, projectId, packageId);
      const snapshot = await transaction.get(refValue);
      if (!snapshot.exists()) throw new Error("REPORT_PACKAGE_NOT_FOUND");
      const manifest = snapshot.data() as InstitutionalReportPackageManifest;
      if (manifest.state === "GENERATED" || manifest.state === "CERTIFIED" || manifest.state === "PUBLISHED") return manifest;
      const failed = { ...manifest, state: "FAILED" as const, updatedAt, failureReason: reason.slice(0, 500) };
      transaction.set(refValue, failed);
      return failed;
    });
  }
}

export class FirebaseInstitutionalReportPackageStorage implements InstitutionalReportPackageStorage {
  constructor(private readonly storage: FirebaseStorage = getStorageInstance()) {}

  async storeImmutable(path: string, blob: Blob, metadata: { sha256: string; packageId: string; version: number; kind: InstitutionalReportArtifactKind }) {
    const objectRef = ref(this.storage, path);
    try {
      const existing = await getMetadata(objectRef);
      if (existing.customMetadata?.sha256 === metadata.sha256) return;
      throw new Error("REPORT_PACKAGE_IMMUTABILITY_VIOLATION");
    } catch (error: any) {
      if (error?.message === "REPORT_PACKAGE_IMMUTABILITY_VIOLATION") throw error;
      if (error?.code !== "storage/object-not-found") throw error;
    }
    await uploadBytes(objectRef, blob, {
      contentType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      customMetadata: {
        sha256: metadata.sha256,
        packageId: metadata.packageId,
        version: String(metadata.version),
        kind: metadata.kind,
      },
    });
  }

  get(path: string) {
    return getBlob(ref(this.storage, path));
  }
}

function canonicalize(value: any): any {
  if (value === null || typeof value === "string" || typeof value === "number" || typeof value === "boolean") return value;
  if (value instanceof Date) return value.toISOString();
  if (Array.isArray(value)) return value.map(canonicalize);
  if (value instanceof ArrayBuffer || ArrayBuffer.isView(value) || value instanceof Blob) return undefined;
  if (typeof value === "object") {
    return Object.keys(value).sort().reduce((result, key) => {
      const normalized = canonicalize(value[key]);
      if (normalized !== undefined) result[key] = normalized;
      return result;
    }, {} as Record<string, any>);
  }
  return undefined;
}

async function sha256Bytes(bytes: ArrayBuffer): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest)).map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

export function toExactArrayBuffer(value: unknown): ArrayBuffer | null {
  if (value instanceof ArrayBuffer) return value;
  if (!ArrayBuffer.isView(value)) return null;
  const view = value as ArrayBufferView;
  return new Uint8Array(view.buffer, view.byteOffset, view.byteLength).slice().buffer as ArrayBuffer;
}

export async function sha256Blob(blob: Blob): Promise<string> {
  return `sha256:${await sha256Bytes(await blob.arrayBuffer())}`;
}

export async function buildInstitutionalContractFingerprint(value: unknown): Promise<string> {
  if(typeof window==='undefined'){
    const {createHash}=await import(/* webpackIgnore: true */ 'node:crypto');
    const digest=createHash('sha256');for(const chunk of canonicalJsonChunks(value,'contract'))digest.update(chunk);return 'sha256:'+digest.digest('hex');
  }
  const bytes = new TextEncoder().encode(JSON.stringify(canonicalize(value)));
  return 'sha256:'+await sha256Bytes(bytes.buffer as ArrayBuffer);
}

export async function buildInstitutionalPackageLineage(authorized: AuthorizedInstitutionalReportSource, context: any) {
  return {
    projectId: authorized.projectId, expedienteId: authorized.projectId,
    ...(authorized.reportScope?{selectionScope:structuredClone(authorized.reportScope)}:{}),
    authorizedSourceFingerprint: authorized.sourceFingerprint,
    sourceProjectionFingerprint: await buildInstitutionalContractFingerprint(authorized.project),
    semanticIntegrityFingerprint: await buildInstitutionalContractFingerprint(context.documentModel.semanticIntegrity),
    documentModelFingerprint: await buildInstitutionalContractFingerprint({ executive: context.documentModel, annex: context.annexModel }),
  };
}

/** Private process-local proof: a serialized/client-supplied package cannot carry this identity. */
const constructedServerPackages=new WeakMap<object,{snapshotHash:string;lineage:unknown;sourceFingerprint:string;actorUid:string;artifactHashes:string[]}>();
/** Recompute from the server-authorized projection, rather than trusting client seals. */
async function validateInstitutionalPackageLineage(authorized: AuthorizedInstitutionalReportSource, input: any,admit:ScinceAdmission,diagnosticStage?:PackageDiagnostic,releaseMemory?:()=>Promise<void>) {
  await releaseMemory?.();
  if(authorized.reportScope&&(authorized.reportScope.kind!=='SELECTED_EXISTING_FINAL_INPUTS_ONLY'||!Number.isSafeInteger(authorized.reportScope.draftVersion)||authorized.reportScope.draftVersion<1||!/^[a-f0-9]{64}$/.test(authorized.reportScope.contentFingerprint)||!/^sha256:[a-f0-9]{64}$/.test(authorized.reportScope.originalSourceFingerprint)))throw new Error('REPORT_PACKAGE_SELECTION_SCOPE_INVALID');
  const context = input.generationContext;
  if (context?.projectId !== authorized.projectId || context?.numeroExpediente !== input.numeroExpediente ||
    context?.generatedAt !== input.generatedAt || context?.institutionalReportInput?.projectId !== authorized.projectId ||
    (context?.institutionalReportInput?.expedienteId && context.institutionalReportInput.expedienteId !== authorized.projectId)) throw new Error("REPORT_PACKAGE_IDENTITY_CONFLICT");
  assertReconciledDocumentSemanticAudit(context?.documentModel?.semanticIntegrity);
  assertReconciledDocumentSemanticAudit(context?.annexModel?.technicalMetadata?.semanticIntegrity);
  if (!input.pdfArtifacts?.executive || !input.pdfArtifacts?.annex || input.pdfArtifacts.parity.status !== "PASS") throw new Error("REPORT_PACKAGE_COMPLETE_PRODUCT_REQUIRED");
  const supplied = context.lineage;
  if (!supplied || !equalCanonicalSemanticValues(supplied, await buildInstitutionalPackageLineage(authorized, context))) throw new Error("REPORT_PACKAGE_LINEAGE_MISMATCH");
  const receipt=constructedServerPackages.get(input);
  if(receipt){
    if(receipt.sourceFingerprint!==authorized.sourceFingerprint||receipt.actorUid!==authorized.actor.uid||!equalCanonicalSemanticValues(receipt.lineage,supplied))throw Error('REPORT_PACKAGE_LINEAGE_MISMATCH:SERVER_RECEIPT');
    const currentScince = await admit(authorized.projectId, context.institutionalReportInput.geography);
    if(!equalCanonicalSemanticValues(currentScince,context.institutionalReportInput.scinceContext))throw Error('REPORT_PACKAGE_LINEAGE_MISMATCH:SCINCE_ADMISSION_CHANGED');
    const currentSnapshotHash=await buildInstitutionalSnapshotHash(context);
    const compact=context.annexModel?.technicalMetadata?.printProfile===COMPACT_ANNEX_PROFILE;
    if(compact&&!input.technicalDataBlob)throw Error('REPORT_TECHNICAL_DATA_REQUIRED');
    const actualHashes=await Promise.all([input.reportBlob,input.annexBlob,input.pdfArtifacts.executive,input.pdfArtifacts.annex,...(compact?[input.technicalDataBlob]:[])].map(blob=>sha256Blob(blob)));
    if(currentSnapshotHash!==receipt.snapshotHash||actualHashes.some((hash,index)=>hash!==receipt.artifactHashes[index]))throw Error('REPORT_PACKAGE_LINEAGE_MISMATCH:SERVER_PACKAGE_CHANGED');
    return currentSnapshotHash;
  }
  if(context.deliveryContract==='SINGLE_DOCUMENT_V1'||context.deliveryContract==='DUAL_DOCUMENT_V1')throw Error('REPORT_SERVER_AUTHORITY_REQUIRED');
  await releaseMemory?.();
  const payload = await enrichInstitutionalPayloadWithCrimeIncidenceVisuals({ ...authorized.project,
    projectId: authorized.projectId, expedienteId: authorized.projectId, personaPerfiladora: authorized.project.createdBy || authorized.actor.displayName });
  const expected = authorized.reportScope
    ?rebuildSelectedInstitutionalModels(payload,authorized.project.nombre||'Expediente',input.generatedAt,authorized.project.numeroExpediente)
    :await buildInstitutionalGenerationModels(payload, authorized.project.nombre || authorized.project.name || "Expediente", authorized.project.numeroExpediente, authorized.actor, input.generatedAt,admit);
  await releaseMemory?.();
  const same = (a: unknown, b: unknown, code: string) => { if (!equalCanonicalSemanticValues(a, b)) throw new Error(`REPORT_PACKAGE_LINEAGE_MISMATCH:${code}`); };
  diagnosticStage?.('PACKAGE_LINEAGE_INPUT_COMPARISON');
  same(expected.institutionalReportInput, context.institutionalReportInput, "P2_INPUT");
  await releaseMemory?.();
  diagnosticStage?.('PACKAGE_LINEAGE_VALIDATION');
  same(expected.executiveModel, context.executiveModel, "P4_MODEL");
  await releaseMemory?.();
  same(expected.principalTerritorialMapSpec, context.principalTerritorialMapSpec, "P3_MAP");
  await releaseMemory?.();
  expected.documentModel.visualPlacements = expected.documentModel.visualPlacements.map(placement => ({ ...placement,
    ...(context.documentModel.visualPlacements.find((item: any) => item.visualId === placement.visualId)?.assetState !== undefined
      ? { assetState: context.visualAssetsById[placement.visualId]?.data?.byteLength ? "ASSET_RENDERED" : "ASSET_MISSING" } : {}) }));
  expected.documentModel.semanticIntegrity = reconcileMaterializedDocument(expected.documentModel, context.visualAssetsById);
  const report = await packRenderedDocument(() => {
    const rendered = renderExecutiveGeointWordDocument(expected.documentModel, { visualAssetsById: context.visualAssetsById, institutionalLogos: context.institutionalLogos });
    expected.documentModel.semanticIntegrity = reconcileDocumentSemanticAudit(expected.documentModel.semanticIntegrity!, rendered.renderAudit, expected.documentModel.sections, expected.documentModel.visualPlacements);
    return rendered;
  },authorized.project.documentGovernance,'Informe institucional',context.documentEmblems);
  await releaseMemory?.();
  same(expected.documentModel, context.documentModel, "P5_DOCUMENT");
  await releaseMemory?.();
  const audit = expected.principalTerritorialMapSpec?.denueRenderAudit;
  const annex = buildExecutiveGeointTechnicalAnnexModel(expected.institutionalReportInput, expected.executiveModel, expected.visualComposition, expected.documentModel, {
    denueContextualSummary: audit ? { contextualUniverseCount: audit.denueAvailableCount, contextualDisplayedCount: audit.denueRenderedCount,
      selectionPolicy: audit.displayPolicy, methodology: "B.4/B.5 governed contextual cartography", limitations: audit.disclosures,
      sourceReferences: audit.sourceReferences, traceabilityIds: audit.traceabilityIds } : null });
  same(annex, context.annexModel, "P5_ANNEX");
  await releaseMemory?.();
  const annexRender = await packRenderedDocument(() => renderExecutiveGeointTechnicalAnnexWordDocument(annex, { visualAssetsById: context.visualAssetsById, institutionalLogos: context.institutionalLogos }),authorized.project.documentGovernance,'Anexo técnico',context.documentEmblems);
  await releaseMemory?.();
  for (const [blob, rendered, model, kind] of [[input.reportBlob, report, expected.documentModel, "EXECUTIVE_REPORT"], [input.annexBlob, annexRender, annex, "TECHNICAL_ANNEX"]] as const) {
    const actualBytes = new Uint8Array(await blob.arrayBuffer());
    const expectedBytes = rendered.bytes;
    await assertInstitutionalDocxPhysicalParity(actualBytes, expectedBytes);
    await releaseMemory?.();
    const pdf = await renderInstitutionalPdfFromDocx(actualBytes, { kind, projectId: authorized.projectId, numeroExpediente: input.numeroExpediente,...(authorized.project.documentGovernance?{documentGovernance:authorized.project.documentGovernance}:{}),
      documentModel: model, semanticIntegrity: expected.documentModel.semanticIntegrity,
      requiredVisualIds: kind === "EXECUTIVE_REPORT" ? expected.documentModel.semanticIntegrity!.requiredVisualIds : institutionalAnnexRequiredVisualIds(annex, expected.documentModel.semanticIntegrity!.requiredVisualIds),
      renderedVisualIds: rendered.audit.renderedVisualIds, missingVisualAssetIds: rendered.audit.missingVisualAssetIds,
      state: "GENERATED", certified: false, published: false });
    if (await sha256Blob(kind === "EXECUTIVE_REPORT" ? input.pdfArtifacts.executive : input.pdfArtifacts.annex) !== pdf.parity.pdfSha256) throw new Error("REPORT_PACKAGE_LINEAGE_MISMATCH:P6_PDF_BYTES");
    await releaseMemory?.();
  }
}

/** Only packed bytes and the small render audit escape this scope, so Word trees can be collected before PDF work. */
async function packRenderedDocument<T>(render:()=>{document:Parameters<typeof Packer.toBuffer>[0];renderAudit:T},governance?:DocumentGovernance,title='Informe institucional',emblems?:DocumentEmblems,stampOnly=false,technicalBacking?:unknown,originals:DocumentaryOriginal[]=[]) {
  const rendered=render();
  let bytes=await Packer.toBuffer(rendered.document);
  if(governance){assertDocumentGovernance(governance);if(!emblems)throw Error('DOCUMENT_EMBLEM_UNAVAILABLE');bytes=Buffer.from(await governDocx(new Uint8Array(bytes),governance,title,emblems,false,stampOnly));}
  const backing=technicalBacking?await createInstitutionalTechnicalBacking(technicalBacking,originals):undefined;
  if(backing)bytes=Buffer.from(await embedInstitutionalTechnicalBacking(new Uint8Array(bytes),technicalBacking,backing));
  return {bytes,audit:rendered.renderAudit,backing};
}

export type ReportPackageBuildStage = 'VISUALS_HYDRATED' | 'AUDIT_RECONCILED' | 'REPORT_RENDERED' | 'ANNEX_MODELED' | 'ANNEX_RENDERED' | 'REPORT_DOCX_READY' | 'ANNEX_DOCX_READY' | 'EXECUTIVE_PDF_READY' | 'ANNEX_PDF_READY' | 'LINEAGE_READY';

/** Same generation/models/renderers as historical packages; caller supplies only an authorized source. */
export async function rebuildAuthorizedInstitutionalPackage(source:AuthorizedInstitutionalReportSource,
  overrides:{originals?:typeof materializeDocumentaryOriginals;charts?:(annex:ExecutiveGeointTechnicalAnnexModel,assets:Record<string,any>)=>Promise<void>;models?:(payload:any,generatedAt:string)=>Promise<any>;visuals?:(models:any,generatedAt:string)=>Promise<any>;now?:()=>string;admit?:ScinceAdmission;diagnosticStage?:(stage:ReportPackageBuildStage)=>void;releaseMemory?:()=>Promise<void>;documentEmblems?:DocumentEmblems}={}) {
  if(typeof window!=='undefined' || source.action!=='GENERATE_REPORT')throw new Error('REPORT_SERVER_AUTHORITY_REQUIRED');
  if(!overrides.visuals || (!overrides.models && !overrides.admit))throw new Error('REPORT_SERVER_DEPENDENCIES_REQUIRED');
  const trace=(stage:ReportPackageBuildStage)=>{try{overrides.diagnosticStage?.(stage);}catch{/* Diagnostics do not affect generation. */}};
  const generatedAt=(overrides.now ?? (()=>new Date().toISOString()))();
  const payload=await enrichInstitutionalPayloadWithCrimeIncidenceVisuals({...source.project,projectId:source.projectId,expedienteId:source.projectId,
    personaPerfiladora:source.project.createdBy || source.actor.displayName,sourceAuthority:{projectId:source.projectId,sourceFingerprint:source.sourceFingerprint,action:source.action}});
  const models=overrides.models ? await overrides.models(payload,generatedAt) : await buildInstitutionalGenerationModels(payload,
    source.project.nombre || source.project.name || 'Expediente',source.project.numeroExpediente,source.actor,generatedAt,overrides.admit);
  if(models.projectId!==source.projectId)throw new Error('REPORT_PACKAGE_IDENTITY_CONFLICT');
  const compact=source.project.iaAnalysis?.scinceCanonicalSnapshot?.schemaVersion==='SCINCE_COMPACT_SNAPSHOT_V2';
  if(compact && (models.institutionalReportInput.scinceContext?.publicationStatus!=='PUBLISHABLE' || !models.institutionalReportInput.scinceContext.compactVerification))
    throw new Error('SCINCE_COMPACT_REPORT_REJECTED');
  const visual=await overrides.visuals(models,generatedAt);trace('VISUALS_HYDRATED');
  const context:any={...models,...visual,sourceAuthority:payload.sourceAuthority,...(source.project.documentGovernance?{documentGovernance:source.project.documentGovernance,documentEmblems:overrides.documentEmblems}:{})};
  context.documentModel.visualPlacements=context.documentModel.visualPlacements.map((p:any)=>({...p,assetState:context.visualAssetsById[p.visualId]?.data?'ASSET_RENDERED':'ASSET_MISSING'}));
  context.documentModel.semanticIntegrity=reconcileMaterializedDocument(context.documentModel,context.visualAssetsById);trace('AUDIT_RECONCILED');
  const dual=source.project.documentGovernance?.module==='Per'&&!source.reportScope;
  const documentaryItems=dual?models.institutionalReportInput.documentaryInventory??[]:[];
  if(documentaryItems.some((item:import('@/utils/reportDocumentaryInventory').ReportDocumentaryItem)=>item.collection!=='photos')&&!overrides.originals)throw Error('REPORT_SERVER_ORIGINALS_DEPENDENCY_REQUIRED');
  const originals=dual&&overrides.originals?await overrides.originals(documentaryItems,source.projectId):[];
  if(dual&&!overrides.models&&!context.documentModel.technicalMetadata.automaticProductBinding)throw Error('AUTOMATIC_PRODUCT_REQUIRED');
  const binding=context.documentModel.technicalMetadata.automaticProductBinding??context.documentModel.technicalMetadata.analyticalCycleBinding;
  const technicalPresentationGovernance=binding?{...source.project.documentGovernance,handlingCode:binding.technicalHandlingCode,handlingAudience:'Custodia técnica interna'}:source.project.documentGovernance;
  const presentationGovernance=binding?{...source.project.documentGovernance,handlingCode:binding.handlingCode,handlingAudience:binding.audience}:source.project.documentGovernance;
  const unified=!!source.project.documentGovernance&&source.project.documentGovernance.module!=='Pan'&&!source.reportScope&&!dual;
  if(unified||dual)context.documentModel.technicalMetadata.editorialContract='INSTITUTIONAL_CHAPTERS_V5';
  const audit=context.principalTerritorialMapSpec?.denueRenderAudit;
  const annex=buildExecutiveGeointTechnicalAnnexModel(context.institutionalReportInput,context.executiveModel,context.visualComposition,context.documentModel,{
    denueContextualSummary:audit?{contextualUniverseCount:audit.denueAvailableCount,contextualDisplayedCount:audit.denueRenderedCount,
      selectionPolicy:audit.displayPolicy,methodology:'B.4/B.5 governed contextual cartography',limitations:audit.disclosures,sourceReferences:audit.sourceReferences,traceabilityIds:audit.traceabilityIds}:null});
  if(dual&&source.project.serverCanonicalCycle){annex.technicalMetadata.acceptedCanonicalAnalyticalBacking=structuredClone(source.project.serverCanonicalCycle);attachAcceptedRssReportSupport(annex,source.project.serverCanonicalCycle);}
  if(dual&&source.project.serverAutomaticProduct){annex.technicalMetadata.automaticProductBacking=structuredClone(source.project.serverAutomaticProduct);attachAutomaticRssReportSupport(annex,source.project.serverAutomaticProduct);}
  // ADR-PERF-00: a decision product and a separate complete technical backing.
  // Preserve the full model before projecting A; never discard source material.
  if(dual){context.deliveryContract='DUAL_DOCUMENT_V1';annex.technicalMetadata.printProfile=COMPACT_ANNEX_PROFILE;annex.technicalMetadata.completeSourceDocumentModel=context.documentModel;annex.technicalMetadata.executiveCharts=executiveDescriptiveCharts(annex.sections.flatMap(s=>s.charts??[]));}
  context.annexModel=annex;if(annex.sections.some(section=>section.charts?.length)){if(!overrides.charts)throw Error('REPORT_SERVER_CHART_DEPENDENCY_REQUIRED');await overrides.charts(annex,context.visualAssetsById);}trace('ANNEX_MODELED');
  if(dual){
    if(annex.technicalMetadata.executiveCharts?.length){
      if(!overrides.charts)throw Error('REPORT_SERVER_CHART_DEPENDENCY_REQUIRED');
      await overrides.charts({...annex,sections:[{...annex.sections[0],charts:annex.technicalMetadata.executiveCharts}]},context.visualAssetsById);
    }
    const fields:Array<{field:'photograph'|'chart';itemId:string;code:'ASSET_UNAVAILABLE'}>=[];
    for(const section of annex.sections){
      if(['documentary-captures','field-photographs','street-view','temporal-comparisons'].includes(section.sectionId))for(const record of section.records)if((record.visualReference||section.sectionId==='documentary-captures')&&!context.visualAssetsById[record.recordId]?.data?.byteLength)fields.push({field:'photograph',itemId:record.recordId,code:'ASSET_UNAVAILABLE'});
      for(const chart of section.charts??[])if(!context.visualAssetsById[chart.visualId]?.data?.byteLength)fields.push({field:'chart',itemId:chart.visualId,code:'ASSET_UNAVAILABLE'});
    }
    if(fields.length)throw new InstitutionalReportVisualCoverageError(fields);
    const complete=context.documentModel,{model,selection}=projectOperationalExecutive(complete,context.visualAssetsById,annex);
    context.documentModel=model;annex.technicalMetadata.operationalSelection=selection;
    annex.sections.find(s=>s.sectionId==='sources-limitations')?.content.push('El respaldo exportado reserva credenciales y tokens de descarga. Las fuentes originales permanecen en su custodia; las imágenes y los datos analíticos se conservan.');
    annex.sections.find(s=>s.sectionId==='technical-traceability')?.tables.push({headers:['Referencia ejecutiva','Apartado de origen','Párrafo íntegro en respaldo'],rows:operationalBackingReferences(complete,selection)});
    annex.technicalMetadata.reservedSections=canonicalSemanticValue(annex.sections);
  }
  if(unified)context.deliveryContract='SINGLE_DOCUMENT_V1';
  const supplement=unified?renderExecutiveGeointTechnicalAnnexWordDocument(annex,{visualAssetsById:context.visualAssetsById,institutionalLogos:context.institutionalLogos,integrated:true,editorialRevision:'V5',alreadyRenderedVisualIds:['principal-territorial-map','scince-cover-territorial-map'].filter(id=>context.visualAssetsById[id]?.data?.byteLength),alreadyCoveredContent:context.documentModel.sections.flatMap((s:any)=>s.content)}):null;
  const reportPacked=await packRenderedDocument(()=>{
    const rendered=renderExecutiveGeointWordDocument(context.documentModel,{visualAssetsById:context.visualAssetsById,institutionalLogos:context.institutionalLogos,...((unified||dual)?{chapterLayout:dual?'DOCTRINAL_V1' as const:'V3' as const,documentGovernance:presentationGovernance,documentEmblems:context.documentEmblems}:{}),...(supplement?{supplementary:{children:supplement.children,sections:supplement.sectionChildren,...supplement.renderAudit}}:{})});trace('REPORT_RENDERED');
    context.documentModel.semanticIntegrity=reconcileDocumentSemanticAudit(context.documentModel.semanticIntegrity,rendered.renderAudit,context.documentModel.sections,context.documentModel.visualPlacements);
    assertReconciledDocumentSemanticAudit(context.documentModel.semanticIntegrity);return rendered;
  },presentationGovernance,'Informe institucional',overrides.documentEmblems,unified||dual);
  const reportBlob=new Blob([new Uint8Array(reportPacked.bytes)],{type:'application/vnd.openxmlformats-officedocument.wordprocessingml.document'});
  trace('REPORT_DOCX_READY');await overrides.releaseMemory?.();
  const annexPacked=unified?reportPacked:await packRenderedDocument(()=>{
    const rendered=renderExecutiveGeointTechnicalAnnexWordDocument(annex,{visualAssetsById:context.visualAssetsById,institutionalLogos:context.institutionalLogos,...(dual?{printProfile:COMPACT_ANNEX_PROFILE,externalCover:true}:{})});
    assertReconciledDocumentSemanticAudit(annex.technicalMetadata.semanticIntegrity);return rendered;
  },technicalPresentationGovernance,'Anexo técnico',overrides.documentEmblems,false,dual?annex:undefined,originals);
  const annexBlob=unified?reportBlob:new Blob([new Uint8Array(annexPacked.bytes)],{type:reportBlob.type});trace('ANNEX_DOCX_READY');await overrides.releaseMemory?.();
  const common={projectId:source.projectId,numeroExpediente:source.project.numeroExpediente,semanticIntegrity:context.documentModel.semanticIntegrity,...(source.project.documentGovernance?{documentGovernance:presentationGovernance}:{}),
    state:'GENERATED' as const,certified:false as const,published:false as const};
  const executive=await renderInstitutionalPdfFromDocx(new Uint8Array(await reportBlob.arrayBuffer()),{...common,kind:'EXECUTIVE_REPORT',documentModel:context.documentModel,...(unified?{integratedDocument:true,dataAppendixModel:annex}:{}),
    requiredVisualIds:unified?[...new Set([...context.documentModel.semanticIntegrity.requiredVisualIds,...institutionalAnnexRequiredVisualIds(annex,context.documentModel.semanticIntegrity.requiredVisualIds)])]:context.documentModel.semanticIntegrity.requiredVisualIds,renderedVisualIds:reportPacked.audit.renderedVisualIds,missingVisualAssetIds:reportPacked.audit.missingVisualAssetIds});
  await overrides.releaseMemory?.();
  trace('EXECUTIVE_PDF_READY');
  const technical=unified?executive:await renderInstitutionalPdfFromDocx(new Uint8Array(await annexBlob.arrayBuffer()),{...common,documentGovernance:technicalPresentationGovernance,kind:'TECHNICAL_ANNEX',documentModel:annex,semanticIntegrity:annex.technicalMetadata.semanticIntegrity,
    requiredVisualIds:institutionalAnnexRequiredVisualIds(annex,context.documentModel.semanticIntegrity.requiredVisualIds),renderedVisualIds:annexPacked.audit.renderedVisualIds,missingVisualAssetIds:annexPacked.audit.missingVisualAssetIds});
  await overrides.releaseMemory?.();
  trace('ANNEX_PDF_READY');
  context.lineage=await buildInstitutionalPackageLineage(source,context);trace('LINEAGE_READY');
  const technicalDataBlob=dual&&annexPacked.backing?new Blob([new Uint8Array(annexPacked.backing)],{type:'application/zip'}):undefined;
  const built={projectId:source.projectId,numeroExpediente:source.project.numeroExpediente,generatedAt,generatedBy:source.actor,generationContext:context,reportBlob,annexBlob,...(technicalDataBlob?{technicalDataBlob}:{}),
    pdfArtifacts:{executive:executive.blob,annex:technical.blob,parity:{status:'PASS' as const,sourceDocxHashes:[executive.parity.sourceDocxSha256,technical.parity.sourceDocxSha256]}}};
  if(!overrides.models){constructedServerPackages.set(built,{snapshotHash:await buildInstitutionalSnapshotHash(context),lineage:structuredClone(context.lineage),sourceFingerprint:source.sourceFingerprint,actorUid:source.actor.uid,artifactHashes:[executive.parity.sourceDocxSha256,technical.parity.sourceDocxSha256,executive.parity.pdfSha256,technical.parity.pdfSha256,...(technicalDataBlob?[await sha256Blob(technicalDataBlob)]:[])]});}
  return built;
}

export async function buildInstitutionalSnapshotHash(context: any): Promise<string> {
  const visualAssets = await Promise.all(Object.entries(context.visualAssetsById || {}).map(async ([id, asset]: [string, any]) => {
    const binary = toExactArrayBuffer(asset?.data);
    return {
      id,
      width: asset?.width ?? null,
      height: asset?.height ?? null,
      type: asset?.type ?? null,
      sha256: binary ? `sha256:${await sha256Bytes(binary)}` : null,
    };
  }));
  const canonical = {
    ...(context.documentGovernance?{documentGovernance:context.documentGovernance}:{}),
    ...(context.deliveryContract?{deliveryContract:context.deliveryContract,annexModel:context.annexModel}:{}),
    sourceAuthority: context.sourceAuthority,
    institutionalReportInput: context.institutionalReportInput,
    generatedAt: context.generatedAt,
    executiveModel: context.executiveModel,
    visualComposition: context.visualComposition,
    documentModel: context.documentModel,
    ...(context.principalTerritorialMapSpec ? { principalTerritorialMapSpec: context.principalTerritorialMapSpec } : {}),
    visualAssets: visualAssets.sort((a, b) => a.id.localeCompare(b.id)),
  };
  return buildInstitutionalContractFingerprint(canonical);
}

export async function buildInstitutionalMapSpecHash(mapSpec: unknown): Promise<string | null> {
  if (!mapSpec) return null;
  return buildInstitutionalContractFingerprint(mapSpec);
}

export function createInstitutionalReportPackageId(): string {
  return crypto.randomUUID();
}

export function buildVersionedReportPackageFilenames(numeroExpediente: string, version: number) {
  const safeNumber = sanitizeExpedienteFilePart(numeroExpediente, "NO_ASIGNADO");
  if(/^[A-Z]{2,8}-\d{6}-\d{2,}-(?:Min|Per|Pan|Inu|Geo)$/.test(numeroExpediente))return {executiveReport:`${safeNumber}-v.${version}-informe.docx`,technicalAnnex:`${safeNumber}-v.${version}-anexo.docx`,executivePdf:`${safeNumber}-v.${version}-informe.pdf`,technicalAnnexPdf:`${safeNumber}-v.${version}-anexo.pdf`};
  return {
    executiveReport: `${safeNumber}_INFORME_v${version}.docx`,
    technicalAnnex: `${safeNumber}_ANEXO_TECNICO_v${version}.docx`,
    executivePdf: `${safeNumber}_INFORME_v${version}.pdf`,
    technicalAnnexPdf: `${safeNumber}_ANEXO_TECNICO_v${version}.pdf`,
  };
}

function resolveActor(user: any): InstitutionalReportPackageActor {
  const uid = String(user?.uid ?? user?.id ?? "").trim();
  if (!uid) throw new Error("REPORT_PACKAGE_ACTOR_REQUIRED");
  return {
    uid,
    displayName: user?.displayName || user?.name || user?.username || null,
    email: user?.email || null,
  };
}

export class InstitutionalReportPackageService {
  constructor(
    private readonly repository: InstitutionalReportPackageRepository = new FirestoreInstitutionalReportPackageRepository(),
    private readonly storage: InstitutionalReportPackageStorage = new FirebaseInstitutionalReportPackageStorage(),
    private readonly now: () => string = () => new Date().toISOString(),
    private readonly authorizeGeneration: (projectId: string) => Promise<AuthorizedInstitutionalReportSource> = getAuthorizedInstitutionalReportSource,
    private readonly scinceAdmission:ScinceAdmission=getScinceDocumentContext,
    private readonly diagnosticStage?:PackageDiagnostic,
    private readonly releaseMemory?:()=>Promise<void>
  ) {}

  async persistGeneratedPackage(input: {
    packageId?: string;
    projectId: string;
    numeroExpediente: string;
    generatedAt: string;
    generatedBy: any;
    generationContext: any;
    reportBlob: Blob;
    annexBlob: Blob;
    technicalDataBlob?:Blob;
    pdfArtifacts?: { executive: Blob | null; annex: Blob | null; parity: { status: "PASS" | "FAILED"; sourceDocxHashes: string[]; reason?: string } };
  }): Promise<InstitutionalReportPackageManifest> {
    // Legacy packages may continue to use SINGLE_DOCUMENT_V1. A V1 analysis reference
    // cannot be attached to those bytes without a separately accepted doctrinal edition.
    if (input.generationContext?.analysisV1Ref !== undefined || input.generationContext?.wa5V1AnalysisRef !== undefined) {
      throw Error('REPORT_WA5_V1_RENDERER_NOT_CONNECTED');
    }
    if (typeof window !== "undefined" && this.repository instanceof FirestoreInstitutionalReportPackageRepository && this.storage instanceof FirebaseInstitutionalReportPackageStorage) {
      return invokeInstitutionalReportBoundary("GENERATE", input);
    }
    const stage:PackageDiagnostic=value=>{try{this.diagnosticStage?.(value);}catch{/* Diagnostics cannot affect package generation. */}};
    stage('PACKAGE_RESERVATION');
    const packageId = input.packageId || createInstitutionalReportPackageId();
    let validatedSnapshotHash:string|undefined;
    const actor = await runReportPackageStage("RESOLVE_ACTOR", async () => {
      stage('PACKAGE_REAUTHORIZATION');
      const authorized = await this.authorizeGeneration(input.projectId);
      stage('PACKAGE_SOURCE_AUTHORITY');
      const authority = input.generationContext?.sourceAuthority;
      if (authorized.action !== "GENERATE_REPORT" || authorized.projectId !== input.projectId ||
        authority?.projectId !== input.projectId || authority?.action !== "GENERATE_REPORT" ||
        authority?.sourceFingerprint !== authorized.sourceFingerprint) throw new Error("REPORT_PACKAGE_SOURCE_AUTHORIZATION_REQUIRED");
      if (input.numeroExpediente !== authorized.project.numeroExpediente) throw new Error("REPORT_PACKAGE_IDENTITY_CONFLICT");
      stage('PACKAGE_LINEAGE_VALIDATION');
      validatedSnapshotHash=await validateInstitutionalPackageLineage(authorized, input,this.scinceAdmission,stage,this.releaseMemory);
      stage('PACKAGE_SOURCE_AUTHORITY');
      return resolveActor(authorized.actor);
    });
    stage('PACKAGE_HASHING');
    const [snapshotHash, reportHash, annexHash, mapSpecHash] = await runReportPackageStage(
      "BUILD_SNAPSHOT_HASHES",
      () => Promise.all([
        validatedSnapshotHash?Promise.resolve(validatedSnapshotHash):buildInstitutionalSnapshotHash(input.generationContext),
        sha256Blob(input.reportBlob),
        sha256Blob(input.annexBlob),
        buildInstitutionalMapSpecHash(input.generationContext.principalTerritorialMapSpec),
      ])
    );
    const createdAt = this.now();
    const pdfHashes = input.pdfArtifacts ? await Promise.all([
      input.pdfArtifacts.executive ? sha256Blob(input.pdfArtifacts.executive) : Promise.resolve(""),
      input.pdfArtifacts.annex ? sha256Blob(input.pdfArtifacts.annex) : Promise.resolve(""),
    ]) : null;
    const annexPrintProfile=input.generationContext.annexModel?.technicalMetadata?.printProfile;
    if(annexPrintProfile===COMPACT_ANNEX_PROFILE&&(!input.technicalDataBlob?.size||input.technicalDataBlob.type!=='application/zip'))throw Error('REPORT_TECHNICAL_DATA_REQUIRED');
    if(input.technicalDataBlob&&annexPrintProfile!==COMPACT_ANNEX_PROFILE)throw Error('REPORT_TECHNICAL_DATA_UNEXPECTED');
    const dataHash=input.technicalDataBlob?await sha256Blob(input.technicalDataBlob):null;
    if(input.generationContext.deliveryContract==='DUAL_DOCUMENT_V1'&&(reportHash===annexHash||pdfHashes&&pdfHashes[0]===pdfHashes[1]))throw Error('REPORT_DUAL_ARTIFACTS_MUST_DIFFER');
    if (input.pdfArtifacts?.parity.status === "PASS" && (input.pdfArtifacts.parity.sourceDocxHashes[0] !== reportHash || input.pdfArtifacts.parity.sourceDocxHashes[1] !== annexHash)) {
      throw new Error("REPORT_PACKAGE_PDF_SOURCE_HASH_MISMATCH");
    }
    stage('PACKAGE_RESERVATION');
    let manifest = await runReportPackageStage("RESERVE_PACKAGE", () =>
      this.repository.reserve(input.projectId, packageId, (version) => {
        const filenames = buildVersionedReportPackageFilenames(input.numeroExpediente, input.generationContext.documentGovernance?.version??version);
        if(input.generationContext.deliveryContract==='SINGLE_DOCUMENT_V1'){filenames.technicalAnnex=filenames.executiveReport;filenames.technicalAnnexPdf=filenames.executivePdf;}
        const root = `projects/${input.projectId}/reports/${packageId}/v${version}`;
        return {
          packageId,
          projectId: input.projectId,
          numeroExpediente: input.numeroExpediente,
          ...(input.generationContext.documentGovernance?{documentGovernance:structuredClone(input.generationContext.documentGovernance)}:{}),
          version,
          generatedAt: input.generatedAt,
          generatedBy: actor,
          state: "GENERATING",
          ...(input.generationContext.documentModel?.technicalMetadata?.editorialContract?{editorialContract:input.generationContext.documentModel.technicalMetadata.editorialContract}:{}),
          ...(input.generationContext.deliveryContract==='DUAL_DOCUMENT_V1'?{renderingContract:'DOCTRINAL_EXECUTIVE_8_12_V1' as const}:input.generationContext.documentModel?.technicalMetadata?.editorialContract==='INSTITUTIONAL_CHAPTERS_V5'?{renderingContract:'DECISION_SUMMARY_V2' as const}:{}),
          ...(input.generationContext.deliveryContract?{deliveryContract:input.generationContext.deliveryContract}:{}),
          ...(input.generationContext.documentModel?.technicalMetadata?.objectiveNarrativeEdition?{objectiveNarrativeEdition:input.generationContext.documentModel.technicalMetadata.objectiveNarrativeEdition}:{}),
          ...(input.generationContext.documentModel?.technicalMetadata?.analyticalCycleBinding?{analyticalCycleBinding:input.generationContext.documentModel.technicalMetadata.analyticalCycleBinding}:{}),
          ...(input.generationContext.documentModel?.technicalMetadata?.automaticProductBinding?{automaticProductBinding:input.generationContext.documentModel.technicalMetadata.automaticProductBinding}:{}),
          snapshotHash,
          ...(input.generationContext.lineage?.selectionScope?{generationScope:structuredClone(input.generationContext.lineage.selectionScope)}:{}),
          createdAt,
          updatedAt: createdAt,
          artifacts: {
            ...(dataHash&&input.technicalDataBlob?{technicalData:{kind:'TECHNICAL_DATA' as const,filename:filenames.technicalAnnex.replace(/\.docx$/,'-datos.zip'),storagePath:root+'/'+filenames.technicalAnnex.replace(/\.docx$/,'-datos.zip'),sha256:dataHash,sizeBytes:input.technicalDataBlob.size,state:'PENDING' as const}}:{}),
            executiveReport: { kind: "EXECUTIVE_REPORT", filename: filenames.executiveReport, storagePath: `${root}/${filenames.executiveReport}`, sha256: reportHash, sizeBytes: input.reportBlob.size, state: "PENDING" },
            technicalAnnex: { kind: "TECHNICAL_ANNEX", filename: filenames.technicalAnnex, storagePath: `${root}/${filenames.technicalAnnex}`, sha256: annexHash, sizeBytes: input.annexBlob.size, state: "PENDING" },
            ...(input.pdfArtifacts && pdfHashes ? {
              executivePdf: { kind: "EXECUTIVE_PDF" as const, filename: filenames.executivePdf, storagePath: `${root}/${filenames.executivePdf}`, sha256: pdfHashes[0], sizeBytes: input.pdfArtifacts.executive?.size || 0, state: input.pdfArtifacts.executive ? "PENDING" as const : "FAILED" as const },
              technicalAnnexPdf: { kind: "TECHNICAL_ANNEX_PDF" as const, filename: filenames.technicalAnnexPdf, storagePath: `${root}/${filenames.technicalAnnexPdf}`, sha256: pdfHashes[1], sizeBytes: input.pdfArtifacts.annex?.size || 0, state: input.pdfArtifacts.annex ? "PENDING" as const : "FAILED" as const },
            } : {}),
          },
          formatContract: input.pdfArtifacts ? "DOCX_PDF" : "DOCX_ONLY",
          ...(annexPrintProfile===COMPACT_ANNEX_PROFILE?{annexPrintProfile}:{}),
          ...(input.pdfArtifacts ? { pdfParity: input.pdfArtifacts.parity } : {}),
          lineage: {
            contract: input.generationContext.lineage,
            reportSnapshotId: input.generationContext.documentModel?.reportSnapshotId || input.generationContext.institutionalReportInput?.reportSnapshotId || null,
            institutionalReportInputId: input.generationContext.institutionalReportInput?.institutionalReportInputId || null,
            documentModelId: input.generationContext.documentModel?.modelId || null,
          },
          ...(mapSpecHash && input.generationContext.principalTerritorialMapSpec ? {
            cartographicSnapshot: {
              algorithmVersion: input.generationContext.principalTerritorialMapSpec.cartographicScale.algorithmVersion,
              mapSpecHash,
              geographyId: input.generationContext.principalTerritorialMapSpec.technicalMetadata.geographyId,
              geometryType: input.generationContext.principalTerritorialMapSpec.geometryType,
              center: input.generationContext.principalTerritorialMapSpec.viewport.center,
              bounds: input.generationContext.principalTerritorialMapSpec.viewport.bounds ?? null,
              zoom: input.generationContext.principalTerritorialMapSpec.viewport.zoom,
              logicalWidth: input.generationContext.principalTerritorialMapSpec.viewport.logicalWidth,
              logicalHeight: input.generationContext.principalTerritorialMapSpec.viewport.logicalHeight,
              staticMapScale: input.generationContext.principalTerritorialMapSpec.viewport.staticMapScale,
              cartographicScale: input.generationContext.principalTerritorialMapSpec.cartographicScale,
            },
          } : {}),
          failureReason: null,
        };
      })
    );

    stage('PACKAGE_IDEMPOTENCY');
    if (manifest.snapshotHash !== snapshotHash
      || manifest.artifacts.executiveReport.sha256 !== reportHash
      || manifest.artifacts.technicalAnnex.sha256 !== annexHash
      || (pdfHashes && (manifest.artifacts.executivePdf?.sha256 !== pdfHashes[0] || manifest.artifacts.technicalAnnexPdf?.sha256 !== pdfHashes[1]))
      || (dataHash&&manifest.artifacts.technicalData?.sha256!==dataHash)
      || (mapSpecHash && manifest.cartographicSnapshot?.mapSpecHash !== mapSpecHash)) {
      throw new Error("REPORT_PACKAGE_IDEMPOTENCY_CONFLICT");
    }
    if (manifest.state === "GENERATED") return manifest;

    try {
      stage('PACKAGE_DOCX_STORAGE');
      await runReportPackageStage("STORE_EXECUTIVE_REPORT", () =>
        this.storage.storeImmutable(manifest.artifacts.executiveReport.storagePath, input.reportBlob, {
          sha256: reportHash, packageId, version: manifest.version, kind: "EXECUTIVE_REPORT",
        })
      );
      stage('PACKAGE_MANIFEST_UPDATE');
      manifest = await runReportPackageStage("SAVE_EXECUTIVE_REPORT_STATE", () =>
        this.repository.saveArtifact(input.projectId, packageId, "executiveReport", { ...manifest.artifacts.executiveReport, state: "STORED" }, this.now())
      );
      stage('PACKAGE_DOCX_STORAGE');
      if(manifest.deliveryContract!=='SINGLE_DOCUMENT_V1')await runReportPackageStage("STORE_TECHNICAL_ANNEX", () =>
        this.storage.storeImmutable(manifest.artifacts.technicalAnnex.storagePath, input.annexBlob, {
          sha256: annexHash, packageId, version: manifest.version, kind: "TECHNICAL_ANNEX",
        })
      );
      stage('PACKAGE_MANIFEST_UPDATE');
      manifest = await runReportPackageStage("SAVE_TECHNICAL_ANNEX_STATE", () =>
        this.repository.saveArtifact(input.projectId, packageId, "technicalAnnex", { ...manifest.artifacts.technicalAnnex, state: "STORED" }, this.now())
      );
      if (input.pdfArtifacts) {
        stage('PACKAGE_PDF_STORAGE');
        if (input.pdfArtifacts.parity.status !== "PASS" || !input.pdfArtifacts.executive || !input.pdfArtifacts.annex) {
          throw new Error("REPORT_PACKAGE_PDF_FAILED:COMPLETE_PRODUCT_NOT_READY");
        }
        for (const [key, blob] of [["executivePdf", input.pdfArtifacts.executive], ["technicalAnnexPdf", input.pdfArtifacts.annex]] as const) {
          stage('PACKAGE_PDF_STORAGE');
          const artifact = manifest.artifacts[key]!;
          if(key!=='technicalAnnexPdf'||manifest.deliveryContract!=='SINGLE_DOCUMENT_V1')await this.storage.storeImmutable(artifact.storagePath, blob, { sha256: artifact.sha256, packageId, version: manifest.version, kind: artifact.kind });
          stage('PACKAGE_MANIFEST_UPDATE');
          manifest = await this.repository.saveArtifact(input.projectId, packageId, key, { ...artifact, state: "STORED" }, this.now());
        }
      }
      if(input.technicalDataBlob){
        const artifact=manifest.artifacts.technicalData!;
        await this.storage.storeImmutable(artifact.storagePath,input.technicalDataBlob,{sha256:artifact.sha256,packageId,version:manifest.version,kind:'TECHNICAL_DATA'});
        manifest=await this.repository.saveArtifact(input.projectId,packageId,'technicalData',{...artifact,state:'STORED'},this.now());
      }
      stage('PACKAGE_FINALIZATION');
      return await runReportPackageStage("MARK_GENERATED", () =>
        this.repository.markGenerated(input.projectId, packageId, this.now())
      );
    } catch (error) {
      for (const key of ["executivePdf", "technicalAnnexPdf", "technicalData"] as const) {
        const artifact = manifest.artifacts[key];
        if (artifact?.state === "PENDING") {
          try { manifest = await this.repository.saveArtifact(input.projectId, packageId, key, { ...artifact, state: "FAILED" }, this.now()); }
          catch { /* The primary failure remains authoritative. */ }
        }
      }
      const primaryError = error instanceof ReportPackageStageError
        ? error
        : toStageError("MARK_GENERATED", error);
      console.info("[REPORT PACKAGE] stage=MARK_FAILED status=START");
      try {
        await this.repository.markFailed(input.projectId, packageId, primaryError.message, this.now());
        console.info("[REPORT PACKAGE] stage=MARK_FAILED status=OK");
      } catch (markFailedError) {
        logStageError(toStageError("MARK_FAILED", markFailedError), true);
      }
      throw primaryError;
    }
  }

  listPackages(projectId: string) {
    return this.repository.list(projectId);
  }

  async downloadArtifact(projectId:string,packageId:string,format:'PDF'|'WORD') {
    if(format!=='PDF'&&format!=='WORD')throw Error('REPORT_DOWNLOAD_FORMAT_INVALID');
    const manifest=await this.repository.get(projectId,packageId);
    if(!manifest||!isCompleteInstitutionalReportPackage(manifest))throw Error('REPORT_PACKAGE_COMPLETE_PRODUCT_REQUIRED');
    const artifact=format==='PDF'?manifest.artifacts.executivePdf!:manifest.artifacts.executiveReport;
    const blob=await this.storage.get(artifact.storagePath);
    if(blob.size!==artifact.sizeBytes||await sha256Blob(blob)!==artifact.sha256)throw Error('REPORT_PACKAGE_INTEGRITY_VIOLATION');
    return {manifest,artifact,blob};
  }

  async downloadPackage(projectId: string, packageId: string) {
    const manifest = await this.repository.get(projectId, packageId);
    if (!manifest) throw new Error("REPORT_PACKAGE_NOT_FOUND");
    if (manifest.state !== "GENERATED" && manifest.state !== "CERTIFIED" && manifest.state !== "PUBLISHED") {
      throw new Error("REPORT_PACKAGE_NOT_DOWNLOADABLE");
    }
    const [executiveReport, technicalAnnex] = await Promise.all([
      runReportPackageStage("DOWNLOAD_EXECUTIVE", () => this.storage.get(manifest.artifacts.executiveReport.storagePath)),
      runReportPackageStage("DOWNLOAD_TECHNICAL_ANNEX", () => this.storage.get(manifest.artifacts.technicalAnnex.storagePath)),
    ]);
    await runReportPackageStage("VERIFY_DOWNLOAD_HASHES", async () => {
      const [executiveReportHash, technicalAnnexHash] = await Promise.all([
        sha256Blob(executiveReport),
        sha256Blob(technicalAnnex),
      ]);
      if (executiveReportHash !== manifest.artifacts.executiveReport.sha256
        || technicalAnnexHash !== manifest.artifacts.technicalAnnex.sha256) {
        throw new Error("REPORT_PACKAGE_INTEGRITY_VIOLATION");
      }
    });
    if (manifest.formatContract !== "DOCX_PDF") return { manifest, executiveReport, technicalAnnex };
    if (!isCompleteInstitutionalReportPackage(manifest)) throw new Error("REPORT_PACKAGE_COMPLETE_PRODUCT_REQUIRED");
    const executivePdf = await this.storage.get(manifest.artifacts.executivePdf!.storagePath);
    const technicalAnnexPdf = await this.storage.get(manifest.artifacts.technicalAnnexPdf!.storagePath);
    const pdfHashes = await Promise.all([sha256Blob(executivePdf), sha256Blob(technicalAnnexPdf)]);
    if (pdfHashes[0] !== manifest.artifacts.executivePdf!.sha256 || pdfHashes[1] !== manifest.artifacts.technicalAnnexPdf!.sha256) {
      throw new Error("REPORT_PACKAGE_INTEGRITY_VIOLATION");
    }
    return { manifest, executiveReport, technicalAnnex, executivePdf, technicalAnnexPdf };
  }
}

export function isCompleteInstitutionalReportPackage(manifest: InstitutionalReportPackageManifest): boolean {
  if(manifest.annexPrintProfile!==undefined&&manifest.annexPrintProfile!==COMPACT_ANNEX_PROFILE)return false;
  if(manifest.annexPrintProfile===COMPACT_ANNEX_PROFILE){
    const data=manifest.artifacts.technicalData;
    if(manifest.deliveryContract!=='DUAL_DOCUMENT_V1'||!data||data.kind!=='TECHNICAL_DATA'||data.state!=='STORED'||data.sizeBytes<=0||!/^sha256:[a-f0-9]{64}$/i.test(data.sha256)||!data.filename.endsWith('.zip')||Object.entries(manifest.artifacts).some(([key,artifact])=>key!=='technicalData'&&(artifact.storagePath===data.storagePath||artifact.filename===data.filename)))return false;
  }
  if(manifest.deliveryContract!==undefined&&!['SINGLE_DOCUMENT_V1','DUAL_DOCUMENT_V1'].includes(manifest.deliveryContract))return false;
  if(manifest.analyticalCycleBinding){const b=manifest.analyticalCycleBinding;if(b.schema!=='CANONICAL_CYCLE_DOCUMENT_BINDING_V1'||!Number.isSafeInteger(b.version)||b.version<1||!b.cycleId||!/^[a-f0-9]{64}$/.test(b.outputHash)||!/^[a-f0-9]{64}$/.test(b.inputFingerprint)||!b.acceptedBy||!Number.isFinite(Date.parse(b.acceptedAt))||![1,2,3,4,5].includes(b.handlingCode)||![4,5].includes(b.technicalHandlingCode))return false;}
  if(manifest.automaticProductBinding){const b=manifest.automaticProductBinding;if(b.schema!=='PERFILADOR_SIX_STAGE_PRODUCT_V1'||b.projectId!==manifest.projectId||!/^[a-f0-9]{64}$/.test(b.productId)||!/^[a-f0-9]{64}$/.test(b.outputHash)||!/^[a-f0-9]{64}$/.test(b.inputFingerprint)||!Number.isFinite(Date.parse(b.generatedAt))||![1,2,3,4,5].includes(b.handlingCode)||![4,5].includes(b.technicalHandlingCode))return false;}
  if(manifest.deliveryContract==='SINGLE_DOCUMENT_V1'){
    const a=manifest.artifacts,b=a.executiveReport,c=a.technicalAnnex,p=a.executivePdf,q=a.technicalAnnexPdf;
    if(!c||!p||!q||b.storagePath!==c.storagePath||b.filename!==c.filename||b.sha256!==c.sha256||b.sizeBytes!==c.sizeBytes||p.storagePath!==q.storagePath||p.filename!==q.filename||p.sha256!==q.sha256||p.sizeBytes!==q.sizeBytes)return false;
  }
  if(manifest.deliveryContract==='DUAL_DOCUMENT_V1'){
    const a=manifest.artifacts,rows=[a.executiveReport,a.technicalAnnex,a.executivePdf,a.technicalAnnexPdf];
    if(rows.some(r=>!r)||new Set(rows.map(r=>r!.storagePath)).size!==4||new Set(rows.map(r=>r!.filename)).size!==4
      ||a.executiveReport.sha256===a.technicalAnnex.sha256||a.executivePdf!.sha256===a.technicalAnnexPdf!.sha256)return false;
  }
  return manifest.formatContract === "DOCX_PDF" && ["GENERATED", "CERTIFIED", "PUBLISHED"].includes(manifest.state)
    && manifest.pdfParity?.status === "PASS"
    && ["executiveReport", "technicalAnnex", "executivePdf", "technicalAnnexPdf"].every(key => {
      const artifact = manifest.artifacts[key as InstitutionalReportArtifactKey];
      return artifact?.state === "STORED" && /^sha256:[a-f0-9]{64}$/i.test(artifact.sha256) && artifact.sizeBytes > 0;
    })
    && manifest.pdfParity.sourceDocxHashes[0] === manifest.artifacts.executiveReport.sha256
    && manifest.pdfParity.sourceDocxHashes[1] === manifest.artifacts.technicalAnnex.sha256;
}

export const institutionalReportPackageService = new InstitutionalReportPackageService();
