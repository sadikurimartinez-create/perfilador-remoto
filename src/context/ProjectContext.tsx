"use client";
import {preservePhotoContextDrafts,photoReviewContext} from '@/utils/institutionalEvidenceReview';
import type {AnalysisObjective} from "@/types/analysisObjective";
import {readAnalysisObjective} from "@/services/analysisObjectiveClient";
import {additionalEvidenceContext,validateEvidenceReferenceLocation,sameEvidenceReferenceLocation,type EvidenceReferenceLocation} from '@/utils/additionalEvidenceIntake';
import {mergeConfirmedPhotoReview} from '@/utils/institutionalEvidenceReview';
import { spatialCorridorReferenceMapper } from "@/utils/linearSpatialPath";
import { geographicEvidenceRole, sortGeographicEvidence, photoResourceCollection, geographicEvidenceCoordinates } from "@/utils/geographicEvidencePresentation";
import { isStorageBillingDisabled, storageBillingError } from "@/utils/firebaseStorageFailure";
import { insertExpedienteNode, replaceExpedienteNode } from "@/utils/expedienteGeographyEditing";
import { planExpedienteImageDeletion } from "@/utils/expedienteImageDeletion";
import { replacementImagePoint, validExpedienteReplacement, type ExpedienteImageInput } from "@/utils/expedienteImageInput";
import { persistInstitutionalSweep } from "@/lib/institutionalSweepActions";
import { mutateInstitutionalLifecycle, restoreInstitutionalTrash } from "@/lib/institutionalLifecycleActions";
import { canWriteInstitutionalProject, prepareInstitutionalProjectRead, readInstitutionalCollection } from "@/lib/institutionalCollectionActions";
import { appendInstitutionalOperationalAudit } from "@/lib/institutionalAuditActions";
import { processPerfiladorAttachment } from "@/lib/perfiladorAttachmentActions";
import type { PerfiladorAttachmentAnalysis } from "@/utils/perfiladorAttachmentAnalysis";
/* eslint-disable @typescript-eslint/no-explicit-any */
import { reserveInstitutionalProjectCreation, completeInstitutionalProjectCreation } from "@/lib/institutionalProjectCreationActions";
import type { DatosGobMxResult } from "@/lib/datosGobMx";
import { ImageDeletionGovernanceService } from "@/utils/imageDeletionGovernanceService";
import { EvidenceRelationship } from "@/utils/evidenceRelationshipEngine";
import type { TerritorialEvidenceReference } from "@/utils/territorialEvidenceReference";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type ReactNode
} from "react";
import { doc, getDoc, setDoc, collection, addDoc, updateDoc, increment, query, orderBy, where, getDocs, deleteDoc, runTransaction } from "firebase/firestore";
import { getStorage, ref, uploadBytes, getDownloadURL, getMetadata, deleteObject } from "firebase/storage";
import { db } from "@/lib/localDb";
import { getAuthInstance, getDb } from "@/lib/firebase";
import {
  commitPreparedSweepLifecycleEventsInTransaction,
  prepareSweepLifecycleEventsInTransaction,
} from "@/services/geoint/geointSweepLifecycleEventService";
import { createStoredRawMultimodalEvidence, type MultimodalEvidenceContract } from "@/utils/multimodalEvidenceContract";
import { deriveInSituPhotoOrchestrationItem, isExplicitInSituPhoto } from "@/services/geoint/inSituPhotoCanonicalAdapter";
import type { MultisourceOrchestrationItem } from "@/types/multisourceOrchestration";
import { createComputedFileIntegrityFromBytes, createHashUnavailableIntegrity } from "@/utils/forensicFileIntegrity";
import {
  certifyGeointSweepWithHumanApproval,
  createHumanTriggeredRunningSweepLifecycle,
  isActiveGeointSweepLifecycleStatus,
  markGeointSweepReadyForHumanReview,
  rejectGeointSweepWithHumanDecision,
  transitionGeointSweepLifecycle,
  type GeointSweepAnalysisStatus,
  type GeointSweepLifecycleRecord,
  type GeointSweepLifecycleStatus,
} from "@/utils/geointSweepLifecycle";
import imageCompression from "browser-image-compression";
import { connectInstitutionalFirebase } from "@/services/institutionalFirebaseClientBridge";
import { useAuth } from "@/context/AuthContext";
import { saveGeographicEntity, getGeographicEntities, deleteGeographicEntity } from "@/services/geographicEntityService";
import type { CanonicalLineageNode, LineageStatus } from "@/utils/evidenceLineage";
import {
  adaptLegacyProjectGeography,
  buildImportedProjectCanonicalGeographyPatch,
  canonicalizeConfirmedDraftGeography,
  deserializeCanonicalGeographyFromFirestore,
  serializeCanonicalGeographyForFirestore,
  type CanonicalGeographyType,
  type CanonicalProjectGeography,
  type DraftProjectGeography,
} from "@/utils/canonicalProjectGeography";
import type { AiAnalyticalOutput } from "@/utils/aiAnalysisGovernance";
import {
  adaptLegacyProjectHypothesis,
  canProceedWithInstitutionalAnalysis,
  formulateHumanHypothesis,
  reviseHumanHypothesis,
  type CanonicalProjectHypothesis,
} from "@/utils/hypothesisGovernance";
import type { InstitutionalDocumentModel } from "@/utils/institutionalDocumentAssembly";
import type { InstitutionalReportInput } from "@/utils/institutionalReportPublicationContract";
import {
  institutionalReportCertificationService,
} from "@/services/institutionalReportCertificationService";
import { institutionalReportPublicationService } from "@/services/institutionalReportPublicationService";
import { loadDenueAnalyticalWorkflow } from "@/services/denueAnalyticalWorkflowRepository";
import {loadPerfiladorDenueContext} from '@/services/perfiladorDenueContextClient';
import {encodeScinceAnalysisForStorage,decodeScinceAnalysisFromStorage} from '@/utils/scinceSnapshotStorage';
import { assignNumeroExpedienteToExistingProject } from "@/services/historicalNumeroExpedienteAssignmentService";
import {
  buildHistoricalGeographyReconciliationAuditDetails,
  persistHistoricalGeographyReconciliation,
} from "@/services/historicalGeographyReconciliationService";
import type { HistoricalGeographyReconciliation } from "@/utils/historicalGeographyReconciliation";
import type { PersistedCifaFinding, PersistedDenuePoi } from "@/utils/institutionalStructuredPersistence";
import type { DenueAnalyticalRelation } from "@/utils/denueAnalyticalRelation";
import type { DenueAnalyticalReviewLedger } from "@/utils/denueAnalyticalReviewLedger";
import type {
  InstitutionalReportCertification,
  InstitutionalReportPublication,
} from "@/utils/reportCertificationGate";
import { deriveEffectiveApprovedFindingRefs } from "@/utils/effectiveApprovedFindingRefs";
import { assessReportReadiness, type ReportReadyAssessment } from "@/utils/reportReadyGovernance";
import { normalizeInstitutionalBaseEvidence } from "@/utils/institutionalBaseEvidenceNormalizer";
import {
  buildNumeroExpedienteFields,
  resolvePerfiladorIniciales,
} from "@/utils/documentIdentity";
import { makeFirestoreSafe } from "@/utils/firestoreSafe";
import {
  ADDITIONAL_PHOTO_EVIDENCE_TYPE,
  NON_GEOMETRIC_PHOTO_ROLE,
  isAdditionalPhotoEvidence,
  isImageEvidenceMimeType,
  mergeAdditionalPhotoEvidence,
} from "@/utils/institutionalProductsUi";

export const TIPOS_IMAGEN = [
  "Terrenos baldíos / Caminos sobre terrenos en breña",
  "Viviendas deshabitadas y paracaidistas / Viviendas quemadas",
  "Escuelas / Templos de culto",
  "Bancos y/o cajeros automáticos / Casas de cambio",
  "Gasolineras / Oxxo / Farmacias 24 hrs. / Moteles",
  "Expendios de alcohol / Bares, antros y merenderos / Billares",
  "Terminales de transporte público",
  "Gimnasios",
  "Chatarreras / Casa de empeño / Compra y venta de celulares",
  "Locales de máquinas tragamonedas",
  "Negocios no registrados (Talleres, Barberías, Venta de ropa tipo cholo, Gestorías)",
  "Tianguis / Puestos ambulantes / Puestos de bebidas preparadas / Ventas de dulces / Negocios de suplementos",
  "Picaderos / Anexos y centros de rehabilitación",
  "Alojamiento de personas en situación de calle / Loncherías (cachimbas)",
  "Autobuses y transporte pesado en calles",
  "Otro; ventana para contextualizar"
] as const;

export type TipoImagen = (typeof TIPOS_IMAGEN)[number];

export type EvidenceOrigin = "FIELD" | "REMOTE";
export type CollectionMethod = "IN_PERSON" | "DESKTOP_ANALYSIS" | "VIRTUAL_SWEEP";
export type EvidenceCategoryClass = "FIELD_CAPTURE" | "REMOTE_VISUAL" | "DESKTOP_ANALYSIS";
export type EvidenceConfidenceLevel = "HIGH" | "MEDIUM" | "LOW";
export type SourceProvider = "GOOGLE_STREET_VIEW" | "MAPILLARY" | "BING_STREET_SIDE" | "OTHER";

export type StreetViewMetadata = {
  panoramaLat: number;
  panoramaLng: number;
  heading: number;
  pitch: number;
  fov: number;
  panoId?: string;
  captureDate?: string;
  provider: string;
  captureTimestamp?: number;
};

export type ConfidenceFactors = {
  imageryAgeScore: number;
  geographicPrecision: number;
  sourceReliability: number;
  analystValidation: number;
};

export type AlbumPhoto = {
  initialEvidenceOrigin?: "FIELD" | "CABINET";
  imageInputMethod?: ExpedienteImageInput;
  replacesInitialPhotoId?: string;
  replacedByInitialPhotoId?: string;

  id: string;
  previewUrl: string;
  lat: number | null;
  lng: number | null;
  tipo: string;
  comentario: string;
  file?: File;
  evidenceId?: string;
  traceabilityId?: string | null;
  expedienteId?: string | null;
  sourceEvidenceId?: string | null;
  contextualizedAt?: number;
  contextualizedBy?: string;
  isContextualized?: boolean;
  gpsAccuracy?: number | null;
  gpsTimestamp?: number | null;
  gpsSource?: string;
  exifLat?: number | null;
  exifLng?: number | null;
  gpsLat?: number | null;
  gpsLng?: number | null;
  diagnosticLogs?: string;
  validado?: boolean;
  humanValidationStatus?: "UNREVIEWED" | "PENDING_REVIEW" | "APPROVED" | "REJECTED" | "RETURNED_FOR_REANALYSIS" | "LEGACY_UNCLASSIFIED";
  validatedBy?: any;
  validatedAt?: string | null;
  validationDate?: string | null;
  validationComment?: string | null;
  validationSource?: "ADR_020_24_HUMAN_ACTION" | "CANONICAL_FIELD" | "LEGACY_COMPATIBILITY" | "TECHNICAL_BOOLEAN" | "AI_READY" | "ABSENT";
  lineage?: CanonicalLineageNode[];
  lineageStatus?: LineageStatus;
  isIndependentPoi?: boolean;
  evidenceRelationship?: EvidenceRelationship | null;
  territorialRef?: TerritorialEvidenceReference | null;
  geographyId?: string | null;
  geographyType?: CanonicalGeographyType | null;
  coordinates?: { lat: number; lng: number } | null;
  evidenceClass?: "INSTITUTIONAL_EVIDENCE" | "CONTEXTUAL_EVIDENCE";
  aiAnalyticalOutput?: AiAnalyticalOutput | null;
  geometryRole?: "NONE" | string;
  isGeometry?: boolean;
  sourceDocumentId?: string | null;
  storagePath?: string | null;
  mimeType?: string | null;
  forensicIntegrity?: any;
  multimodalEvidence?: MultimodalEvidenceContract;
  evidenceType?: string;
  fuente?: string;
  analysisType?: string | null;
  createdAt?: number;
  deleted?: boolean;

  // Extensión de Gobernanza Street View Evidence v2.1 y Contrato Determinista
  evidenceOrigin?: EvidenceOrigin;
  collectionMethod?: CollectionMethod;
  evidenceCategoryClass?: EvidenceCategoryClass;
  confidenceLevel?: EvidenceConfidenceLevel;
  confidencePercentage?: number;
  sourceProvider?: SourceProvider;
  streetViewMetadata?: StreetViewMetadata;
  confidenceFactors?: ConfidenceFactors;
  streetViewCategory?: string;
  streetViewSource?: string;

  // Campos adicionales del contrato determinístico Evidence Governance Engine
  category?: string;
  classification?: string;
  isStreetView?: boolean;
};

export type SweepIntegrationItem = {
  id: string;
  engine: string;
  source: string;
  type: "Directa" | "Contextualizada";
  status: "Integrado" | "Pendiente" | "Rechazado";
  lifecycleStatus?: GeointSweepLifecycleStatus;
  lifecycleVersion?: number;
  lifecycle?: GeointSweepLifecycleRecord;
  analysisStatus?: GeointSweepAnalysisStatus;
  aiQualityScore?: number | null;
  humanValidationStatus?: "UNREVIEWED" | "PENDING_REVIEW" | "APPROVED" | "REJECTED" | "RETURNED_FOR_REANALYSIS" | "LEGACY_UNCLASSIFIED";
  validationSource?: "ADR_020_24_HUMAN_ACTION" | null;
  validatedAt?: string | null;
  validatedBy?: any | null;
  traceabilityId?: string | null;
  correlationId?: string | null;
  outputEvidenceIds?: string[];
  outputFindingIds?: string[];
  lineage?: CanonicalLineageNode[];
  lineageStatus?: LineageStatus;
  geographyId?: string | null;
  geographyType?: CanonicalGeographyType | null;
  relevance: "Alto" | "Medio" | "Bajo";
  data: string;
  context?: string;
  justification?: string;
  timestamp: number;

  createVisualEvidence?: boolean;
  perfiladorReceipt?: string | string[];
  perfiladorResult?: { kind: "MULTIMODAL" | "STREET_VIEW"; geographyFingerprint: string; result: Record<string, unknown> };
};

export type Project = {
  iaAnalysis?:Record<string,any>;
  id: string;
  nombre: string;
  geometryType: "individual" | "lineal" | "poligono";
  descripcion?: string;
  createdBy?: string;
  printedAt?: number;
  linkedGeoReportId?: string | null;
  linkedGangReport?: any | null;
  ceipolId?: string;
  numeroExpediente?: string;
  numeroExpedienteAsignadoAt?: number;
  numeroExpedienteSequence?: number;
  perfiladorIniciales?: string;
  numeroExpedienteVersion?: string;
  estado?: string;
  status?: "ACTIVO" | "ARCHIVADO";
  contextoIncidencia?: string;
  delitosSeleccionados?: string[];
  hipotesis?: string;
  reportSummary?: string;
  sweeps?: SweepIntegrationItem[];
  denuePois?: PersistedDenuePoi[];
  denueContextRef?:Record<string,any>;
  denueContextStatus?:'CURRENT'|'STALE'|'UNAVAILABLE';
  denueAnalyticalRelations?: DenueAnalyticalRelation[];
  denueAnalyticalReviewLedger?: DenueAnalyticalReviewLedger[];
  osintFindings?: PersistedCifaFinding[];
  osintRssLocationName?:string;
  crimeIncidenceExportContract?: ReturnType<typeof import("@/utils/institutionalStructuredPersistence").prepareCrimeIncidenceContractForProject> | import('@/utils/sharedIncidenceReportSnapshot').SharedIncidenceReportSnapshot;
  canonicalGeography?: CanonicalProjectGeography | null;
  geographyId?: string | null;
  geographyValidationStatus?: "VALID" | "PARTIAL" | "INVALID";
  historicalGeographyReconciliation?: HistoricalGeographyReconciliation | null;
  historicalProjectRecoveryOrigin?: HistoricalProjectRecoveryOrigin | null;
  canonicalHypothesis?: CanonicalProjectHypothesis | null;
  analysisObjective?:AnalysisObjective|null;
  analysisObjectiveStatus?:"LOADED"|"UNAVAILABLE";
  hypothesisRequirementSatisfied?: boolean;
  reportReadyAssessment?: ReportReadyAssessment | null;
  findings?: any[];
  approvedFindings?: any[];
  approvedFindingRefs?: any[];
  streetViewFindingRefs?: any[];
  tacticalStreetViews?: any[];
  latitude?: number;
  longitude?: number;
  analysisRadius?: number;
};

export type HistoricalProjectRecoveryOrigin = {
  recoveryType: "HISTORICAL_PROJECT_RECOVERY";
  sourceProjectId: string;
  sourceProjectName?: string | null;
  sourceGeometryType?: string | null;
  recoveryReason: string;
  recoveredAt: number;
  recoveredBy: {
    id?: string | null;
    username?: string | null;
    name?: string | null;
  };
};

export type PerPhotoFinding = {
  photoId: string;
  visionLabels?: string[];
  lugaresCercanos?: unknown[];
};

export type AnalysisResult = {
  perPhotoFindings?: PerPhotoFinding[];
  unifiedProfile?: string;
  heatmapData?: Array<{ lat: number; lng: number; weight?: number }>;
  historicalCrimes?: Array<{
    lat: number;
    lng: number;
    tipoDelito: string;
    rangoHorario: string | null;
  }>;
  pois?: Array<{ lat: number; lng: number; name: string; category?: string }>;
  inegiDemographics?: {
    exito: boolean;
    status: "OBSERVED" | "NO_DATA" | "NOT_CONFIGURED" | "FAILED";
    municipioNombre: string;
    poblacionTotal: string;
    datosExtra: string;
  };
  scinceDemographics?: any;
  tacticalStreetViews?: any[];
  riskLevel?: string;
  mlFeatures?: any;
  raw?: unknown;
};

export type ProjectDocument = {
  perfiladorAnalysis?: PerfiladorAttachmentAnalysis;
  /** R4 asset metadata; registration/upload are deliberately not enabled in this phase. */
  photoAsset?: import('@/modules/pandillas/photo-evidence/contracts').PhotoAsset;
  id: string;
  name: string;
  url: string;
  type: string;
  context: string;
  createdAt: number;
  multimodalEvidence?: MultimodalEvidenceContract;
  evidenceType?: typeof ADDITIONAL_PHOTO_EVIDENCE_TYPE;
  geometryRole?: typeof NON_GEOMETRIC_PHOTO_ROLE;
  projectId?: string | null;
  expedienteId?: string | null;
  geographyId?: string | null;
  geographyType?: CanonicalGeographyType | null;
  evidenceId?: string | null;
  sourceEvidenceId?: string | null;
  traceabilityId?: string | null;
  lineage?: CanonicalLineageNode[];
  lineageStatus?: LineageStatus;
  storagePath?: string | null;
};

export async function persistPhotoMetadataWithStorageRollback<T>(params: {
  persistMetadata: () => Promise<T>;
  cleanupStorage: () => Promise<void>;
}): Promise<T> {
  try {
    return await params.persistMetadata();
  } catch (persistenceError: any) {
    try {
      await params.cleanupStorage();
    } catch (cleanupError: any) {
      throw new Error(
        `PHOTO_METADATA_PERSISTENCE_FAILED_STORAGE_CLEANUP_FAILED: ${persistenceError?.message || "Firestore rechazó la evidencia"}; limpieza: ${cleanupError?.message || "Storage no pudo limpiarse"}`
      );
    }
    throw new Error(
      `PHOTO_METADATA_PERSISTENCE_FAILED: ${persistenceError?.message || "Firestore rechazó la evidencia"}`
    );
  }
}

type ProjectContextValue = {
  project: Project | null;
  album: AlbumPhoto[];
  inSituOrchestrationItems: MultisourceOrchestrationItem[];
  selectedIds: string[];
  analysisResult: AnalysisResult | null;
  createProject: (params: {
    nombre: string;
    geometryType: "individual" | "lineal" | "poligono";
    descripcion?: string;
    canonicalGeography?: CanonicalProjectGeography | null;
    draftGeography?: DraftProjectGeography | null;
  }) => Promise<string>;
  createHistoricalRecoveryProject: (params: {
    nombre: string;
    geometryType: "individual" | "lineal" | "poligono";
    sourceProjectId: string;
    sourceProjectName?: string | null;
    sourceGeometryType?: string | null;
    recoveryReason: string;
    descripcion?: string;
  }) => Promise<string>;
  findHistoricalRecoveryProjectsBySource: (sourceProjectId: string) => Promise<Project[]>;
  assignHistoricalNumeroExpediente:
    (projectId: string) =>
      Promise<Awaited<ReturnType<typeof assignNumeroExpedienteToExistingProject>>>;

  closeProject: () => void;
  loadProject: (projectId: string) => Promise<void>;
  reloadDenueAnalyticalWorkflow: () => Promise<void>;
  applyAnalysisObjective:(projectId:string,objective:AnalysisObjective|null,status?:"LOADED"|"UNAVAILABLE")=>void;
  addPhotoToAlbum: (photo: Omit<AlbumPhoto, "id">, id?: string) => void;
  uploadAndAddPhoto: (
    file: File,
    lat: number | null,
    lng: number | null,
    metadata?: {
      initialProjectId?: string;
      initialCaptureId?: string;
      initialEvidenceOrigin?: "FIELD" | "CABINET";
      imageInputMethod?: ExpedienteImageInput;
      replacesInitialPhotoId?: string;
      addAfterTerritorialOrder?: number;
      gpsAccuracy?: number | null;
      gpsTimestamp?: number | null;
      gpsSource?: string;
      exifLat?: number | null;
      exifLng?: number | null;
      gpsLat?: number | null;
      gpsLng?: number | null;
      diagnosticLogs?: string;
      validado?: boolean;
      geometryRole?: string;
      tipo?: string;
      comentario?: string;
      isIndependentPoi?: boolean;
      territorialRef?: TerritorialEvidenceReference | null;
      evidenceOrigin?: EvidenceOrigin;
      collectionMethod?: CollectionMethod;
      evidenceCategoryClass?: EvidenceCategoryClass;
      sourceProvider?: SourceProvider;
      confidenceLevel?: EvidenceConfidenceLevel;
      confidencePercentage?: number;
      confidenceFactors?: ConfidenceFactors;
      streetViewCategory?: string;
      streetViewSource?: string;
      streetViewMetadata?: StreetViewMetadata;
      humanValidationStatus?: AlbumPhoto["humanValidationStatus"];
      validationSource?: AlbumPhoto["validationSource"];
      lineage?: CanonicalLineageNode[];
      lineageStatus?: LineageStatus;
      aiAnalyticalOutput?: AiAnalyticalOutput | null;
      analysisType?: string | null;
      evidenceType?: string;
    }
  ) => Promise<void>;
  createGeographicEntity?: (params: {
    lat: number;
    lng: number;
    type: "POI" | "VERTEX" | "EVIDENCE_LOCATION";
    name?: string;
    comentario?: string;
    isIndependentPoi?: boolean;
    isVertex?: boolean;
    sourceOperationId?:string;
  }) => Promise<string>;
  removePhotoFromAlbum: (id: string) => Promise<void>;
  removeAllPhotosFromAlbum: (projectId: string) => Promise<void>;
  updatePhotoMeta: (id: string, meta: { tipo: string; comentario: string }) => void;
  applyPhotoReviewResult: (photoId:string,record:any) => void;
  updatePhotoCoordinates: (id: string, lat: number, lng: number) => Promise<void>;
  updatePhotoRelationship: (id: string, relationship: EvidenceRelationship) => Promise<void>;
  togglePhotoSelection: (id: string) => void;
  selectAllPhotos: () => void;
  clearSelection: () => void;
  setAnalysisResult: (result: AnalysisResult | null) => void;
  exportProjectData: (projectId: string) => Promise<void>;
  importProjectData: (file: File, username: string) => Promise<void>;
  documents: ProjectDocument[];
  uploadDocument: (file: File, context: string, options?: {captureId:string; deferAnalysis?:boolean;omitLocation?:boolean;location?:EvidenceReferenceLocation}) => Promise<void>;
  saveCustomDocument: (name: string, type: string, context: string, url?: string) => Promise<string>;
  removeDocument: (id: string) => Promise<void>;
  markAsPrinted: () => Promise<void>;
  datosGobMxResult: DatosGobMxResult | null;
  setDatosGobMxResult: (result: DatosGobMxResult | null) => void;
  isReadOnly: boolean;
  renameProject: (projectId: string, newName: string) => Promise<void>;
  softDeleteDoc: (params: {
    type: "Proyecto" | "Fotografía" | "Documento";
    id: string;
    projectId?: string;
    reason: string;
  }) => Promise<void>;
  restoreDoc: (trashId: string) => Promise<void>;
  archiveProject: (projectId: string, reason: string) => Promise<void>;
  reactivateProject: (projectId: string, reason: string) => Promise<void>;
  savePhotoContextualization: (photoId: string) => Promise<string>;
  logAuditAction: (params: {
    action: string;
    module: string;
    projectId?: string;
    projectName?: string;
    numeroExpediente?: string;
    ceipolId?: string;
    perfiladorIniciales?: string;
    result?: "ÉXITO" | "FALLO" | "BLOQUEADO";
    details: string;
  }) => Promise<void>;
  updateProjectDetails: (details: Partial<Project>) => Promise<void>;
  persistHistoricalGeographyReconciliationForProject: (
    projectId: string,
    reconciliation: HistoricalGeographyReconciliation
  ) => Promise<Awaited<ReturnType<typeof persistHistoricalGeographyReconciliation>>>;
  saveHumanHypothesis: (text: string, links?: Parameters<typeof reviseHumanHypothesis>[1]["links"]) => Promise<CanonicalProjectHypothesis>;
  requestInstitutionalReportCertification: (params: {
    institutionalReportInput: InstitutionalReportInput;
    institutionalDocumentModel: InstitutionalDocumentModel;
    documentArtifactReference: string;
    documentArtifactHash?: string | null;
  }) => Promise<InstitutionalReportCertification>;
  certifyInstitutionalReportByHumanAction: (params: {
    institutionalReportInput: InstitutionalReportInput;
    institutionalDocumentModel: InstitutionalDocumentModel;
    documentArtifactReference: string;
    documentArtifactHash?: string | null;
  }) => Promise<InstitutionalReportCertification>;
  rejectInstitutionalReportCertification: (params: {
    certification: InstitutionalReportCertification;
    rejectionReason: string;
  }) => Promise<InstitutionalReportCertification>;
  revokeInstitutionalReportCertification: (params: {
    certificationId: string;
    revocationReason: string;
  }) => Promise<InstitutionalReportCertification>;
  getCurrentInstitutionalReportCertification: (params: {
    institutionalReportInput?: InstitutionalReportInput | null;
    institutionalDocumentModel?: InstitutionalDocumentModel | null;
    documentArtifactReference?: string | null;
  }) => Promise<InstitutionalReportCertification | null>;
  requestInstitutionalReportPublication: (params: {
    institutionalReportInput: InstitutionalReportInput;
    institutionalDocumentModel: InstitutionalDocumentModel;
    documentArtifactReference: string;
    documentArtifactHash?: string | null;
    publicationChannelOrType: string;
  }) => Promise<InstitutionalReportPublication>;
  publishInstitutionalReportByHumanAction: (params: {
    institutionalReportInput: InstitutionalReportInput;
    institutionalDocumentModel: InstitutionalDocumentModel;
    documentArtifactReference: string;
    documentArtifactHash?: string | null;
    publicationChannelOrType: string;
  }) => Promise<InstitutionalReportPublication>;
  revokeInstitutionalReportPublication: (params: {
    publicationId: string;
    revocationReason: string;
  }) => Promise<InstitutionalReportPublication>;
  getCurrentInstitutionalReportPublication: (params: {
    certification?: InstitutionalReportCertification | null;
    documentArtifactReference?: string | null;
    documentArtifactHash?: string | null;
  }) => Promise<InstitutionalReportPublication | null>;
  activeSweepForModal: SweepIntegrationItem | null;
  setActiveSweepForModal: (sweep: SweepIntegrationItem | null) => void;
  registerSweep: (params: Omit<SweepIntegrationItem, "id" | "status" | "timestamp"> & { initialContext?: string }) => Promise<string>;
  updateSweep: (sweepId: string, updates: Partial<SweepIntegrationItem>) => Promise<void>;
};

const ProjectContext = createContext<ProjectContextValue | null>(null);

const COMPRESSION_OPTIONS = {
  maxSizeMB: 0.8,
  maxWidthOrHeight: 1280,
  useWebWorker: true,
  initialQuality: 0.7,
  alwaysKeepResolution: true,
  fileType: "image/jpeg",
  preserveExif: true,
} as const;

async function getClientIp(): Promise<string> {
  try {
    const res = await fetch("https://api.ipify.org?format=json", { signal: AbortSignal.timeout(2000) });
    const data = await res.json();
    return data.ip || "127.0.0.1";
  } catch (e) {
    return "127.0.0.1";
  }
}

function generateId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

function buildRealValidatorIdentity(user: any): any | null {
  if (!user) return null;
  const identity: Record<string, unknown> = {};
  if (user.id != null && String(user.id).trim()) identity.id = user.id;
  if (typeof user.username === "string" && user.username.trim()) identity.username = user.username.trim();
  if (typeof user.name === "string" && user.name.trim()) identity.name = user.name.trim();
  if (typeof user.role === "string" && user.role.trim()) identity.role = user.role.trim();
  return Object.keys(identity).length > 0 ? identity : null;
}

function buildGeointSweepEventActor(user: any): string {
  const identity = buildRealValidatorIdentity(user);
  return identity?.username || identity?.name || (identity?.id != null ? String(identity.id) : "UNAVAILABLE");
}

function sanitizeFirestorePayload(value: any): any {
  if (value === undefined) return undefined;

  if (Array.isArray(value)) {
    return value
      .map((item) => sanitizeFirestorePayload(item))
      .filter((item) => item !== undefined);
  }

  if (
    value !== null &&
    typeof value === "object" &&
    Object.getPrototypeOf(value) === Object.prototype
  ) {
    return Object.fromEntries(
      Object.entries(value)
        .map(([key, item]) => [key, sanitizeFirestorePayload(item)])
        .filter(([, item]) => item !== undefined),
    );
  }

  return value;
}
export function ProjectProvider({ children }: { children: ReactNode }) {
  const initialPhotoTarget = useRef<{project:Project;actorId:string;canWrite:boolean}|null>(null);
  const pendingCreation = useRef<{ projectId: string; expiresAt: number } | null>(null);
  const pendingRecoveryCreation = useRef<{ projectId: string; expiresAt: number } | null>(null);
  const { user } = useAuth();
  const [isReadOnly, setIsReadOnly] = useState(false);
  const [project, setProject] = useState<Project | null>(null);
  const visibleEvidenceTarget=useRef({projectId:project?.id??null,actorId:String(user?.id??"")});
  const projectLoadRequest=useRef(0);
  const persistedPhotoContexts=useRef<{scope:string;values:Map<string,string>}>({scope:"",values:new Map()});
  visibleEvidenceTarget.current={projectId:project?.id??null,actorId:String(user?.id??"")};
  const [activeSweepForModal, setActiveSweepForModal] = useState<SweepIntegrationItem | null>(null);
  const [album, setAlbum] = useState<AlbumPhoto[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [analysisResult, setAnalysisResultState] = useState<AnalysisResult | null>(null);
  const [documents, setDocuments] = useState<ProjectDocument[]>([]);
  const [datosGobMxResult, setDatosGobMxResult] = useState<DatosGobMxResult | null>(null);

  const logAuditAction = useCallback(async (params: {
    action: string;
    module: string;
    projectId?: string;
    projectName?: string;
    numeroExpediente?: string;
    ceipolId?: string;
    perfiladorIniciales?: string;
    result?: "ÉXITO" | "FALLO" | "BLOQUEADO";
    details: string;
  }) => {
    try {
      await appendInstitutionalOperationalAudit({ ...params, projectId: params.projectId || "" });
    } catch (err) {
      console.error("Error writing audit log:", err);
    }
  }, [user]);

  const createProject = useCallback(async ({
    nombre,
    geometryType,
    descripcion,
    canonicalGeography,
    draftGeography,
  }: {
    nombre: string;
    geometryType: "individual" | "lineal" | "poligono";
    descripcion?: string;
    canonicalGeography?: CanonicalProjectGeography | null;
    draftGeography?: DraftProjectGeography | null;
  }) => {
    try {
      const firestore = getDb();
      if (!pendingCreation.current || pendingCreation.current.expiresAt <= Date.now()) {
        pendingCreation.current = await reserveInstitutionalProjectCreation();
      }
      const projectDocRef = { id: pendingCreation.current.projectId };
      if (canonicalGeography && canonicalGeography.validationStatus !== "VALID") {
        throw new Error("La geografía canónica del expediente está incompleta o es inválida.");
      }
      if (!canonicalGeography && !draftGeography?.confirmed) {
        throw new Error("Debe definir, validar y confirmar la geografía antes de crear el expediente.");
      }

      let perfiladorIniciales = "";
      let ceipolId = "";
      let numeroExpedienteFields!: ReturnType<typeof buildNumeroExpedienteFields>;
      const confirmedCanonicalGeography = canonicalGeography || canonicalizeConfirmedDraftGeography({
        projectId: projectDocRef.id,
        draft: draftGeography!,
      });
      const serializedCanonicalGeography = serializeCanonicalGeographyForFirestore(confirmedCanonicalGeography);
      const geographyPersistence = confirmedCanonicalGeography
        ? {
            canonicalGeography: serializedCanonicalGeography,
            geographyId: confirmedCanonicalGeography.geographyId,
            geographyValidationStatus: confirmedCanonicalGeography.validationStatus,
          }
        : {
            canonicalGeography: null,
            geographyId: null,
            geographyValidationStatus: "INVALID" as const,
          };
      const geographyState = confirmedCanonicalGeography
        ? {
            canonicalGeography: confirmedCanonicalGeography,
            geographyId: confirmedCanonicalGeography.geographyId,
            geographyValidationStatus: confirmedCanonicalGeography.validationStatus,
          }
        : {
            canonicalGeography: null,
            geographyId: null,
            geographyValidationStatus: "INVALID" as const,
          };
      
      let savedCreation: Record<string, any>;
      try {
        savedCreation = await completeInstitutionalProjectCreation(projectDocRef.id, {
          name: nombre.trim() || "Sin nombre", geometryType, descripcion: descripcion || "", canonicalGeography: serializedCanonicalGeography,
        });
      } catch (error) {
        if (error instanceof Error && error.message.includes("PROVISIONING_REQUIRED")) {
          throw new Error(`El ID ${projectDocRef.id} está reservado. Requiere el aprovisionamiento institucional explícito antes de crear el expediente. Puede reintentar con este mismo ID después de la autorización.`);
        }
        throw error;
      }
      if (savedCreation.creationError) throw new Error(savedCreation.creationError);
      perfiladorIniciales = savedCreation.perfiladorIniciales;
      ceipolId = savedCreation.ceipolId;
      numeroExpedienteFields = {
        numeroExpediente: savedCreation.numeroExpediente,
        numeroExpedienteAsignadoAt: savedCreation.numeroExpedienteAsignadoAt,
        numeroExpedienteSequence: savedCreation.numeroExpedienteSequence,
        perfiladorIniciales: savedCreation.perfiladorIniciales,
        numeroExpedienteVersion: savedCreation.numeroExpedienteVersion,
      };
      pendingCreation.current = null;

      const newProjectState = {
        id: projectDocRef.id,
        nombre: nombre.trim() || "Sin nombre",
        geometryType,
        descripcion: descripcion || "",
        createdBy: user?.username || "Usuario Local",
        ceipolId,
        ...numeroExpedienteFields,
        estado: "ABIERTO",
        canonicalHypothesis: null,
        hypothesisRequirementSatisfied: false,
        ...geographyState,
      };
      initialPhotoTarget.current={project:newProjectState as Project,actorId:String(user?.id??""),canWrite:true};
      setProject({
        ...newProjectState,
        reportReadyAssessment: assessReportReadiness(newProjectState),
      });

      setAlbum([]);
      setSelectedIds([]);
      setAnalysisResultState(null);
      setDocuments([]);
      setIsReadOnly(false);

      await logAuditAction({
        action: "CREAR",
        module: "Expedientes",
        projectId: projectDocRef.id,
        projectName: numeroExpedienteFields.numeroExpediente,
        numeroExpediente: numeroExpedienteFields.numeroExpediente,
        ceipolId,
        perfiladorIniciales,
        details: `Creado expediente oficial ${numeroExpedienteFields.numeroExpediente} con folio legacy ${ceipolId} y nombre descriptivo "${nombre}".`
      });
      return projectDocRef.id;
    } catch (err: any) {
      console.error("Error creando proyecto:", err);
      throw err;
    }
  }, [user, logAuditAction]);

  const createHistoricalRecoveryProject = useCallback(async ({
    nombre,
    geometryType,
    sourceProjectId,
    sourceProjectName,
    sourceGeometryType,
    recoveryReason,
    descripcion,
  }: {
    nombre: string;
    geometryType: "individual" | "lineal" | "poligono";
    sourceProjectId: string;
    sourceProjectName?: string | null;
    sourceGeometryType?: string | null;
    recoveryReason: string;
    descripcion?: string;
  }) => {
    if (!user) {
      throw new Error("HISTORICAL_RECOVERY_AUTH_REQUIRED");
    }
    if (isReadOnly) {
      throw new Error("HISTORICAL_RECOVERY_READ_ONLY");
    }
    if (!["individual", "lineal", "poligono"].includes(geometryType)) {
      throw new Error("HISTORICAL_RECOVERY_INVALID_GEOMETRY_TYPE");
    }

    const sourceId = sourceProjectId.trim();
    const reason = recoveryReason.trim();
    if (!sourceId) throw new Error("HISTORICAL_RECOVERY_SOURCE_PROJECT_ID_REQUIRED");
    if (!reason) throw new Error("HISTORICAL_RECOVERY_REASON_REQUIRED");

    try {
      const firestore = getDb();
      if (!pendingRecoveryCreation.current || pendingRecoveryCreation.current.expiresAt <= Date.now()) {
        pendingRecoveryCreation.current = await reserveInstitutionalProjectCreation();
      }
      const projectDocRef = { id: pendingRecoveryCreation.current.projectId };
      const perfiladorIniciales = resolvePerfiladorIniciales(user);
      let ceipolId = "";
      let numeroExpedienteFields!: ReturnType<typeof buildNumeroExpedienteFields>;
      const recoveredAt = Date.now();
      const historicalProjectRecoveryOrigin: HistoricalProjectRecoveryOrigin = {
        recoveryType: "HISTORICAL_PROJECT_RECOVERY",
        sourceProjectId: sourceId,
        sourceProjectName: sourceProjectName ?? null,
        sourceGeometryType: sourceGeometryType ?? null,
        recoveryReason: reason,
        recoveredAt,
        recoveredBy: {
          id: user?.id != null ? String(user.id) : null,
          username: user?.username ?? null,
          name: user?.name ?? null,
        },
      };

      let savedCreation: Record<string, any>;
      try {
        savedCreation = await completeInstitutionalProjectCreation(projectDocRef.id, {
          name: nombre.trim() || "Sin nombre", geometryType, descripcion: descripcion || "", historicalProjectRecoveryOrigin,
        });
      } catch (error) {
        if (error instanceof Error && error.message.includes("PROVISIONING_REQUIRED")) {
          throw new Error(`El ID ${projectDocRef.id} está reservado. Requiere el aprovisionamiento institucional explícito antes de crear el expediente. Puede reintentar con este mismo ID después de la autorización.`);
        }
        throw error;
      }
      if (savedCreation.creationError) throw new Error(savedCreation.creationError);
      ceipolId = savedCreation.ceipolId;
      numeroExpedienteFields = {
        numeroExpediente: savedCreation.numeroExpediente,
        numeroExpedienteAsignadoAt: savedCreation.numeroExpedienteAsignadoAt,
        numeroExpedienteSequence: savedCreation.numeroExpedienteSequence,
        perfiladorIniciales: savedCreation.perfiladorIniciales,
        numeroExpedienteVersion: savedCreation.numeroExpedienteVersion,
      };
      pendingRecoveryCreation.current = null;

      const newProjectState = {
        id: projectDocRef.id,
        nombre: nombre.trim() || "Recuperación histórica",
        geometryType,
        descripcion: descripcion || "",
        createdBy: user?.username || "Usuario Local",
        ceipolId,
        ...numeroExpedienteFields,
        estado: "ABIERTO",
        canonicalHypothesis: null,
        hypothesisRequirementSatisfied: false,
        canonicalGeography: null,
        geographyId: null,
        geographyValidationStatus: "INVALID" as const,
        historicalGeographyReconciliation: null,
        historicalProjectRecoveryOrigin,
      };

      setProject({
        ...newProjectState,
        reportReadyAssessment: assessReportReadiness(newProjectState),
      });
      setAlbum([]);
      setSelectedIds([]);
      setAnalysisResultState(null);
      setDocuments([]);
      setIsReadOnly(false);

      await logAuditAction({
        action: "CREAR_EXPEDIENTE_RECUPERACION_HISTORICA",
        module: "Expedientes",
        projectId: projectDocRef.id,
        projectName: numeroExpedienteFields.numeroExpediente,
        numeroExpediente: numeroExpedienteFields.numeroExpediente,
        ceipolId,
        perfiladorIniciales,
        details: JSON.stringify({
          newProjectId: projectDocRef.id,
          recoveryType: historicalProjectRecoveryOrigin.recoveryType,
          sourceProjectId: historicalProjectRecoveryOrigin.sourceProjectId,
          numeroExpediente: numeroExpedienteFields.numeroExpediente,
          geometryType,
          sourceProjectName: historicalProjectRecoveryOrigin.sourceProjectName,
          sourceGeometryType: historicalProjectRecoveryOrigin.sourceGeometryType,
          recoveryReason: historicalProjectRecoveryOrigin.recoveryReason,
          recoveredAt: historicalProjectRecoveryOrigin.recoveredAt,
        }),
      });

      return projectDocRef.id;
    } catch (err: any) {
      console.error("Error creando expediente de recuperación histórica:", err);
      alert("Error al crear expediente de recuperación histórica: " + err.message);
      throw err;
    }
  }, [user, isReadOnly, logAuditAction]);

  const findHistoricalRecoveryProjectsBySource = useCallback(async (sourceProjectId: string): Promise<Project[]> => {
    const sourceId = sourceProjectId.trim();
    if (!sourceId) return [];

    const records = (await readInstitutionalCollection("projects")).filter(data => data.historicalProjectRecoveryOrigin?.sourceProjectId === sourceId);
    const snap = { docs: records.map(data => ({ id: data.id, data: () => data })) };

    return snap.docs
      .map((projectDoc) => {
        const data = projectDoc.data() as any;
        const loadedProject = {
          id: projectDoc.id,
          nombre: data.name || data.nombre || "",
          geometryType: data.geometryType || "individual",
          descripcion: data.descripcion || "",
          createdBy: data.createdBy,
          ceipolId: data.ceipolId,
          numeroExpediente: data.numeroExpediente,
          numeroExpedienteAsignadoAt: data.numeroExpedienteAsignadoAt,
          numeroExpedienteSequence: data.numeroExpedienteSequence,
          perfiladorIniciales: data.perfiladorIniciales,
          numeroExpedienteVersion: data.numeroExpedienteVersion,
          estado: data.estado,
          status: data.status,
          createdAt: data.createdAt,
          canonicalGeography: deserializeCanonicalGeographyFromFirestore(data.canonicalGeography ?? null),
          geographyId: data.geographyId ?? null,
          geographyValidationStatus: data.geographyValidationStatus ?? "INVALID",
          historicalGeographyReconciliation: data.historicalGeographyReconciliation ?? null,
          historicalProjectRecoveryOrigin: data.historicalProjectRecoveryOrigin ?? null,
          canonicalHypothesis: data.canonicalHypothesis ?? null,
          hypothesisRequirementSatisfied: data.hypothesisRequirementSatisfied ?? false,
        } as Project & { createdAt?: number };
        return loadedProject;
      })
      .sort((a: any, b: any) => {
        const aTime = Number(a.historicalProjectRecoveryOrigin?.recoveredAt ?? a.createdAt ?? Number.MAX_SAFE_INTEGER);
        const bTime = Number(b.historicalProjectRecoveryOrigin?.recoveredAt ?? b.createdAt ?? Number.MAX_SAFE_INTEGER);
        if (aTime !== bTime) return aTime - bTime;
        const aSequence = Number(a.numeroExpedienteSequence ?? Number.MAX_SAFE_INTEGER);
        const bSequence = Number(b.numeroExpedienteSequence ?? Number.MAX_SAFE_INTEGER);
        if (aSequence !== bSequence) return aSequence - bSequence;
        return String(a.numeroExpediente || a.id).localeCompare(String(b.numeroExpediente || b.id));
      });
  }, []);

  const assignHistoricalNumeroExpediente = useCallback(async (projectId: string) => {
    const fields = await assignNumeroExpedienteToExistingProject(projectId, user);

    setProject(prev => {
      if (!prev || prev.id !== projectId) return prev;

      const updatedProject = {
        ...prev,
        ...fields
      };

      return {
        ...updatedProject,
        reportReadyAssessment:
          assessReportReadiness(updatedProject)
      };
    });

    return fields;
  }, [user]);

  const closeProject = useCallback(() => {
    projectLoadRequest.current++;
    setProject(null);
    setAlbum([]);
    setSelectedIds([]);
    setAnalysisResultState(null);
    setDocuments([]);
    setIsReadOnly(false);
  }, []);

  const markAsPrinted = useCallback(async () => {
    if (!project || isReadOnly) return;
    try {
      const firestore = getDb();
      const projectRef = doc(firestore, "projects", project.id);
      const snap = await getDoc(projectRef);
      if (snap.exists() && !snap.data().printedAt) {
        const printedAt = Date.now();
        await updateDoc(projectRef, { printedAt });
        setProject((prev) => (prev ? { ...prev, printedAt } : prev));
      }
    } catch (err) {
      console.error("[ProjectContext] Error al marcar como impreso:", err);
    }
  }, [project, user, isReadOnly]);

  const loadProject = useCallback(async (projectId: string) => {
    const actorId=String(user?.id??'');
    if(visibleEvidenceTarget.current.actorId!==actorId)return;
    const request=++projectLoadRequest.current,projectAtStart=visibleEvidenceTarget.current.projectId;
    const isCurrentLoad=()=>request===projectLoadRequest.current&&visibleEvidenceTarget.current.actorId===actorId&&
      (visibleEvidenceTarget.current.projectId===projectAtStart||visibleEvidenceTarget.current.projectId===projectId);
    try {
      const firestore = getDb();
      const projectRef = doc(firestore, "projects", projectId);
      const permission = await prepareInstitutionalProjectRead(projectId);
      if(!isCurrentLoad())return;
      if (!permission.allowed) throw new Error(permission.code || "PROJECT_ACCESS_DENIED");
      let projectSnap;
      try { projectSnap = await getDoc(projectRef); }
      catch (error) {
        if ((error as {code?:string})?.code !== "permission-denied") throw error;
        await connectInstitutionalFirebase();
        projectSnap = await getDoc(projectRef);
      }

      if (!projectSnap.exists()) {
        console.error("El proyecto no existe en Firestore.");
        throw new Error("El proyecto no existe en la base de datos.");
      }
      const projectData = projectSnap.data();
      if(projectData.iaAnalysis)projectData.iaAnalysis=await decodeScinceAnalysisFromStorage(projectData.iaAnalysis);
      if (projectData.deleted === true || projectData.lifecycleDeletionPending || projectData.estado === "ARCHIVADO" || projectData.status === "ARCHIVADO") {
        throw new Error("El expediente ya no está activo.");
      }
      const storedCanonicalGeography = deserializeCanonicalGeographyFromFirestore(projectData.canonicalGeography ?? null);
      const creator = projectData.createdBy;
      const normalizeTerritorialRef = spatialCorridorReferenceMapper(projectData.canonicalGeography);

      let canModify = await canWriteInstitutionalProject(projectId);

      // Server WRITE authorization determines editing for all configured operator roles.

      const photosColRef = collection(firestore, "projects", projectId, "photos");
      const photosQuery = query(photosColRef, orderBy("createdAt", "asc"));
      const photosSnap = await getDocs(photosQuery);

      const albumPhotos: AlbumPhoto[] = photosSnap.docs
        .map((photoDoc) => {
          const data = photoDoc.data();
          let rawUrl = data.previewUrl || data.url || "";
          const apiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY || "";

          // NORMALIZAR OPENSTREETMAP ALEMANIA EN CALIENTE PARA LA VISTA CLIENTE
          if (rawUrl.includes("staticmap.openstreetmap.de")) {
            // console.warn("[ProjectContext] Detectado previewUrl de OpenStreetMap Alemania caído en Firestore. Normalizando en caliente para la vista cliente...");
            const match = rawUrl.match(/center=([^&]+)/);
            if (match && match[1]) {
              const [lat, lng] = match[1].split(",");
              if (apiKey) {
                rawUrl = `https://maps.googleapis.com/maps/api/staticmap?center=${lat},${lng}&zoom=16&size=600x400&maptype=roadmap&key=${apiKey}`;
              } else {
                rawUrl = `https://basemaps.cartocdn.com/rastertiles/voyager_labels_under/16/${lng}/${lat}/600x400.png`;
              }
            } else if (data.lat && data.lng) {
              if (apiKey) {
                rawUrl = `https://maps.googleapis.com/maps/api/staticmap?center=${data.lat},${data.lng}&zoom=16&size=600x400&maptype=roadmap&key=${apiKey}`;
              } else {
                rawUrl = `https://basemaps.cartocdn.com/rastertiles/voyager_labels_under/16/${data.lng}/${data.lat}/600x400.png`;
              }
            }
          }

          // NORMALIZAR YANDEX MAPS EN CALIENTE PARA LA VISTA CLIENTE
          if (rawUrl.includes("api-maps.yandex.ru")) {
            // console.warn("[ProjectContext] Detectado previewUrl de Yandex Maps caído en Firestore. Normalizando en caliente para la vista cliente...");
            const match = rawUrl.match(/ll=([^&]+)/);
            if (match && match[1]) {
              const [lng, lat] = match[1].split(",");
              if (apiKey) {
                rawUrl = `https://maps.googleapis.com/maps/api/staticmap?center=${lat},${lng}&zoom=16&size=600x400&maptype=roadmap&key=${apiKey}`;
              } else {
                rawUrl = `https://basemaps.cartocdn.com/rastertiles/voyager_labels_under/16/${lng}/${lat}/600x400.png`;
              }
            } else if (data.lat && data.lng) {
              if (apiKey) {
                rawUrl = `https://maps.googleapis.com/maps/api/staticmap?center=${data.lat},${data.lng}&zoom=16&size=600x400&maptype=roadmap&key=${apiKey}`;
              } else {
                rawUrl = `https://basemaps.cartocdn.com/rastertiles/voyager_labels_under/16/${data.lng}/${data.lat}/600x400.png`;
              }
            }
          }

          const normalizedBaseEvidence = normalizeInstitutionalBaseEvidence({
            id: photoDoc.id,
            evidenceId: data.evidenceId || photoDoc.id,
            sourceEvidenceId: data.sourceEvidenceId || data.evidenceId || photoDoc.id,
            traceabilityId: data.traceabilityId || null,
            expedienteId: data.expedienteId || data.projectId || projectId,
            geographyId: data.geographyId ?? projectData.geographyId ?? storedCanonicalGeography?.geographyId ?? null,
            geographyType: data.geographyType ?? storedCanonicalGeography?.type ?? null,
            lat: data.lat ?? data.gpsLat ?? null,
            lng: data.lng ?? data.gpsLng ?? null,
            lineage: data.lineage || null,
            lineageStatus: data.lineageStatus || null,
            legacy: !data.traceabilityId || !data.sourceEvidenceId,
          });

          return {
            id: photoDoc.id,
            imageInputMethod: data.imageInputMethod,
            initialEvidenceOrigin: data.initialEvidenceOrigin ?? (data.initialCaptureId && data.territorialRef && data.sourceProvider === "GOOGLE_STREET_VIEW" ? "CABINET" : undefined),
            replacesInitialPhotoId: data.replacesInitialPhotoId,
            replacedByInitialPhotoId: data.replacedByInitialPhotoId,
            previewUrl: rawUrl,
            lat: data.lat ?? data.gpsLat ?? null,
            lng: data.lng ?? data.gpsLng ?? null,
            tipo: data.tipo || "",
            geometryRole: data.geometryRole ?? geographicEvidenceRole(data),
            isGeometry: data.isGeometry ?? false,
            projectId,
            createdAt: data.createdAt,
            comentario: data.comentario,
            reportContextObservationRef: data.reportContextObservationRef,
            institutionalReviewSealId: data.institutionalReviewSealId,
            deleted: data.deleted === true,
            evidenceId: data.evidenceId || normalizedBaseEvidence.fields.evidenceId || null,
            traceabilityId: data.traceabilityId || normalizedBaseEvidence.fields.traceabilityId,
            expedienteId: data.expedienteId || data.projectId || normalizedBaseEvidence.fields.expedienteId,
            sourceEvidenceId: data.sourceEvidenceId || normalizedBaseEvidence.fields.sourceEvidenceId,
            contextualizedAt: data.contextualizedAt || null,
            contextualizedBy: data.contextualizedBy || null,
            isContextualized: data.isContextualized || false,
            evidenceRelationship: data.evidenceRelationship || null,
            territorialRef: normalizeTerritorialRef(data.territorialRef) || null,
            evidenceType: data.evidenceType || "ANALYST_PHOTO",
            streetViewCategory: data.streetViewCategory || null,
            streetViewSource: data.streetViewSource || null,
            analysisType: data.analysisType || null,
            evidenceOrigin: data.evidenceOrigin || null,
            collectionMethod: data.collectionMethod || null,
            evidenceCategoryClass: data.evidenceCategoryClass || null,
            sourceProvider: data.sourceProvider || null,
            confidenceLevel: data.confidenceLevel || null,
            confidencePercentage: data.confidencePercentage ?? null,
            confidenceFactors: data.confidenceFactors || null,
            streetViewMetadata: data.streetViewMetadata || null,
            aiAnalyticalOutput: data.aiAnalyticalOutput || null,
            category: data.category || null,
            classification: data.classification || null,
            isStreetView: data.isStreetView === true,
            fuente: data.fuente || "Inspección de Campo",
            validado: data.validado === true,
            humanValidationStatus: data.humanValidationStatus || null,
            validatedBy: data.validatedBy || null,
            validatedAt: data.validatedAt || null,
            validationDate: data.validationDate || null,
            validationComment: data.validationComment || null,
            validationSource: data.validationSource || null,
            lineage: data.lineage || normalizedBaseEvidence.fields.lineage,
            lineageStatus: data.lineageStatus || normalizedBaseEvidence.fields.lineageStatus,
            gpsLat: data.gpsLat ?? null,
            gpsLng: data.gpsLng ?? null,
            gpsAccuracy: data.gpsAccuracy ?? null,
            gpsTimestamp: data.gpsTimestamp ?? null,
            diagnosticLogs: data.diagnosticLogs ?? null,
            geographyId: data.geographyId ?? normalizedBaseEvidence.fields.geographyId,
            geographyType: data.geographyType ?? null,
            coordinates: normalizedBaseEvidence.fields.coordinates,
            evidenceClass: normalizedBaseEvidence.evidenceClass,
          };
        })
        .filter((p) => !p.deleted) as any;

      let geoEntities: any[] = [];
      try {
        geoEntities = await getGeographicEntities(projectId);
        const geoAlbumItems: AlbumPhoto[] = geoEntities.map((geo) => ({
          id: geo.id!,
          previewUrl: "",
          lat: geo.lat,
          lng: geo.lng,
          tipo: geo.metadata?.tipo || (geo.metadata?.isIndependentPoi ? "POI" : "Punto Geográfico"),
          comentario: geo.metadata?.comentario || geo.metadata?.name || "Punto Geográfico",
          evidenceType: "GEOGRAPHIC_VECTOR",
          isIndependentPoi: geo.metadata?.isIndependentPoi ?? true,
          fuente: "Mapa Táctico GEOINT",
          validado: true,
          createdAt: geo.createdAt || Date.now(),
          geographyId: projectData.geographyId ?? storedCanonicalGeography?.geographyId ?? null,
          geographyType: storedCanonicalGeography?.type ?? null,
        } as any));
        albumPhotos.push(...geoAlbumItems);
      } catch (geoErr) {
        console.warn("[ProjectContext] No se pudieron cargar entidades geográficas:", geoErr);
      }

      const canonicalGeography = adaptLegacyProjectGeography(
        {
          id: projectId,
          geometryType: projectData.geometryType,
          latitude: projectData.latitude ?? null,
          longitude: projectData.longitude ?? null,
          canonicalGeography: storedCanonicalGeography,
        },
        { geographicEntities: geoEntities }
      );
      const canonicalHypothesis = adaptLegacyProjectHypothesis({
        ...projectData,
        id: projectId,
        geographyId: canonicalGeography?.geographyId ?? projectData.geographyId ?? null,
        canonicalGeography,
      });
      let analysisObjective:AnalysisObjective|null=null;
      let analysisObjectiveStatus:"LOADED"|"UNAVAILABLE"="LOADED";
      try{analysisObjective=await readAnalysisObjective(projectId);}catch{analysisObjectiveStatus="UNAVAILABLE";}
      const hypothesisGate = canProceedWithInstitutionalAnalysis({id:projectId,canonicalHypothesis,analysisObjective,analysisObjectiveStatus});
      const docsColRef = collection(firestore, "projects", projectId, "documents");
      const docsSnap = await getDocs(query(docsColRef, orderBy("createdAt", "asc")));
      const projectDocs: ProjectDocument[] = docsSnap.docs
        .map(doc => ({
          id: doc.id,
          ...doc.data()
        } as any))
        .filter((d: any) => !d.deleted);
      const governedAlbumPhotos = sortGeographicEvidence(mergeAdditionalPhotoEvidence(albumPhotos, projectDocs, {
        projectId,
        geographyId: canonicalGeography?.geographyId ?? projectData.geographyId ?? null,
        geographyType: canonicalGeography?.type ?? null,
      }), canonicalGeography) as AlbumPhoto[];

      let denueAnalyticalWorkflow: {
        relations: DenueAnalyticalRelation[];
        reviewLedgers: DenueAnalyticalReviewLedger[];
      } = { relations: [], reviewLedgers: [] };
      try {
        denueAnalyticalWorkflow = await loadDenueAnalyticalWorkflow(projectId);
      } catch (workflowError) {
        console.error("[ProjectContext] DENUE analytical workflow unavailable:", workflowError);
      }

      // Canonical findings enrich consumers in memory; opening a project never reconciles storage.
      let effectiveApprovedFindingRefs = deriveEffectiveApprovedFindingRefs(projectData.approvedFindingRefs, []);
      try {
        const response = await fetch(`/api/expedientes/${projectId}/streetview/findings`);
        if (!response.ok) throw new Error(`Findings HTTP ${response.status}`);
        const payload = await response.json();
        effectiveApprovedFindingRefs = deriveEffectiveApprovedFindingRefs(
          projectData.approvedFindingRefs,
          Array.isArray(payload) ? payload : payload?.findings,
        );
      } catch (findingsError) {
        console.warn("[ProjectContext] Canonical finding refs unavailable; retaining stored refs:", findingsError);
      }

      let denueContextStatus:Project['denueContextStatus'];
      if(projectData.denueContextRef){
        try{const context=await loadPerfiladorDenueContext(projectId);projectData.denuePois=context.pois;denueContextStatus=context.stale?'STALE':'CURRENT';}
        catch{projectData.denuePois=[];denueContextStatus='UNAVAILABLE';console.warn('DENUE_CONTEXT_NOT_HYDRATED');}
      }
      const loadedProject = {
        id: projectId,
        nombre: projectData.name,
        geometryType: projectData.geometryType,
        descripcion: projectData.descripcion || "",
        ...projectData,
        denueContextStatus,
        approvedFindingRefs: effectiveApprovedFindingRefs,
        canonicalGeography,
        geographyId: canonicalGeography?.geographyId ?? projectData.geographyId ?? null,
        geographyValidationStatus: canonicalGeography?.validationStatus ?? projectData.geographyValidationStatus ?? "INVALID",
        canonicalHypothesis,
        analysisObjective,
        analysisObjectiveStatus,
        hypothesisRequirementSatisfied: hypothesisGate.hypothesisRequirementSatisfied,
        denueAnalyticalRelations: denueAnalyticalWorkflow.relations,
        denueAnalyticalReviewLedger: denueAnalyticalWorkflow.reviewLedgers,
      };
      if(!isCurrentLoad())return;
      setIsReadOnly(!canModify);
      initialPhotoTarget.current={project:loadedProject as Project,actorId:String(user?.id??""),canWrite:canModify};
      setProject(current=>{
        const resolved=current?.id===projectId&&current.analysisObjective&&current.analysisObjective.version>(loadedProject.analysisObjective?.version??0)
          ?{...loadedProject,analysisObjective:current.analysisObjective,analysisObjectiveStatus:current.analysisObjectiveStatus??'LOADED' as const}:loadedProject;
        return {...resolved,hypothesisRequirementSatisfied:canProceedWithInstitutionalAnalysis(resolved).allowed,
          reportReadyAssessment:assessReportReadiness({...resolved,album:governedAlbumPhotos,documents:projectDocs})};
      });
      const draftScope=actorId+"/"+projectId,baseline=persistedPhotoContexts.current.scope===draftScope?persistedPhotoContexts.current.values:new Map<string,string>();
      setAlbum(previous=>preservePhotoContextDrafts(previous,governedAlbumPhotos,baseline));
      persistedPhotoContexts.current={scope:draftScope,values:new Map(governedAlbumPhotos.map(p=>[p.id,photoReviewContext(p)]))};
      setSelectedIds(governedAlbumPhotos.filter((photo) => !photo.replacedByInitialPhotoId && !isAdditionalPhotoEvidence(photo)).map((photo) => photo.id));
      setDocuments(projectDocs);

      if (projectData.iaAnalysis) {
        setAnalysisResultState(projectData.iaAnalysis);
      } else if (Array.isArray((projectData as any).analysisOutputs)) {
        setAnalysisResultState({
          analysisOutputs: (projectData as any).analysisOutputs,
        } as AnalysisResult);
      } else {
        setAnalysisResultState(null);
      }
    } catch (err: any) {
      if(!isCurrentLoad())return;
      console.error("Error cargando proyecto:", err);
      alert("Error al abrir expediente: " + err.message);
      setProject(null);
      setAlbum([]);
      throw err;
    }
  }, [user]);

  const applyAnalysisObjective=useCallback((projectId:string,objective:AnalysisObjective|null,status:"LOADED"|"UNAVAILABLE"="LOADED")=>{
    setProject(current=>{if(current?.id!==projectId||(objective&&current.analysisObjective&&current.analysisObjective.version>objective.version))return current;const updated={...current,analysisObjective:objective,analysisObjectiveStatus:status};
      return {...updated,hypothesisRequirementSatisfied:canProceedWithInstitutionalAnalysis(updated).allowed};});
  },[]);

  const reloadDenueAnalyticalWorkflow = useCallback(async () => {
    if (!project?.id) return;
    const scope=project.id,[workflow,context]=await Promise.allSettled([loadDenueAnalyticalWorkflow(scope),loadPerfiladorDenueContext(scope)]);
    if(context.status!=='fulfilled')throw Error('No se pudo cargar el contexto DENUE completo. Vuelve a abrir el expediente.');
    setProject((current) => current?.id===scope ? {
      ...current,
      denuePois:context.value.pois,denueContextRef:context.value.contextRef||undefined,denueContextStatus:context.value.stale?'STALE':'CURRENT',
      ...(workflow.status==='fulfilled'?{denueAnalyticalRelations:workflow.value.relations,denueAnalyticalReviewLedger:workflow.value.reviewLedgers}:{}),
    } : current);
  }, [project?.id]);

  const addPhotoToAlbum = useCallback(
    (photo: Omit<AlbumPhoto, "id">, id?: string) => {
      const unlocatedAdditionalPhoto = photo.geometryRole === "NONE" && photo.lat === null && photo.lng === null;
      if (!unlocatedAdditionalPhoto && (photo.lat == null || photo.lng == null || !Number.isFinite(photo.lat) || !Number.isFinite(photo.lng))) {
        console.warn(
          "[ProjectContext] Intento de agregar foto sin coordenadas; se descarta."
        );
        return;
      }
      const photoId=id??generateId();
      setAlbum(prev=>prev.some(item=>item.id===photoId)?prev:[...prev,{...photo,id:photoId}]);
    },
    []
  );

  const uploadAndAddPhoto = useCallback(async (
    file: File,
    lat: number | null,
    lng: number | null,
    metadata?: {
      initialProjectId?: string;
      initialCaptureId?: string;
      initialEvidenceOrigin?: "FIELD" | "CABINET";
      imageInputMethod?: ExpedienteImageInput;
      replacesInitialPhotoId?: string;
      addAfterTerritorialOrder?: number;
      gpsAccuracy?: number | null;
      gpsTimestamp?: number | null;
      gpsSource?: string;
      exifLat?: number | null;
      exifLng?: number | null;
      gpsLat?: number | null;
      gpsLng?: number | null;
      diagnosticLogs?: string;
      validado?: boolean;
      geometryRole?: string;
      tipo?: string;
      comentario?: string;
      isIndependentPoi?: boolean;
      territorialRef?: TerritorialEvidenceReference | null;
      evidenceOrigin?: EvidenceOrigin;
      collectionMethod?: CollectionMethod;
      evidenceCategoryClass?: EvidenceCategoryClass;
      sourceProvider?: SourceProvider;
      confidenceLevel?: EvidenceConfidenceLevel;
      confidencePercentage?: number;
      confidenceFactors?: ConfidenceFactors;
      streetViewCategory?: string;
      streetViewSource?: string;
      streetViewMetadata?: StreetViewMetadata;
      humanValidationStatus?: AlbumPhoto["humanValidationStatus"];
      validationSource?: AlbumPhoto["validationSource"];
      lineage?: CanonicalLineageNode[];
      lineageStatus?: LineageStatus;
      aiAnalyticalOutput?: AiAnalyticalOutput | null;
      analysisType?: string | null;
      evidenceType?: string;
    }
  ) => {
    const target=metadata?.initialProjectId?initialPhotoTarget.current:null;
    if(metadata?.initialProjectId&&(!target||target.project.id!==metadata.initialProjectId||target.actorId!==String(user?.id??"")||!target.canWrite))throw new Error("No se ha recuperado el expediente para guardar sus fotografías.");
    if(!metadata?.initialProjectId&&isReadOnly)throw new Error("Expediente en modo lectura (Auditoría).");
    const photoProject=target?.project??project;
    if(!photoProject)throw new Error("No hay un proyecto activo para subir la foto.");
    const noCoordinates = lat === null && lng === null && metadata?.initialProjectId && metadata.geometryRole === "NONE" && !metadata.territorialRef;
    if (!noCoordinates && (lat === null || lng === null || !Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat)>90 || Math.abs(lng)>180)) throw new Error("La fotografía requiere una ubicación válida.");
    if(metadata?.initialCaptureId&&!/^[a-f0-9-]{36}$/i.test(metadata.initialCaptureId))throw new Error("Identificador de captura inválido.");
    const initialId=metadata?.initialCaptureId;
    const uploadActorId=String(user?.id??"");
    const replacementId=metadata?.replacesInitialPhotoId;
    const addingNode = metadata?.addAfterTerritorialOrder !== undefined;
    if (addingNode && (!initialId || replacementId || !photoProject.canonicalGeography || lat === null || lng === null)) throw Error("Adición territorial inválida.");
    const insertion = addingNode ? insertExpedienteNode(photoProject.id, photoProject.canonicalGeography!, metadata!.addAfterTerritorialOrder!, { lat: lat!, lng: lng! }, initialId!) : null;
    if(replacementId&&(!initialId||!/^[-_a-zA-Z0-9]{1,150}$/.test(replacementId)||replacementId===initialId||(metadata?.initialEvidenceOrigin!=="FIELD" && !(metadata?.imageInputMethod === "FILE" && metadata?.initialEvidenceOrigin === "CABINET"))))throw Error("Reemplazo inválido.");
    const initialHash=initialId?Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",await file.arrayBuffer()))).map(b=>b.toString(16).padStart(2,"0")).join(""):null;
    if (replacementId) {
      // Renew the project grant even if the mobile browser suspended the auth refresh timer.
      const access = await prepareInstitutionalProjectRead(photoProject.id);
      if (!access.allowed) throw Error("No se pudo renovar el acceso al expediente. Verifica tu sesión y reintenta.");
      if (visibleEvidenceTarget.current.actorId !== uploadActorId) throw Error("La sesión cambió. La fotografía sigue pendiente.");
    }
    if(initialId){
      const captureRef = doc(getDb(), "projects", photoProject.id, "photos", initialId);
      const saved = await getDoc(captureRef).catch(async error => {
        if (!replacementId || error?.code !== "permission-denied") throw error;
        await connectInstitutionalFirebase();
        if (visibleEvidenceTarget.current.actorId !== uploadActorId) throw Error("La sesión cambió. La fotografía sigue pendiente.");
        return getDoc(captureRef);
      });
      if(saved.exists()){
        if((saved.data().initialCaptureSha256!==initialHash || saved.data().replacesInitialPhotoId!==replacementId))throw new Error("La captura guardada no coincide con el archivo pendiente.");
        if ((replacementId || addingNode) && visibleEvidenceTarget.current.projectId === photoProject.id && visibleEvidenceTarget.current.actorId === uploadActorId) await loadProject(photoProject.id);
        return;
      }
    }

    const insertionBaseline = insertion ? await getDoc(doc(getDb(), "projects", photoProject.id)) : null;
    const insertionPhotos = insertion ? await getDocs(collection(getDb(), "projects", photoProject.id, "photos")) : null;

    // 1. Comprimir imagen
    const compressedFile = await imageCompression(file, { ...COMPRESSION_OPTIONS, preserveExif: file.type === "image/jpeg" });

    if(visibleEvidenceTarget.current.actorId!==uploadActorId)throw new Error("La sesión cambió; la fotografía permanece pendiente.");
    // 2. Subir a Firebase Storage
    const storage = getStorage();
    const photoId = initialId || generateId();
    let storageRef = ref(storage, `projects/${photoProject.id}/${photoId}.jpg`);
    const uploadMetadata = {
      contentType: "image/jpeg",
      ...(initialHash ? { customMetadata: { initialCaptureSha256: initialHash } } : {}),
    };
    let reusedInitialPhoto = false;
    const upload = async () => {
      try {
        await uploadBytes(storageRef, compressedFile, uploadMetadata);
      } catch (error) {
      if (isStorageBillingDisabled(error)) throw storageBillingError();
      if (!initialHash) throw error;
      const existing = await getMetadata(storageRef).catch(metadataError => {
        if (isStorageBillingDisabled(metadataError)) throw storageBillingError();
        return null;
      });
      if (!existing) throw error;
      if (existing.customMetadata?.initialCaptureSha256 === initialHash && existing.contentType === "image/jpeg") {
        reusedInitialPhoto = true;
      } else if (!existing.customMetadata?.initialCaptureSha256) {
        // An interrupted upload from an older release has no original hash.
        // Preserve its bytes and retry at a deterministic, verifiable location.
        storageRef = ref(storage, `projects/${photoProject.id}/${photoId}-${initialHash}.jpg`);
        try {
          await uploadBytes(storageRef, compressedFile, uploadMetadata);
        } catch (retryError) {
          if (isStorageBillingDisabled(retryError)) throw storageBillingError();
          const retry = await getMetadata(storageRef).catch(metadataError => {
            if (isStorageBillingDisabled(metadataError)) throw storageBillingError();
            return null;
          });
          if (retry?.customMetadata?.initialCaptureSha256 !== initialHash || retry.contentType !== "image/jpeg") throw retryError;
          reusedInitialPhoto = true;
        }
      } else throw error;
      }
    };
    try {
      await upload();
    } catch (error) {
      if ((error as { code?: string })?.code !== "storage/unauthorized") throw error;
      await connectInstitutionalFirebase();
      if (visibleEvidenceTarget.current.actorId !== uploadActorId) throw Error("La sesión cambió. La fotografía sigue pendiente.");
      await upload();
    }
    const downloadURL = await getDownloadURL(storageRef).catch(error => {
      if (isStorageBillingDisabled(error)) throw storageBillingError();
      throw error;
    });

    const defaultTipo = metadata?.tipo || "LEGACY_UNCLASSIFIED";

    let photoDocId = photoId;

    const isStreetView = defaultTipo === "STREET_VIEW" || 
                         defaultTipo === "REMOTE_STREET_VIEW" || 
                         metadata?.gpsSource === "STREET_VIEW" || 
                         (metadata as any)?.evidenceType === "VIRTUAL_STREET_VIEW" || 
                         (metadata as any)?.tipo === "REMOTE_STREET_VIEW" || 
                         (metadata as any)?.tipo === "STREET_VIEW";

    const resolvedTipo = (metadata as any)?.tipo || (isStreetView ? "REMOTE_STREET_VIEW" : defaultTipo);
    const normalizedBaseEvidence = normalizeInstitutionalBaseEvidence({
      id: photoId,
      evidenceId: photoId,
      sourceEvidenceId: photoId,
      expedienteId: photoProject.id,
      geographyId: photoProject.canonicalGeography?.geographyId ?? null,
      geographyType: photoProject.canonicalGeography?.type ?? null,
      lat,
      lng,
      legacy: false,
    });

    // 3. Guardar metadatos en Firestore. Si falla, retirar el binario para no dejar un éxito parcial.
    const firestore = getDb();
    const photosColRef = collection(firestore, "projects", photoProject.id, "photos");
    const photoDocData = {
        ...(initialId?{initialCaptureId:initialId,initialCaptureSha256:initialHash}:{}),
        ...(metadata?.initialEvidenceOrigin ? {initialEvidenceOrigin:metadata.initialEvidenceOrigin} : {}),
        ...(metadata?.imageInputMethod ? {imageInputMethod:metadata.imageInputMethod} : {}),
        ...(replacementId ? {replacesInitialPhotoId:replacementId} : {}),
        url: downloadURL,
        storagePath: storageRef.fullPath,
        lat,
        lng,
        projectId: photoProject.id,
        expedienteId: photoProject.id,
        evidenceId: normalizedBaseEvidence.fields.evidenceId,
        sourceEvidenceId: normalizedBaseEvidence.fields.sourceEvidenceId,
        traceabilityId: normalizedBaseEvidence.fields.traceabilityId,
        lineage: metadata?.lineage ?? normalizedBaseEvidence.fields.lineage,
        lineageStatus: metadata?.lineageStatus ?? normalizedBaseEvidence.fields.lineageStatus,
        coordinates: normalizedBaseEvidence.fields.coordinates,
        evidenceClass: normalizedBaseEvidence.evidenceClass,
        createdAt: Date.now(),
        geometryRole: metadata?.geometryRole || geographicEvidenceRole({ tipo: resolvedTipo, territorialRef: metadata?.territorialRef }),
        tipo: resolvedTipo,
        fuente: isStreetView ? "Google Street View" : (metadata?.imageInputMethod === "FILE" ? "Archivo aportado por el usuario" : ((metadata as any)?.fuente || "Inspección de Campo")),
        evidenceType: isStreetView ? "VIRTUAL_STREET_VIEW" : (metadata?.geometryRole === "NONE" ? "ADDITIONAL_PHOTO" : metadata?.evidenceType || "ANALYST_PHOTO"),
        comentario: metadata?.comentario || "",
        isGeometry: Boolean(metadata?.territorialRef) && metadata?.geometryRole !== "NONE",
        isIndependentPoi: metadata?.isIndependentPoi || false,
        territorialRef: metadata?.territorialRef ?? null,
        gpsAccuracy: metadata?.gpsAccuracy ?? null,
        gpsTimestamp: metadata?.gpsTimestamp ?? null,
        gpsSource: metadata?.gpsSource ?? "SOLO_EXIF",
        exifLat: metadata?.exifLat ?? null,
        exifLng: metadata?.exifLng ?? null,
        gpsLat: metadata?.gpsLat ?? null,
        gpsLng: metadata?.gpsLng ?? null,
        diagnosticLogs: metadata?.diagnosticLogs ?? "Carga estándar",
        validado: metadata?.validado ?? false,
        geographyId: photoProject.canonicalGeography?.geographyId ?? null,
        geographyType: photoProject.canonicalGeography?.type ?? null,
        humanValidationStatus: (metadata as any)?.humanValidationStatus || (isStreetView ? "PENDING_REVIEW" : "UNREVIEWED"),
        validationSource: metadata?.validationSource || (isStreetView ? "CANONICAL_FIELD" : "ABSENT"),
        evidenceOrigin: metadata?.evidenceOrigin ?? null,
        collectionMethod: metadata?.collectionMethod ?? null,
        evidenceCategoryClass: metadata?.evidenceCategoryClass ?? null,
        confidenceLevel: metadata?.confidenceLevel ?? null,
        confidencePercentage: metadata?.confidencePercentage ?? null,
        confidenceFactors: metadata?.confidenceFactors ?? null,
        streetViewMetadata: metadata?.streetViewMetadata ?? null,
        aiAnalyticalOutput: metadata?.aiAnalyticalOutput ?? null,
        streetViewCategory: metadata?.streetViewCategory || null,
        streetViewSource: metadata?.streetViewSource || (isStreetView ? "Google Street View" : null),
        analysisType: metadata?.analysisType || (isStreetView ? "STREET_VIEW" : null),

        // Regla gobernada por contrato determinista (EGE Contract Rules)
        ...(isStreetView || resolvedTipo === "REMOTE_STREET_VIEW" ? {
          category: "STREET_VIEW",
          classification: "REMOTE_VISUAL",
          sourceProvider: metadata?.sourceProvider || "GOOGLE_STREET_VIEW",
          isStreetView: true
        } : {})
    };
    const photoDocRef = await persistPhotoMetadataWithStorageRollback<{id:string;alreadySaved?:boolean}>({
      persistMetadata: () => initialId ? runTransaction(firestore,async transaction=>{
        const photoRef=doc(photosColRef,initialId),saved=await transaction.get(photoRef);
        if(saved.exists()){
          if((saved.data().initialCaptureSha256!==initialHash || saved.data().replacesInitialPhotoId!==replacementId))throw new Error("La captura guardada no coincide con el archivo pendiente.");
          return {id:initialId,alreadySaved:true};
        }
        if(replacementId){
          const originalRef=doc(photosColRef,replacementId);
          const projectRef = doc(firestore, "projects", photoProject.id);
          const projectSnapshot = await transaction.get(projectRef);
          const originalSnapshot=await transaction.get(originalRef);
          const original=originalSnapshot.data();
          if(!originalSnapshot.exists()||!original||original.deleted||original.lifecycleDeletionPending||original.replacedByInitialPhotoId||(!original.territorialRef && !original.isIndependentPoi && !original.initialEvidenceOrigin))throw Error("La imagen ya no está disponible para reemplazar.");
          const geographyId = projectSnapshot.data()?.canonicalGeography?.geographyId;
          if (!geographyId || geographyId !== photoProject.canonicalGeography?.geographyId ||
              (original.geographyId != null && original.geographyId !== geographyId)) {
            throw Error("La geografía cambió. Abre de nuevo el expediente.");
          }
          const rawGeography = projectSnapshot.data()?.canonicalGeography;
          const geography = deserializeCanonicalGeographyFromFirestore(rawGeography);
          const ref = spatialCorridorReferenceMapper(rawGeography)(original.territorialRef);
          const originalPoint = replacementImagePoint({ ...original, territorialRef: ref }, geography);
          const captureLat = metadata?.imageInputMethod === "CAMERA" ? metadata.gpsLat : lat;
          const captureLng = metadata?.imageInputMethod === "CAMERA" ? metadata.gpsLng : lng;
          if (!originalPoint || typeof captureLat !== "number" || typeof captureLng !== "number" || lat !== captureLat || lng !== captureLng ||
              !validExpedienteReplacement(originalPoint, captureLat, captureLng, metadata ?? {}, true)) {
            throw Error("El archivo debe conservar las coordenadas del punto seleccionado. La cámara requiere coordenadas GPS válidas.");
          }
          if (ref && geography && !original.isIndependentPoi) {
            const updated = replaceExpedienteNode(photoProject.id, geography, ref, { lat, lng });
            if (lat !== originalPoint.lat || lng !== originalPoint.lng) {
              transaction.update(projectRef, { canonicalGeography: serializeCanonicalGeographyForFirestore(updated) });
            }
          }
          transaction.update(originalRef,{replacedByInitialPhotoId:initialId,replacedAt:Date.now(),replacedByActorId:uploadActorId});
          transaction.set(photoRef,sanitizeFirestorePayload({...photoDocData,territorialRef:original.territorialRef??null,geometryRole:original.geometryRole??"NONE",isGeometry:original.isGeometry===true,isIndependentPoi:original.isIndependentPoi===true}));
        }else if (insertion) {
          const projectRef = doc(firestore, "projects", photoProject.id);
          const current = await transaction.get(projectRef);
          const stored = deserializeCanonicalGeographyFromFirestore(current.data()?.canonicalGeography);
          if (current.data()?.photoCount !== insertionBaseline?.data()?.photoCount || !stored || JSON.stringify(stored.geometry) !== JSON.stringify(photoProject.canonicalGeography?.geometry) || stored.updatedAt !== photoProject.canonicalGeography?.updatedAt) throw Error("La geografía cambió. Abre de nuevo el expediente.");
          const references = insertionPhotos!.docs.filter(photo => photo.data().territorialRef);
          const snapshots = await Promise.all(references.map(photo => transaction.get(photo.ref)));
          const normalizeRef = spatialCorridorReferenceMapper(current.data()?.canonicalGeography);
          snapshots.forEach(snapshot => {
            const data = snapshot.data();
            if (snapshot.exists() && data?.territorialRef) transaction.update(snapshot.ref, { territorialRef: insertion.shiftRef(normalizeRef(data.territorialRef)!) });
          });
          transaction.set(photoRef, sanitizeFirestorePayload({ ...photoDocData, territorialRef: insertion.addedRef, isGeometry: true, geometryRole: insertion.addedRef.role }));
          transaction.update(projectRef, { canonicalGeography: serializeCanonicalGeographyForFirestore(insertion.geography) });
        }else{
          transaction.set(photoRef,sanitizeFirestorePayload(photoDocData));
        }
        transaction.update(doc(firestore,"projects",photoProject.id),{photoCount:increment(1)});
        return {id:initialId,alreadySaved:false};
      }) : addDoc(photosColRef, sanitizeFirestorePayload(photoDocData)),
      cleanupStorage: async () => {
        if(initialId&&(await getDoc(doc(photosColRef,initialId))).exists())return;
        if (!reusedInitialPhoto) await deleteObject(storageRef);
      },
    });
    photoDocId = photoDocRef.id;
    if (insertion || replacementId) {
      if (visibleEvidenceTarget.current.projectId === photoProject.id && visibleEvidenceTarget.current.actorId === uploadActorId) await loadProject(photoProject.id);
      return;
    }
    if ("alreadySaved" in photoDocRef && photoDocRef.alreadySaved) {
      if ((replacementId || addingNode) && visibleEvidenceTarget.current.projectId === photoProject.id && visibleEvidenceTarget.current.actorId === uploadActorId) await loadProject(photoProject.id);
      return;
    }

    // Initial captures commit their counter in the same transaction to keep retries idempotent.
    if(!initialId)try {
      const projectDocRef = doc(firestore, "projects", photoProject.id);
      await updateDoc(projectDocRef, {
        photoCount: increment(1)
      });
    } catch (err: any) {
      console.warn("[ProjectContext] La foto quedó persistida, pero no se pudo actualizar photoCount:", err);
    }

    if(visibleEvidenceTarget.current.projectId!==photoProject.id||visibleEvidenceTarget.current.actorId!==uploadActorId)return;
    // 5. Actualizar estado local para reflejar en UI
    addPhotoToAlbum({
      previewUrl: downloadURL,
      initialEvidenceOrigin:metadata?.initialEvidenceOrigin,
      imageInputMethod:metadata?.imageInputMethod,
      replacesInitialPhotoId:replacementId,
      lat,
      lng,
      geometryRole: photoDocData.geometryRole,
      isGeometry: photoDocData.isGeometry,
      projectId: photoProject.id,
      tipo: resolvedTipo,
      fuente: isStreetView ? "Google Street View" : (metadata?.imageInputMethod === "FILE" ? "Archivo aportado por el usuario" : ((metadata as any)?.fuente || "Inspección de Campo")),
      evidenceType: isStreetView ? "VIRTUAL_STREET_VIEW" : (metadata?.geometryRole === "NONE" ? "ADDITIONAL_PHOTO" : metadata?.evidenceType || "ANALYST_PHOTO"),
      comentario: metadata?.comentario || "",
      isIndependentPoi: metadata?.isIndependentPoi || false,
      territorialRef: metadata?.territorialRef ?? null,
      file: compressedFile,
      evidenceId: normalizedBaseEvidence.fields.evidenceId || undefined,
      sourceEvidenceId: normalizedBaseEvidence.fields.sourceEvidenceId,
      traceabilityId: normalizedBaseEvidence.fields.traceabilityId,
      expedienteId: normalizedBaseEvidence.fields.expedienteId,
      lineage: metadata?.lineage ?? normalizedBaseEvidence.fields.lineage,
      lineageStatus: metadata?.lineageStatus ?? normalizedBaseEvidence.fields.lineageStatus,
      coordinates: normalizedBaseEvidence.fields.coordinates,
      evidenceClass: normalizedBaseEvidence.evidenceClass,
      gpsAccuracy: metadata?.gpsAccuracy ?? null,
      gpsTimestamp: metadata?.gpsTimestamp ?? null,
      gpsSource: metadata?.gpsSource ?? "SOLO_EXIF",
      exifLat: metadata?.exifLat ?? null,
      exifLng: metadata?.exifLng ?? null,
      gpsLat: metadata?.gpsLat ?? null,
      gpsLng: metadata?.gpsLng ?? null,
      diagnosticLogs: metadata?.diagnosticLogs ?? "Carga estándar",
      validado: metadata?.validado ?? false,
      geographyId: photoProject.canonicalGeography?.geographyId ?? null,
      geographyType: photoProject.canonicalGeography?.type ?? null,
      humanValidationStatus: metadata?.humanValidationStatus || (isStreetView ? "PENDING_REVIEW" : "UNREVIEWED"),
      validationSource: metadata?.validationSource || (isStreetView ? "CANONICAL_FIELD" : "ABSENT"),
      evidenceOrigin: metadata?.evidenceOrigin ?? null,
      collectionMethod: metadata?.collectionMethod ?? null,
      evidenceCategoryClass: metadata?.evidenceCategoryClass ?? null,
      confidenceLevel: metadata?.confidenceLevel ?? null,
      confidencePercentage: metadata?.confidencePercentage ?? null,
      confidenceFactors: metadata?.confidenceFactors ?? null,
      streetViewMetadata: metadata?.streetViewMetadata ?? null,
      aiAnalyticalOutput: metadata?.aiAnalyticalOutput ?? null,
      streetViewCategory: metadata?.streetViewCategory || null,
      streetViewSource: metadata?.streetViewSource || (isStreetView ? "Google Street View" : null),
      analysisType: metadata?.analysisType || (isStreetView ? "STREET_VIEW" : null),

      // Regla gobernada por contrato determinista (EGE Contract Rules)
      ...(isStreetView || resolvedTipo === "REMOTE_STREET_VIEW" ? {
        category: "STREET_VIEW",
        classification: "REMOTE_VISUAL",
        sourceProvider: metadata?.sourceProvider || "GOOGLE_STREET_VIEW",
        isStreetView: true
      } : {})
    } as any, photoDocId);

    // Auto-seleccionar la foto en la lista activa para asegurar su exportación
    setSelectedIds((prev) => {
      if (prev.includes(photoDocId)) return prev;
      return [...prev, photoDocId];
    });

  }, [project, user, addPhotoToAlbum, isReadOnly, setSelectedIds, loadProject]);

  const createGeographicEntity = useCallback(
    async (params: {
      lat: number;
      lng: number;
      type: "POI" | "VERTEX" | "EVIDENCE_LOCATION";
      name?: string;
      comentario?: string;
      isIndependentPoi?: boolean;
      isVertex?: boolean;
      sourceOperationId?:string;
    }) => {
      if (isReadOnly) throw new Error("Expediente en modo lectura (Auditoría).");
      if (!project) throw new Error("No hay un proyecto activo para crear el punto geográfico.");

      if(params.sourceOperationId&&!/^[a-f0-9-]{36}$/i.test(params.sourceOperationId))throw new Error("Identificador de punto inválido.");
      const entityId=params.sourceOperationId||`geo_${Date.now()}_${Math.random().toString(36).substring(2,7)}`;
      const comment = params.comentario || params.name || (params.isIndependentPoi ? "POI creado desde mapa." : "Vértice de trazado.");
      const resolvedTipo = params.isIndependentPoi ? "POI" : (project.geometryType === "lineal" ? "Corredor" : "Polígono");

      await saveGeographicEntity({
        id: entityId,
        projectId: project.id,
        lat: params.lat,
        lng: params.lng,
        type: params.type,
        geometryType: project.geometryType || "individual",
        source: "MAP_VECTOR",
        createdAt: Date.now(),
        metadata: {
          name: params.name || "",
          comentario: comment,
          isIndependentPoi: params.isIndependentPoi ?? true,
          isVertex: params.isVertex ?? false,
          tipo: resolvedTipo,
        },
      });

      addPhotoToAlbum(
        {
          previewUrl: "",
          lat: params.lat,
          lng: params.lng,
          tipo: resolvedTipo,
          fuente: "Mapa Táctico GEOINT",
          evidenceType: "GEOGRAPHIC_VECTOR",
          comentario: comment,
          isIndependentPoi: params.isIndependentPoi ?? true,
          gpsSource: params.isIndependentPoi ? "POI_MAPA" : "VERTICE_MAPA",
          validado: true,
          createdAt: Date.now(),
          geographyId: project.canonicalGeography?.geographyId ?? null,
          geographyType: project.canonicalGeography?.type ?? null,
        } as any,
        entityId
      );

      return entityId;
    },
    [isReadOnly, project, addPhotoToAlbum]
  );

  const uploadDocument = useCallback(async (file: File, context: string, options?:{captureId:string; deferAnalysis?:boolean;omitLocation?:boolean;location?:EvidenceReferenceLocation}) => {
    if (isReadOnly) throw new Error("Expediente en modo lectura (Auditoría).");
    if (!project) throw new Error("No hay un proyecto activo para subir el anexo.");
    if (!file.size || file.size > 50 * 1024 * 1024) throw Error("Selecciona un archivo de hasta 50 MB con contenido.");
    context=additionalEvidenceContext(context);
    const referenceLocation=options?.location?validateEvidenceReferenceLocation(options.location):null;
    if(options?.omitLocation&&referenceLocation)throw Error("Selecciona una referencia o continúa sin coordenadas.");
    const uploadActorId=String(user?.id??"");
    const access = await prepareInstitutionalProjectRead(project.id);
    if (!access.allowed) throw Error("No se pudo renovar el acceso al expediente. Verifica tu sesión y reintenta.");
    if (getAuthInstance().currentUser?.uid !== `user:${uploadActorId}`) await connectInstitutionalFirebase();
    if (visibleEvidenceTarget.current.actorId !== uploadActorId) throw Error("La sesión cambió; la carga permanece pendiente.");
    const storage = getStorage();
    const docId = options?.captureId||generateId();
    if(options?.captureId&&!/^[a-f0-9-]{36}$/i.test(options.captureId))throw new Error("Identificador de anexo inválido.");
    let forensicIntegrity;
    try {
      const rawBytes = await file.arrayBuffer();
      forensicIntegrity = await createComputedFileIntegrityFromBytes({
        bytes: rawBytes,
        declaredMimeType: file.type || null,
        fileName: file.name,
      });
    } catch (err) {
      console.warn("[ProjectContext] No se pudo calcular SHA-256 real del archivo local.", err);
      forensicIntegrity = createHashUnavailableIntegrity({
        declaredMimeType: file.type || null,
        fileName: file.name,
      });
    }
    if(options?.captureId){
      if(!forensicIntegrity.rawSha256)throw new Error("No se pudo verificar el archivo pendiente.");
      const target = doc(getDb(), "projects", project.id, "documents", docId);
      const saved = await getDoc(target).catch(async error => {
        if (error?.code !== "permission-denied") throw error;
        await connectInstitutionalFirebase();
        if (visibleEvidenceTarget.current.actorId !== uploadActorId) throw Error("La sesión cambió; la carga permanece pendiente.");
        return getDoc(target);
      });
      if(saved.exists()){
        const data=saved.data();
        if(data.multimodalEvidence?.forensicIntegrity?.rawSha256!==forensicIntegrity.rawSha256||data.name!==file.name||data.context!==context)throw new Error("El anexo guardado no coincide con la carga pendiente.");
        if(options?.omitLocation!==undefined&&data.locationOmitted!==options.omitLocation)throw Error("La elección de ubicación del anexo guardado no coincide con la carga pendiente.");
        if(referenceLocation&&!sameEvidenceReferenceLocation(data.referenceLocation,referenceLocation))throw Error("La ubicación del anexo guardado no coincide con la carga pendiente.");
        const document={id:docId,...data} as ProjectDocument;
        if(visibleEvidenceTarget.current.projectId===project.id&&visibleEvidenceTarget.current.actorId===uploadActorId){
          setDocuments(prev=>prev.some(item=>item.id===docId)?prev:[...prev,document]);
          if(isImageEvidenceMimeType(file.type))setAlbum(prev=>mergeAdditionalPhotoEvidence(prev,[document],{projectId:project.id,geographyId:project.canonicalGeography?.geographyId??null,geographyType:project.canonicalGeography?.type??null}) as AlbumPhoto[]);
        }
        return;
      }
    }
    if(visibleEvidenceTarget.current.actorId!==uploadActorId)throw new Error("La sesión cambió; la carga permanece pendiente.");
    const storageRef = ref(storage, `projects/${project.id}/documents/${docId}_${file.name.replace(/[\\/]/g, "_")}`);
    const contentType = ["image/jpeg", "image/png"].includes(file.type) ? file.type : "application/octet-stream";
    const storageMetadata = {
      contentType,
      ...(contentType === "application/octet-stream" ? { contentDisposition: "attachment" } : {}),
      customMetadata: { sha256: forensicIntegrity.rawSha256 ?? "" },
    };
    await uploadBytes(storageRef, file, storageMetadata).catch(async error => {
      if (isStorageBillingDisabled(error)) throw storageBillingError();
      if (!options?.captureId || error?.code !== "storage/unauthorized" || !forensicIntegrity.rawSha256) throw error;
      const stored = await getMetadata(storageRef).catch(() => null);
      if (stored?.customMetadata?.sha256 !== forensicIntegrity.rawSha256 || stored?.size !== file.size) throw error;
    });
    const downloadURL = await getDownloadURL(storageRef);

    const firestore = getDb();
    const docsColRef = collection(firestore, "projects", project.id, "documents");
    const storagePath = storageRef.fullPath;
    const isAdditionalPhoto = isImageEvidenceMimeType(file.type);
    let additionalCoordinates: { lat: number; lng: number } | null = null;
    let additionalExifCoordinates: { lat: number; lng: number } | null = null;
    if (isAdditionalPhoto) {
      try {
        const exifr = await import("exifr");
        const gps = await exifr.gps(file);
        additionalCoordinates = geographicEvidenceCoordinates({ latitude: gps?.latitude, longitude: gps?.longitude });
        additionalExifCoordinates=additionalCoordinates;
      } catch { /* No EXIF is a valid absence, never use device/project coordinates. */ }
    }
    if(isAdditionalPhoto&&referenceLocation)additionalCoordinates={lat:referenceLocation.lat,lng:referenceLocation.lng};
    if(isAdditionalPhoto&&options?.omitLocation)additionalCoordinates=null;
    const normalizedAdditionalPhoto = isAdditionalPhoto
      ? normalizeInstitutionalBaseEvidence({
          id: docId,
          lat: additionalCoordinates?.lat ?? null,
          lng: additionalCoordinates?.lng ?? null,
          evidenceId: docId,
          sourceEvidenceId: docId,
          expedienteId: project.id,
          geographyId: project.canonicalGeography?.geographyId ?? project.geographyId ?? null,
          geographyType: project.canonicalGeography?.type ?? null,
          legacy: false,
        })
      : null;
    const docData = {
      name: file.name,
      url: downloadURL,
      type: file.type || "unknown",
      context,
      contextualizedAt:Date.now(),
      contextualizedBy:uploadActorId,
      ...(referenceLocation?{referenceLocation}:{}),
      ...(options?.omitLocation===undefined?{}:{locationOmitted:options.omitLocation}),
      createdAt: Date.now(),
      storagePath,
      ...(isAdditionalPhoto && normalizedAdditionalPhoto ? {
        evidenceType: ADDITIONAL_PHOTO_EVIDENCE_TYPE,
        geometryRole: NON_GEOMETRIC_PHOTO_ROLE,
        isGeometry: false,
        projectId: project.id,
        expedienteId: project.id,
        geographyId: project.canonicalGeography?.geographyId ?? project.geographyId ?? null,
        geographyType: project.canonicalGeography?.type ?? null,
        evidenceId: normalizedAdditionalPhoto.fields.evidenceId,
        sourceEvidenceId: normalizedAdditionalPhoto.fields.sourceEvidenceId,
        traceabilityId: normalizedAdditionalPhoto.fields.traceabilityId,
        lineage: normalizedAdditionalPhoto.fields.lineage,
        lineageStatus: "SUPPORTED" as const,
        evidenceClass: "INSTITUTIONAL_EVIDENCE" as const,
        coordinates: additionalCoordinates,
        lat: additionalCoordinates?.lat ?? null,
        lng: additionalCoordinates?.lng ?? null,
        gpsSource:options?.omitLocation?"UBICACION_NO_INCORPORADA":referenceLocation?.source??(additionalCoordinates ? "EXIF_GPS" : "SIN_GEOLOCALIZACION"),
        exifLat:options?.omitLocation?null:additionalExifCoordinates?.lat??null,
        exifLng:options?.omitLocation?null:additionalExifCoordinates?.lng??null,
        originalExifCoordinates:additionalExifCoordinates,
      } : {}),
      multimodalEvidence: createStoredRawMultimodalEvidence({
        evidenceId: docId,
        expedienteId: project.id,
        documentId: docId,
        fileName: file.name,
        mimeType: file.type || "unknown",
        size: file.size,
        storageReference: storagePath,
        ingestionSource: "USER_UPLOAD",
        geographyId: project.canonicalGeography?.geographyId ?? null,
        geographyType: project.canonicalGeography?.type ?? null,
        traceabilityId: normalizedAdditionalPhoto?.fields.traceabilityId ?? null,
        analystContext: context,
        forensicIntegrity,
      })
    };
    const docRef = await persistPhotoMetadataWithStorageRollback<{id:string}>({
      persistMetadata:()=>runTransaction(firestore,async transaction=>{
        const target=doc(docsColRef,docId),saved=await transaction.get(target);
        if(saved.exists()){
          const data=saved.data();if(data.multimodalEvidence?.forensicIntegrity?.rawSha256!==forensicIntegrity.rawSha256||data.name!==file.name||data.context!==context || (options?.omitLocation!==undefined&&data.locationOmitted!==options.omitLocation) || (referenceLocation && !sameEvidenceReferenceLocation(data.referenceLocation,referenceLocation)))throw new Error("El anexo guardado no coincide con la carga pendiente.");
        }else transaction.set(target,sanitizeFirestorePayload(docData));
        return {id:docId};
      }),
      cleanupStorage:async()=>{if(options?.captureId&&(await getDoc(doc(docsColRef,docId))).exists())return;await deleteObject(storageRef);},
    });
    const persistedDocument = { id: docRef.id, ...docData } as ProjectDocument;
    if(visibleEvidenceTarget.current.projectId!==project.id||visibleEvidenceTarget.current.actorId!==uploadActorId)return;
    setDocuments(prev => prev.some(item=>item.id===persistedDocument.id)?prev:[...prev, persistedDocument]);
    if (isAdditionalPhoto) {
      setAlbum((prev) => mergeAdditionalPhotoEvidence(prev, [persistedDocument], {
        projectId: project.id,
        geographyId: project.canonicalGeography?.geographyId ?? project.geographyId ?? null,
        geographyType: project.canonicalGeography?.type ?? null,
      }) as AlbumPhoto[]);
    }
    if (!options?.deferAnalysis && file.size <= 16 * 1024 * 1024 && context.trim() && context !== "PENDIENTE DE CONTEXTUALIZAR EN GABINETE") {
      try {
        const perfiladorAnalysis = await processPerfiladorAttachment(project.id, persistedDocument.id);
        if (visibleEvidenceTarget.current.projectId === project.id && visibleEvidenceTarget.current.actorId === uploadActorId) {
          setDocuments(prev => prev.map(item => item.id === persistedDocument.id ? { ...item, perfiladorAnalysis } : item));
        }
      } catch (error) {
        console.warn("[ProjectContext] El anexo se guardó y queda pendiente de procesamiento.", error);
      }
    }
  }, [project, isReadOnly, user]);

  const saveCustomDocument = useCallback(async (name: string, type: string, context: string, url = "") => {
    if (isReadOnly) throw new Error("Expediente en modo lectura (Auditoría).");
    if (!project) throw new Error("No hay un proyecto activo para guardar el anexo.");
    const firestore = getDb();
    const docsColRef = collection(firestore, "projects", project.id, "documents");
    const docData = {
      name,
      url,
      type,
      context,
      createdAt: Date.now()
    };
    const docRef = await addDoc(docsColRef, docData);
    setDocuments(prev => [...prev, { id: docRef.id, ...docData }]);
    return docRef.id;
  }, [project, isReadOnly]);

  const removeDocument = useCallback(async (id: string) => {
    if (isReadOnly) throw new Error("Expediente en modo lectura.");
    if (!project) return;
    await mutateInstitutionalLifecycle({ projectId: project.id, entityId: id, kind: "DOCUMENT", operation: "DELETE", operationId: `delete-document:${project.id}:${id}`, reason: "Eliminación institucional de documento" });
    setDocuments(prev => prev.filter(d => d.id !== id));
    setAlbum(prev => prev.filter(photo => photo.sourceDocumentId !== id && photo.id !== id));
    setSelectedIds(prev => prev.filter(photoId => photoId !== id));
  }, [project, isReadOnly]);

  const removePhotoFromAlbum = useCallback(async (id: string) => {
    if (isReadOnly) throw new Error("Expediente en modo lectura.");
    try {
      if (!project) return;
      const firestore = getDb();
      const photoToId = album.find((p) => p.id === id);
      if (!photoToId) return;
      planExpedienteImageDeletion(project.id, project.canonicalGeography, photoToId);

      // Invocar el ImageDeletionGovernanceService para procesar la lógica transversal
      const { updatedAlbum, auditLog } = ImageDeletionGovernanceService.deleteImage(
        photoToId,
        project.id,
        user?.username || "Usuario Local",
        album,
        project.geometryType || "polígono"
      );

      if (photoToId.sourceDocumentId) await mutateInstitutionalLifecycle({ projectId: project.id, entityId: photoToId.sourceDocumentId, kind: "DOCUMENT", operation: "DELETE", operationId: `delete-document:${project.id}:${photoToId.sourceDocumentId}`, reason: "Eliminación institucional de evidencia adicional" });
      else if (photoToId.evidenceType === "GEOGRAPHIC_VECTOR") await deleteGeographicEntity(project.id, id);
      else await mutateInstitutionalLifecycle({ projectId: project.id, entityId: id, kind: "PHOTO", operation: "SOFT_DELETE", operationId: `delete-photo:${project.id}:${id}`, reason: "Eliminación protegida de imagen conservando una geografía válida" });
      if (photoToId.territorialRef) {
        await loadProject(project.id);
        return;
      }

      // Actualizar estado reactivo
      setAlbum(prev => prev.filter(photo => photo.id !== id));
      if (photoToId.sourceDocumentId) setDocuments(prev => prev.filter(item => item.id !== photoToId.sourceDocumentId));
      setSelectedIds((prev) => prev.filter((x) => x !== id));
    } catch (err) {
      console.error("[ProjectContext] Error al eliminar foto:", err);
      throw err;
    }
  }, [project, isReadOnly, album, user, logAuditAction, loadProject]);

  const removeAllPhotosFromAlbum = useCallback(async (projectId: string) => {
    if (isReadOnly || !project || project.id !== projectId) throw new Error("Eliminación de álbum fuera del expediente autorizado.");
    // Each successful resource is reflected immediately; failures stop the batch.
    for (const photo of album) await removePhotoFromAlbum(photo.id);
  }, [isReadOnly, project, album, removePhotoFromAlbum]);

  const updatePhotoMeta = useCallback((id: string, meta: { tipo: string; comentario: string }) => {
    if (isReadOnly) return;
    setAlbum((prev) =>
      prev.map((p) => (p.id === id ? { ...p, ...meta,
        geometryRole: p.geometryRole,
        territorialRef: p.territorialRef } : p))
    );
  }, [isReadOnly]);

  const updatePhotoRelationship = useCallback(async (id: string, relationship: EvidenceRelationship) => {
    if (isReadOnly) return;
    if (!project) return;
    try {
      const firestore = getDb();
      const target = album.find(p => p.id === id);
      if (!target) throw new Error("PHOTO_RESOURCE_NOT_FOUND");
      const photoRef = doc(firestore, "projects", project.id, photoResourceCollection(target), target.sourceDocumentId || id);
      await updateDoc(photoRef, {
        evidenceRelationship: relationship
      });
      if (target.sourceDocumentId) setDocuments(items => items.map(item => item.id === target.sourceDocumentId ? { ...item, evidenceRelationship: relationship } : item));

      setAlbum((prev) =>
        prev.map((p) => (p.id === id ? { ...p, evidenceRelationship: relationship } : p))
      );
    } catch (err) {
      console.error("[ProjectContext] Error updating photo relationship:", err);
    }
  }, [isReadOnly, project, album]);

  const updatePhotoCoordinates = useCallback(async (id: string, lat: number, lng: number) => {
    if (isReadOnly) return;
    if (!project) return;
    try {
      const firestore = getDb();
      // Find the current photo to check if it's a map construct
      const currentPhoto = album.find((p) => p.id === id);
      const isMapUrl = currentPhoto && (
        currentPhoto.previewUrl?.includes("api-maps.yandex.ru") ||
        currentPhoto.previewUrl?.includes("openstreetmap.de") ||
        currentPhoto.gpsSource === "POI_MAPA" ||
        currentPhoto.gpsSource === "VERTICE_MAPA" ||
        currentPhoto.tipo?.startsWith("Barrido")
      );

      const updateData: any = { lat, lng };
      let newMapUrl = "";
      if (isMapUrl) {
        const apiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY || "";
        if (apiKey) {
          console.log("[ProjectContext] Actualizando mapa dinámico con Google Maps Static API (Habilitada por Analista)...");
          newMapUrl = `https://maps.googleapis.com/maps/api/staticmap?center=${lat},${lng}&zoom=16&size=600x400&maptype=roadmap&key=${apiKey}`;
        } else {
          console.warn("[ProjectContext] API Key de Google no detectada. Usando fallback estable de CartoDB (Voyager)...");
          newMapUrl = `https://basemaps.cartocdn.com/rastertiles/voyager_labels_under/16/${lng}/${lat}/600x400.png`;
        }
        updateData.url = newMapUrl;
        updateData.previewUrl = newMapUrl;
      }

      if (!currentPhoto) throw new Error("PHOTO_RESOURCE_NOT_FOUND");
      await updateDoc(doc(firestore, "projects", project.id, photoResourceCollection(currentPhoto), currentPhoto.sourceDocumentId || id), updateData);
      if (currentPhoto.sourceDocumentId) setDocuments(items => items.map(item => item.id === currentPhoto.sourceDocumentId ? { ...item, ...updateData } : item));
      setAlbum((prev) =>
        prev.map((p) => (p.id === id ? { ...p, lat, lng, ...(newMapUrl ? { previewUrl: newMapUrl } : {}) } : p))
      );
    } catch (err) {
      console.error("[ProjectContext] Error al actualizar coordenadas:", err);
    }
  }, [project, isReadOnly, album]);

  const togglePhotoSelection = useCallback((id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  }, []);

  const selectAllPhotos = useCallback(() => {
    setAlbum((prev) => {
      setSelectedIds(prev.filter(p => !p.replacedByInitialPhotoId).map((p) => p.id));
      return prev;
    });
  }, []);

  const clearSelection = useCallback(() => setSelectedIds([]), []);

  const setAnalysisResult = useCallback((result: AnalysisResult | null) => {
    setAnalysisResultState(result);
  }, []);

  const exportProjectData = useCallback(async (projectId: string) => {
    try {
      const firestore = getDb();
      const projectRef = doc(firestore, "projects", projectId);
      const projectSnap = await getDoc(projectRef);
      if (!projectSnap.exists()) throw new Error("Proyecto no encontrado en la nube.");
      const projectData = projectSnap.data();

      const photosColRef = collection(firestore, "projects", projectId, "photos");
      const photosSnap = await getDocs(query(photosColRef, orderBy("createdAt", "asc")));
      
      const photosData = photosSnap.docs.map(d => ({ id: d.id, ...d.data() }));

      const payload = {
        version: "2.0-cloud", // New version to differentiate
        project: { id: projectId, ...projectData },
        photos: photosData
      };

      const fileName = `${projectData.name.replace(/\s+/g, '_')}_Gabinete.json`;
      const fileToShare = new File([JSON.stringify(payload, null, 2)], fileName, { type: "application/json" });

      const triggerDownload = () => {
        const url = URL.createObjectURL(fileToShare);
        const a = document.createElement("a");
        a.href = url;
        a.download = fileName;
        document.body.appendChild(a);
        a.click();
        URL.revokeObjectURL(url);
        document.body.removeChild(a);
      };

      if (navigator.canShare && navigator.canShare({ files: [fileToShare] })) {
        try {
          await navigator.share({
            files: [fileToShare],
            title: 'Expediente Táctico Exportado',
            text: `Evidencia de campo: ${projectData.name}`,
          });
          return; // Compartido exitosamente, salimos de la función
        } catch (shareErr: any) {
          console.log("[ProjectContext] Web Share cancelado o fallido:", shareErr);
          // Si el usuario cerró el menú de compartir nativo (AbortError), no forzamos la descarga.
          if (shareErr.name !== "AbortError") {
            triggerDownload();
          }
          return;
        }
      }

      triggerDownload();
    } catch (err) {
      console.error("[ProjectContext] Error exportando:", err);
      alert("Error al exportar el expediente.");
    }
  }, []);

  const importProjectData = useCallback(async (file: File, username: string) => {
    try {
      const text = await file.text();
      const payload = JSON.parse(text);

      if (!payload.version?.startsWith("2.0") || !payload.project || !payload.photos) {
        throw new Error("El archivo no es un expediente válido del Perfilador.");
      }

      const proj = payload.project;
      const firestore = getDb();
      const col = collection(firestore, "projects");
      const projectRef = doc(col, proj.id); // Use existing ID

      const snap = await getDoc(projectRef);
      if (!snap.exists() || !(await canWriteInstitutionalProject(proj.id))) {
         throw new Error("No puedes sobrescribir un expediente de auditoría que pertenece a otro usuario.");
      }

      const importedGeographyPatch = buildImportedProjectCanonicalGeographyPatch({
        id: proj.id,
        canonicalGeography: proj.canonicalGeography ?? null,
        existingCanonicalGeography: snap.exists() ? snap.data().canonicalGeography ?? null : null,
        geographyId: proj.geographyId ?? null,
      });

      // Guardar en la nube (para que aparezca en la lista)
      await setDoc(projectRef, {
        name: proj.name,
        geometryType: proj.geometryType || "individual",
        descripcion: proj.descripcion || "",
        lockedBy: null,
        photoCount: payload.photos.length,
        ...importedGeographyPatch,
      }, { merge: true });

      // Guardar fotos en la subcolección
      const photosColRef = collection(firestore, "projects", proj.id, "photos");
      const photoPromises = payload.photos.map((p: any) => {
        const photoDocRef = doc(photosColRef, p.id); // Use existing ID
        // Don't include the ID in the data itself
        const { id, ...photoData } = p;
        return setDoc(photoDocRef, photoData, { merge: true });
      });
      await Promise.all(photoPromises);
    } catch (err) {
      throw err;
    }
  }, [user]);

  const renameProject = useCallback(async (projectId: string, newName: string) => {
    if (isReadOnly) throw new Error("Expediente en modo lectura.");
    const firestore = getDb();
    const projectRef = doc(firestore, "projects", projectId);
    const snap = await getDoc(projectRef);
    if (!snap.exists()) throw new Error("El expediente no existe.");

    const data = snap.data();
    const oldName = data.name;

    const isAuthorized = await canWriteInstitutionalProject(projectId);
    if (!isAuthorized) {
      throw new Error("No tiene permisos para renombrar este expediente.");
    }

    await updateDoc(projectRef, { name: newName.trim() });

    if (project?.id === projectId) {
      setProject((prev) => prev ? { ...prev, nombre: newName.trim() } : prev);
    }

    await logAuditAction({
      action: "RENOMBRAR_EXPEDIENTE",
      module: "Expedientes",
      projectId,
      projectName: data.ceipolId || oldName,
      details: `Cambiado nombre de expediente. Anterior: "${oldName}", Nuevo: "${newName.trim()}".`
    });
  }, [project, isReadOnly, user, logAuditAction]);

  const updateProjectDetails = useCallback(async (details: Partial<Project>) => {
    if (!project || isReadOnly) return;
    try {
      const firestore = getDb();
      const projectRef = doc(firestore, "projects", project.id);
      const firestoreDetails = {
        ...details,
        ...(details.iaAnalysis?{iaAnalysis:await encodeScinceAnalysisForStorage(details.iaAnalysis)}:{}),
        ...(Object.prototype.hasOwnProperty.call(details, "canonicalGeography")
          ? { canonicalGeography: serializeCanonicalGeographyForFirestore(details.canonicalGeography) }
          : {}),
      };
      await updateDoc(projectRef, firestoreDetails);
      setProject((prev) => {
        if (!prev) return prev;
        const next = { ...prev, ...details };
        return { ...next, reportReadyAssessment: assessReportReadiness({ ...next, album, documents }) };
      });
      
      await logAuditAction({
        action: "ACTUALIZAR_EXPEDIENTE_DETALLES",
        module: "Expedientes",
        projectId: project.id,
        projectName: project.ceipolId || project.nombre,
        details: `Actualizados detalles del expediente: ${Object.keys(details).join(", ")}.`
      });
    } catch (err) {
      console.error("[ProjectContext] Error al actualizar detalles del expediente:", err);
      throw err;
    }
  }, [project, isReadOnly, logAuditAction, album, documents]);

  const persistHistoricalGeographyReconciliationForProject = useCallback(async (
    projectId: string,
    reconciliation: HistoricalGeographyReconciliation
  ) => {
    const projectName = project?.id === projectId ? project.ceipolId || project.nombre : "";
    const blockedAuditBase = {
      action: "RECONCILIAR_GEOGRAFIA_HISTORICA",
      module: "Geografía",
      projectId,
      projectName,
      numeroExpediente: project?.id === projectId ? project.numeroExpediente : undefined,
      ceipolId: project?.id === projectId ? project.ceipolId : undefined,
      perfiladorIniciales: project?.id === projectId ? project.perfiladorIniciales : undefined,
      result: "BLOQUEADO" as const,
    };

    try {
      if (!user) {
        throw new Error("HISTORICAL_GEOGRAPHY_AUTH_REQUIRED");
      }
      if (isReadOnly) {
        throw new Error("HISTORICAL_GEOGRAPHY_READ_ONLY");
      }
      if (reconciliation.status !== "CONFIRMED") {
        throw new Error("HISTORICAL_GEOGRAPHY_NOT_CONFIRMED");
      }

      const result = await persistHistoricalGeographyReconciliation({
        projectId,
        reconciliation,
      });

      setProject((prev) => {
        if (!prev || prev.id !== projectId) return prev;
        const updatedProject = {
          ...prev,
          canonicalGeography: result.canonicalGeography,
          geographyId: result.geographyId,
          geographyValidationStatus: result.geographyValidationStatus,
          historicalGeographyReconciliation: result.historicalGeographyReconciliation,
        };
        return {
          ...updatedProject,
          reportReadyAssessment: assessReportReadiness({ ...updatedProject, album, documents }),
        };
      });

      await logAuditAction({
        action: "RECONCILIAR_GEOGRAFIA_HISTORICA",
        module: "Geografía",
        projectId,
        projectName,
        numeroExpediente: project?.id === projectId ? project.numeroExpediente : undefined,
        ceipolId: project?.id === projectId ? project.ceipolId : undefined,
        perfiladorIniciales: project?.id === projectId ? project.perfiladorIniciales : undefined,
        result: "ÉXITO",
        details: JSON.stringify({
          ...buildHistoricalGeographyReconciliationAuditDetails({ reconciliation: result.historicalGeographyReconciliation }),
          geographyId: result.geographyId,
          sourceRefs: result.sourceRefs,
          source: "HISTORICAL_RECONCILIATION",
          forensicDeclaration: "GPS histórico tratado como candidato de reconciliación; no promovido automáticamente a VERTEX.",
        }),
      });

      return result;
    } catch (err) {
      const errorCode = err instanceof Error ? err.message : "HISTORICAL_GEOGRAPHY_UNKNOWN_ERROR";
      await logAuditAction({
        ...blockedAuditBase,
        result: "BLOQUEADO",
        details: JSON.stringify({
          reconciliationId: reconciliation.reconciliationId,
          projectId,
          errorCode,
          confirmedCandidateIds: reconciliation.confirmedCandidateIds,
          confirmedBy: reconciliation.confirmedBy ?? null,
          confirmedAt: reconciliation.confirmedAt ?? null,
          limitations: reconciliation.limitations,
          source: "HISTORICAL_RECONCILIATION",
          forensicDeclaration: "GPS histórico tratado como candidato de reconciliación; no promovido automáticamente a VERTEX.",
        }),
      });
      throw err;
    }
  }, [project, user, isReadOnly, logAuditAction, album, documents]);

  const saveHumanHypothesis = useCallback(async (text: string, links?: Parameters<typeof reviseHumanHypothesis>[1]["links"]): Promise<CanonicalProjectHypothesis> => {
    if (!project || isReadOnly) throw new Error("No hay expediente activo o es de solo lectura.");
    const trimmedText = text.trim();
    if (!trimmedText) throw new Error("La hipótesis humana no puede estar vacía.");

    const realIdentity = buildRealValidatorIdentity(user);
    const authorId = realIdentity?.username || realIdentity?.name || (realIdentity?.id != null ? String(realIdentity.id) : null);
    const existing = project.canonicalHypothesis || adaptLegacyProjectHypothesis(project);
    const geographyId = project.geographyId ?? project.canonicalGeography?.geographyId ?? existing?.geographyId ?? null;
    const canonicalHypothesis = existing
      ? reviseHumanHypothesis(existing, { text: trimmedText, authorId, links })
      : formulateHumanHypothesis({
          projectId: project.id,
          text: trimmedText,
          geographyId,
          authorId,
          ...links,
        });
    const hypothesisGate = canProceedWithInstitutionalAnalysis({ canonicalHypothesis });
    const updates = {
      hipotesis: trimmedText,
      canonicalHypothesis,
      hypothesisRequirementSatisfied: hypothesisGate.hypothesisRequirementSatisfied,
    };

    const firestore = getDb();
    const projectRef = doc(firestore, "projects", project.id);
    if (links) {
      const permission = await prepareInstitutionalProjectRead(project.id);
      if (!permission.allowed) throw Error("No se pudo renovar el acceso al expediente.");
      await runTransaction(firestore, async transaction => {
        const snapshot = await transaction.get(projectRef);
        if (snapshot.data()?.canonicalHypothesis?.hypothesisId !== existing?.hypothesisId ||
            snapshot.data()?.canonicalHypothesis?.version !== existing?.version) {
          throw Error("La hipótesis cambió. Actualiza el expediente y vuelve a intentar.");
        }
        transaction.update(projectRef, updates);
      });
    } else {
      await updateDoc(projectRef, updates);
    }
    setProject((prev) => {
      if (!prev || prev.id !== project.id) return prev;
      const next = { ...prev, ...updates };
      return { ...next, reportReadyAssessment: assessReportReadiness({ ...next, album, documents }) };
    });

    await logAuditAction({
      action: "FORMULAR_HIPOTESIS_HUMANA",
      module: "Expedientes",
      projectId: project.id,
      projectName: project.ceipolId || project.nombre,
      details: `Persistida hipótesis humana versión ${canonicalHypothesis.version}.`
    });

    return canonicalHypothesis;
  }, [project, isReadOnly, user, logAuditAction, album, documents]);

  const requestInstitutionalReportCertification = useCallback(async (params: {
    institutionalReportInput: InstitutionalReportInput;
    institutionalDocumentModel: InstitutionalDocumentModel;
    documentArtifactReference: string;
    documentArtifactHash?: string | null;
  }) => {
    if (!project || isReadOnly) throw new Error("No hay expediente activo o es de solo lectura.");
    const actor = buildRealValidatorIdentity(user);
    const certification = await institutionalReportCertificationService.requestCertification({
      ...params,
      requestedBy: actor,
    });
    await logAuditAction({
      action: "SOLICITAR_CERTIFICACION_REPORTE",
      module: "Reportes",
      projectId: project.id,
      projectName: project.ceipolId || project.nombre,
      details: `Solicitud durable de certificación ${certification.certificationId} para snapshot ${certification.reportSnapshotId}.`,
    });
    return certification;
  }, [project, isReadOnly, user, logAuditAction]);

  const certifyInstitutionalReportByHumanAction = useCallback(async (params: {
    institutionalReportInput: InstitutionalReportInput;
    institutionalDocumentModel: InstitutionalDocumentModel;
    documentArtifactReference: string;
    documentArtifactHash?: string | null;
  }) => {
    if (!project || isReadOnly) throw new Error("No hay expediente activo o es de solo lectura.");
    const actor = buildRealValidatorIdentity(user);
    if (!actor) throw new Error("INSTITUTIONAL_CERTIFICATION_BLOCKED:CERTIFIER_IDENTITY_UNAVAILABLE");
    const certification = await institutionalReportCertificationService.certifyInstitutionalReport({
      ...params,
      certifierIdentity: actor,
    });
    await logAuditAction({
      action: "CERTIFICAR_REPORTE_INSTITUCIONAL",
      module: "Reportes",
      projectId: project.id,
      projectName: project.ceipolId || project.nombre,
      details: `Certificación humana durable ${certification.certificationId} para snapshot ${certification.reportSnapshotId}.`,
    });
    return certification;
  }, [project, isReadOnly, user, logAuditAction]);

  const rejectInstitutionalReportCertification = useCallback(async (params: {
    certification: InstitutionalReportCertification;
    rejectionReason: string;
  }) => {
    if (!project || isReadOnly) throw new Error("No hay expediente activo o es de solo lectura.");
    const actor = buildRealValidatorIdentity(user);
    const rejected = await institutionalReportCertificationService.rejectInstitutionalCertification({
      certification: params.certification,
      rejectedBy: actor,
      rejectionReason: params.rejectionReason,
    });
    await logAuditAction({
      action: "RECHAZAR_CERTIFICACION_REPORTE",
      module: "Reportes",
      projectId: project.id,
      projectName: project.ceipolId || project.nombre,
      details: `Rechazada certificación ${rejected.certificationId}. Motivo: ${params.rejectionReason}.`,
    });
    return rejected;
  }, [project, isReadOnly, user, logAuditAction]);

  const revokeInstitutionalReportCertification = useCallback(async (params: {
    certificationId: string;
    revocationReason: string;
  }) => {
    if (!project || isReadOnly) throw new Error("No hay expediente activo o es de solo lectura.");
    const actor = buildRealValidatorIdentity(user);
    const revoked = await institutionalReportCertificationService.revokeInstitutionalCertification({
      projectId: project.id,
      certificationId: params.certificationId,
      revokedBy: actor,
      revocationReason: params.revocationReason,
    });
    await logAuditAction({
      action: "REVOCAR_CERTIFICACION_REPORTE",
      module: "Reportes",
      projectId: project.id,
      projectName: project.ceipolId || project.nombre,
      details: `Revocada certificación ${revoked.certificationId}. Motivo: ${params.revocationReason}.`,
    });
    return revoked;
  }, [project, isReadOnly, user, logAuditAction]);

  const getCurrentInstitutionalReportCertification = useCallback(async (params: {
    institutionalReportInput?: InstitutionalReportInput | null;
    institutionalDocumentModel?: InstitutionalDocumentModel | null;
    documentArtifactReference?: string | null;
  }) => {
    if (!project) return null;
    return institutionalReportCertificationService.getCurrentInstitutionalCertification({
      projectId: project.id,
      ...params,
    });
  }, [project]);

  const requestInstitutionalReportPublication = useCallback(async (params: {
    institutionalReportInput: InstitutionalReportInput;
    institutionalDocumentModel: InstitutionalDocumentModel;
    documentArtifactReference: string;
    documentArtifactHash?: string | null;
    publicationChannelOrType: string;
  }) => {
    if (!project || isReadOnly) throw new Error("No hay expediente activo o es de solo lectura.");
    const actor = buildRealValidatorIdentity(user);
    const publication = await institutionalReportPublicationService.requestPublication({
      projectId: project.id,
      ...params,
      requestedBy: actor,
    });
    await logAuditAction({
      action: "SOLICITAR_PUBLICACION_REPORTE",
      module: "Reportes",
      projectId: project.id,
      projectName: project.ceipolId || project.nombre,
      details: `Solicitud durable de publicación ${publication.publicationId} para certificación ${publication.certificationId}.`,
    });
    return publication;
  }, [project, isReadOnly, user, logAuditAction]);

  const publishInstitutionalReportByHumanAction = useCallback(async (params: {
    institutionalReportInput: InstitutionalReportInput;
    institutionalDocumentModel: InstitutionalDocumentModel;
    documentArtifactReference: string;
    documentArtifactHash?: string | null;
    publicationChannelOrType: string;
  }) => {
    if (!project || isReadOnly) throw new Error("No hay expediente activo o es de solo lectura.");
    const actor = buildRealValidatorIdentity(user);
    if (!actor) throw new Error("INSTITUTIONAL_PUBLICATION_BLOCKED:PUBLISHER_IDENTITY_UNAVAILABLE");
    const publication = await institutionalReportPublicationService.publishInstitutionalReport({
      projectId: project.id,
      ...params,
      publisherIdentity: actor,
    });
    await logAuditAction({
      action: "PUBLICAR_REPORTE_INSTITUCIONAL",
      module: "Reportes",
      projectId: project.id,
      projectName: project.ceipolId || project.nombre,
      details: `Publicación humana durable ${publication.publicationId} del artefacto ${publication.documentArtifactReference}.`,
    });
    return publication;
  }, [project, isReadOnly, user, logAuditAction]);

  const revokeInstitutionalReportPublication = useCallback(async (params: {
    publicationId: string;
    revocationReason: string;
  }) => {
    if (!project || isReadOnly) throw new Error("No hay expediente activo o es de solo lectura.");
    const actor = buildRealValidatorIdentity(user);
    const revoked = await institutionalReportPublicationService.revokePublication({
      projectId: project.id,
      publicationId: params.publicationId,
      revokedBy: actor,
      revocationReason: params.revocationReason,
    });
    await logAuditAction({
      action: "REVOCAR_PUBLICACION_REPORTE",
      module: "Reportes",
      projectId: project.id,
      projectName: project.ceipolId || project.nombre,
      details: `Revocada publicación ${revoked.publicationId}. Motivo: ${params.revocationReason}.`,
    });
    return revoked;
  }, [project, isReadOnly, user, logAuditAction]);

  const getCurrentInstitutionalReportPublication = useCallback(async (params: {
    certification?: InstitutionalReportCertification | null;
    documentArtifactReference?: string | null;
    documentArtifactHash?: string | null;
  }) => {
    if (!project) return null;
    return institutionalReportPublicationService.getCurrentPublication({
      projectId: project.id,
      ...params,
    });
  }, [project]);

  const softDeleteDoc = useCallback(async (params: {
    type: "Proyecto" | "Fotografía" | "Documento";
    id: string;
    projectId?: string;
    reason: string;
  }) => {
    if (isReadOnly) throw new Error("Expediente en modo lectura.");
    const activeProjId = params.type === "Proyecto" ? params.id : params.projectId || project?.id;
    if (!activeProjId) throw new Error("Proyecto no especificado.");
    await mutateInstitutionalLifecycle({ projectId: activeProjId, entityId: params.id, kind: params.type === "Proyecto" ? "PROJECT" : params.type === "Fotografía" ? "PHOTO" : "DOCUMENT",
      operation: "SOFT_DELETE", operationId: crypto.randomUUID(), reason: params.reason });
    if (params.type === "Proyecto") {
      if (project?.id === params.id) {
        closeProject();
      }
    } else if (params.type === "Fotografía") {
      setAlbum((prev) => prev.filter((p) => p.id !== params.id));
      setSelectedIds((prev) => prev.filter((x) => x !== params.id));
    } else if (params.type === "Documento") {
      setDocuments((prev) => prev.filter((d) => d.id !== params.id));
    }

  }, [project, isReadOnly, user, closeProject, logAuditAction]);

  const restoreDoc = useCallback(async (trashId: string) => {
    if (isReadOnly) throw new Error("Expediente en modo lectura.");
    const restored = await restoreInstitutionalTrash(trashId, `restore:${trashId}`);
    const projectId = restored.projectId, originalId = restored.entityId;
    const type = restored.kind === "PHOTO" ? "Fotografía" : restored.kind === "DOCUMENT" ? "Documento" : "Proyecto";
    const trashData = { originalData: restored.restoredData };
    if (project?.id === projectId) {
      if (type === "Fotografía") {
        const p = trashData.originalData;
        setAlbum((prev) => [
          ...prev,
          {
            id: originalId,
            previewUrl: p.url,
            lat: p.lat,
            lng: p.lng,
            tipo: p.tipo,
            comentario: p.comentario,
            evidenceId: p.evidenceId || null,
            contextualizedAt: p.contextualizedAt || null,
            contextualizedBy: p.contextualizedBy || null,
            isContextualized: p.isContextualized || false,
          } as any
        ]);
      } else if (type === "Documento") {
        const d = trashData.originalData;
        setDocuments((prev) => [...prev, { id: originalId, ...d }]);
      }
    }

  }, [project, isReadOnly, logAuditAction]);

  const archiveProject = useCallback(async (projectId: string, reason: string) => {
    await mutateInstitutionalLifecycle({ projectId, entityId: projectId, kind: "PROJECT", operation: "ARCHIVE", operationId: crypto.randomUUID(), reason });
    if (project?.id === projectId) {
      setProject((prev) => prev ? { ...prev, estado: "ARCHIVADO" } : prev);
    }

  }, [project, user, logAuditAction]);

  const reactivateProject = useCallback(async (projectId: string, reason: string) => {
    await mutateInstitutionalLifecycle({ projectId, entityId: projectId, kind: "PROJECT", operation: "REACTIVATE", operationId: crypto.randomUUID(), reason });
    if (project?.id === projectId) {
      setProject((prev) => prev ? { ...prev, estado: "ABIERTO" } : prev);
    }

  }, [project, user, logAuditAction]);

  const applyPhotoReviewResult=useCallback((photoId:string,record:any)=>{
    if(!project||visibleEvidenceTarget.current.projectId!==project.id||visibleEvidenceTarget.current.actorId!==String(user?.id??'')||!record?.reviewTarget||record.projectId&&record.projectId!==project.id||record.expedienteId&&record.expedienteId!==project.id)return;
    setAlbum(rows=>rows.map(photo=>photo.id===photoId?mergeConfirmedPhotoReview(photo,record):photo));
    if(record.reviewTarget.source==='DOCUMENT_PHOTO')setDocuments(rows=>rows.map(document=>document.id===record.reviewTarget.id?{...document,...record}:document));
  },[project,user?.id]);

  const savePhotoContextualization = useCallback(async (photoId: string) => {
    if (isReadOnly) throw new Error("Expediente en modo lectura.");
    if (!project) throw new Error("No hay un proyecto activo.");

    const photo = album.find((p) => p.id === photoId);
    if (!photo) throw new Error("Fotografía no encontrada.");

    const firestore = getDb();
    const evidenceId = photo.evidenceId || photo.id;
    const contextualizedAt = Date.now();
    const contextualizedBy = user?.username || "Usuario Local";

    const photoRef = doc(firestore, "projects", project.id, photoResourceCollection(photo), photo.sourceDocumentId || photoId);
    const contextualizationPatch = {
      evidenceId,
      geometryRole: photo.geometryRole || geographicEvidenceRole(photo),
      territorialRef: photo.territorialRef || null,
      ...(photo.sourceDocumentId ? { context: photo.comentario || "" } : {}),
      tipo: photo.tipo || "",
      comentario: photo.comentario || "",
      contextualizedAt,
      contextualizedBy,
      isContextualized: true,
      isIndependentPoi: photo.isIndependentPoi || false,
      savedCoordinates: geographicEvidenceCoordinates(photo)
    };
    await updateDoc(photoRef, contextualizationPatch);
    if (photo.sourceDocumentId) setDocuments(items => items.map(item => item.id === photo.sourceDocumentId ? { ...item, ...contextualizationPatch, geometryRole: "NONE" as const } : item));

    setAlbum((prev) =>
      prev.map((p) =>
        p.id === photoId
          ? {
              ...p,
              evidenceId,
              contextualizedAt,
              contextualizedBy,
              isContextualized: true,
              isIndependentPoi: photo.isIndependentPoi || false,
            }
          : p
      )
    );

    await logAuditAction({
      action: "GUARDAR_CONTEXTUALIZACION",
      module: "Album Fotografico",
      projectId: project.id,
      projectName: project.ceipolId || project.nombre,
      details: `Guardada contextualización de evidencia ${evidenceId} para foto con ID ${photoId}.`
    });

    return evidenceId;
  }, [project, album, isReadOnly, user, logAuditAction]);

  const registerSweep = useCallback(async (params: Omit<SweepIntegrationItem, "id" | "status" | "timestamp"> & { initialContext?: string }) => {
    if (!project || isReadOnly) throw new Error("No hay expediente activo o es de solo lectura.");

    const currentSweeps = project.sweeps || [];
    const activeDuplicate = currentSweeps.find((s) =>
      s.engine === params.engine &&
      s.source === params.source &&
      s.type === params.type &&
      isActiveGeointSweepLifecycleStatus(s.lifecycleStatus || s.lifecycle?.status)
    );
    if (activeDuplicate && !params.perfiladorReceipt) {
      setActiveSweepForModal(activeDuplicate);
      return activeDuplicate.id;
    }
    
    const sweepId = `SWEEP-${Date.now()}-${Math.random().toString(36).substring(2, 6).toUpperCase()}`;
    const initialStatus = params.type === "Directa" ? "Integrado" : "Pendiente";
    const lifecycle = createHumanTriggeredRunningSweepLifecycle({
      sweepId,
      expedienteId: project.id,
      correlationId: (params as any).correlationId ?? null,
      traceabilityId: (params as any).traceabilityId ?? null,
      outputEvidenceIds: (params as any).outputEvidenceIds || [],
      outputFindingIds: (params as any).outputFindingIds || [],
      lineage: (params as any).lineage || [],
      lineageStatus: (params as any).lineageStatus,
    });
    
    const newSweep: SweepIntegrationItem = {
      id: sweepId,
      engine: params.engine,
      source: params.source,
      type: params.type,
      status: initialStatus,
      relevance: params.relevance,
      data: params.data,
      context: params.initialContext || "",
      timestamp: Date.now(),
      lifecycleStatus: lifecycle.status,
      lifecycleVersion: lifecycle.version,
      lifecycle,
      analysisStatus: lifecycle.analysisStatus,
      humanValidationStatus: lifecycle.humanValidationStatus,
      validationSource: lifecycle.validationSource,
      validatedAt: lifecycle.validatedAt,
      validatedBy: lifecycle.validatedBy,
      traceabilityId: lifecycle.traceabilityId,
      correlationId: lifecycle.correlationId,
      outputEvidenceIds: lifecycle.outputEvidenceIds,
      outputFindingIds: lifecycle.outputFindingIds,
      lineage: lifecycle.lineage,
      ...(lifecycle.lineageStatus !== undefined ? { lineageStatus: lifecycle.lineageStatus } : {}),
      geographyId: params.geographyId ?? project.canonicalGeography?.geographyId ?? null,
      geographyType: params.geographyType ?? project.canonicalGeography?.type ?? null,
      ...(params.perfiladorReceipt ? { perfiladorReceipt: params.perfiladorReceipt } : {}),
    };

    let updatedSweeps = makeFirestoreSafe([...currentSweeps, newSweep]) as SweepIntegrationItem[];

      try {
      const firestore = getDb();
      const projectRef = doc(firestore, "projects", project.id);
      
      const updateData: any = {
        sweeps: updatedSweeps
      };

      updatedSweeps = await persistInstitutionalSweep(project.id, 'REGISTER', newSweep) as SweepIntegrationItem[];

      // Toda evidencia generada por barridos crea automáticamente un elemento geográfico
      let latVal: number | null = null;
      let lngVal: number | null = null;
      
      // Parse coordinates from sweep data text
      const coordsMatch = params.data.match(/(?:lat|lng|coordenadas|coords|posicion)[:\s]+(-?\d+\.\d+)\s*,\s*(-?\d+\.\d+)/i);
      if (coordsMatch) {
        latVal = parseFloat(coordsMatch[1]);
        lngVal = parseFloat(coordsMatch[2]);
      } else {
        latVal = project.canonicalGeography?.derived?.centroid?.lat ?? null;
        lngVal = project.canonicalGeography?.derived?.centroid?.lng ?? null;
      }

      if (params.createVisualEvidence === true && latVal != null && lngVal != null && !Number.isNaN(latVal) && !Number.isNaN(lngVal)) {
        try {
          const photoId = `EVI-SWEEP-${Date.now()}`;
          const apiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY || "";
          let previewUrl = "";
          if (apiKey) {
            console.log("[ProjectContext] Creando mapa de barrido con Google Maps Static API (Habilitada por Analista)...");
            previewUrl = `https://maps.googleapis.com/maps/api/staticmap?center=${latVal},${lngVal}&zoom=16&size=600x400&maptype=roadmap&key=${apiKey}`;
          } else {
            console.warn("[ProjectContext] API Key de Google no detectada en creación de barrido. Usando CartoDB...");
            previewUrl = `https://basemaps.cartocdn.com/rastertiles/voyager_labels_under/16/${lngVal}/${latVal}/600x400.png`;
          }
          const photosColRef = collection(firestore, "projects", project.id, "photos");
          const photoDocData = {
            url: previewUrl,
            storagePath: null, // Remote map reference; no Storage object was uploaded.
            lat: latVal,
            lng: lngVal,
            projectId: project.id,
            createdAt: Date.now(),
            tipo: `Barrido ${params.engine}`,
            comentario: `Evidencia generada automáticamente por barrido OSINT/GIS (${params.source}). Datos clave: ${params.data.slice(0, 300)}`,
            validado: false,
            isIndependentPoi: true,
            geographyId: newSweep.geographyId ?? null,
            geographyType: newSweep.geographyType ?? null,
          };
          await setDoc(doc(photosColRef, photoId), photoDocData);
          
          setAlbum(prev => [...prev, {
            id: photoId,
            previewUrl,
            lat: latVal!,
            lng: lngVal!,
            tipo: `Barrido ${params.engine}`,
            comentario: `Evidencia generada automáticamente por barrido OSINT/GIS (${params.source}). Datos clave: ${params.data.slice(0, 300)}`,
            validado: false,
            isIndependentPoi: true,
            geographyId: newSweep.geographyId ?? null,
            geographyType: newSweep.geographyType ?? null,
          }]);
        } catch (photoErr) {
          console.error("[ProjectContext] Error creating sweep georeferenced photo:", photoErr);
        }
      }

      setProject(prev => prev?.id === project.id ? { ...prev, sweeps: updatedSweeps } : prev);
      
      await logAuditAction({
        action: "REGISTRAR_BARRIDO",
        module: "Expedientes",
        projectId: project.id,
        projectName: project.ceipolId || project.nombre,
        details: `Registrado barrido ${params.engine} (${params.source}). Tipo: ${params.type}. Relevancia: ${params.relevance}. Estado inicial: ${initialStatus}.`
      });

      // Abre el diálogo modal de confirmación obligatoria
      if (visibleEvidenceTarget.current.projectId === project.id) {
        setActiveSweepForModal(updatedSweeps.find(sweep => sweep.id === sweepId) ?? newSweep);
      }

      return sweepId;
    } catch (err) {
      console.error("[ProjectContext] Error registering sweep:", err);
      throw err;
    }
  }, [project, isReadOnly, logAuditAction, user]);

  const updateSweep = useCallback(async (sweepId: string, updates: Partial<SweepIntegrationItem>) => {
    if (!project || isReadOnly) throw new Error("No hay expediente activo o es de solo lectura.");

    const currentSweeps = project.sweeps || [];
    const sweepToUpdate = currentSweeps.find(s => s.id === sweepId);
    if (!sweepToUpdate) throw new Error("Barrido no encontrado.");

    const firestoreSafeUpdates = makeFirestoreSafe(updates) as Partial<SweepIntegrationItem>;
    let lifecycle = firestoreSafeUpdates.lifecycle || sweepToUpdate.lifecycle || null;
    const validationTimestamp = new Date().toISOString();
    const validatorIdentity = buildRealValidatorIdentity(user);

    if (firestoreSafeUpdates.status === "Integrado" && lifecycle && lifecycle.status !== "CERTIFIED") {
      if (lifecycle.status === "RUNNING") {
        lifecycle = transitionGeointSweepLifecycle(lifecycle, "COLLECTING", {
          expectedVersion: lifecycle.version,
          now: validationTimestamp,
          reason: "SWEEP_OUTPUTS_AVAILABLE_FOR_REVIEW",
        });
      }
      if (lifecycle.status === "COLLECTING") {
        lifecycle = transitionGeointSweepLifecycle(lifecycle, "ANALYZING", {
          expectedVersion: lifecycle.version,
          now: validationTimestamp,
          reason: "SWEEP_OUTPUTS_COLLECTED",
        });
      }
      if (lifecycle.status === "ANALYZING") {
        lifecycle = markGeointSweepReadyForHumanReview(lifecycle, {
          aiQualityScore: firestoreSafeUpdates.aiQualityScore ?? lifecycle.aiQualityScore ?? 0,
          expectedVersion: lifecycle.version,
          now: validationTimestamp,
        });
      }
      lifecycle = certifyGeointSweepWithHumanApproval(lifecycle, {
        validatedAt: firestoreSafeUpdates.validatedAt || validationTimestamp,
        validatedBy: firestoreSafeUpdates.validatedBy ?? validatorIdentity,
        expectedVersion: lifecycle.version,
      });
    }

    if (firestoreSafeUpdates.status === "Rechazado" && lifecycle && lifecycle.status !== "FAILED") {
      lifecycle = rejectGeointSweepWithHumanDecision(lifecycle, {
        reason: firestoreSafeUpdates.justification || "HUMAN_REJECTED_SWEEP",
        validatedAt: firestoreSafeUpdates.validatedAt || validationTimestamp,
        validatedBy: firestoreSafeUpdates.validatedBy ?? validatorIdentity,
        expectedVersion: lifecycle.version,
      });
    }

    const updatedSweep = {
      ...sweepToUpdate,
      ...firestoreSafeUpdates,
      ...(lifecycle ? {
        lifecycle,
        lifecycleStatus: lifecycle.status,
        lifecycleVersion: lifecycle.version,
        analysisStatus: lifecycle.analysisStatus,
        aiQualityScore: lifecycle.aiQualityScore,
        humanValidationStatus: lifecycle.humanValidationStatus,
        validationSource: lifecycle.validationSource,
        validatedAt: lifecycle.validatedAt,
        validatedBy: lifecycle.validatedBy,
        traceabilityId: lifecycle.traceabilityId,
        correlationId: lifecycle.correlationId,
        outputEvidenceIds: lifecycle.outputEvidenceIds,
        outputFindingIds: lifecycle.outputFindingIds,
        lineage: lifecycle.lineage,
        ...(lifecycle.lineageStatus !== undefined ? { lineageStatus: lifecycle.lineageStatus } : {}),
      } : {}),
    } as SweepIntegrationItem;
    let updatedSweeps = makeFirestoreSafe(currentSweeps.map(s => s.id === sweepId ? updatedSweep : s)) as SweepIntegrationItem[];


    try {
      const firestore = getDb();
      const projectRef = doc(firestore, "projects", project.id);

      updatedSweeps = await persistInstitutionalSweep(project.id, 'UPDATE', { ...updatedSweep,
        expectedVersion: sweepToUpdate.lifecycleVersion ?? sweepToUpdate.lifecycle?.version ?? 0 }) as SweepIntegrationItem[];

      setProject(prev => prev ? { ...prev, sweeps: updatedSweeps } : prev);

      await logAuditAction({
        action: "ACTUALIZAR_BARRIDO",
        module: "Expedientes",
        projectId: project.id,
        projectName: project.ceipolId || project.nombre,
        details: `Actualizado barrido ${updatedSweep.engine} (${sweepId}). Nuevo estado: ${updatedSweep.status}.`
      });

      if (activeSweepForModal?.id === sweepId) {
        setActiveSweepForModal(null);
      }
    } catch (err) {
      console.error("[ProjectContext] Error updating sweep:", err);
      throw err;
    }
  }, [project, isReadOnly, logAuditAction, activeSweepForModal, user]);

  const inSituOrchestrationItems = useMemo<MultisourceOrchestrationItem[]>(() => {
    if (!project?.id) return [];

    const geographyId = project.canonicalGeography?.geographyId ?? project.geographyId ?? null;

    return album.flatMap((photo) => {
      const classifiedPhoto = photo as AlbumPhoto & {
        evidenceType?: string | null;
        analysisType?: string | null;
        streetViewSource?: string | null;
      };

      if (!isExplicitInSituPhoto({
        gpsSource: classifiedPhoto.gpsSource,
        tipo: classifiedPhoto.tipo,
        evidenceType: classifiedPhoto.evidenceType,
        analysisType: classifiedPhoto.analysisType,
        streetViewSource: classifiedPhoto.streetViewSource,
      })) {
        return [];
      }

      const item = deriveInSituPhotoOrchestrationItem({
        expedienteId: project.id,
        photoId: classifiedPhoto.id,
        evidenceId: classifiedPhoto.evidenceId,
        sourceEvidenceId: classifiedPhoto.sourceEvidenceId,
        geographyId,
        gpsSource: classifiedPhoto.gpsSource,
        validado: classifiedPhoto.validado,
      });

      return item ? [item] : [];
    });
  }, [project, album]);

  const value = useMemo<ProjectContextValue>(
    () => ({
      project,
      album,
      inSituOrchestrationItems,
      selectedIds,
      analysisResult,
      createProject,
      createHistoricalRecoveryProject,
      findHistoricalRecoveryProjectsBySource,
      assignHistoricalNumeroExpediente,
      closeProject,
      loadProject,
      reloadDenueAnalyticalWorkflow,
      applyAnalysisObjective,
      addPhotoToAlbum,
      uploadAndAddPhoto,
      createGeographicEntity,
      removePhotoFromAlbum,
      removeAllPhotosFromAlbum,
      updatePhotoMeta,
      applyPhotoReviewResult,
      updatePhotoCoordinates,
      updatePhotoRelationship,
      togglePhotoSelection,
      selectAllPhotos,
      clearSelection,
      setAnalysisResult,
      exportProjectData,
      importProjectData,
      documents,
      uploadDocument,
      saveCustomDocument,
      removeDocument,
      markAsPrinted,
      datosGobMxResult,
      setDatosGobMxResult,
      isReadOnly,
      renameProject,
      softDeleteDoc,
      restoreDoc,
      archiveProject,
      reactivateProject,
      savePhotoContextualization,
      logAuditAction,
      updateProjectDetails,
      persistHistoricalGeographyReconciliationForProject,
      saveHumanHypothesis,
      requestInstitutionalReportCertification,
      certifyInstitutionalReportByHumanAction,
      rejectInstitutionalReportCertification,
      revokeInstitutionalReportCertification,
      getCurrentInstitutionalReportCertification,
      requestInstitutionalReportPublication,
      publishInstitutionalReportByHumanAction,
      revokeInstitutionalReportPublication,
      getCurrentInstitutionalReportPublication,
      activeSweepForModal,
      setActiveSweepForModal,
      registerSweep,
      updateSweep
    }),
    [
      project,
      album,
      inSituOrchestrationItems,
      selectedIds,
      analysisResult,
      createProject,
      createHistoricalRecoveryProject,
      findHistoricalRecoveryProjectsBySource,
      assignHistoricalNumeroExpediente,
      closeProject,
      loadProject,
      reloadDenueAnalyticalWorkflow,
      applyAnalysisObjective,
      addPhotoToAlbum,
      uploadAndAddPhoto,
      createGeographicEntity,
      removePhotoFromAlbum,
      removeAllPhotosFromAlbum,
      updatePhotoMeta,
      applyPhotoReviewResult,
      updatePhotoCoordinates,
      updatePhotoRelationship,
      togglePhotoSelection,
      selectAllPhotos,
      clearSelection,
      setAnalysisResult,
      exportProjectData,
      importProjectData,
      documents,
      uploadDocument,
      saveCustomDocument,
      removeDocument,
      markAsPrinted,
      datosGobMxResult,
      setDatosGobMxResult,
      isReadOnly,
      renameProject,
      softDeleteDoc,
      restoreDoc,
      archiveProject,
      reactivateProject,
      savePhotoContextualization,
      logAuditAction,
      updateProjectDetails,
      persistHistoricalGeographyReconciliationForProject,
      saveHumanHypothesis,
      requestInstitutionalReportCertification,
      certifyInstitutionalReportByHumanAction,
      rejectInstitutionalReportCertification,
      revokeInstitutionalReportCertification,
      getCurrentInstitutionalReportCertification,
      requestInstitutionalReportPublication,
      publishInstitutionalReportByHumanAction,
      revokeInstitutionalReportPublication,
      getCurrentInstitutionalReportPublication,
      activeSweepForModal,
      registerSweep,
      updateSweep
    ]
  );

  return (
    <ProjectContext.Provider value={value}>{children}</ProjectContext.Provider>
  );
}

export function useProject(): ProjectContextValue {
  const ctx = useContext(ProjectContext);
  if (!ctx) throw new Error("useProject debe usarse dentro de ProjectProvider");
  return ctx;
}
