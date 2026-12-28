import {isAnalysisObjective} from '@/types/analysisObjective';
import {censusAnnualGrowthScenario,type CensusGrowthScenario} from './censusAnnualGrowth';
import {scinceRecentMunicipalReferences} from './scinceRecentMunicipalReferences';
import {institutionalProfileReading,INSTITUTIONAL_CENSUS_SCOPE} from './institutionalEditorialPolish';
import {buildInstitutionalDescriptiveCharts,type InstitutionalDescriptiveChart} from './institutionalDescriptiveCharts';
import {scinceUrbanEnvironmentTables,scinceUrbanEnvironmentNotes} from './scinceUrbanEnvironment';
import {summarizeDenueActivities,denueActivityTable} from './denueEconomicProfile';
import {canonicalSemanticDigest} from './canonicalSemanticDigest';
import {scinceSociodemographicTables} from "./scinceInstitutionalProfileTables";
import {
  isCertifiedGimAnalysisPayload,
  type InstitutionalReportInput,
} from "@/utils/institutionalReportPublicationContract";
import type { ExecutiveGeointReportModel } from "@/utils/executiveGeointReportModel";
import type { ExecutiveVisualComposition } from "@/utils/executiveVisualComposition";
import type { ExecutiveGeointReportDocumentModel } from "@/utils/executiveGeointReportDocumentModel";
import { resolveVisibleNumeroExpediente } from "@/utils/documentIdentity";
import { hasStreetViewProvenance } from "@/utils/visualEvidenceEngine/streetViewCollector";
import { isValidStreetViewImage } from "@/utils/streetViewValidator";
import {
  classifyInstitutionalContentRole,
  segmentInstitutionalNarrative,
  type InstitutionalContentRole,
} from "@/utils/analyticalNarrativeGovernance";
import { evaluateHumanValidation } from "@/utils/humanValidationPolicy";
import type { StructuredTableInput } from "@/utils/documentTableRenderer";
import { scinceDocumentFacts, scinceDocumentLimitations } from "@/utils/scinceDocumentContext";
import { incidenceDocumentBasis, canonicalSemanticValue, type DocumentSemanticAudit } from "./institutionalDocumentSemanticIntegrity";
import {isSharedIncidenceReportSchema,SHARED_INCIDENCE_REPORT_SCHEMA,assertSharedIncidenceReportSnapshot} from './sharedIncidenceReportSnapshot';
import {cifaEditorialSummary} from './cifaSearchScope';
import {INSTITUTIONAL_INCIDENCE_LABELS} from '@/types/perfiladorInstitutionalIncidence';

export const EXECUTIVE_GEOINT_TECHNICAL_ANNEX_MODEL_VERSION = "1.0.0";

export type TechnicalAnnexSectionId =
  | "identity"
  | "canonical-geography"
  | "evidence-inventory"
  | "field-photographs"
  | "documentary-captures"
  | "documentary-attachments"
  | "street-view"
  | "territorial-sources"
  | "scince"
  | "denue"
  | "denue-analytical"
  | "temporal-comparisons"
  | "incidence"
  | "osint"
  | "gang-intelligence"
  | "findings-matrix"
  | "multisource-correlation"
  | "prospective-products"
  | "hypothesis-history"
  | "technical-traceability"
  | "sources-limitations";

export interface TechnicalAnnexRecord {
  recordId: string;
  title: string;
  summary: string;
  sourceType: string;
  selectedForExecutiveBody: boolean;
  visualReference?: string | null;
  coordinates?: unknown;
  capturedAt?: string;
  registeredAt?: string;
  dateLabel?: string;
  heading?: unknown;
  pitch?: unknown;
  fov?: unknown;
  panoramaId?: string;
  provenance?: unknown;
  traceabilityIds: string[];
  technicalIds: Record<string, unknown>;
  limitations: string[];
  referenceLabel?: string;
  traceabilityStatus?: string;
  reportUsage?: "SI" | "NO" | "NO DETERMINADO";
  contentRole?: InstitutionalContentRole;
  contextOriginal?: string;
  instructionOriginal?: string;
  narrativeSegmentationStatus?: "SEPARATED" | "INSTRUCTION_ONLY" | "NOT_SEPARABLE" | "NO_INSTRUCTION";
  validatedAnalysis?: string;
  locationLabel?: string;
}

export interface ExecutiveGeointTechnicalAnnexSection {
  sectionId: TechnicalAnnexSectionId;
  title: string;
  role: "INSTITUTIONAL_IDENTITY" | "TECHNICAL_SUPPORT" | "AUDIT_TRACEABILITY";
  content: string[];
  records: TechnicalAnnexRecord[];
  facts: Array<{ label: string; value: string }>;
  tables: StructuredTableInput[];
  charts?:InstitutionalDescriptiveChart[];
  censusGrowthScenario?:CensusGrowthScenario;
  status: "READY" | "PARTIAL" | "NO DISPONIBLE EN EL EXPEDIENTE";
  technicalSection: boolean;
}

export interface ExecutiveGeointTechnicalAnnexModel {
  identity: {
    numeroExpediente: string;
    nombreExpediente: string;
    fecha: string;
    personaPerfiladora: string;
    clasificacion: string;
    projectId: string;
  };
  sections: ExecutiveGeointTechnicalAnnexSection[];
  technicalInventory: {
    evidenceCount: number;
    streetViewCount: number;
    osintCount: number;
    territorialSourceCount: number;
    selectedVisualCount: number;
  };
  executiveReportReference: {
    documentTitle: string;
    sectionIds: string[];
    visualPlacementIds: string[];
    principalMapId: string;
    principalMapScaleLabel?: string | null;
  };
  governance: {
    deterministic: true;
    externalAnalyticalCalls: false;
    aiCalls: false;
    geometryGenerated: false;
    secondReportEngine: false;
    inputMutated: boolean;
  };
  technicalMetadata: {
    automaticProductBacking?:import('./perfiladorAutomaticProductDocument').PerfiladorAutomaticProduct;
    acceptedCanonicalAnalyticalBacking?:import('./canonicalCycleDocument').CanonicalCycleAdmission;
    printProfile?:'CONSULTATION_WITH_COMPLETE_BACKING_V1';
    executiveCharts?:InstitutionalDescriptiveChart[];
    completeSourceDocumentModel?:ExecutiveGeointReportDocumentModel;
    operationalSelection?:import('./operationalExecutiveProjection').OperationalBriefSelection;
    operationalSynthesis?:import('./operationalIntelligenceSynthesis').OperationalIntelligenceSynthesis;
    reviewedAssistantSources?:any[];
    reviewedPerfiladorSweepLines?: string[];
    reservedSections?: string;
    semanticIntegrity?: DocumentSemanticAudit;
    modelName: "ExecutiveGeointTechnicalAnnexModel";
    modelVersion: typeof EXECUTIVE_GEOINT_TECHNICAL_ANNEX_MODEL_VERSION;
    source: "InstitutionalReportInput+ExecutiveGeointReportModel+ExecutiveVisualComposition+ExecutiveGeointReportDocumentModel";
    sourceProjectId: string;
    traceabilityIds: string[];
    sourceItemIds: string[];
    governedInputs?: Pick<InstitutionalReportInput, "scinceContext" | "denuePois" | "crimeIncidenceExportContract" | "osint" | "documentaryInventory" | "analyses" | "convergences" | "sourceOrchestration" | "inputStates" | "hypothesis">;
    multisourceAnalysis?: import("@/types/multisourceOrchestration").InstitutionalMultisourceAnalysis;
  };
}

export interface DenueContextualAnnexSummary {
  contextualUniverseCount: number;
  contextualDisplayedCount: number;
  selectionPolicy: string;
  methodology: string;
  limitations: string[];
  sourceReferences: string[];
  traceabilityIds: string[];
}

interface AnnexContext {
  nombreExpediente?: unknown;
  fecha?: unknown;
  personaPerfiladora?: unknown;
  clasificacion?: unknown;
  numeroExpediente?: unknown;
  ceipolId?: unknown;
  denueContextualSummary?: DenueContextualAnnexSummary | null;
}

function asArray<T = any>(value: unknown): T[] {
  return Array.isArray(value) ? value as T[] : [];
}

function clean(value: unknown): string {
  if (typeof value !== "string") return "";
  return value
    .replace(/https?:\/\/\S+|blob:\S+|data:\S+/gi, "[referencia reservada]")
    .replace(/\bBearer\s+\S+/gi, "[credencial reservada]")
    .replace(/\b(?:token|secret|api[_-]?key)\s*[:=]\s*\S+/gi, "[credencial reservada]")
    .replace(/\b[A-Za-z]:\\[^\s]+|(?:^|\s)(?:gs:\/\/|projects\/)[^\s]+/gi, " [ruta reservada]")
    .replace(/\s+/g, " ").trim();
}

function firstText(...values: unknown[]): string {
  return values.map(clean).find(Boolean) || "";
}

function dedupe(values: string[]): string[] {
  return Array.from(new Set(values.map(clean).filter(Boolean)));
}

function itemId(item: any, fallback: string): string {
  return firstText(
    item?.id,
    item?.evidenceId,
    item?.findingId,
    item?.analysisId,
    item?.outputId,
    item?.comparisonId,
    item?.productId,
    item?.visualId,
    item?.sourceItemId,
    item?.technicalMetadata?.sourceItemId,
    fallback
  );
}

function traceabilityIds(item: any): string[] {
  return dedupe([
    item?.traceabilityId,
    item?.traceabilityReference,
    ...(asArray<string>(item?.traceabilityIds)),
    ...(asArray<any>(item?.lineage).map((node) => node?.traceabilityId)),
    ...(asArray<any>(item?.evidenceLineage).map((node) => node?.traceabilityId)),
    ...(asArray<any>(item?.multimodalEvidence?.lineage).map((node) => node?.traceabilityId)),
  ]);
}

function lineageSourceIds(item: any): string[] {
  return dedupe([
    item?.sourceItemId,
    item?.technicalMetadata?.sourceItemId,
    ...(asArray<any>(item?.lineage).map((node) => node?.sourceId)),
    ...(asArray<any>(item?.evidenceLineage).map((node) => node?.sourceId)),
  ]);
}

function isTraceable(item: any): boolean {
  return Boolean(traceabilityIds(item).length || lineageSourceIds(item).length || item?.sourceUrl || item?.reference || item?.url);
}

function visualReference(item: any): string | null {
  const candidates = [item?.visualReference, item?.imageReference, item?.assetRef, item?.dataUrl, item?.imageUrl, item?.previewUrl, item?.url, item?.reference];
  return candidates.find((value) => typeof value === "string" && value.trim())?.trim() || null;
}

function sourceType(item: any, fallback: string): string {
  return firstText(item?.sourceType, item?.providerType, item?.sourceProvider, item?.category, item?.tipo, item?.technicalMetadata?.sourceType, fallback);
}

function summary(item: any, fallback: string): string {
  return firstText(item?.summary, item?.resumen, item?.description, item?.descripcion, item?.snippet, item?.caption, item?.title, item?.titulo, fallback);
}

function technicalIds(item: any): Record<string, unknown> {
  return {
    projectId: item?.projectId,
    sourceItemId: item?.sourceItemId || item?.technicalMetadata?.sourceItemId,
    traceabilityIds: traceabilityIds(item),
    geographyId: item?.geographyId || item?.canonicalGeographyId || item?.technicalMetadata?.geographyId,
    lineage: item?.lineage || item?.evidenceLineage || item?.multimodalEvidence?.lineage,
    modelVersion: item?.modelVersion || item?.technicalMetadata?.modelVersion,
    timestamp: item?.timestamp || item?.createdAt || item?.capturedAt || item?.generatedAt,
  };
}

function observedFact(item: any): boolean {
  const integrity = item?.epistemicIntegrity || item;
  return integrity?.acquisitionMode === "OBSERVED" && integrity?.acquisitionStatus === "ACQUIRED" &&
    integrity?.isSimulated === false && item?.isSimulated !== true &&
    !["AI_SYNTHESIS", "AI_GENERATED"].includes(String(integrity?.semanticRole || item?.semanticRole || "")) &&
    (!integrity?.semanticRole || integrity.semanticRole === "SOURCE_FACT");
}

function governedStreetView(item: any): boolean {
  const integrity = item?.epistemicIntegrity || item;
  if (integrity?.isSimulated === true || item?.isSimulated === true ||
    ["SIMULATED", "MOCK", "AI_GENERATED"].includes(String(integrity?.acquisitionMode || ""))) return false;
  const provider = firstText(item?.sourceProvider, item?.source, item?.streetViewMetadata?.provider).toUpperCase();
  const typed = [item?.tipo, item?.evidenceType, item?.sourceType].some((value) =>
    ["STREET_VIEW", "GOOGLE_STREET_VIEW", "VIRTUAL_STREET_VIEW"].includes(String(value || "").toUpperCase()));
  return (hasStreetViewProvenance(item) || String(item?.sourceType || "").toUpperCase() === "GOOGLE_STREET_VIEW") &&
    (provider === "GOOGLE_STREET_VIEW" || provider === "GOOGLE STREET VIEW" || typed || Boolean(item?.streetViewMetadata?.panoId)) &&
    isValidStreetViewImage({ ...item, previewUrl: visualReference(item) }) && isTraceable(item);
}

function displayedNumber(value: unknown): string {
  return typeof value === "number" && Number.isFinite(value) ? String(value) : "No disponible";
}

function availableNarrative(values: string[]): string[] {
  return values.filter((value) => !/\bno disponibles?\b|\bno consta\b/i.test(value));
}

function safeReference(item: any, fallback: string): string {
  const value = firstText(item?.evidenceId, item?.findingId, item?.traceabilityId);
  return /^[A-Za-z0-9_-]{1,64}$/.test(value) && !/token|secret|apikey|password/i.test(value) ? value : fallback;
}

function evidenceRecord(item: any, source: string, selectedIds: Set<string>, fallback: string): TechnicalAnnexRecord {
  const id = itemId(item, fallback);
  const contentRole = classifyInstitutionalContentRole(item);
  const rawSummary = summary(item, "NO DISPONIBLE EN EL EXPEDIENTE");
  const humanApproved = evaluateHumanValidation(item?.multimodalEvidence || item).status === "APPROVED";
  const originalContext = firstText(item?.context, item?.comentario, contentRole === "INSTRUCTION" ? rawSummary : "");
  const narrativeSegments = segmentInstitutionalNarrative(originalContext, contentRole);
  return {
    recordId: id,
    title: firstText(item?.title, item?.titulo, item?.caption, source),
    summary: rawSummary,
    sourceType: sourceType(item, source),
    selectedForExecutiveBody: selectedIds.has(id) || selectedIds.has(item?.technicalMetadata?.sourceItemId),
    visualReference: visualReference(item),
    coordinates: item?.coordinates || item?.coords || item?.location || item?.latLng || item?.multimodalEvidence?.coordinates,
    capturedAt: firstText(item?.capturedAt, item?.date, item?.fecha, item?.timestamp),
    heading: item?.heading ?? item?.pov?.heading ?? item?.streetViewMetadata?.heading,
    pitch: item?.pitch ?? item?.pov?.pitch ?? item?.streetViewMetadata?.pitch,
    fov: item?.fov ?? item?.streetViewMetadata?.fov,
    panoramaId: item?.panoramaId || item?.streetViewMetadata?.panoId,
    provenance: { lineage: item?.lineage, source: item?.sourceProvider || item?.sourceType, metadata: item?.streetViewMetadata,
      geographyId: item?.geographyId, projectId: item?.projectId || item?.expedienteId, humanValidationStatus: item?.humanValidationStatus },
    traceabilityIds: traceabilityIds(item),
    technicalIds: technicalIds(item),
    limitations: asArray<string>(item?.limitations || item?.limitaciones),
    referenceLabel: safeReference(item, fallback),
    traceabilityStatus: firstText(item?.lineageStatus, item?.multimodalEvidence?.lineageStatus,
      traceabilityIds(item).length ? "TRAZABLE" : "NO CONSIGNADO"),
    reportUsage: selectedIds.has(id) ? "SI" : "NO DETERMINADO",
    contentRole,
    contextOriginal: narrativeSegments.contextText,
    instructionOriginal: narrativeSegments.instructionText,
    narrativeSegmentationStatus: narrativeSegments.status,
    validatedAnalysis: humanApproved && (contentRole === "ANALYSIS" || contentRole === "CONCLUSION")
      ? firstText(item?.analysis, item?.analyticalFinding, item?.interpretation)
      : "",
    locationLabel: firstText(item?.locationName, item?.address, item?.location?.name),
  };
}

function dedupeImageRecords(records: TechnicalAnnexRecord[]): TechnicalAnnexRecord[] {
  const seen = new Set<string>();
  const result: TechnicalAnnexRecord[] = [];
  for (const record of records) {
    // Two captures can share identical pixels and still carry different dates,
    // locations or analyst context. Deduplicate only the same source record.
    const key = record.recordId;
    if (record.visualReference && seen.has(key)) continue;
    if (record.visualReference) seen.add(key);
    result.push(record);
  }
  return result;
}

function selectedVisualIds(visualComposition: ExecutiveVisualComposition, documentModel: ExecutiveGeointReportDocumentModel): Set<string> {
  return new Set([
    ...documentModel.visualPlacements.map((placement) => placement.visualId),
    visualComposition.principalTerritorialMap.mapId,
    ...visualComposition.secondaryVisuals.map((visual) => visual.visualId),
    ...visualComposition.secondaryVisuals.map((visual) => visual.technicalMetadata.sourceItemId),
  ].filter(Boolean));
}

function section(
  sectionId: TechnicalAnnexSectionId,
  title: string,
  role: ExecutiveGeointTechnicalAnnexSection["role"],
  content: string[],
  records: TechnicalAnnexRecord[] = [],
  technicalSection = false,
  facts: Array<{ label: string; value: string }> = [],
  tables: StructuredTableInput[] = []
): ExecutiveGeointTechnicalAnnexSection {
  const hasData = content.some(Boolean) || records.length > 0 || facts.length > 0 || tables.length > 0;
  return {
    sectionId,
    title,
    role,
    content: hasData ? content.filter(Boolean) : ["NO DISPONIBLE EN EL EXPEDIENTE"],
    records,
    facts,
    tables,
    status: hasData ? "READY" : "NO DISPONIBLE EN EL EXPEDIENTE",
    technicalSection,
  };
}

export function buildExecutiveGeointTechnicalAnnexModel(
  institutionalInput: InstitutionalReportInput,
  executiveModel: ExecutiveGeointReportModel,
  visualComposition: ExecutiveVisualComposition,
  documentModel: ExecutiveGeointReportDocumentModel,
  context: AnnexContext = {}
): ExecutiveGeointTechnicalAnnexModel {
  const objective=institutionalInput.hypothesis?.purposeKind==='ANALYSIS_OBJECTIVE'&&isAnalysisObjective(institutionalInput.hypothesis.objective,institutionalInput.projectId)?institutionalInput.hypothesis.objective:null;
  const snapshot = canonicalSemanticDigest(institutionalInput);
  const selectedIds = selectedVisualIds(visualComposition, documentModel);
  const numeroExpediente = resolveVisibleNumeroExpediente({
    numeroExpediente: context.numeroExpediente || documentModel.identity.numeroExpediente || executiveModel.identity.numeroExpediente,
    ceipolId: context.ceipolId,
  });
  const evidenceRecords = dedupeImageRecords([
    ...institutionalInput.evidence.filter((item) => !hasStreetViewProvenance(item))
      .map((item, index) => evidenceRecord(item, "EVIDENCIA", selectedIds, `evidence-${index + 1}`)),
    ...executiveModel.keyEvidence.filter((item) => !item.sourceTypes?.includes("STREET_VIEW"))
      .map((item, index) => evidenceRecord(item, "EVIDENCIA_VISUAL_SELECCIONADA", selectedIds, `key-evidence-${index + 1}`)),
  ]).filter((item) => isTraceable({ ...item, ...item.technicalIds }));
  const fieldPhotoRecords = dedupeImageRecords(institutionalInput.evidence
    .filter((item) => visualReference(item) && !hasStreetViewProvenance(item) && item?.sourceType !== "GOOGLE_STREET_VIEW")
    .map((item, index) => evidenceRecord(item, "FOTOGRAFIA_DE_CAMPO", selectedIds, `foto-${index + 1}`)))
    .filter((item) => isTraceable({ ...item, ...item.technicalIds }));
  const documentaryRecords=(institutionalInput.documentaryInventory??[]).map(item=>{
    const analytical=fieldPhotoRecords.find(r=>r.recordId===item.sourceId);
    const record=evidenceRecord({id:item.itemId,title:item.title,context:item.context,
      sourceType:item.kind==='IMAGE'?'CAPTURA_DOCUMENTAL':'ANEXO_DOCUMENTAL',
      visualReference:item.kind==='IMAGE'?item.reference:null,coordinates:item.coordinates,
      capturedAt:item.capturedAt,locationName:item.locationLabel},'REGISTRO_DOCUMENTAL',new Set<string>(),item.itemId);
    return {...record,recordId:analytical?.recordId??record.recordId,visualReference:item.kind==='IMAGE'?(item.reference||null):null,
      registeredAt:item.registeredAt,referenceLabel:item.itemId,reportUsage:analytical?.reportUsage??'NO' as const,selectedForExecutiveBody:analytical?.selectedForExecutiveBody??false,
      contextOriginal:item.context,instructionOriginal:'',technicalIds:{...record.technicalIds,documentarySourceId:item.sourceId,identityIds:item.identityIds,collection:item.collection,mimeType:item.mimeType,rawSha256:item.sha256,storagePath:item.storagePath},
      provenance:{projectId:institutionalInput.projectId,documentaryItemId:item.itemId,geographyId:item.geographyId,geographyRole:item.geographyRole,reviewState:item.reviewState,historical:item.historical},
      traceabilityStatus:analytical?'ADMITIDA AL INSUMO ANALÍTICO':'REGISTRO DOCUMENTAL; NO ACREDITA ADMISIÓN ANALÍTICA',
      limitations:[...(item.historical?['Captura histórica sustituida; no representa la configuración geográfica vigente.']:[]),
        ...(!analytical?['Se reproduce para integridad documental; su inclusión no acredita validación del contenido ni una inferencia.']:[])],
    };
  });
  const streetViewRecords = dedupeImageRecords(institutionalInput.streetView.filter(governedStreetView)
    .map((item, index) => ({
      ...evidenceRecord(item, "GOOGLE_STREET_VIEW", selectedIds, `street-view-${index + 1}`),
      sourceType: "GOOGLE_STREET_VIEW",
    })))
    .filter((item) => isTraceable({ ...item, ...item.technicalIds }));
  const osintRecords = institutionalInput.osint
    .filter((item) => isTraceable(item) && observedFact(item))
    .map((item, index) => {
      const record = evidenceRecord(item, "OSINT_TRAZABLE", selectedIds, `osint-${index + 1}`);
      const integrity = item.epistemicIntegrity || item;
      return {
        ...record,
        sourceType: firstText(integrity.providerName, integrity.providerId, item.provider, item.source, record.sourceType),
        registeredAt:firstText(integrity.observedAt,integrity.acquiredAt,item.observedAt,item.acquiredAt),
        dateLabel:"Fecha de consulta o adquisición",
        summary: `${record.summary}; fecha: ${firstText(integrity.observedAt, integrity.acquiredAt, "No disponible")}; estado: OBSERVADO / ADQUIRIDO`,
      };
    });

  // Keep complete source text while bounding a single physical table row. The
  // existing PDF renderer deliberately refuses rows taller than a page.
  const scinceFacts = scinceDocumentFacts(institutionalInput.scinceContext).flatMap(fact=>{
    if(fact.value.length<=800)return [fact];
    const parts=Array.from(fact.value),rows:Array<{label:string;value:string}>=[];
    for(let offset=0;offset<parts.length;offset+=800)rows.push({label:offset===0?fact.label:`${fact.label} (continuación ${offset/800+1})`,value:parts.slice(offset,offset+800).join('')});
    return rows;
  });
  const scinceLimitations = scinceDocumentLimitations(institutionalInput.scinceContext);
  const temporalVisualRecords = institutionalInput.visualProducts
    .filter(item => item.visualType === "TEMPORAL_COMPARISON" && item.kind === "APPROVED_TEMPORAL_CAPTURE")
    .map(item => {
      const comparison = institutionalInput.temporalComparisons.find(row => item.sourceItemIds.includes(row.comparisonId));
      const captureIndex = item.visualId === comparison?.comparisonId+'-toma-1' ? 0 : item.visualId === comparison?.comparisonId+'-toma-2' ? 1 : -1;
      const captureDate = captureIndex < 0 ? null : comparison?.provenance?.captures?.[captureIndex]?.captureDate;
      return evidenceRecord({ ...item, capturedAt: captureDate || item.capturedAt, description: comparison?.description }, "COMPARACIÓN TEMPORAL", selectedIds, item.visualId);
    });
  const temporalFacts = institutionalInput.temporalComparisons
    .filter(row => institutionalInput.visualProducts.some(item => item.kind === "APPROVED_TEMPORAL_CAPTURE" && item.sourceItemIds.includes(row.comparisonId)))
    .flatMap(row => {
      const text = Array.from(firstText(row.description, row.observation));
      const rows: Array<{ label: string; value: string }> = [];
      for (let offset = 0; offset < text.length; offset += 800) {
        rows.push({ label: offset ? "Hallazgo validado (continuación)" : "Hallazgo validado", value: text.slice(offset, offset + 800).join("") });
      }
      return rows;
    });
  const incidenceVisualRecords = institutionalInput.visualProducts
    .filter(item => ["INCIDENT_TYPE_DISTRIBUTION", "TEMPORAL_EVOLUTION"].includes(item.kind) && selectedIds.has(item.visualId))
    .map((item, index) => ({ ...evidenceRecord(item, "PRODUCTO_DESCRIPTIVO_INCIDENCIA", selectedIds, `incidence-chart-${index + 1}`),
      sourceType: "Producto descriptivo de incidencia", provenance: item.provenance,
      traceabilityIds: [...(item.datasetSourceRefs || item.sourceItemIds || [])] }));
  const denueDocument = institutionalInput.denueAnalyticalDocument || {
    status: "EMPTY" as const,
    sourcePresent: false,
    unit: null,
    reasons: [] as [],
  };
  const contextualDenuePois = asArray<any>(institutionalInput.denuePois)
    .filter((item) => item?.source === "DENUE" && item?.provider === "INEGI_DENUE" &&
      item?.territorialStatus === "INSTITUTIONAL" && observedFact(item) &&
      (isTraceable(item) || Boolean(item?.sourceEvidenceId)));
  const denueEconomic=summarizeDenueActivities(contextualDenuePois);
  const hasContextualDenue = contextualDenuePois.length > 0;
  const denueRecords: TechnicalAnnexRecord[] = [];
  const territorialSourceRecords = denueRecords;
  const analyticalUnit = denueDocument.status === "READY" ? denueDocument.unit : null;
  const contextualSummary = context.denueContextualSummary;
  const contextualUniverseCount = contextualSummary?.contextualUniverseCount ?? contextualDenuePois.length;
  const contextualDisplayedCount = contextualSummary?.contextualDisplayedCount;
  const contextualOmittedCount = typeof contextualDisplayedCount === "number"
    ? Math.max(0, contextualUniverseCount - contextualDisplayedCount)
    : undefined;
  const denueFacts = hasContextualDenue ? [
    { label: "Fuente", value: "INEGI DENUE" },
    { label: "Universo contextual observado", value: displayedNumber(contextualUniverseCount) },
    { label: "Representados en mapa contextual", value: displayedNumber(contextualDisplayedCount) },
    { label: "No representados por legibilidad", value: displayedNumber(contextualOmittedCount) },
    { label: "Política de selección cartográfica", value: "Distribución espacial para legibilidad; no es una muestra estadística" },
    { label: "Naturaleza", value: "Contexto territorial descriptivo; sin inferencia criminal automática" },
    { label: "Metodología", value: "Conteo por establecimiento admitido y distribución por actividad reportada sobre el universo completo" },
    ...(denueEconomic.sizes.every(item=>item.label==='Estrato de personal no especificado') ? [{label:'Personal ocupado',value:'El contexto guardado no conserva el estrato de personal. No se estima empleo a partir del número de establecimientos.'}] : []),
    { label: "Referencias de fuente", value: "Directorio Estadístico Nacional de Unidades Económicas, INEGI; registros y referencias originales conservados en el adjunto de datos" },
    { label: "Limitaciones", value: contextualSummary?.limitations.join("; ") || "DENUE_NOT_CRIMINAL_EVIDENCE" },
  ] : [];
  const analyticalFacts = analyticalUnit ? [
    { label: "Relaciones analíticas elegibles", value: displayedNumber(analyticalUnit.renderModel.analyticalEligibleCount) },
    { label: "Establecimientos analíticos representados", value: displayedNumber(analyticalUnit.renderModel.analyticalDisplayedCount) },
    { label: "Elegibles no representados", value: displayedNumber(analyticalUnit.renderModel.eligibleButNotDisplayedRows.length) },
    { label: "Motivo de omisión cartográfica", value: "CARTOGRAPHIC_LEGIBILITY_LIMIT" },
    { label: "Metodología", value: analyticalUnit.renderModel.methodologyVersion },
    { label: "Decisión de publicación", value: "ELIGIBLE" },
  ] : [];
  const analyticalTraceabilityTable: StructuredTableInput[] = analyticalUnit ? [{
    headers: ["RELATION ID", "DENUE LAYER", "SOURCE EVIDENCE", "TIPOS", "PPC", "FECHA PPC", "FINGERPRINT", "ESTADO"],
    rows: analyticalUnit.traceability.map((entry) => [
      entry.relationId,
      entry.denueLayerId,
      entry.sourceEvidenceId,
      entry.relationTypes.join("; "),
      `${entry.ppcReviewer}: ${entry.ppcRationale}`,
      entry.ppcTimestamp,
      entry.relationFingerprint,
      entry.displayStatus === "DISPLAYED" ? entry.publicationDecision : `${entry.publicationDecision} / ${entry.omissionReason}`,
    ]),
  }] : [];
  const incidence = institutionalInput.crimeIncidenceExportContract;
  const incidenceReady = incidence?.productClassification === "DESCRIPTIVE_ANALYTICAL_PRODUCT" &&
    incidence?.analyticalLevel === "DESCRIPTIVE" && incidence?.queryReference?.status === "EXECUTED" &&
    incidence?.queryReference?.admission?.accepted === true && Boolean(incidence?.datasetReference?.datasetId) &&
    Number.isFinite(incidence?.projectionReference?.metrics?.frequency?.totalRecords) &&
    incidence.projectionReference.metrics.frequency.totalRecords >= 0;
  const incidenceFacts = incidenceReady ? [
    { label: "Naturaleza", value: "Producto analitico descriptivo; no evidencia primaria" },
    { label: "Conjunto de datos", value: clean(incidence.datasetReference.datasetId) },
    { label: "Registros", value: displayedNumber(incidence.projectionReference.metrics.frequency.totalRecords) },
    { label: "Periodo inicial", value: firstText(incidence.datasetReference.coverage?.temporal?.start, "No disponible") },
    { label: "Periodo final", value: firstText(incidence.datasetReference.coverage?.temporal?.end, "No disponible") },
  ] : [];
  const incidenceBasis = documentModel.semanticIntegrity?.enforced ? incidenceDocumentBasis(institutionalInput) : null;
  if(isSharedIncidenceReportSchema(incidence?.schemaVersion)){
    assertSharedIncidenceReportSnapshot(incidence,institutionalInput.geography);
    incidenceFacts.push({label:'Fecha de consulta',value:incidence.createdAtReference});
    for(const channel of incidence.sharedInstitutionalSources.channels){
      incidenceFacts.push({label:INSTITUTIONAL_INCIDENCE_LABELS[channel.channel],value:`${channel.total} registros de fuente; no se suman los canales.`});
      for(const d of channel.datasets)incidenceFacts.push({label:`Fuente ${d.id}`,value:`${d.name}; versión ${d.version}; organismo ${d.sourceOrganization}; periodo declarado ${d.start} a ${d.end}; cobertura ${d.coverageStatus||'según archivo, no se presume continuidad'}`});
    }
  }
  if (incidenceBasis) {
    const periodReference = incidenceBasis.period as any;
    const period = periodReference?.selected || periodReference?.query || periodReference;
    incidenceFacts.splice(3, 2,
      { label: "Periodo inicial", value: firstText(period?.start, period?.startDate, "No disponible") },
      { label: "Periodo final", value: firstText(period?.end, period?.endDate, "No disponible") });
    incidenceFacts.push({ label: "Fuente", value: incidenceBasis.source },
      { label: "Identidad del producto", value: incidenceBasis.snapshotReference },
      { label: "Filtros de consulta", value: JSON.stringify(incidenceBasis.filters || {}) },
      { label: "Geografía de consulta", value: JSON.stringify(incidenceBasis.geography || {}) });
  }
  const gim = institutionalInput.specializedIntelligence.find(isCertifiedGimAnalysisPayload);
  const findingRecords = executiveModel.findings.map((item, index) => {
    const record = evidenceRecord(item, "HALLAZGO_GOBERNADO", selectedIds, `hallazgo-${index + 1}`);
    const evidenceRefs = [...asArray<string>(item?.evidenceReferences), ...asArray<string>(item?.technicalMetadata?.sourceEvidenceIds)];
    const related = evidenceRecords.filter((evidence) => evidenceRefs.includes(evidence.recordId));
    return {
      ...record,
      sourceType: related.map((evidence) => evidence.sourceType).join(", ") || "EVIDENCIA NO VINCULADA EN EL INSUMO",
      referenceLabel: related.map((evidence) => evidence.referenceLabel).filter(Boolean).join(", ") || record.referenceLabel,
      selectedForExecutiveBody: true,
      reportUsage: "SI" as const,
    };
  });

  const allTechnicalRecords = [
    ...evidenceRecords,
    ...streetViewRecords,
    ...osintRecords,
    ...denueRecords,
    ...findingRecords,
    ...institutionalInput.analyses.map((item, index) => evidenceRecord(item, "ANALISIS_MULTIFUENTE", selectedIds, `analysis-${index + 1}`)),
    ...institutionalInput.predictiveAnalyticalProducts.map((item, index) => evidenceRecord(item, "PRODUCTO_PROSPECTIVO", selectedIds, `predictive-product-${index + 1}`)),
    ...executiveModel.decisionImplications.map((item, index) => evidenceRecord(item, "IMPLICACION_DECISION", selectedIds, `decision-${index + 1}`)),
  ];

  const sections = [
    section("identity", "IDENTIDAD DEL ANEXO TÉCNICO", "INSTITUTIONAL_IDENTITY", [
      `Número de expediente: ${numeroExpediente}`,
      `Nombre del expediente: ${firstText(context.nombreExpediente, executiveModel.identity.nombreExpediente, "NO DISPONIBLE EN EL EXPEDIENTE")}`,
      `Fecha: ${firstText(context.fecha, documentModel.identity.fechaEmision, executiveModel.identity.fecha, institutionalInput.generatedAt)}`,
      `Persona perfiladora: ${firstText(context.personaPerfiladora, executiveModel.identity.personaPerfiladora, "NO DISPONIBLE EN EL EXPEDIENTE")}`,
      `Clasificación: ${firstText(context.clasificacion, documentModel.identity.clasificacion, executiveModel.identity.clasificacion)}`,
    ]),
    section("canonical-geography", "GEOGRAFÍA CANÓNICA", "TECHNICAL_SUPPORT", [
      institutionalInput.geography
        ? `Ámbito: ${{INDIVIDUAL:'Punto individual',CORRIDOR:'Corredor territorial',POLYGON:'Polígono territorial'}[institutionalInput.geography.type]}. Geografía ${institutionalInput.geography.validationStatus==='VALID'?'validada':'pendiente de validación'}. Descripción: ${executiveModel.territorialSituation.territorialSummary}`
        : "NO DISPONIBLE EN EL EXPEDIENTE",
      visualComposition.principalTerritorialMap.status === "READY_FROM_GOVERNED_VISUAL"
        ? "Representacion cartografica gobernada disponible."
        : visualComposition.principalTerritorialMap.status === "MAP_RENDER_REQUIRED"
          ? "Cartografía canónica disponible y representada mediante mapa territorial gobernado."
          : "Representación cartográfica no disponible como activo gobernado.",
    ], [], true),
    section("evidence-inventory", "INVENTARIO DE EVIDENCIA", "TECHNICAL_SUPPORT",
      evidenceRecords.length ? [`Evidencias inventariadas: ${evidenceRecords.length}`] : [], evidenceRecords),
    section("field-photographs", "EVIDENCIA FOTOGRÁFICA DE CAMPO", "TECHNICAL_SUPPORT",
      fieldPhotoRecords.length ? [`Fotografías de campo elegibles: ${fieldPhotoRecords.length}`] : [], fieldPhotoRecords),
    section('documentary-captures','GALERÍA DOCUMENTAL COMPLETA','TECHNICAL_SUPPORT',
      ['Todas las capturas activas de geografía e imágenes independientes, incluidas las históricas conservadas. El estado documental no sustituye la curación analítica.'],documentaryRecords.filter(r=>r.sourceType==='CAPTURA_DOCUMENTAL')),
    section('documentary-attachments','ANEXOS DOCUMENTALES ORIGINALES','AUDIT_TRACEABILITY',
      ['El respaldo ZIP de esta misma versión incorpora los archivos originales bajo originales/. Las fichas siguientes conservan su contexto y estado; no equivalen a aceptación analítica.'],documentaryRecords.filter(r=>r.sourceType==='ANEXO_DOCUMENTAL')),
    section("street-view", "GOOGLE STREET VIEW", "TECHNICAL_SUPPORT",
      streetViewRecords.length ? [`Capturas gobernadas: ${streetViewRecords.length}`] : (institutionalInput.reviewedPerfiladorSweepLines?.length ? ["El expediente conserva un barrido vial revisado. Sus resultados y referencias de panorámicas se incluyen en Fuentes y limitaciones; no equivalen a fichas fotográficas individuales incorporadas."] : []), streetViewRecords),
    section("territorial-sources", "FUENTES TERRITORIALES", "TECHNICAL_SUPPORT",
      hasContextualDenue ? [`INEGI DENUE: ${contextualUniverseCount} registros contextuales gobernados.`]
        : territorialSourceRecords.length ? [`Fuentes territoriales registradas: ${territorialSourceRecords.length}`] : [],
      territorialSourceRecords),
    section("scince", "CONTEXTO SOCIODEMOGRÁFICO OBSERVADO — SCINCE", "TECHNICAL_SUPPORT",
      [...(institutionalInput.scinceContext?.publicationStatus === "PUBLISHABLE" ? [] : ["NO DISPONIBLE EN EL EXPEDIENTE"]),...(institutionalInput.scinceContext?.publicationStatus==='PUBLISHABLE'&&!institutionalInput.scinceContext.snapshot.multiunit?[`Los valores de esta observación pertenecen al nivel ${institutionalInput.scinceContext.snapshot.territorialResolution.demographicGeographicLevel}. Son contexto de esa unidad fuente, no población exacta del punto, corredor o polígono de estudio.`]:[]),...institutionalProfileReading(institutionalInput).filter(text=>!text.startsWith("Composición económica")),INSTITUTIONAL_CENSUS_SCOPE,...scinceUrbanEnvironmentNotes(institutionalInput.scinceContext).filter(note=>/Entorno urbano|Los valores cuentan|Referencia 2020/.test(note))], [], true, institutionalInput.scinceContext?.publicationStatus==='PUBLISHABLE'&&!institutionalInput.scinceContext.snapshot.multiunit?scinceFacts:scinceFacts.filter(f=>["Fuente / año / versión","Unidades territoriales relacionadas"].includes(f.label)),[...scinceSociodemographicTables(institutionalInput.scinceContext).map(table=>({headers:[table.title+" · "+table.year,"Valor"],rows:table.rows.map(row=>[row.label,row.value])})),...scinceUrbanEnvironmentTables(institutionalInput.scinceContext)]),
    section("denue", "ACTIVIDAD ECONÓMICA DENUE", "TECHNICAL_SUPPORT",
      hasContextualDenue
        ? ["Resumen calculado sobre todos los establecimientos admitidos, sin limitarse a los puntos visibles en el mapa. Fuente: INEGI DENUE. El detalle de todas las clases se conserva en DENUE-actividades.csv dentro del adjunto PDF. El estrato de personal solo se presenta cuando existe en la consulta incorporada; no se infiere un número de trabajadores."]
        : denueRecords.length ? [`Establecimientos observados: ${denueRecords.length}`] : [],
      denueRecords, true, denueFacts, hasContextualDenue ? [{headers:['Actividad económica reportada','Establecimientos','Porcentaje del universo'],rows:denueActivityTable(denueEconomic)},...(denueEconomic.sizes.some(a=>a.label!=='Estrato de personal no especificado')?[{headers:['Estrato de personal reportado','Establecimientos','Porcentaje del universo'],rows:denueEconomic.sizes.map(a=>[a.label,a.count.toLocaleString('es-MX'),a.share.toLocaleString('es-MX',{maximumFractionDigits:1})+' %'])}]:[])] : []),
    section("denue-analytical", "RELACIONES ANALÍTICAS DENUE", "AUDIT_TRACEABILITY",
      analyticalUnit ? [
        "Sólo se documentan relaciones aceptadas por PPC y admitidas por publication gate.",
        "DENUE no constituye por sí mismo evidencia criminal, riesgo, vulnerabilidad ni peligrosidad.",
      ] : [], [], true, analyticalFacts, analyticalTraceabilityTable),
    ...(temporalVisualRecords.length ? [section("temporal-comparisons", "COMPARACIONES TEMPORALES VALIDADAS", "TECHNICAL_SUPPORT", [], temporalVisualRecords, true, temporalFacts)] : []),
    section("incidence", "INCIDENCIA DELICTIVA", "TECHNICAL_SUPPORT", [], incidenceVisualRecords, true, incidenceFacts),
    section("osint", "CEFI - FUENTES ABIERTAS", "TECHNICAL_SUPPORT",
      osintRecords.length ? [`Registros observados, adquiridos y trazables: ${osintRecords.length}`] : [], osintRecords),
    ...(gim ? [section("gang-intelligence", "PANDILLAS / GIM", "TECHNICAL_SUPPORT",
      ["Producto especializado certificado y admitido por ACE.",
        ...asArray<string>(gim.analyticalFindings).map((item) => `Hallazgo analitico: ${clean(item)}`)],
      [evidenceRecord(gim, "GIM_CERTIFICADO", selectedIds, "gim-1")])] : []),
    section("findings-matrix", "MATRIZ DE HALLAZGOS Y EVIDENCIA", "TECHNICAL_SUPPORT",
      findingRecords.length ? [`Registros de hallazgos y observaciones incorporados: ${findingRecords.length}. ${objective?'Su incorporación documental no certifica el cumplimiento del objetivo ni sustituye la revisión PPC.':'Su incorporación documental no sustituye la validación de la hipótesis.'}`] : [], findingRecords),
    section("multisource-correlation", "CORRELACIÓN MULTIFUENTE", "TECHNICAL_SUPPORT", [
      ...(() => {
        const result = executiveModel.multisourceAnalysis.technicalMetadata.governedAnalysis;
        if (!result) return [];
        return [objective?(result.humanValidationStatus==='PENDING_REVIEW'?'Las relaciones entre fuentes se conservan para valorar su utilidad respecto al objetivo, pendientes de revisión PPC. No constituyen una conclusión institucional validada.':'El anexo conserva los vínculos documentados entre fuentes y sus limitaciones para valorar el objetivo del análisis. Esta información no certifica por sí sola el cumplimiento de la meta.'):result.humanValidationStatus==='PENDING_REVIEW'&&result.supportStatus!=='INSUFFICIENT_DATA'?"Contraste de la hipótesis pendiente de revisión PPC. Las referencias de apoyo y de contraste se conservan para valoración humana; no constituyen una refutación validada.":result.summary, "Las conclusiones institucionales requieren revisión PPC.",
          `Referencias de apoyo: ${result.supportingReferences.join(", ") || "sin referencias admitidas"}.`,
          `Referencias de contraste: ${result.contradictingReferences.join(", ") || "sin referencias admitidas"}.`,
          `Orígenes independientes: ${result.independentSources.join(", ") || "no establecidos"}.`,
          ...result.candidateConvergences.map(item => `Propuesta ${item.convergenceId}: ${item.humanReviewStatus}; ${item.sourceEvidenceIds.join(", ")}.`),
          ...result.sourceDependencies.map(item => `Fuentes ${item.leftItemId} / ${item.rightItemId}: ${item.dependencyType}.`),
          `Provenance del ensamblaje: ${result.provenance.sourceFingerprint}.`];
      })(),
      ...availableNarrative(executiveModel.multisourceAnalysis.convergencias).map((item) => `Convergencia aceptada: ${item}`),
      ...availableNarrative(executiveModel.multisourceAnalysis.contradicciones).map((item) => `Contradicción: ${item}`),
      ...availableNarrative(executiveModel.multisourceAnalysis.dependenciasParciales).map((item) => `Dependencia: ${item}`),
      ...availableNarrative(executiveModel.multisourceAnalysis.brechasInformacion).map((item) => `Brecha: ${item}`),
    ], [], true),
    section("prospective-products", "PROSPECTIVA GOBERNADA", "TECHNICAL_SUPPORT", executiveModel.prospectiveAnalysis.technicalMetadata.sourceProductIds.length ? [
      `Tendencia: ${executiveModel.prospectiveAnalysis.tendencia}`,
      `Escenario: ${executiveModel.prospectiveAnalysis.escenario}`,
      `Vigencia: ${executiveModel.prospectiveAnalysis.vigencia}`,
      ...executiveModel.prospectiveAnalysis.limitaciones.map((item) => `Limitacion: ${item}`),
    ] : [] , [], true),
    section("hypothesis-history", objective?"OBJETIVO DEL ANÁLISIS Y VERSIÓN":"HIPÓTESIS E HISTORIAL", "TECHNICAL_SUPPORT", objective?[`Objetivo del análisis: ${objective.text}`,`Versión: ${objective.version}. Registro: ${objective.id}. Autoría: ${objective.authorUsername}. Fecha: ${objective.createdAt}.`,'El objetivo orienta el estudio; no es un hallazgo ni una conclusión validada.']:dedupe([
      firstText(institutionalInput.hypothesis.initialHypothesis, "NO DISPONIBLE EN EL EXPEDIENTE"),
      firstText(institutionalInput.hypothesis.currentHypothesis, "NO DISPONIBLE EN EL EXPEDIENTE"),
      ...(institutionalInput.hypothesis.versions || []).map(item => firstText(item.text, item.status)),
    ]), [], true),
    section("technical-traceability", "TRAZABILIDAD TÉCNICA", "AUDIT_TRACEABILITY", [
      `Expediente: ${numeroExpediente}`,
      `Registros con trazabilidad: ${allTechnicalRecords.filter((record) => record.traceabilityIds.length).length}`,
      `Fuentes vinculadas: ${dedupe([
        ...allTechnicalRecords.map((record) => record.sourceType),
        ...(hasContextualDenue ? ["INEGI_DENUE"] : []),
      ]).join(", ") || "NO DISPONIBLE EN EL EXPEDIENTE"}`,
    ], [], true, [], documentModel.semanticIntegrity ? [{
      headers:['Clase de afirmación','Cantidad'],
      rows:[...new Set(documentModel.semanticIntegrity.narrativeClaims.map(c=>c.state))].map(state=>[state,String(documentModel.semanticIntegrity!.narrativeClaims.filter(c=>c.state===state).length)]),
    }] : []),
    section("sources-limitations", "FUENTES, EXCLUSIONES Y LIMITACIONES", "AUDIT_TRACEABILITY", [
      ...(institutionalInput.scinceContext?.publicationStatus==='PUBLISHABLE'?['INEGI. Censo de Población y Vivienda 2020 y SCINCE. Conteos censales y características del entorno urbano; referencia 2020. https://www.inegi.org.mx/programas/ccpv/2020/']:[]),
      ...(denueEconomic.total?['INEGI. Directorio Estadístico Nacional de Unidades Económicas. Registros incorporados al expediente; fecha y versión de consulta conservadas en sus datos de origen. https://www.inegi.org.mx/app/mapa/denue/']:[]),
      ...scinceRecentMunicipalReferences(institutionalInput.scinceContext).map(ref=>'INEGI. Encuesta Intercensal 2025. Contexto del municipio completo de '+ref.name+'. Consulta: '+ref.retrievedAt.slice(0,10)+'. '+ref.sourceUrl),
      'Coberturas: las unidades territoriales relacionadas, las unidades con indicadores censales y las manzanas con datos de entorno urbano pueden diferir. Las tablas conservan sus respectivos universos y los valores sin dato no se sustituyen por cero.',
      'No se dispone de un estimador temporal validado para actualizar la población de esta zona. Se publican los totales censales de referencia con su cobertura, sin prorrateo por superficie ni extrapolación municipal.',
      `Elementos excluidos por gobernanza: ${institutionalInput.exclusions.length}`,
      `Declaraciones de límite: ${institutionalInput.disclosures.length}`,
      ...institutionalInput.exclusions.map((item) => `Exclusión ${firstText(item.itemType)} · ${firstText(item.itemId)} · ${firstText(item.reasonCode)}: ${firstText(item.reason)}`),
      ...institutionalInput.disclosures.map((item) => `Declaracion ${firstText(item.itemType)}: ${firstText(item.message)}`),
      ...(institutionalInput.reviewedPerfiladorSweepLines ?? []).filter(line=>!/^Panorámica|SHA-256|Vista |Referencia de captura/i.test(line)).slice(0,8),
      ...(institutionalInput.reviewedPerfiladorSweepLines?.length ? ['El detalle íntegro del barrido revisado se conserva en el adjunto Barrido-GEOINT-revisado.json.'] : []),
      ...(institutionalInput.reviewedAttachments ?? []).flatMap(attachment => [
        `Cruce de anexo revisado · ${attachment.name} · ${attachment.id}`,
        attachment.summary,
        `Referencia SHA-256 · ${attachment.sha256}`,
        ...(attachment.sourceIds.length ? [`Fuentes ofrecidas para el contraste · ${attachment.sourceIds.join(", ")}`] : []),
        ...(attachment.matches ?? []).map(match => `${match.locator} · ${match.excerpt} · ${match.relevance}`),
        ...(attachment.limitations ?? []).map(limitation => `Limitación · ${limitation}`),
      ]),
    ], [], true),
  ];

  const reviewedCifa=(institutionalInput.reviewedAssistantSources??[]).filter(row=>row.origin==='PERFILADOR_CIFA_SWEEP');
  if(reviewedCifa.length){const osintSection=sections.find(s=>s.sectionId==='osint')!;osintSection.title='FUENTES ABIERTAS Y ANÁLISIS CIFA REVISADOS';osintSection.status='READY';osintSection.content=osintSection.content.filter(t=>t!=='NO DISPONIBLE EN EL EXPEDIENTE');osintSection.content.push('Los registros OSINT admitidos y los análisis CIFA revisados se presentan por separado. Un análisis revisado no convierte automáticamente cada referencia adquirida en corroboración territorial.');for(const row of reviewedCifa){osintSection.content.push(`CIFA revisado: ${row.id}; revisión ${row.reviewedAt}; persona revisora ${row.reviewedBy}.`,cifaEditorialSummary(row)||'Sin síntesis editorial disponible.');const coverage=row.cifaResult?.coverage??[];if(coverage.length)osintSection.tables.push({headers:['Proveedor','Consulta ejecutada','Estado','Registros','Ventana y limitación'],rows:coverage.map((c:any)=>[String(c.provider??c.sourceKey??''),String(c.query??''),String(c.status??''),String(c.count??0),c.effectiveCoverage?.effectiveWindow?c.effectiveCoverage.effectiveWindow.from+' a '+c.effectiveCoverage.effectiveWindow.to:'Ventana no acreditada; sin resultados no acredita ausencia'])});}}
  const contextual=institutionalInput.pandillasContextReferences??[];
  if(contextual.length){let gangSection=sections.find(s=>s.sectionId==='gang-intelligence');if(!gangSection){gangSection=section('gang-intelligence','REFERENCIAS CONTEXTUALES DE PANDILLAS','TECHNICAL_SUPPORT',[],[]);sections.push(gangSection);}gangSection.status='READY';gangSection.content=gangSection.content.filter(t=>t!=='NO DISPONIBLE EN EL EXPEDIENTE');gangSection.content.push('Inventario documental del catálogo consultado. Las referencias sin coordenadas se excluyen del cruce espacial. Las zonas declaradas no prueban presencia, colindancia ni influencia; requieren revisión analista/PPC.');gangSection.tables.push({headers:['Referencia','Grupo','Zona declarada','Colonia / texto de domicilio','Motivo y estado'],rows:contextual.map(r=>[r.referenceId,r.groupName,r.declaredZone,[r.neighborhood,r.addressText].filter(Boolean).join('; '),r.reason+'; '+r.association+'; pendiente de revisión'])});}
  const selectedTemporal=incidence?.sharedInstitutionalSources?.channels?.[0]?.selectedTemporal;
  const integration=sections.find(s=>s.sectionId==='multisource-correlation')!;
  const unavailable=institutionalInput.reportAnalyticalExclusions??[];
  if(unavailable.length){
   const labels:Record<string,string>={SUPERSEDED:'Existe una versión sucesora; se conserva el antecedente.',BINDING_INVALID:'No se acredita la vinculación con estas fuentes, geografía o contrato actual. Actualizar y revisar el análisis.',BASIS_UNAVAILABLE:'No se pudo verificar la vigencia de sus fuentes; revisar la conexión y el módulo de origen.',INPUTS_CHANGED:'Cambió el objetivo, la geografía o una fuente. Volver a preparar y revisar el análisis.',SCOPE_CHANGED:'Cambió el alcance de la consulta. Actualizar y revisar ese análisis.',CAPTURE_CHANGED:'Cambió una captura o no pudo verificarse su original. Revisar Álbum fotográfico.'};
   integration.content.push('Análisis de IA conservados en el historial y excluidos de la síntesis actual. La revisión de una versión anterior no acredita vigencia tras cambiar sus insumos. No se reutilizan sus afirmaciones como soporte.');
   integration.tables.push({headers:['Referencia de análisis','Módulo de origen','Motivo y acción concreta'],rows:unavailable.map(r=>[r.id,r.stage,labels[r.reason]??r.reason])});
  }
  integration.content.push('Lectura integrada para revisión PPC: cada fuente responde a una dimensión diferente del estudio. La coincidencia dentro del área no demuestra simultaneidad, independencia, causalidad ni riesgo. Las comprobaciones siguientes son propuestas de contraste; no son conclusiones institucionales validadas.');
  integration.tables.push({headers:['Dimensión y soporte','Resultado documental','Alcance y comprobación propuesta'],rows:[
    ['Condiciones físicas · evidencia visual',`${fieldPhotoRecords.length} fotografías de campo admitidas; ${findingRecords.length} registros de hallazgos y observaciones vinculados.`, 'Contrastar las descripciones y fotografías por punto y fecha. Una captura no acredita duración, recurrencia ni condiciones fuera del encuadre.'],
    ['Contexto sociodemográfico y urbano · SCINCE',institutionalInput.scinceContext?.publicationStatus==='PUBLISHABLE'?'Referencia censal '+institutionalInput.scinceContext.snapshot.dataset.year+'; cifras y cobertura en los cuadros y gráficas del perfil.':'No hay un resultado SCINCE publicable incorporado.','Interpretar cada indicador con su universo y cobertura. Verificar en campo las condiciones actuales; no actualizar cifras por inferencia.'],
    ['Actividad económica · DENUE',`${denueEconomic.total} establecimientos incorporados como contexto; la gráfica usa el universo completo, no sólo los puntos legibles del mapa.`,'La composición permite reconocer actividades registradas. Contrastar operación, horarios y accesos; actividad y cercanía no acreditan peligrosidad.'],
    ['Registros de incidencia · fuente agregada',selectedTemporal?.selectedRange.start?`Fechas válidas seleccionadas: ${selectedTemporal.selectedRange.start} a ${selectedTemporal.selectedRange.end}; ${selectedTemporal.validDates} registros, ${selectedTemporal.missingHours} sin hora y ${selectedTemporal.midnightHours} con 00:00 sin corroborar.`:incidence?'El resumen admitido conserva su alcance; no consta una distribución temporal seleccionada verificable.':'No hay un snapshot de incidencia admitido.','Revisar la composición y las distribuciones. Comparar sólo periodos con cobertura equivalente; no atribuir hechos individuales ni inferir tendencias desde agregados incompletos.'],
  ]});
  if(selectedTemporal){const target=sections.find(s=>s.sectionId==='incidence')!;target.tables.push(...[['Año',selectedTemporal.byYear],['Día ISO (1=lunes, 7=domingo)',selectedTemporal.byWeekday],['Hora de fuente (00:00 requiere verificación)',selectedTemporal.byHour]].map(([label,buckets])=>({headers:[String(label),'Registros con fecha válida'],rows:(buckets as any[]).map(b=>[b.value??'Sin hora',String(b.records)])})));}
  for(const chart of ['INSTITUTIONAL_CHAPTERS_V3','INSTITUTIONAL_CHAPTERS_V4','INSTITUTIONAL_CHAPTERS_V5'].includes(documentModel.technicalMetadata.editorialContract||'')?buildInstitutionalDescriptiveCharts(institutionalInput.scinceContext,institutionalInput.denuePois??[],incidence):[]){const target=sections.find(section=>section.sectionId===(chart.visualId.startsWith('profile-chart-incidence-')?'incidence':chart.visualId.endsWith('denue')?'denue':'scince'));if(target)(target.charts??=[]).push(chart);}
  const censusSection=sections.find(section=>section.sectionId==='scince');
  const growthScenario=censusAnnualGrowthScenario(institutionalInput.scinceContext,institutionalInput.generatedAt);
  if(censusSection&&growthScenario)censusSection.censusGrowthScenario=growthScenario;
  const partialSections = sections.map((item) => ({
    ...item,
    status: item.content.includes("NO DISPONIBLE EN EL EXPEDIENTE") && item.records.length === 0 ? "PARTIAL" as const : item.status,
  }));
  const traceIds = dedupe([
    ...allTechnicalRecords.flatMap((record) => record.traceabilityIds),
    ...(contextualSummary?.traceabilityIds || []),
    ...(analyticalUnit?.traceability.flatMap((entry) => [entry.relationId, entry.relationFingerprint]) || []),
  ]);
  const sourceItemIds = dedupe([
    ...allTechnicalRecords.flatMap((record) => lineageSourceIds({ ...record, ...record.technicalIds })),
    ...(contextualSummary?.sourceReferences || []),
    ...(analyticalUnit?.traceability.flatMap((entry) => [entry.denueLayerId, entry.sourceEvidenceId]) || []),
  ]);

  return {
    identity: {
      numeroExpediente,
      nombreExpediente: firstText(context.nombreExpediente, executiveModel.identity.nombreExpediente, "NO DISPONIBLE EN EL EXPEDIENTE"),
      fecha: firstText(context.fecha, documentModel.identity.fechaEmision, executiveModel.identity.fecha, institutionalInput.generatedAt),
      personaPerfiladora: firstText(context.personaPerfiladora, executiveModel.identity.personaPerfiladora, "NO DISPONIBLE EN EL EXPEDIENTE"),
      clasificacion: firstText(context.clasificacion, documentModel.identity.clasificacion, executiveModel.identity.clasificacion),
      projectId: institutionalInput.projectId,
    },
    sections: partialSections,
    technicalInventory: {
      evidenceCount: evidenceRecords.length,
      streetViewCount: streetViewRecords.length,
      osintCount: osintRecords.length,
      territorialSourceCount: hasContextualDenue
        ? contextualUniverseCount
        : territorialSourceRecords.length,
      selectedVisualCount: visualComposition.secondaryVisuals.length + (visualComposition.principalTerritorialMap.status === "READY_FROM_GOVERNED_VISUAL" ? 1 : 0),
    },
    executiveReportReference: {
      documentTitle: documentModel.presentation.documentTitle,
      sectionIds: documentModel.sections.map((item) => item.sectionId),
      visualPlacementIds: documentModel.visualPlacements.map((item) => item.visualId),
      principalMapId: visualComposition.principalTerritorialMap.mapId,
      principalMapScaleLabel: visualComposition.principalTerritorialMap.presentation.cartographicMetadata?.scaleLabel ?? null,
    },
    governance: {
      deterministic: true,
      externalAnalyticalCalls: false,
      aiCalls: false,
      geometryGenerated: false,
      secondReportEngine: false,
      inputMutated: canonicalSemanticDigest(institutionalInput) !== snapshot,
    },
      technicalMetadata: {
      reviewedPerfiladorSweepLines: structuredClone(institutionalInput.reviewedPerfiladorSweepLines ?? []),
        reservedSections: canonicalSemanticValue(partialSections),
      modelName: "ExecutiveGeointTechnicalAnnexModel",
      semanticIntegrity: documentModel.semanticIntegrity,
      modelVersion: EXECUTIVE_GEOINT_TECHNICAL_ANNEX_MODEL_VERSION,
      source: "InstitutionalReportInput+ExecutiveGeointReportModel+ExecutiveVisualComposition+ExecutiveGeointReportDocumentModel",
      sourceProjectId: institutionalInput.projectId,
      multisourceAnalysis: executiveModel.multisourceAnalysis.technicalMetadata.governedAnalysis,
      traceabilityIds: traceIds,
      sourceItemIds,
      governedInputs: { scinceContext:institutionalInput.scinceContext,denuePois:institutionalInput.denuePois,
        crimeIncidenceExportContract:institutionalInput.crimeIncidenceExportContract,osint:institutionalInput.osint,
        documentaryInventory:institutionalInput.documentaryInventory,
        analyses: institutionalInput.analyses, convergences: institutionalInput.convergences,
        sourceOrchestration: institutionalInput.sourceOrchestration, inputStates: institutionalInput.inputStates,
        hypothesis: institutionalInput.hypothesis },
    },
  };
}
