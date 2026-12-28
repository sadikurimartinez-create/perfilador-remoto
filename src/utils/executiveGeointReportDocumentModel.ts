import {isAnalysisObjective,ANALYSIS_OBJECTIVE_NARRATIVE_EDITION} from '@/types/analysisObjective';
import {operationalTerritorialReading} from './operationalTerritorialReading';
import {institutionalDescriptiveClosure,institutionalAuthoredNarrative,institutionalSentences,availableInstitutionalNarrative} from './institutionalNarrativeEdition';
import {institutionalProfileReading,institutionalTerritoryReading,uniqueInstitutionalParagraphs} from './institutionalEditorialPolish';
import {validatedInstitutionalConclusions} from './analyticalNarrativeGovernance';
import {denueEconomicNarrative} from './denueEconomicProfile';
import type {
  ExecutiveDecisionImplication,
  ExecutiveEvidenceItem,
  ExecutiveFinding,
  ExecutiveGeointReportModel,
  TechnicalAnnexReference,
} from "@/utils/executiveGeointReportModel";
import { translateSourceFactTerminology } from "@/utils/executiveGeointReportModel";
import type { ExecutiveVisualComposition } from "@/utils/executiveVisualComposition";
import {
  isCertifiedGimAnalysisPayload,
  type InstitutionalReportInput,
} from "@/utils/institutionalReportPublicationContract";
import { EXECUTIVE_GEOINT_OFFICIAL_TITLE, SCINCE_REPORT_OFFICIAL_TITLE, formatInstitutionalDate } from "@/utils/institutionalDocumentIdentity";
import type { StructuredTableInput } from "@/utils/documentTableRenderer";
import { scinceDocumentSummary, scinceDocumentLimitations } from "@/utils/scinceDocumentContext";
import { resolveCrimeIncidenceVisualSource } from "@/utils/crimeIncidenceInstitutionalVisualProducer";
import { buildDocumentSemanticAudit, collectDocumentCitedVisualIds, incidenceDocumentBasis, observedOsintQuotedPublication, type DocumentSemanticAudit } from "./institutionalDocumentSemanticIntegrity";
import { buildScinceReportCover, SCINCE_COVER_MAP_ID, type ScinceReportCover } from './scinceReportCover';
import {isSharedIncidenceReportSchema,SHARED_INCIDENCE_REPORT_SCHEMA,sharedIncidenceDocumentText,assertSharedIncidenceReportSnapshot} from './sharedIncidenceReportSnapshot';

function incidenceSource(contract: any): string {
  return resolveCrimeIncidenceVisualSource({ sourceQuery: contract?.queryReference,
    datasetReference: contract?.datasetReference, lineage: contract?.lineage } as any);
}

export const EXECUTIVE_GEOINT_DOCUMENT_MODEL_VERSION = "1.0.0";
export const EXECUTIVE_DOCUMENT_MAX_VISUALS = 5;
export const EXECUTIVE_DOCUMENT_LIMITS = {
  findings: 5,
  keyEvidence: 4,
  decisions: 5,
  panoramaFindings: 5,
  panoramaDecisions: 5,
} as const;

export type ExecutiveDocumentSectionId =
  | "cover"
  | "executive-panorama"
  | "initial-hypothesis"
  | "territorial-situation"
  | "priority-findings"
  | "key-evidence"
  | "multisource-analysis"
  | "prospective-analysis"
  | "decision-implications"
  | "additional-context"
  | "validated-conclusions"
  | "descriptive-closure";

export interface ExecutiveDocumentSection {
  sectionId: ExecutiveDocumentSectionId;
  order: number;
  title: string;
  role: string;
  content: string[];
  densityPolicy: {
    targetPages: string;
    maxItems?: number;
  };
  status: "READY" | "OPTIONAL_SUPPRESSED" | "INCOMPLETE";
}

export interface ExecutiveVisualPlacement {
  provenance?: unknown;
  assetState?: string;
  visualId: string;
  sectionId: ExecutiveDocumentSectionId;
  placementRole: "PRINCIPAL_TERRITORIAL_MAP" | "SUPPORTING_EVIDENCE" | "ANALYTICAL_SUPPORT";
  headline: string;
  caption: string;
  visualClass?: "MAPA_CARTOGRAFICO" | "FOTOGRAFIA_CAMPO" | "STREET_VIEW" | "GRAFICA_ESTADISTICA" | "INFOGRAFIA" | "VISUAL_ANALITICO";
  visibleSourceLabel?: string | null;
  cartographicMetadata?: {
    geometryLabel: string;
    legendLabel: string | null;
    scaleLabel: string | null;
    orientationLabel: string | null;
  };
  companionTable?: StructuredTableInput & {
    rowBindings: Array<{ displayLabel: string; rowId: string; denueLayerId: string; relationIds: string[] }>;
  };
}

export interface ExecutiveGeointReportDocumentModel {
  scinceCover?: ScinceReportCover;
  semanticIntegrity?: DocumentSemanticAudit;
  identity: {
    numeroExpediente: string;
    clasificacion: string;
    fechaEmision: string;
  };
  sections: ExecutiveDocumentSection[];
  visualPlacements: ExecutiveVisualPlacement[];
  annexReferences: TechnicalAnnexReference["references"];
  paginationPolicy: {
    targetPageRange: "7-9"|"3-4"|"8-12";
    scope:"EXECUTIVE_SYNTHESIS";
    ordinaryMaximumPages: 10|4|12;
    guidance: Record<Exclude<ExecutiveDocumentSectionId, "additional-context">, string>;
    note: string;
  };
  presentation: {
    documentTitle: string;
    executiveTextPolicyVersion?: "HUMAN_READABLE_SUMMARY_V1";
    coverAvailabilityText?: string;
    visibleText: string[];
    headerFooterPolicy: {
      preserveExistingInstitutionalHeaderFooter: true;
      onlyFeedNumeroExpediente: true;
    };
  };
  technicalMetadata: {
    automaticProductBinding?:import('./perfiladorAutomaticProductDocument').AutomaticProductBinding;
    analyticalCycleBinding?:ReturnType<typeof import('./canonicalCycleDocument').canonicalCycleBinding>;
    operationalSynthesis?:import('./operationalIntelligenceSynthesis').OperationalIntelligenceSynthesis;
    operationalSelection?:import('./operationalExecutiveProjection').OperationalBriefSelection;
    objectiveNarrativeEdition?:typeof ANALYSIS_OBJECTIVE_NARRATIVE_EDITION;
    editorialContract?:"INSTITUTIONAL_CHAPTERS_V2"|"INSTITUTIONAL_CHAPTERS_V3"|"INSTITUTIONAL_CHAPTERS_V4"|"INSTITUTIONAL_CHAPTERS_V5";
    modelName: "ExecutiveGeointReportDocumentModel";
    modelVersion: typeof EXECUTIVE_GEOINT_DOCUMENT_MODEL_VERSION;
    source: "InstitutionalReportInput+ExecutiveGeointReportModel+ExecutiveVisualComposition";
    deterministic: true;
    externalCalls: false;
    modifiesHeaderFooter: false;
    rendersWord: false;
    sourceProjectId: string;
    traceabilityIds: string[];
    evidenceReferences: string[];
    sourceProvenance?: Array<{ source: string; sourceUrl?: string | null; observedAt?: string | null; query?: string | null; traceabilityId?: string | null }>;
    sectionCount: number;
    visualPlacementCount: number;
  };
}

const FALLBACK_ACTION_UNAVAILABLE = "ACCION SUGERIDA NO DISPONIBLE EN EL INSUMO INSTITUCIONAL";
const FALLBACK_INTERPRETATION_UNAVAILABLE = "INTERPRETACION NO DISPONIBLE EN EL INSUMO INSTITUCIONAL";
const FALLBACK_IMPLICATION_UNAVAILABLE = "IMPLICACION NO DISPONIBLE EN EL INSUMO INSTITUCIONAL";
const FALLBACK_FOUNDATION_UNAVAILABLE = "FUNDAMENTO NO DISPONIBLE EN EL INSUMO INSTITUCIONAL";
const FALLBACK_LINKED_EVIDENCE = "Evidencia gobernada vinculada al hallazgo.";

function clean(value: unknown): string {
  return typeof value === "string" ? value.replace(/\s+/g, " ").trim() : "";
}

function asArray<T = any>(value: unknown): T[] {
  return Array.isArray(value) ? value as T[] : [];
}

function limited<T>(items: T[], max: number): T[] {
  return items.slice(0, max);
}

function dedupe(values: string[]): string[] {
  return Array.from(new Set(values.map(clean).filter(Boolean)));
}

function visible(value: unknown, fallback = ""): string {
  const text = clean(value) || fallback;
  return translateSourceFactTerminology(text)
    .replace(/\b(projectId|sourceItemId|traceabilityId|geographyId|lineage|publicationEligibility|reasonCode|modelVersion|payload)\b/gi, "")
    .replace(/\b(?:ev|evidence|finding|trace|sourceItem|geo)-[A-Za-z0-9_-]+\b/gi, "")
    .replace(/\b(Confidence|Score|Trend|Scenario|Finding|Review|Reviewer|SOURCE_FACT|ANALYTICAL_PROJECTION|PENDING|APPROVED|STALE|Gate|ADR)\b/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function visibleList(values: unknown[], max: number): string[] {
  return limited(values.map((item) => visible(item)).filter(Boolean), max);
}

function executiveLimitationText(value: string): string {
  const missing = value.match(/^La fuente ([A-Za-z][A-Za-z0-9]*) est[aá] (?:ausente|sin registros|excluida)/i);
  if(missing){
    const groups:Record<string,string>={evidence:"evidencia",evidences:"evidencia",photoEvidence:"evidencia",findings:"hallazgos revisados",approvedFindings:"hallazgos revisados",analyses:"análisis revisados",analysisOutputs:"análisis revisados",aiAnalyticalOutputs:"análisis revisados",inferences:"inferencias y conclusiones",conclusions:"inferencias y conclusiones",osint:"fuentes abiertas",osintFindings:"fuentes abiertas",streetView:"imágenes públicas",streetViewAnalysis:"imágenes públicas",temporalComparisons:"comparaciones temporales",sourceOrchestrationItems:"fuentes adicionales integradas",maps:"mapas y gráficos adicionales",charts:"mapas y gráficos adicionales"};
    const label=groups[missing[1]];
    if(label)return "El cruce tiene información incompleta de "+label+". Esto no descarta los hechos investigados; el detalle consta en la sección de fuentes y metodología.";
  }
  if(/^Referencia .* excluida:/.test(value)&&/missing|expedienteId|lineage|traceabilityId/.test(value))return "Una referencia quedó fuera del cruce por falta de información verificable. El detalle consta en la sección de fuentes y metodología.";
  return visible(value).replace(/ConvergenceResult es DERIVED_RELATION y no hecho fuente\.?/g,"Las coincidencias entre fuentes son relaciones de análisis; por sí solas no acreditan un hecho.");
}
function executiveInformationGaps(values: string[]): string[]{return dedupe(values.map(executiveLimitationText).filter(Boolean));}

function equivalentVisibleText(left: string, right: string): boolean {
  const normalize = (value: string) => value.normalize("NFKC").replace(/\s+/g, " ").trim().toLocaleLowerCase("es-MX");
  return Boolean(normalize(left)) && normalize(left) === normalize(right);
}

function resolveNumeroExpediente(model: ExecutiveGeointReportModel, options?: { numeroExpediente?: string; ceipolId?: string }): string {
  return visible(options?.numeroExpediente || model.identity.numeroExpediente || options?.ceipolId || "NO ASIGNADO", "NO ASIGNADO");
}

function describeFindingEvidence(finding: ExecutiveFinding, keyEvidence: ExecutiveEvidenceItem[]): string {
  const relatedEvidence = keyEvidence.filter((item) =>
    finding.evidenceReferences.some((reference) => item.evidenceId === reference || item.evidenceReferences.includes(reference))
  );
  const descriptions = visibleList(
    relatedEvidence.map((item) => item.title || item.summary || item.selectionReason),
    3
  );
  return descriptions.join("; ") || FALLBACK_LINKED_EVIDENCE;
}

function findingContent(finding: ExecutiveFinding, keyEvidence: ExecutiveEvidenceItem[],objectiveMode=false): string {
  const evidence = describeFindingEvidence(finding, keyEvidence);
  const contradictions = visibleList([...finding.contradictingFactors, ...finding.limitations], finding.contradictingFactors.length + finding.limitations.length).join("; ") || "No se registró un contraste específico de esta observación; la ausencia de ese registro no acredita confirmación.";
  return [
    `Observación documentada: ${visible(finding.title || finding.summary, "Elemento documentado del entorno.")}`,
    ...(finding.summary&&clean(finding.summary)!==clean(finding.title)?[`Descripción documentada: ${visible(finding.summary)}`]:[]),
    `Evidencia que lo sustenta: ${evidence}`,
    `Análisis y alcance: ${institutionalAuthoredNarrative(availableInstitutionalNarrative(visible(finding.interpretation))) || "La interpretación se limita a los elementos descritos en las fuentes vinculadas. Esta observación no permite establecer por sí sola causalidad ni responsabilidad."}`,
    `Contradicciones y limitaciones: ${contradictions}`,
    `Implicación para el contraste: ${institutionalAuthoredNarrative(availableInstitutionalNarrative(visible(finding.implication))) || (objectiveMode?"Su utilidad para el objetivo debe justificarse con las evidencias vinculadas; esta observación no acredita por sí sola el cumplimiento de la meta.":"Su relación con la hipótesis deberá justificarse mediante las evidencias vinculadas; no modifica automáticamente el estado de la hipótesis.")}`,
  ].map(text=>institutionalSentences([text])).join(" ");
}

function evidenceContent(evidence: ExecutiveEvidenceItem): string {
  return institutionalSentences([
    visible(evidence.title, "Evidencia documentada"),
    visible(evidence.summary, "Evidencia visual gobernada."),
    visible(evidence.selectionReason),
  ]);
}

function decisionContent(decision: ExecutiveDecisionImplication): string {
  return [
    `Hallazgo relacionado: ${visible(decision.hallazgoRelacionado, "Hallazgo gobernado")}`,
    `Implicacion: ${visible(decision.implicacion, FALLBACK_IMPLICATION_UNAVAILABLE)}`,
    `Propuesta para valoración: ${visible(decision.accionSugerida, FALLBACK_ACTION_UNAVAILABLE)}`,
    `Prioridad: ${decision.prioridad==='POR_VALORAR'?'Pendiente de valoración por la PPC':decision.prioridad==='CORTO_PLAZO'?'Corto plazo según registro':decision.prioridad==='INMEDIATA'?'Inmediata según registro':'Seguimiento según registro'}`, 
    `Fundamento: ${visible(decision.fundamento, FALLBACK_FOUNDATION_UNAVAILABLE)}`,
  ].join(" ");
}

function hasGovernedProspective(model: ExecutiveGeointReportModel): boolean {
  return model.prospectiveAnalysis.technicalMetadata.sourceProductIds.length > 0;
}

function linkedHypothesisElements(input: InstitutionalReportInput, evidenceIds: string[], findingIds: string[]): string {
  const evidence = input.evidence
    .filter((item) => evidenceIds.includes(String(item?.evidenceId || item?.id || "")))
    .map((item) => item?.title || item?.caption || item?.summary);
  const findings = input.findings
    .filter((item) => findingIds.includes(String(item?.findingId || item?.id || "")))
    .map((item) => item?.title || item?.summary);
  const labels = visibleList([...evidence, ...findings], 3);
  if (labels.length) return labels.join("; ");
  return evidenceIds.length || findingIds.length
    ? "Referencias registradas sin descripción publicable en el insumo."
    : "No constan elementos vinculados en el insumo institucional.";
}

function observed(item: any): boolean {
  const integrity = item?.epistemicIntegrity || item;
  return integrity?.acquisitionMode === "OBSERVED" && integrity?.acquisitionStatus === "ACQUIRED" &&
    integrity?.isSimulated === false;
}

function denueContext(input: InstitutionalReportInput):string {return denueEconomicNarrative(input.denuePois); }

function incidenceContext(input: InstitutionalReportInput, strict = false): string {
  const contract = input.crimeIncidenceExportContract;
  if(isSharedIncidenceReportSchema(contract?.schemaVersion)){
    assertSharedIncidenceReportSnapshot(contract,input.geography);
    if(strict)incidenceDocumentBasis(input);
    return sharedIncidenceDocumentText(contract);
  }
  const query = contract?.queryReference;
  if (contract?.productClassification !== "DESCRIPTIVE_ANALYTICAL_PRODUCT" ||
    contract?.analyticalLevel !== "DESCRIPTIVE" || query?.status !== "EXECUTED" ||
    query?.admission?.accepted !== true || !contract?.datasetReference?.datasetId) {
    return "Incidencia: no consta un producto descriptivo gobernado disponible en el insumo.";
  }
  const total = contract?.projectionReference?.metrics?.frequency?.totalRecords;
  if (!Number.isFinite(total) || total < 0) return "Incidencia: no consta un conteo gobernado válido.";
  const basis = strict ? incidenceDocumentBasis(input) : null;
  const temporalReference = basis?.period as any || contract?.projectionReference?.temporalReference ||
    query?.request?.temporalFilters || contract?.lineage?.timeRange;
  const temporal = temporalReference?.query || temporalReference;
  const start = temporal?.start || temporal?.startDate;
  const end = temporal?.end || temporal?.endDate;
  const period = start && end ? `; periodo de consulta ${start} a ${end}` : "";
  return `Incidencia (producto descriptivo, no evidencia): ${total} registro(s) en la consulta` +
    `${period}; fuente ${incidenceSource(contract)}.`;
}

function osintContext(input: InstitutionalReportInput): string[] {
  const seen = new Set<string>();
  return asArray(input.osint).filter((item) => {
    if (!observed(item)) return false;
    const integrity = item.epistemicIntegrity || item;
    const key = String(item.url || item.link || integrity.traceabilityId || item.id || "");
    if (key && seen.has(key)) return false;
    if (key) seen.add(key);
    return true;
  }).slice(0, 3).map((item) => {
    const integrity = item.epistemicIntegrity || item;
    const notices:string[]=[];
    if((item.provenance?.collectionAcquisitionStatus??integrity.collectionAcquisitionStatus)==='PARTIAL')notices.push('Cobertura parcial de la colección: otras fuentes pudieron fallar.');
    if(['TEXT_MATCH_NOT_GEOCODED','NOT_ESTABLISHED'].includes(item.spatialStatus??item.provenance?.spatialStatus??integrity.spatialStatus))notices.push('Ubicación no verificada: la coincidencia textual no acredita coordenadas ni pertenencia al radio del expediente.');
    return `${observedOsintQuotedPublication(item)}${notices.length?' '+notices.join(' '):''}`;
  });
}

function gangContext(input: InstitutionalReportInput): string[] {
  const documentary=asArray(input.evidence).filter((item)=>item?.source==='INSTITUTIONAL_PANDILLAS'&&item?.sourceType==='DOCUMENTARY_CATALOG').map(item=>'Cruce documental con Pandillas: '+visible(item.description||item.text));
  const certified = asArray(input.specializedIntelligence).find(isCertifiedGimAnalysisPayload);
  if (!certified) return documentary.length?documentary:["Pandillas: no consta un cruce documental incorporado o un análisis certificado publicable a este informe."];
  const content = [
    ...documentary,
    ...visibleList(asArray(certified.analyticalFindings), 2).map((finding) => `Análisis certificado de pandillas: ${finding}`),
    ...visibleList(asArray(certified.evidenceSummary), 1).map((summary) => `Base de evidencia del análisis de pandillas: ${summary}`),
  ];
  return content.length ? content : ["Pandillas y estructuras relacionadas: payload certificado sin descripción publicable."];
}

function buildSections(
  model: ExecutiveGeointReportModel,
  visualComposition: ExecutiveVisualComposition,
  input: InstitutionalReportInput,
  numeroExpediente: string,
  strict = false
): ExecutiveDocumentSection[] {
  const findings = limited(model.findings, EXECUTIVE_DOCUMENT_LIMITS.findings);
  const evidence = limited(model.keyEvidence, EXECUTIVE_DOCUMENT_LIMITS.keyEvidence);
  const decisions = limited(model.decisionImplications, EXECUTIVE_DOCUMENT_LIMITS.decisions);
  const hypothesis = input.hypothesis;
  const objectiveMode=hypothesis.purposeKind==='ANALYSIS_OBJECTIVE';
  const objective=hypothesis.objective;
  const initialVersion = asArray(hypothesis?.versions)[0];
  const initialText = initialVersion?.authorType === "HUMAN" && clean(initialVersion.text)
    ? initialVersion.text
    : "No consta una hipótesis inicial humana verificable en el historial del expediente.";
  const currentText = clean(hypothesis?.currentHypothesis)
    ? objectiveMode?uniqueInstitutionalParagraphs(hypothesis.currentHypothesis):hypothesis.currentHypothesis
    : "No consta una hipótesis vigente en el insumo institucional.";
  const geographyLabel = input.geography
    ? `${input.geography.type === "INDIVIDUAL" ? "Punto territorial individual" : input.geography.type === "CORRIDOR" ? "Corredor territorial" : "Polígono territorial"}; ${input.geography.validationStatus==='VALID'?'geografía validada':'validación pendiente'}`
    : "NO CONSIGNADO";
  const profiler = clean(model.identity.personaPerfiladora) && !/no disponible/i.test(model.identity.personaPerfiladora)
    ? model.identity.personaPerfiladora
    : "NO CONSIGNADO";
  const formulationDate = clean(initialVersion?.createdAt) ? formatInstitutionalDate(initialVersion.createdAt) : "NO CONSIGNADO";
  const statusLabels:Record<string,string>={LEGACY_FORMULATED:'Formulación histórica pendiente de revisión',FORMULATED:'Formulada',DRAFT:'Borrador',APPROVED:'Aprobada según registro'};
  const initialStatus = statusLabels[clean(initialVersion?.status)] || clean(initialVersion?.status) || 'Sin registro';
  const hypothesisEvidenceIds = [
    ...asArray<string>(hypothesis?.supportingEvidenceIds),
    ...asArray<string>(hypothesis?.contradictingEvidenceIds),
  ];
  const hypothesisFindingIds = [
    ...asArray<string>(hypothesis?.supportingFindingIds),
    ...asArray<string>(hypothesis?.contradictingFindingIds),
  ];
  const linkedFindings = input.findings.filter((item) =>
    hypothesisFindingIds.includes(String(item?.findingId || item?.id || ""))
  );
  const linkedConclusions = validatedInstitutionalConclusions(input).map(row=>row.source).filter((item) =>
    Boolean(hypothesis?.hypothesisId && item?.hypothesisId === hypothesis.hypothesisId) ||
    [...asArray<string>(item?.evidenceIds), ...asArray<string>(item?.publicationEligibility?.lineageRefs?.evidenceIds)]
      .some((id) => hypothesisEvidenceIds.includes(id)) ||
    [...asArray<string>(item?.findingIds), ...asArray<string>(item?.publicationEligibility?.lineageRefs?.findingIds)]
      .some((id) => hypothesisFindingIds.includes(id))
  );
  const conclusionText = visibleList(linkedConclusions.map((item) =>
    item?.text || item?.summary || item?.conclusion || item?.description
  ), 2).join("; ");
  const observedOsint = osintContext(input);
  const sections: ExecutiveDocumentSection[] = [
    {
      sectionId: "cover",
      order: 1,
      title: "PORTADA",
      role: "Identidad institucional del informe",
      content: [
        EXECUTIVE_GEOINT_OFFICIAL_TITLE,
        `Número de expediente: ${numeroExpediente}`,
        `Clasificación: ${visible(model.identity.clasificacion, "CONFIDENCIAL - USO INSTITUCIONAL")}`,
      ],
      densityPolicy: { targetPages: "1" },
      status: "READY",
    },
    {
      sectionId: "executive-panorama",
      order: 2,
      title: "PANORAMA EJECUTIVO",
      role: "Síntesis ejecutiva para decisión",
      content: [
        objectiveMode?`Objetivo del análisis: ${currentText}${/[.!?]\s*$/.test(currentText)?'':'.'} Ámbito: ${geographyLabel}.`:`Objeto del informe: describir el entorno de ${visible(model.identity.nombreExpediente)} y documentar el contraste de la hipótesis de trabajo mediante observaciones de campo, cartografía y fuentes incorporadas. Ámbito: ${geographyLabel}.`,
        ...findings.slice(0,2).map(item=>institutionalSentences([`Observación documentada para contraste: ${visible(item.summary||item.title)}`,objectiveMode?'Su inclusión no sustituye la valoración humana de su pertinencia para el objetivo.':'Su inclusión no acredita prioridad ni validación de la hipótesis.'])),
        ...(hasGovernedProspective(model) && visible(model.panorama.escenario) ? [`Escenario: ${visible(model.panorama.escenario)}`] : []),
        objectiveMode?"Estado de valoración: los hallazgos y las conclusiones conservan su propia revisión humana. El objetivo no constituye una conclusión ni un nivel de confianza.":`Estado de valoración: ${conclusionText?"existen conclusiones humanas vinculadas, desarrolladas en el capítulo 10.":"el contraste de la hipótesis requiere revisión de la PPC; no se asigna un nivel de confianza institucional."}`,
      ...institutionalProfileReading(input).slice(0,1),
      ],
      densityPolicy: { targetPages: "1", maxItems: 5 },
      status: "READY",
    },
    {
      sectionId: "initial-hypothesis",
      order: 3,
      title: objectiveMode?"CAPÍTULO 0. OBJETIVO DEL ANÁLISIS Y TRAZABILIDAD":"CAPÍTULO 0. HIPÓTESIS INICIAL Y TRAZABILIDAD",
      role: objectiveMode?"Propósito humano registrado y alcance del análisis":"Trayectoria de la hipótesis humana y su contraste con evidencia gobernada",
      content: objectiveMode?[
        `Objetivo del análisis: ${currentText}`,
        `Versión: ${objective?.version??"NO CONSIGNADA"}`,
        `Autor: ${objective?.authorUsername??"NO CONSIGNADO"}`,
        `Fecha de registro: ${objective?.createdAt?formatInstitutionalDate(objective.createdAt):"NO CONSIGNADA"}`,
        `Geografía de referencia: ${geographyLabel}`,
        `Registro del objetivo: ${objective?.id??"NO CONSIGNADO"}`,
        "El objetivo orienta qué se busca y para qué decisión se prepara el informe. Su registro no aprueba evidencias, inferencias ni conclusiones.",
      ]:[ 
        `Hipótesis inicial: ${initialText}`,
        equivalentVisibleText(initialText, currentText)
          ? "Hipótesis vigente: Sin modificación respecto de la hipótesis inicial."
          : `Hipótesis vigente: ${currentText}`,
        `Hallazgos relevantes: ${visibleList(linkedFindings.map((item) => item.title || item.summary), 3).join("; ") || (findings.length?"Existen observaciones documentadas en el capítulo 9; no consta su vinculación explícita como confirmación o refutación de esta hipótesis.":"No constan hallazgos vinculados a esta hipótesis.")}`,
        `Elementos de confirmación: ${linkedHypothesisElements(input, asArray<string>(hypothesis?.supportingEvidenceIds), asArray<string>(hypothesis?.supportingFindingIds))}`,
        `Elementos de refutación: ${linkedHypothesisElements(input, asArray<string>(hypothesis?.contradictingEvidenceIds), asArray<string>(hypothesis?.contradictingFindingIds))}`,
        `Conclusión analítica validada: ${conclusionText || "No consta una conclusión validada y vinculada a la hipótesis en el insumo institucional."}`,
        "Contexto de formulación: NO CONSIGNADO",
        `Geografía de referencia: ${geographyLabel}`,
        `Responsable del expediente según registro: ${profiler}`,
        `Fecha de formulación: ${formulationDate}`,
        `Estado de la hipótesis inicial: ${initialStatus}`,
      ],
      densityPolicy: { targetPages: "0-1", maxItems: 11 },
      status: objectiveMode&&objective?"READY":initialVersion?.authorType === "HUMAN" && clean(initialVersion.text) ? "READY" : "INCOMPLETE",
    },
    {
      sectionId: "territorial-situation",
      order: 4,
      title: "SITUACIÓN TERRITORIAL",
      role: "Contexto territorial y mapa principal",
      content: [
        institutionalTerritoryReading(input),
        ...operationalTerritorialReading(input),
        visualComposition.principalTerritorialMap.status === "NO_CANONICAL_GEOGRAPHY"
          ? "Mapa territorial principal incompleto por ausencia de geografia canonica."
          : visualComposition.principalTerritorialMap.status === "MAP_RENDER_REQUIRED"
            ? "Cartografía canónica disponible y representada mediante mapa territorial gobernado."
            : "Cartografía canónica disponible y representada mediante visual territorial gobernado.",
        ...institutionalProfileReading(input),
        ...(input.scinceContext?.publicationStatus !== "PUBLISHABLE" ? scinceDocumentLimitations(input.scinceContext) : []),
        incidenceContext(input, strict),
      ],
      densityPolicy: { targetPages: "1-2", maxItems: 5 },
      status: visualComposition.principalTerritorialMap.status === "NO_CANONICAL_GEOGRAPHY" ? "INCOMPLETE" : "READY",
    },
    {
      sectionId: "priority-findings",
      order: 5,
      title: "HALLAZGOS Y PATRONES PRIORITARIOS",
      role: "Hallazgos subordinados a evidencia e implicacion",
      content: findings.map((finding) => findingContent(finding, model.keyEvidence,objectiveMode)),
      densityPolicy: { targetPages: "1-2", maxItems: EXECUTIVE_DOCUMENT_LIMITS.findings },
      status: "READY",
    },
    {
      sectionId: "key-evidence",
      order: 6,
      title: evidence.some((item) => item.governanceStatus !== "AVAILABLE") ? "EVIDENCIA CLAVE" : "EVIDENCIA DISPONIBLE",
      role: evidence.some((item) => item.governanceStatus !== "AVAILABLE")
        ? "Evidencia seleccionada con vinculación, relevancia y trazabilidad"
        : "Evidencia disponible sin fundamento suficiente para elevarla a clave",
      content: evidence.map(evidenceContent),
      densityPolicy: { targetPages: "1-2", maxItems: EXECUTIVE_DOCUMENT_LIMITS.keyEvidence },
      status: "READY",
    },
    {
      sectionId: "multisource-analysis",
      order: 7,
      title: "ANÁLISIS MULTIFUENTE",
      role: "Síntesis de convergencia, contradicción y brechas",
      content: dedupe([
        ...observedOsint,
        ...(observedOsint.length ? [] : ["Inteligencia de fuentes abiertas: no constan registros observados adquiridos y publicables."]),
        ...gangContext(input),
        ...visibleList(model.multisourceAnalysis.convergencias, 5).map((item) => `Convergencia: ${item}`),
        ...visibleList(model.multisourceAnalysis.contradicciones, model.multisourceAnalysis.contradicciones.length).map((item) => `Contraste registrado: ${item}`),
        ...visibleList(model.multisourceAnalysis.fuentesIndependientes, 5).map((item) => `Fuente independiente: ${item}`),
        ...visibleList(model.multisourceAnalysis.dependenciasParciales, 5).map((item) => `Dependencia parcial: ${item}`),
        ...executiveInformationGaps([...model.multisourceAnalysis.brechasInformacion,...(model.multisourceAnalysis.technicalMetadata.governedAnalysis?.limitations??[])]).map(item => "Limitación: "+item),
        `Nivel de soporte: ${visible(model.multisourceAnalysis.nivelSoporte, "NO DETERMINADO")}`,
      ]),
      densityPolicy: { targetPages: "1", maxItems: 18 },
      status: "READY",
    },
  ];

  if (hasGovernedProspective(model)) {
    sections.push({
      sectionId: "prospective-analysis",
      order: 8,
      title: "ANÁLISIS PROSPECTIVO",
      role: "Escenario prospectivo gobernado",
      content: [
        `Tendencia: ${visible(model.prospectiveAnalysis.tendencia, "NO DETERMINADA")}`,
        `Escenario: ${visible(model.prospectiveAnalysis.escenario, "NO DETERMINADO")}`,
        ...visibleList(model.prospectiveAnalysis.factoresSoporte, 5).map((item) => `Factor de soporte: ${item}`),
        ...visibleList(model.prospectiveAnalysis.factoresContradiccion, 5).map((item) => `Factor de contradiccion: ${item}`),
        `Nivel de confianza: ${visible(model.prospectiveAnalysis.nivelConfianza, "NO DETERMINADO")}`,
        `Incertidumbre: ${visible(model.prospectiveAnalysis.incertidumbre, "NO DETERMINADA")}`,
        `Vigencia: ${visible(model.prospectiveAnalysis.vigencia, "NO DEFINIDA")}`,
        ...visibleList(model.prospectiveAnalysis.limitaciones, 5).map((item) => `Limitacion: ${item}`),
        `Relacion con hipotesis: ${visible(model.prospectiveAnalysis.relacionHipotesis, "NO DETERMINADA")}`,
      ],
      densityPolicy: { targetPages: "0-1", maxItems: 20 },
      status: "READY",
    });
  }

  sections.push({
    sectionId: "decision-implications",
    order: hasGovernedProspective(model) ? 9 : 8,
    title: "IMPLICACIONES PARA LA DECISIÓN",
    role: "Acciones derivadas de implicaciones gobernadas",
    content: decisions.map(decisionContent),
    densityPolicy: { targetPages: "1", maxItems: EXECUTIVE_DOCUMENT_LIMITS.decisions },
    status: decisions.length ? "READY" : "INCOMPLETE",
  });

  const conclusions=validatedInstitutionalConclusions(input);
  sections.push({sectionId:'validated-conclusions',order:9,title:'6. CONCLUSIONES VALIDADAS',role:'Conclusiones humanas admitidas, con trazabilidad y revisión',content:conclusions.length?conclusions.map(row=>row.rendered.text):['No consta una conclusión institucional validada. El balance descriptivo de este apartado no sustituye la decisión de la PPC.'],densityPolicy:{targetPages:'Según conclusiones validadas'},status:conclusions.length?'READY':'INCOMPLETE'});
  const closure=institutionalDescriptiveClosure(input,model);if(closure.length)sections.push({sectionId:'descriptive-closure',order:7.5,title:'Balance descriptivo y comprobaciones propuestas',role:'Síntesis derivada para revisión; no constituye una conclusión humana validada',content:closure,densityPolicy:{targetPages:'Según resultados documentados'},status:'READY'});
  const chapters:Record<string,{order:number;title:string}>={cover:{order:0,title:'PORTADA'},'executive-panorama':{order:1,title:'RESUMEN EJECUTIVO'},'initial-hypothesis':{order:2,title:objectiveMode?'CAPÍTULO 0. OBJETIVO DEL ANÁLISIS Y TRAZABILIDAD':'CAPÍTULO 0. HIPÓTESIS INICIAL Y TRAZABILIDAD'},'territorial-situation':{order:3,title:'1. CONTEXTO TERRITORIAL Y SOCIODEMOGRÁFICO'},'key-evidence':{order:4,title:'2. EVIDENCIA Y OBSERVACIONES DOCUMENTADAS'},'priority-findings':{order:5,title:'3. HALLAZGOS SUSTENTADOS'},'multisource-analysis':{order:6,title:'4. ANÁLISIS Y CONTRASTE DE FUENTES'},'prospective-analysis':{order:7,title:'5. ESCENARIOS Y LIMITACIONES PROSPECTIVAS'},'validated-conclusions':{order:8,title:'6. CONCLUSIONES VALIDADAS'},'decision-implications':{order:9,title:'7. RECOMENDACIONES PARA VALORACIÓN DE LA PPC'}};
  for(const section of sections){const chapter=chapters[section.sectionId];if(chapter){section.order=chapter.order;section.title=chapter.title;}}
  return sections.sort((a, b) => a.order - b.order);
}

function visualClass(visualType: string): ExecutiveVisualPlacement["visualClass"] {
  if (visualType === "MAP" || visualType === "SECONDARY_MAP") return "MAPA_CARTOGRAFICO";
  if (visualType === "FIELD_PHOTOGRAPH") return "FOTOGRAFIA_CAMPO";
  if (visualType === "STREET_VIEW_CAPTURE") return "STREET_VIEW";
  if (visualType === "STATISTICAL_CHART" || visualType === "TREND_VISUAL") return "GRAFICA_ESTADISTICA";
  if (visualType === "INFOGRAPHIC") return "INFOGRAFIA";
  return "VISUAL_ANALITICO";
}

function placementSectionForVisual(visualType: string): ExecutiveDocumentSectionId {
  if (visualType === "EVIDENCE_IMAGE") return "key-evidence";
  if (visualType === "PROSPECTIVE_SCENARIO") return "prospective-analysis";
  if (visualType === "SECONDARY_MAP" || visualType === "MULTISOURCE_CONVERGENCE" || visualType === "STATISTICAL_CHART" || visualType === "TREND_VISUAL") return "multisource-analysis";
  return "key-evidence";
}

function buildVisualPlacements(
  visualComposition: ExecutiveVisualComposition,
  institutionalInput: InstitutionalReportInput,
  requiredVisualIds: readonly string[]
): ExecutiveVisualPlacement[] {
  const placements: ExecutiveVisualPlacement[] = [{
    visualId: visualComposition.principalTerritorialMap.mapId,
    provenance: visualComposition.principalTerritorialMap.technicalMetadata,
    assetState: visualComposition.assetStates?.[visualComposition.principalTerritorialMap.mapId],
    sectionId: "territorial-situation",
    placementRole: "PRINCIPAL_TERRITORIAL_MAP",
    headline: visible(visualComposition.principalTerritorialMap.executiveHeadline, "CONFIGURACIÓN TERRITORIAL DEL ÁREA ANALIZADA"),
    caption: visible(visualComposition.principalTerritorialMap.caption, "Mapa territorial principal."),
    visualClass: "MAPA_CARTOGRAFICO",
    visibleSourceLabel: visible(visualComposition.principalTerritorialMap.presentation.visibleSourceLabel) || null,
    cartographicMetadata: visualComposition.principalTerritorialMap.presentation.cartographicMetadata,
  }];
  const seen = new Set(placements.map((item) => item.visualId));
  for (const visual of visualComposition.secondaryVisuals) {
    if (seen.has(visual.visualId) || (placements.length >= EXECUTIVE_DOCUMENT_MAX_VISUALS && !requiredVisualIds.includes(visual.visualId))) continue;
    const denueAnalyticalDocument = institutionalInput.denueAnalyticalDocument;
    const companionTable = denueAnalyticalDocument?.status === "READY" &&
      denueAnalyticalDocument.unit.visualId === visual.visualId
      ? denueAnalyticalDocument.unit.companionTable
      : undefined;
    placements.push({
      visualId: visual.visualId,
      provenance: institutionalInput.visualProducts.find(item => item.visualId === visual.visualId)?.provenance ||
        [...institutionalInput.evidence, ...institutionalInput.streetView].find(item => (item.evidenceId || item.id) === visual.technicalMetadata.sourceItemId) || visual.technicalMetadata,
      assetState: visualComposition.assetStates?.[visual.visualId],
      sectionId: placementSectionForVisual(visual.visualType),
      placementRole: visual.visualType === "EVIDENCE_IMAGE" ? "SUPPORTING_EVIDENCE" : "ANALYTICAL_SUPPORT",
      headline: visible(visual.executiveHeadline, "CONFIGURACIÓN TERRITORIAL DEL ÁREA ANALIZADA"),
      caption: visible(visual.caption, "Visual ejecutivo gobernado."),
      visualClass: visualClass(visual.visualType),
      visibleSourceLabel: visible(visual.presentation.visibleSourceLabel) || null,
      companionTable,
    });
    seen.add(visual.visualId);
  }
  return placements;
}

function collectTraceabilityIds(model: ExecutiveGeointReportModel, visualComposition: ExecutiveVisualComposition): string[] {
  return dedupe([
    ...model.findings.flatMap((item) => item.traceabilityIds),
    ...model.keyEvidence.flatMap((item) => item.traceabilityIds),
    ...model.multisourceAnalysis.traceabilityIds,
    ...model.prospectiveAnalysis.traceabilityIds,
    ...model.decisionImplications.flatMap((item) => item.traceabilityIds),
    ...visualComposition.principalTerritorialMap.technicalMetadata.traceabilityIds,
    ...visualComposition.secondaryVisuals.flatMap((item) => item.technicalMetadata.traceabilityIds),
  ]);
}

function collectEvidenceReferences(model: ExecutiveGeointReportModel): string[] {
  return dedupe([
    ...model.findings.flatMap((item) => item.evidenceReferences),
    ...model.keyEvidence.flatMap((item) => [item.evidenceId, ...item.evidenceReferences]),
  ]);
}

function flattenVisibleText(sections: ExecutiveDocumentSection[], placements: ExecutiveVisualPlacement[]): string[] {
  return [
    ...sections.flatMap((section) => [
      visible(section.title),
      visible(section.role),
      ...section.content.map((item, index) => section.sectionId === "initial-hypothesis" && index < 2 ? item : visible(item)),
    ]),
    ...placements.flatMap((placement) => [visible(placement.headline), visible(placement.caption)]),
  ].filter(Boolean);
}

export const REPORT_DOCUMENT_MODEL_BOUNDARY_CODES = [
  'REPORT_DOCUMENT_MODEL_IDENTITY_FAILED',
  'REPORT_DOCUMENT_MODEL_SECTIONS_FAILED',
  'REPORT_DOCUMENT_MODEL_VISUAL_PLACEMENTS_FAILED',
  'REPORT_DOCUMENT_MODEL_SCINCE_COVER_FAILED',
  'REPORT_DOCUMENT_MODEL_COVER_CONTENT_FAILED',
  'REPORT_DOCUMENT_MODEL_SEMANTIC_INTEGRITY_FAILED',
  'REPORT_DOCUMENT_MODEL_COVER_MAP_ATTACHMENT_FAILED',
  'REPORT_DOCUMENT_MODEL_VISIBLE_TEXT_FAILED',
  'REPORT_DOCUMENT_MODEL_TRACEABILITY_FAILED',
  'REPORT_DOCUMENT_MODEL_EVIDENCE_REFERENCES_FAILED',
  'REPORT_DOCUMENT_MODEL_SOURCE_PROVENANCE_FAILED',
] as const;
export type ReportDocumentModelBoundaryCode = typeof REPORT_DOCUMENT_MODEL_BOUNDARY_CODES[number];
export class ReportDocumentModelBoundaryError extends Error {
  readonly boundaryCode: ReportDocumentModelBoundaryCode;
  declare readonly cause: unknown;
  constructor(boundaryCode: ReportDocumentModelBoundaryCode, cause: unknown) {
    super(boundaryCode);
    this.boundaryCode = boundaryCode;
    Object.defineProperty(this, 'cause', { value: cause, enumerable: false });
  }
}
function documentBoundary<T>(code: ReportDocumentModelBoundaryCode, operation: () => T): T {
  try { return operation(); } catch (cause) { throw new ReportDocumentModelBoundaryError(code, cause); }
}

export function buildExecutiveGeointReportDocumentModel(
  executiveModel: ExecutiveGeointReportModel,
  visualComposition: ExecutiveVisualComposition,
  institutionalInput: InstitutionalReportInput,
  options: { numeroExpediente?: string; ceipolId?: string; enforceSemanticIntegrity?: boolean } = {}
): ExecutiveGeointReportDocumentModel {
  let boundaryCode: ReportDocumentModelBoundaryCode = 'REPORT_DOCUMENT_MODEL_IDENTITY_FAILED';
  try {
  const numeroExpediente = resolveNumeroExpediente(executiveModel, options);
  boundaryCode = 'REPORT_DOCUMENT_MODEL_SECTIONS_FAILED';
  const sections = buildSections(executiveModel, visualComposition, institutionalInput, numeroExpediente, options.enforceSemanticIntegrity);
  if(institutionalInput.reviewedAssistantLines?.length)sections.push({sectionId:'additional-context',order:6.5,title:'4.1 CONTEXTO APORTADO Y REVISADO',role:'Análisis del insumo aportado generado con IA y revisado por el usuario',content:institutionalInput.reviewedAssistantLines,densityPolicy:{targetPages:'Según contenido revisado'},status:'READY'});
  boundaryCode = 'REPORT_DOCUMENT_MODEL_VISUAL_PLACEMENTS_FAILED';
  const visualPlacements = buildVisualPlacements(visualComposition, institutionalInput, collectDocumentCitedVisualIds(executiveModel, institutionalInput));
  boundaryCode = 'REPORT_DOCUMENT_MODEL_SCINCE_COVER_FAILED';
  const scinceCover = buildScinceReportCover(institutionalInput);
  boundaryCode = 'REPORT_DOCUMENT_MODEL_COVER_CONTENT_FAILED';
  if (scinceCover.status === 'READY') {
    const coverSection = sections.find(section => section.sectionId === 'cover')!;
    coverSection.content[0] = SCINCE_REPORT_OFFICIAL_TITLE;
    coverSection.content.push(scinceCover.presentationMode==='CONTEXTUAL_TOTALS'?'PERFIL SOCIODEMOGRÁFICO · TOTALES DE REFERENCIA 2020':'PERFIL SOCIODEMOGRÁFICO DE LA GEOGRAFÍA ANALIZADA',
      ...scinceCover.indicators.map(indicator => `${indicator.label}: ${indicator.displayValue}`), ...scinceCover.methodology);
  }
  boundaryCode = 'REPORT_DOCUMENT_MODEL_SEMANTIC_INTEGRITY_FAILED';
  const semanticIntegrity = buildDocumentSemanticAudit(executiveModel, institutionalInput, visualComposition, sections, visualPlacements, options.enforceSemanticIntegrity);
  boundaryCode = 'REPORT_DOCUMENT_MODEL_COVER_MAP_ATTACHMENT_FAILED';
  if (scinceCover.status === 'READY') {
    const placement: ExecutiveVisualPlacement = {
      visualId: SCINCE_COVER_MAP_ID, sectionId: 'cover', placementRole: 'PRINCIPAL_TERRITORIAL_MAP',
      visualClass: 'MAPA_CARTOGRAFICO', headline: 'Contextualización territorial SCINCE',
      caption: 'Geografía canónica y área contextual SCINCE. Base: Google Maps.', visibleSourceLabel: 'Google Maps / INEGI 2020',
      cartographicMetadata: { geometryLabel: scinceCover.map!.geography.geometry.type,
        legendLabel: 'Geografía canónica / área SCINCE', scaleLabel: scinceCover.map!.cartography.cartographicScale.label,
        orientationLabel: 'Norte geográfico' },
      assetState: 'ASSET_MISSING', provenance: structuredClone(scinceCover.map) };
    visualPlacements.push(placement);
    semanticIntegrity.requiredVisualIds.push(SCINCE_COVER_MAP_ID);
    semanticIntegrity.visualDescriptions.push({ visualId: placement.visualId, headline: placement.headline, caption: placement.caption });
  }
  boundaryCode = 'REPORT_DOCUMENT_MODEL_SOURCE_PROVENANCE_FAILED';
  return {
    scinceCover,
    semanticIntegrity,
    identity: {
      numeroExpediente,
      clasificacion: visible(executiveModel.identity.clasificacion, "CONFIDENCIAL - USO INSTITUCIONAL"),
      fechaEmision: visible(executiveModel.identity.fecha || institutionalInput.generatedAt),
    },
    sections,
    visualPlacements,
    annexReferences: executiveModel.technicalAnnex.references,
    paginationPolicy: {
      targetPageRange: "7-9",
      scope:"EXECUTIVE_SYNTHESIS",
      ordinaryMaximumPages: 10,
      guidance: {
        cover: "1",
        "executive-panorama": "1",
        "initial-hypothesis": "0-1",
        "territorial-situation": "1",
        "priority-findings": "1-2",
        "key-evidence": "1-2",
        "multisource-analysis": "1",
        "prospective-analysis": "0-1",
        "decision-implications": "1",
        "validated-conclusions": "Según conclusiones humanas admitidas",
        "descriptive-closure":"Síntesis de resultados para revisión",
      },
      note: "Objetivo de densidad de la síntesis ejecutiva. La evidencia, las fuentes y la metodología integradas no se recortan para ajustar el número de páginas.",
    },
    presentation: {
      documentTitle: scinceCover.status === 'READY' ? SCINCE_REPORT_OFFICIAL_TITLE : EXECUTIVE_GEOINT_OFFICIAL_TITLE,
      executiveTextPolicyVersion: 'HUMAN_READABLE_SUMMARY_V1',
      ...(scinceCover.status!=='READY'?{coverAvailabilityText:'No se dispone de un perfil sociodemográfico completo y admitido para esta geografía. Los datos faltantes y sus requisitos se detallan en la sección de fuentes y metodología.'}:{}),
      visibleText: documentBoundary('REPORT_DOCUMENT_MODEL_VISIBLE_TEXT_FAILED', () => flattenVisibleText(sections, visualPlacements)),
      headerFooterPolicy: {
        preserveExistingInstitutionalHeaderFooter: true,
        onlyFeedNumeroExpediente: true,
      },
    },
    technicalMetadata: {
      ...(institutionalInput.hypothesis?.purposeKind==='ANALYSIS_OBJECTIVE'&&isAnalysisObjective(institutionalInput.hypothesis.objective,institutionalInput.projectId)?{objectiveNarrativeEdition:ANALYSIS_OBJECTIVE_NARRATIVE_EDITION}:{}),
      editorialContract:"INSTITUTIONAL_CHAPTERS_V2",
      modelName: "ExecutiveGeointReportDocumentModel",
      modelVersion: EXECUTIVE_GEOINT_DOCUMENT_MODEL_VERSION,
      source: "InstitutionalReportInput+ExecutiveGeointReportModel+ExecutiveVisualComposition",
      deterministic: true,
      externalCalls: false,
      modifiesHeaderFooter: false,
      rendersWord: false,
      sourceProjectId: institutionalInput.projectId,
      traceabilityIds: documentBoundary('REPORT_DOCUMENT_MODEL_TRACEABILITY_FAILED', () => collectTraceabilityIds(executiveModel, visualComposition)),
      evidenceReferences: documentBoundary('REPORT_DOCUMENT_MODEL_EVIDENCE_REFERENCES_FAILED', () => dedupe([
        ...collectEvidenceReferences(executiveModel),
        ...asArray<string>(institutionalInput.hypothesis?.supportingEvidenceIds),
        ...asArray<string>(institutionalInput.hypothesis?.contradictingEvidenceIds),
      ])),
      sourceProvenance: documentBoundary('REPORT_DOCUMENT_MODEL_SOURCE_PROVENANCE_FAILED', () => [
        ...(institutionalInput.scinceContext?.publicationStatus === "PUBLISHABLE" ? [{
          source: "INEGI SCINCE", sourceUrl: institutionalInput.scinceContext.snapshot.multiunit?.dataset.provenance.censusSourceUrl ?? institutionalInput.scinceContext.snapshot.provenance?.censusSourceUrl,
          observedAt: institutionalInput.scinceContext.snapshot.observedAt,
          traceabilityId: institutionalInput.scinceContext.snapshot.dataset.datasetId,
        }] : []),
        ...asArray(institutionalInput.denuePois).filter((item) => item?.source === "DENUE" && observed(item)).map((item) => ({
          source: "INEGI DENUE", sourceUrl: item.epistemicIntegrity?.sourceUrl,
          observedAt: item.observedAt || item.acquiredAt, query: item.epistemicIntegrity?.query,
          traceabilityId: item.traceabilityId,
        })),
        ...asArray(institutionalInput.osint).filter(observed).map((item) => {
          const integrity = item.epistemicIntegrity || item;
          return { source: integrity.providerName || integrity.providerId || item.provider || "OSINT",
            sourceUrl: item.url || item.link || integrity.sourceUrl, observedAt: integrity.observedAt || integrity.acquiredAt,
            query: integrity.query, traceabilityId: integrity.traceabilityId };
        }),
        ...asArray(institutionalInput.evidence).filter((item)=>item?.source==='INSTITUTIONAL_PANDILLAS'&&item?.sourceType==='DOCUMENTARY_CATALOG').map(item=>({source:'Pandillas · catálogo institucional',observedAt:item.observedAt,query:item.snapshot?.request?.query,traceabilityId:item.traceabilityId})),
        ...asArray(institutionalInput.specializedIntelligence).filter(isCertifiedGimAnalysisPayload).map((item) => ({
          source: "GIM ACE", traceabilityId: item.traceabilityReference,
        })),
        ...(institutionalInput.crimeIncidenceExportContract?.queryReference?.status === "EXECUTED" &&
          institutionalInput.crimeIncidenceExportContract?.queryReference?.admission?.accepted === true ? [{
          source: incidenceSource(institutionalInput.crimeIncidenceExportContract),
          traceabilityId: institutionalInput.crimeIncidenceExportContract.exportId || institutionalInput.crimeIncidenceExportContract.datasetReference?.datasetId,
        }] : []),
      ]),
      sectionCount: sections.length,
      visualPlacementCount: visualPlacements.length,
    },
  };
  } catch (cause) {
    if (cause instanceof ReportDocumentModelBoundaryError) throw cause;
    throw new ReportDocumentModelBoundaryError(boundaryCode, cause);
  }
}
