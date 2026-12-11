import {PERFILADOR_REPORT_MODEL as GEMINI_MODEL,PERFILADOR_REPORT_FALLBACK_MODEL as GEMINI_FALLBACK_MODEL} from '@/services/perfiladorReportModel';
import {prepareWa5ReportSource as prepareWa5SourceWithDependencies,wa5AnalyticalPrompt} from '@/services/wa5Curation';
import {PERFILADOR_AI_SYSTEM_INSTRUCTION,PERFILADOR_AI_POLICY} from '@/services/perfiladorAiGovernance';
import {projectPandillasChapterContext} from '@/modules/pandillas/perfiladorChapterContext';
import {resolvePerfiladorPandillasReportBindings} from '@/services/perfiladorPandillasCrossService';
import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { GoogleGenAI } from "@google/genai";
import { GCP_PROJECT_ID, GCP_CLIENT_EMAIL, GCP_PRIVATE_KEY } from "@/lib/geminiEnv";
import {
  ReportContext,
  ExecutiveSummaryPrompt,
  TerritorialAnalysisPrompt,
  HypothesisPrompt,
  MapsInterpretationPrompt,
  GraphAnalysisPrompt,
  EvidenceAnalysisPrompt,
  StreetViewIntelligencePrompt,
  OSINTAnalysisPrompt,
  GangAnalysisPrompt,
  HIGGraphPrompt,
  OperationalConclusionPrompt
} from "@/prompts/reportEnginePrompts";
import { StatisticalIntelligenceEngineV2 } from "@/utils/statisticalIntelligenceEngineV2";
import { StatisticalEvidenceMatrixManager } from "@/utils/statisticalEvidenceMatrix";
import { AnalyticalConsistencyEngine } from "@/utils/analyticalConsistencyEngine";
import { HIEValidationVectorAdapter } from "@/utils/analyticalConsistencyEngine/hieValidationVectorAdapter";
import { TerritorialContextEngine } from "@/utils/territorialContextEngine";
import { HypothesisIntelligenceEngine } from "@/utils/hypothesisIntelligenceEngine";
import { authorizeTrustedProjectHypothesis } from "@/utils/trustedProjectHypothesisAuthority.server";
import { requireConfirmedIntelligenceTasking } from '@/services/institutionalIntelligenceTasking';
import { projectTaskingToWa, taskingAnalyticalProjection, taskingCanonical } from '@/utils/intelligenceTasking';
import { buildWa5Tasking, wa5Client, wa5Gap } from '@/services/wa5Client';
import { runLivePerfiladorWa5V1 } from '@/services/perfiladorWa5V1Integration';
import { AsyncLocalStorage } from 'node:async_hooks';
import { CartographicIntelligenceEngine } from "@/utils/cartographicIntelligenceEngine";
import { VisualEvidenceEngine } from "@/utils/visualEvidenceEngine";
import { TerritorialIntelligenceEngine } from "@/utils/territorialIntelligenceEngine";
import { IntelligenceContextBuilder } from "@/utils/intelligenceIntegrationContract/intelligenceContextBuilder";
import { ReportContextAdapter } from "@/utils/intelligenceIntegrationContract/reportContextAdapter";
import { filterInstitutionalAnalysisEligibleIntelligence } from "@/utils/syntheticIntelligenceFirewall";
import { canonicalizeDenuePoisForInstitutionalAnalysis, extractDenueRawPois } from "@/utils/denueCanonicalPoi";
import {
  GENERATE_PROFILE_PROMPT_VERSION,
  createGenerateProfileAiAnalyticalOutput,
  type AiAnalyticalOutputType
} from "@/utils/aiAnalysisGovernance";
import {
  createGenerateProfileStreamJsonFinalizer,
  buildGenerateProfileCompleteEvent,
  buildGenerateProfileErrorEvent,
  classifyGenerateProfileProviderError,
  GENERATE_PROFILE_PROVIDER_MAX_ATTEMPTS,
  getGenerateProfileProviderRetryDelayMs,
  shouldRetryGenerateProfileProviderHttpStatus,
  type GenerateProfileChapterStatus,
  type GenerateProfileTerminalEvent,
} from "@/utils/generateProfileChapterProtocol";

export const runtime = "nodejs";
// AI chapters stream until terminalEvent; allow enough time to close the JSON response.
export const maxDuration = 300;


function simplifyOsintData(data: any): any {
  if (!data) return "Sin información OSINT.";
  if (typeof data === "string") return data.slice(0, 1000);
  if (Array.isArray(data)) {
    return data.slice(0, 3).map((item: any) => ({
      title: item.title || item.titulo || "",
      snippet: item.snippet || item.resumen || item.description || ""
    }));
  }
  if (typeof data === "object") {
    const list = data.results || data.articles || data.news || data.items;
    if (Array.isArray(list)) {
      return list.slice(0, 3).map((item: any) => ({
        title: item.title || item.titulo || "",
        snippet: item.snippet || item.resumen || item.description || ""
      }));
    }
  }
  return JSON.stringify(data).slice(0, 1000);
}

function simplifySweeps(sweeps: any[]): any[] {
  if (!Array.isArray(sweeps)) return [];
  return sweeps.slice(0, 5).map(s => ({
    engine: s.engine || "",
    source: s.source || "",
    data: typeof s.data === "string" ? s.data.slice(0, 300) : ""
  }));
}

const simplifyGangReport = projectPandillasChapterContext;


function stableTextId(value: unknown): string | null {
  if (typeof value === "string" && value.trim()) return value.trim();
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  return null;
}

function collectIdsByKeys(value: unknown, keys: string[], limit = 80): string[] {
  const keySet = new Set(keys.map((key) => key.toLowerCase()));
  const ids: string[] = [];
  const seen = new Set<unknown>();
  const stack: unknown[] = [value];

  while (stack.length > 0 && ids.length < limit) {
    const current = stack.pop();
    if (!current || typeof current !== "object" || seen.has(current)) continue;
    seen.add(current);

    if (Array.isArray(current)) {
      for (const item of current) {
        const id = stableTextId(item);
        if (id && !ids.includes(id)) ids.push(id);
        if (item && typeof item === "object") stack.push(item);
      }
      continue;
    }

    for (const [key, raw] of Object.entries(current as Record<string, unknown>)) {
      if (keySet.has(key.toLowerCase())) {
        const id = stableTextId(raw);
        if (id && !ids.includes(id)) ids.push(id);
      }
      if (raw && typeof raw === "object") stack.push(raw);
    }
  }

  return ids;
}

function resolveProfileGeographyId(safeBody: any, iic: any): string | null {
  return stableTextId(safeBody.geographyId) ||
    stableTextId(safeBody.canonicalGeography?.geographyId) ||
    stableTextId(safeBody.canonicalGeography?.canonicalGeographyId) ||
    stableTextId(safeBody.canonicalGeography?.id) ||
    stableTextId(iic?.geographyId) ||
    stableTextId(iic?.canonicalGeography?.geographyId) ||
    stableTextId(iic?.canonicalGeography?.id);
}

function outputTypeForChapter(chapter: number): AiAnalyticalOutputType {
  if (chapter === 1) return "SUMMARY";
  if (chapter >= 11) return "CONCLUSION_SUGGESTION";
  return "ANALYSIS";
}

function buildGenerateProfileOutputTrace(input: {
  projectId: string;
  chapter: number;
  chapterLabel: string;
  provider: string | null;
  model: string;
  prompt: string;
  safeBody: any;
  iic: any;
  visualEvidenceMatrix: any;
  territorialEvidenceMatrix: any;
  aceReport: any;
  cieData: any;
  generationError?: string | null;
}) {
  const promptId = `generate-profile:chapter-${input.chapter}`;
  const geographyId = resolveProfileGeographyId(input.safeBody, input.iic);
  const evidenceIds = [
    ...collectIdsByKeys(input.safeBody.evidenceIds, ["id", "evidenceId"]),
    ...collectIdsByKeys(input.safeBody.photos, ["evidenceId", "sourceEvidenceId", "canonicalEvidenceId"]),
    ...collectIdsByKeys(input.safeBody.streetViews, ["evidenceId", "sourceEvidenceId", "canonicalEvidenceId"]),
    ...collectIdsByKeys(input.visualEvidenceMatrix, ["evidenceId", "sourceEvidenceId", "canonicalEvidenceId"]),
  ];
  const findingIds = [
    ...collectIdsByKeys(input.safeBody.findingIds, ["id", "findingId"]),
    ...collectIdsByKeys(input.safeBody.streetViews, ["findingId", "sourceFindingId", "canonicalFindingId"]),
    ...collectIdsByKeys(input.visualEvidenceMatrix, ["findingId", "sourceFindingId", "canonicalFindingId"]),
    ...collectIdsByKeys(input.territorialEvidenceMatrix, ["findingId", "sourceFindingId", "canonicalFindingId"]),
    ...collectIdsByKeys(input.aceReport, ["findingId", "sourceFindingId", "canonicalFindingId"]),
  ];
  const inferenceIds = [
    ...collectIdsByKeys(input.safeBody.inferenceIds, ["id", "inferenceId"]),
    ...collectIdsByKeys(input.cieData, ["inferenceId", "sourceInferenceId", "canonicalInferenceId"]),
    ...collectIdsByKeys(input.aceReport, ["inferenceId", "sourceInferenceId", "canonicalInferenceId"]),
  ];
  const inputIds = [
    input.projectId ? `project:${input.projectId}` : null,
    `chapter:${input.chapter}`,
    promptId,
    geographyId ? `geography:${geographyId}` : null,
    stableTextId(input.safeBody.canonicalHypothesis?.hypothesisId),
    stableTextId(input.safeBody.canonicalHypothesis?.id),
    ...collectIdsByKeys(input.safeBody.inputIds, ["id", "inputId"]),
    ...collectIdsByKeys(input.iic, ["contextId", "iicId", "integrationContextId"]),
  ];
  const limitations = [
    !geographyId ? "GEOGRAPHY_ID_UNAVAILABLE" : null,
    evidenceIds.length === 0 ? "EVIDENCE_IDS_UNAVAILABLE" : null,
    findingIds.length === 0 ? "FINDING_IDS_UNAVAILABLE" : null,
    input.generationError ? `GENERATION_ERROR:${input.generationError.slice(0, 180)}` : null,
  ].filter((value): value is string => Boolean(value));

  return createGenerateProfileAiAnalyticalOutput({
    outputType: outputTypeForChapter(input.chapter),
    provider: input.provider,
    model: input.model,
    prompt: JSON.stringify({systemInstruction:PERFILADOR_AI_SYSTEM_INSTRUCTION,prompt:input.prompt}),
    promptId,
    promptVersion: GENERATE_PROFILE_PROMPT_VERSION+":"+PERFILADOR_AI_POLICY,
    inputIds,
    sourceReferences: [
      "src/app/api/generate-profile/route.ts",
      promptId,
      input.chapterLabel,
    ],
    evidenceIds,
    findingIds,
    inferenceIds,
    geographyId,
    limitations,
  });
}

async function callGeminiRestApi(prompt: string, modelName: string, apiKey: string): Promise<string> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent`;
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
    body: JSON.stringify({
      systemInstruction: {parts:[{text:PERFILADOR_AI_SYSTEM_INSTRUCTION}]},
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      generationConfig: { temperature: 0.15 }
    })
  });
  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`Gemini REST API returned ${response.status}: ${errText}`);
  }
  const data = await response.json();
  const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) throw new Error("No text returned from Gemini REST API.");
  return text;
}

class GeminiRestPreStreamHttpError extends Error {
  readonly status: number;
  readonly modelName: string;
  readonly retryable: boolean;

  constructor(status: number, modelName: string, responseBody: string, retryable: boolean) {
    super(`Gemini REST API returned ${status}: ${responseBody}`);
    this.name = "GeminiRestPreStreamHttpError";
    this.status = status;
    this.modelName = modelName;
    this.retryable = retryable;
  }
}

const taskingGenerationContext = new AsyncLocalStorage<() => Promise<void>>();
async function streamGeminiRestApi(
  prompt: string,
  modelName: string,
  apiKey: string,
  onChunk: (text: string) => void
): Promise<void> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:streamGenerateContent`;

  let response: Response | null = null;

  for (let attempt = 1; attempt <= GENERATE_PROFILE_PROVIDER_MAX_ATTEMPTS; attempt += 1) {
    await taskingGenerationContext.getStore()?.();
    response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
      body: JSON.stringify({
        systemInstruction: {parts:[{text:PERFILADOR_AI_SYSTEM_INSTRUCTION}]},
      contents: [{ role: "user", parts: [{ text: prompt }] }],
        generationConfig: { temperature: 0.15 }
      })
    });

    if (response.ok) {
      break;
    }

    const status = response.status;
    const errText = await response.text();

    if (!shouldRetryGenerateProfileProviderHttpStatus(
      status,
      attempt,
      GENERATE_PROFILE_PROVIDER_MAX_ATTEMPTS,
    )) {
      throw new GeminiRestPreStreamHttpError(
        status,
        modelName,
        errText,
        shouldRetryGenerateProfileProviderHttpStatus(
          status,
          1,
          GENERATE_PROFILE_PROVIDER_MAX_ATTEMPTS,
        ),
      );
    }

    const retryDelayMs = getGenerateProfileProviderRetryDelayMs(attempt);

    console.warn("[api/generate-profile] Gemini REST transient failure; retrying:", {
      status,
      attempt,
      maxAttempts: GENERATE_PROFILE_PROVIDER_MAX_ATTEMPTS,
      retryDelayMs,
    });

    await new Promise(resolve => setTimeout(resolve, retryDelayMs));
  }

  if (!response || !response.ok) {
    throw new Error("Gemini REST API exhausted retry attempts without a successful response.");
  }

  const reader = response.body?.getReader();
  if (!reader) throw new Error("No response body stream available.");

  const decoder = new TextDecoder("utf-8");
  let buffer = "";

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    const regex = /"text"\s*:\s*"((?:[^"\\]|\\.)*)"/g;
    let match;
    let lastIndex = 0;
    while ((match = regex.exec(buffer)) !== null) {
      const escapedText = match[1];
      try {
        const unescaped = JSON.parse(`"${escapedText}"`);
        if (unescaped) onChunk(unescaped);
      } catch {
        onChunk(escapedText);
      }
      lastIndex = regex.lastIndex;
    }
    buffer = buffer.slice(lastIndex);
  }
}

async function streamGeminiRestApiWithFailover(
  prompt: string,
  primaryModel: string,
  fallbackModel: string,
  apiKey: string,
  onChunk: (text: string) => void,
  onModelAttempt: (modelName: string) => void,
  checkpoint?: () => Promise<void>,
): Promise<string> {
  return taskingGenerationContext.run(checkpoint ?? (async () => {}), async () => {
  try {
    onModelAttempt(primaryModel);
    await streamGeminiRestApi(prompt, primaryModel, apiKey, onChunk);
    return primaryModel;
  } catch (error) {
    const canFailover =
      error instanceof GeminiRestPreStreamHttpError &&
      error.retryable &&
      Boolean(fallbackModel) &&
      fallbackModel !== primaryModel;

    if (!canFailover) {
      throw error;
    }

    console.warn("[api/generate-profile] Gemini REST primary exhausted; failing over:", {
      primaryModel,
      fallbackModel,
      status: error.status,
    });

    onModelAttempt(fallbackModel);
    await streamGeminiRestApi(prompt, fallbackModel, apiKey, onChunk);
    return fallbackModel;
  }
  });
}

function waTaskingMatchesConfirmed(legacy: unknown, expected: unknown): boolean {
  try { return taskingCanonical(buildWa5Tasking(legacy)) === taskingCanonical(buildWa5Tasking(expected)); } catch { return false; }
}
export async function POST(req: Request) {
  try {
    const body = await req.json();
    const safeBody = { ...body };
    const projectId = typeof safeBody.projectId === "string" ? safeBody.projectId.trim() : "";
    const sessionToken = (await cookies()).get("ceipol_session")?.value;
    const hypothesisAuthority = await authorizeTrustedProjectHypothesis({
      projectId,
      sessionToken,
    });

    if (!hypothesisAuthority.allowed) {
      return NextResponse.json(
        {
          error: hypothesisAuthority.code,
          code: hypothesisAuthority.code,
          message: hypothesisAuthority.message,
        },
        { status: hypothesisAuthority.status }
      );
    }
    // Only persisted, current human tasking is authoritative, before other source reads or external calls.
    let confirmedTasking: Awaited<ReturnType<typeof requireConfirmedIntelligenceTasking>>;
    try {
      confirmedTasking = await requireConfirmedIntelligenceTasking(projectId, sessionToken);
      safeBody.intelligenceTasking = taskingAnalyticalProjection(confirmedTasking);
    } catch {
      return NextResponse.json({ error: 'TASKING_CONFIRMED_CURRENT_REQUIRED', code: 'TASKING_CONFIRMED_CURRENT_REQUIRED', message: 'Confirma el encargo con pregunta, geografía y audiencia vigentes antes de generar el perfil.' }, { status: 422 });
    }
    const assertTaskingCurrent = async () => {
      const fresh = await requireConfirmedIntelligenceTasking(projectId, sessionToken);
      if (fresh.content_sha256 !== confirmedTasking.content_sha256) throw Error('TASKING_CHANGED_DURING_GENERATION');
    };
    // Explicit V1 entry returns before the legacy chapter path. One WA read, one governed
    // multisource package and one exploitation attempt; existing chapter callers keep their contract.
    if (safeBody.wa5InstitutionalV1 === true) {
      const result = await runLivePerfiladorWa5V1(projectId, sessionToken, async request => {
        await assertTaskingCurrent();
        const prompt = `${request.system}\n\n${request.data}`;
        let responseText: string;
        const apiKey = process.env.GEMINI_API_KEY?.trim();
        if (apiKey) responseText = await callGeminiRestApi(prompt, GEMINI_MODEL, apiKey);
        else if (GCP_PRIVATE_KEY?.trim() && GCP_CLIENT_EMAIL?.trim() && GCP_PROJECT_ID?.trim()) {
          const model = new GoogleGenAI({ vertexai: true, project: GCP_PROJECT_ID, location: 'global',
            googleAuthOptions: { credentials: { client_email: GCP_CLIENT_EMAIL, private_key: GCP_PRIVATE_KEY.replace(/\\n/g, '\n') } } });
          const response = await model.models.generateContent({ model: GEMINI_MODEL,
            contents: [{ role: 'user', parts: [{ text: request.data }] }],
            config: { systemInstruction: request.system, temperature: 0.15, responseMimeType: 'application/json' } });
          responseText = response.text ?? '';
        } else throw Error('EXPLOITATION_TRANSPORT_NOT_CONFIGURED');
        await assertTaskingCurrent();
        return JSON.parse(responseText.replace(/^```(?:json)?\s*|\s*```$/gi, '').trim());
      });
      return NextResponse.json(result, { status: result.status === 'GAP' ? 409 : 200,
        headers: { 'Cache-Control': 'no-store' } });
    }
    safeBody.canonicalHypothesis = hypothesisAuthority.canonicalHypothesis;
    safeBody.analysisObjective=hypothesisAuthority.analysisObjective;
    safeBody.analysisPurpose=hypothesisAuthority.analysisPurpose;
    if(hypothesisAuthority.analysisPurpose)safeBody.analysisContext=hypothesisAuthority.analysisPurpose.text;
    if(hypothesisAuthority.analysisObjective){delete safeBody.hipotesisPrincipal;delete safeBody.hipotesis;delete safeBody.hypothesisLifecycle;delete safeBody.hypothesisLedger;}
    const persistedPandillas = await resolvePerfiladorPandillasReportBindings({...hypothesisAuthority.project,id:projectId}, sessionToken);
    safeBody.linkedGangReport = persistedPandillas.perfiladorPandillasCross || persistedPandillas.linkedGangReport || null;

    const projectName = safeBody.projectName || "EXPEDIENTE TÁCTICO INDETERMINADO";
    // ADR-020.34: preserve missing spatial context as UNKNOWN.
    const projectDescription =
      typeof safeBody.projectDescription === "string"
        ? safeBody.projectDescription
        : "";
    const radiusCandidate = Number(safeBody.analysisRadius);
    const radius =
      Number.isFinite(radiusCandidate) && radiusCandidate > 0
        ? radiusCandidate
        : null;
    const geometry =
      typeof safeBody.geometryType === "string" && safeBody.geometryType.trim()
        ? safeBody.geometryType
        : null;
    const chapter = safeBody.chapter || 1;
    const latCandidate = Number(safeBody.lat ?? safeBody.latitude);
    const lat =
      Number.isFinite(latCandidate) &&
      latCandidate >= -90 &&
      latCandidate <= 90 &&
      latCandidate !== 0
        ? latCandidate
        : null;
    const lngCandidate = Number(safeBody.lng ?? safeBody.longitude);
    const lng =
      Number.isFinite(lngCandidate) &&
      lngCandidate >= -180 &&
      lngCandidate <= 180 &&
      lngCandidate !== 0
        ? lngCandidate
        : null;

    const rawIncidents = Array.isArray(safeBody.historicalIncidents)
      ? safeBody.historicalIncidents
      : Array.isArray(safeBody.incidenciaCompleta)
        ? safeBody.incidenciaCompleta
        : [];

    // Optimización: Calcular SIE solo si es necesario (Capítulo 2 o Capítulo 4)
    let sieData: any = null;
    let sem: any = null;
    let generalRisk = "MEDIO";

    if (
      (chapter === 3 || chapter === 4 || chapter === 5 || chapter === 6 || chapter === 7) &&
      lat !== null &&
      lng !== null &&
      radius !== null
    ) {
      sieData = StatisticalIntelligenceEngineV2.analyze(
        rawIncidents,
        lat,
        lng,
        radius
      );
      const semResult = StatisticalEvidenceMatrixManager.process(
        projectId,
        rawIncidents,
        sieData
      );
      sem = semResult.sem;

      // =======================================================================
      // ADAPTADOR ALGORÍTMICO HÍBRIDO (Gobernanza del Ecosistema SAI)
      // Mapea de forma segura el nivel de riesgo de acuerdo al esquema provisto.
      // Si se ejecuta bajo SIE v2, se utiliza la probabilidad semanal de Poisson 
      // como un estimador probabilístico auxiliar, normalizado a escala de 0-100.
      // =======================================================================
      const rawPredictivo = sieData.predictivo || sieData.predictiveAnalysis || {};
      const poissonProb = typeof rawPredictivo.poissonProbabilityWeekly === "number"
        ? rawPredictivo.poissonProbabilityWeekly
        : 0;

      const normalizedRiskScore = typeof rawPredictivo.indiceRiesgoTerritorial === "number"
        ? rawPredictivo.indiceRiesgoTerritorial
        : poissonProb <= 1.0 
          ? Math.round(poissonProb * 100) 
          : Math.round(poissonProb);

      if (normalizedRiskScore >= 75) {
        generalRisk = "CRÍTICO";
      } else if (normalizedRiskScore >= 50) {
        generalRisk = "ALTO";
      } else if (normalizedRiskScore >= 20) {
        generalRisk = "MEDIO";
      } else {
        generalRisk = "BAJO";
      }
    } else {
      // Estimación liviana basada en total de incidentes para otros capítulos
      const incCount = rawIncidents.length;
      if (incCount >= 20) {
        generalRisk = "CRÍTICO";
      } else if (incCount >= 10) {
        generalRisk = "ALTO";
      } else if (incCount >= 3) {
        generalRisk = "MEDIO";
      } else {
        generalRisk = "BAJO";
      }
    }

    // Instanciar TCE si se genera el Capítulo 1, Capítulo 2 o Capítulo 3 (para alimentar al HIE / CIE)
    let tceData: any = null;
    if (
      (chapter === 2 || chapter === 3 || chapter === 4) &&
      lat !== null &&
      lng !== null &&
      radius !== null &&
      geometry !== null
    ) {
      tceData = TerritorialContextEngine.generate({
        projectName,
        projectId,
        projectDescription,
        analysisRadius: radius,
        geometryType: geometry,
        lat,
        lng,
        incidenciaCompleta: rawIncidents,
        streetViews: safeBody.streetViews,
        datosGobMxData: safeBody.datosGobMxData,
        sweeps: safeBody.sweeps,
        analysisContext: safeBody.analysisContext
      });
    }

    // Instanciar HIE únicamente para el Capítulo 2 (chapter === 3)
    let hieData: any = null;
    if (chapter === 3 && !hypothesisAuthority.analysisObjective) {
      hieData = HypothesisIntelligenceEngine.build({
        tceData,
        sieData,
        rawInput: safeBody
      });
    }

    // Instanciar CIE únicamente para el Capítulo 3 (chapter === 4)
    let cieData: any = null;
    if (chapter === 4) {
      cieData = CartographicIntelligenceEngine.build({
        tceData,
        sieData,
        rawInput: safeBody
      });
    }

    let validationVector: any = null;
    let aceReport: any = null;
    let visualEvidenceMatrix: any = null;
    let territorialEvidenceMatrix: any = null;

    if (
      chapter === 6 &&
      sem &&
      lat !== null &&
      lng !== null &&
      radius !== null
    ) {
      visualEvidenceMatrix = VisualEvidenceEngine.process(
        projectId,
        safeBody.photos || [],
        lat,
        lng,
        radius,
        sem.spatialEvidence?.hotspots || []
      );
    }

    if (
      chapter === 7 &&
      sem &&
      lat !== null &&
      lng !== null &&
      radius !== null
    ) {
      const rawAttractors =
        extractDenueRawPois(safeBody.osintEngineData?.denue).length > 0
          ? safeBody.osintEngineData?.denue
          : extractDenueRawPois(safeBody.denueData).length > 0
            ? safeBody.denueData
            : safeBody.attractors || [];
      const canonicalDenue = canonicalizeDenuePoisForInstitutionalAnalysis(rawAttractors, {
        expedienteId: projectId,
        canonicalGeography: safeBody.canonicalGeography ?? null,
        radiusMeters: radius,
        query: `${lat},${lng},${radius}`,
      });
      const institutionalAttractors = filterInstitutionalAnalysisEligibleIntelligence(canonicalDenue.institutionalPois);
      territorialEvidenceMatrix = TerritorialIntelligenceEngine.process(
        { id: projectId, nombre: projectName, lat, lng, radio: radius },
        tceData,
        institutionalAttractors,
        safeBody.inegiData,
        safeBody.photos || [],
        sem.spatialEvidence?.hotspots || []
      );
    }

    if (
      chapter === 5 &&
      sem &&
      lat !== null &&
      lng !== null &&
      radius !== null
    ) {
      validationVector = HIEValidationVectorAdapter.adapt(
        typeof safeBody.analysisContext === "string" ? safeBody.analysisContext : "",
        projectDescription
      );
      const acePayload = {
        projectId,
        tceContext: {
          centroid: { lat, lng },
          radiusMeters: radius,
          startDate: sem.temporalEvidence.temporalCoverage.startDate,
          endDate: sem.temporalEvidence.temporalCoverage.endDate
        },
        sieEventsCount: rawIncidents.length,
        semContext: sem,
        cieContext: {
          centroid: { lat, lng },
          radiusMeters: radius,
          eventsCount: rawIncidents.length,
          hotspotsCount: sem.spatialEvidence.hotspots.length
        },
        hieContext: {
          validationVector
        },
        reportContext: {
          mapCount: 4,
          chartsCount: 3,
          startDate: sem.temporalEvidence.temporalCoverage.startDate,
          endDate: sem.temporalEvidence.temporalCoverage.endDate,
          eventsCount: rawIncidents.length
        }
      };
      aceReport = AnalyticalConsistencyEngine.audit(acePayload, "VALIDATE");
    }

    // 2. Construir el IntelligenceIntegrationContext unificado (IIC) antes del motor editorial
    const safeAceReport = aceReport ?? {
      globalStatus: "WARNING",
      overallConfidence: 0,
      alerts: [{
        type: "DOCUMENT",
        category: "TECHNICAL",
        severity: "HIGH",
        source: "generate-profile",
        message: "No existe reporte ACE certificado disponible. Se requiere auditoria real."
      }],
      certifiedOsintOutput: null,
      certifiedGimOutput: null,
      metadata: { auditedAt: "" }
    };

    const safeSem = sem || {
      metadata: { projectId, totalCanonicalIncidents: 0, analysisRadiusMeters: radius },
      criminalEvidence: { totalEvents: 0, dominantCrime: "" },
      temporalEvidence: { temporalCoverage: { startDate: "", endDate: "" } },
      spatialEvidence: { hotspots: [], hotspotsCount: 0 }
    };

    const iic = IntelligenceContextBuilder.build(
      projectId,
      safeSem,
      visualEvidenceMatrix,
      territorialEvidenceMatrix,
      hieData,
      safeAceReport,
      cieData
    );

    if (!aceReport) {
      iic.analysisReadiness = "NOT_READY";
    }

    const ctx = ReportContextAdapter.adapt(iic, {
      chapterId: String(chapter),
      reportMode: "FULL",
      includeOsintAppendix: true,
      sweeps: simplifySweeps(safeBody.sweeps),
      linkedGangReport: simplifyGangReport(safeBody.linkedGangReport),
      osintEngineData: simplifyOsintData(safeBody.osintEngineData)
    });

    // Server-authorized WA tasking only. Technical backing never enters ctx/safeBody or the prompt.
    await assertTaskingCurrent();
    const expectedWaTasking = projectTaskingToWa(confirmedTasking);
    // Request-local adapter preserves the public one-argument source boundary.
    async function prepareWa5ReportSource(input: Parameters<typeof prepareWa5SourceWithDependencies>[0]) {
      return prepareWa5SourceWithDependencies(input,{client:async(tasking,options,signal)=>{
        if(!waTaskingMatchesConfirmed(tasking,expectedWaTasking))return wa5Gap('TASKING_CHANGED');
        await assertTaskingCurrent();
        return wa5Client(tasking,options,signal);
      }});
    }
    const wa5Source=waTaskingMatchesConfirmed(hypothesisAuthority.project.intelligenceTasking,expectedWaTasking)
      ? await prepareWa5ReportSource({projectId,sessionToken,signal:req.signal})
      : { status:'API_UNAVAILABLE' as const,bundle:{schema:'CLEAN_ANALYTICAL_BUNDLE_V1' as const,tasking:expectedWaTasking,quantitative_summaries:{},curated_evidence:[],intelligence_gaps:[{code:'TASKING_CHANGED',source:'WA5',message:'El encargo del enlace WA no coincide con el encargo institucional confirmado; no se consultó ni se acredita ausencia de antecedentes.'}],technical_annex_ref:null} };

    // 3. Obtener el prompt del capítulo específico
    let sectionPrompt = "";
    if (chapter === 1) {
      sectionPrompt = ExecutiveSummaryPrompt(ctx);
    } else if (chapter === 2) {
      sectionPrompt = TerritorialAnalysisPrompt(ctx);
    } else if (chapter === 3) {
      sectionPrompt = HypothesisPrompt(ctx);
    } else if (chapter === 4) {
      sectionPrompt = MapsInterpretationPrompt(ctx);
    } else if (chapter === 5) {
      sectionPrompt = GraphAnalysisPrompt(ctx);
    } else if (chapter === 6) {
      sectionPrompt = EvidenceAnalysisPrompt(ctx);
    } else if (chapter === 7) {
      sectionPrompt = StreetViewIntelligencePrompt(ctx);
    } else if (chapter === 8) {
      sectionPrompt = OSINTAnalysisPrompt(ctx);
    } else if (chapter === 9) {
      sectionPrompt = GangAnalysisPrompt(ctx);
    } else if (chapter === 10) {
      sectionPrompt = HIGGraphPrompt(ctx);
    } else {
      sectionPrompt = OperationalConclusionPrompt(ctx);
    }

    // 4. Armar el System Prompt / Prompt Maestro para el capítulo
    const currentChapterLabel = 
      chapter === 1 ? 'PORTADA Y EXECUTIVE SUMMARY' :
      chapter === 2 ? 'CAPÍTULO 1: CONTEXTO DEL ANÁLISIS' :
      chapter === 3 ? 'CAPÍTULO 2: HIPÓTESIS CRIMINOLÓGICA AMBIENTAL' :
      chapter === 4 ? 'CAPÍTULO 3: ANÁLISIS TERRITORIAL CARTOGRÁFICO' :
      chapter === 5 ? 'CAPÍTULO 4: ANÁLISIS ESTADÍSTICO' :
      chapter === 6 ? 'CAPÍTULO 5: EVIDENCIA FOTOGRÁFICA' :
      chapter === 7 ? 'CAPÍTULO 6: ANÁLISIS TERRITORIAL OPERACIONAL Y CONTEXTO DE OPORTUNIDAD' :
      chapter === 8 ? 'CAPÍTULO 7: INTELIGENCIA OSINT' :
      chapter === 9 ? 'CAPÍTULO 8: ACTORES TERRITORIALES Y PANDILLAS' :
      chapter === 10 ? 'CAPÍTULO 9: GRAFO DE HIPÓTESIS HIG 2.0' :
      'CAPÍTULO 10: CONCLUSIONES OPERATIVAS';

    const systemPrompt = `
Actúa como el motor Antigravity de geointeligencia institucional de la SSPE-CEIPOL.
Tu objetivo es generar la sección **${currentChapterLabel}** (Sección ${chapter} de 11) del INFORME EJECUTIVO DE GEOINTELIGENCIA.

REGLAS EDITORIALES:
1. Divide claramente las afirmaciones entre: Hecho observado, Inferencia analítica y Recomendación operativa.
2. Utiliza un lenguaje estrictamente formal e institucional. Queda terminantemente prohibido incluir nombres de procesos técnicos internos, APIs, PowerUps, logs, scripts o instrucciones de programación.
3. Todas las conclusiones deben poder justificarse con las fuentes del expediente (mapas, fotos, incidencias, OSINT).
4. El reporte debe estructurarse con títulos numerados con "##".

Escribe el informe siguiendo exactamente esta sección:
## ${chapter}. ${currentChapterLabel}

${sectionPrompt}
${wa5AnalyticalPrompt(wa5Source)}

Escribe la salida en formato Markdown limpio. Devuelve ÚNICA Y EXCLUSIVAMENTE esta sección en Markdown, sin agregar explicaciones previas ni encerrarlo en bloques de código triple comilla (\`\`\`).
`.trim();

    // =======================================================================
    // TELEMETRÍA DE SOLICITUD DE IA (Gobernanza del Ecosistema SAI)
    // Registro detallado del contexto, capítulo y modelo despachado.
    // =======================================================================
    console.log(`\n[AI REQUEST] -----------------------------------------`);
    console.log(`Capítulo: ${chapter} - ${currentChapterLabel}`);
    console.log(`Modelo: ${GEMINI_MODEL}`);
    console.log(`Tamaño de Contexto del Expediente: ${systemPrompt.length} caracteres`);
    console.log(`------------------------------------------------------\n`);

    // 5. Llamada a VertexAI (Gemini) en modo Streaming
    const useVertexAI = !process.env.GEMINI_API_KEY?.trim() && !!GCP_PRIVATE_KEY && GCP_PRIVATE_KEY.trim() !== "";
    let streamingResp: any = null;
    
    await assertTaskingCurrent();
    if (useVertexAI) {
      try {
        const authOptions = {
          credentials: {
            client_email: GCP_CLIENT_EMAIL,
            private_key: GCP_PRIVATE_KEY.replace(/\\n/g, "\n"),
          },
        };
        const vertexAI = new GoogleGenAI({
          vertexai: true,
          project: GCP_PROJECT_ID,
          location: "global",
          googleAuthOptions: authOptions,
        });
        const stream = await vertexAI.models.generateContentStream({
          model: GEMINI_MODEL,
          contents: [{ role: "user", parts: [{ text: systemPrompt }] }],
          config: { temperature: 0.15, systemInstruction:PERFILADOR_AI_SYSTEM_INSTRUCTION }
        });
        streamingResp = { stream };
      } catch (vertexInitErr: any) {
        console.warn("[api/generate-profile] Vertex AI initialization failed, falling back to REST API:", vertexInitErr.message);
      }
    }

    const stream = new ReadableStream({
      async start(controller) {
        const finalizer = createGenerateProfileStreamJsonFinalizer(controller);
        let keepAlive: ReturnType<typeof setInterval> | null = null;
        let accumulatedText = "";
        let generationProvider: string | null = streamingResp ? "VertexAI" : null;
          let generationModel = GEMINI_MODEL;
        let generationError: string | null = null;
        let generationStatus: GenerateProfileChapterStatus = "GENERATED";
        let terminalEvent: GenerateProfileTerminalEvent | null = null;

        try {
          // Enviar un espacio en blanco inmediatamente para evitar el Timeout (504) de Vercel
          finalizer.writeKeepAlive();

          let safeSieDataForClient = null;
          if (sieData) {
            const { exclusionLogs, ...rest } = sieData;
            safeSieDataForClient = rest;
          }

          finalizer.open({
            riskLevel: generalRisk.toLowerCase(),
            summary: `Dictamen táctico del expediente con enfoque en Criminología Ambiental. Nivel de riesgo sugerido: ${generalRisk}.`,
            incidenciaDetalles: safeBody.incidenciaLocal || [],
            pois: [],
            inegiDemographics: null,
            tacticalStreetViews: safeBody.streetViews || [],
            sieData: safeSieDataForClient,
            tceData: tceData,
            hieData: hieData,
            ...(aceReport != null ? { aceReport } : {})
          });

          // Mantener activo el stream enviando pulsos en caso de cualquier micro-retraso
          keepAlive = setInterval(() => {
            try {
              finalizer.writeKeepAlive();
            } catch {}
          }, 3000);

          if (streamingResp) {
            let hasCleanedMarkdownHeader = false;
            for await (const item of streamingResp.stream) {
              if (item.text) {
                let text = item.text;
                
                if (!hasCleanedMarkdownHeader) {
                  if (text.startsWith("```markdown")) {
                    text = text.replace(/^```markdown\s*/i, "");
                    hasCleanedMarkdownHeader = true;
                  } else if (text.startsWith("```")) {
                    text = text.replace(/^```\s*/, "");
                    hasCleanedMarkdownHeader = true;
                  }
                }

                accumulatedText += text;
                finalizer.writeMarkdownChunk(text);
              }
            }

            // =======================================================================
            // TELEMETRÍA DE RESPUESTA IA (Streaming)
            // =======================================================================
            console.log(`\n[AI RESPONSE] ----------------------------------------`);
            console.log(`Capítulo: ${chapter} - ${currentChapterLabel}`);
            console.log(`Status: Completado (Streaming exitoso)`);
            console.log(`Longitud del Markdown generado: ${accumulatedText.length} caracteres`);
            console.log(`Formato estructurado válido: ${accumulatedText.includes("##") ? "SÍ" : "NO"}`);
            console.log(`------------------------------------------------------\n`);

          } else {
            // Fallback to REST API
            const apiKey = process.env.GEMINI_API_KEY || "";
            if (!apiKey) {
              throw new Error("No se configuró la variable GEMINI_API_KEY ni credenciales válidas de Vertex AI.");
            }
            generationProvider = "GeminiREST";
            console.log("[api/generate-profile] Calling Gemini REST API with Streaming Fallback...");
            let isFirstChunk = true;
            let totalLength = 0;
            await assertTaskingCurrent();
            generationModel = await streamGeminiRestApiWithFailover(
              systemPrompt,
              GEMINI_MODEL,
              GEMINI_FALLBACK_MODEL,
              apiKey,
              (chunkText) => {
              let cleanedChunk = chunkText;
              if (isFirstChunk) {
                if (cleanedChunk.startsWith("```markdown")) {
                  cleanedChunk = cleanedChunk.replace(/^```markdown\s*/i, "");
                } else if (cleanedChunk.startsWith("```")) {
                  cleanedChunk = cleanedChunk.replace(/^```\s*/, "");
                }
                isFirstChunk = false;
              }
              totalLength += cleanedChunk.length;
              accumulatedText += cleanedChunk;
              finalizer.writeMarkdownChunk(cleanedChunk);
            },
              (modelName) => {
                generationModel = modelName;
              },
              assertTaskingCurrent,
            );

            console.log(`\n[AI RESPONSE] ----------------------------------------`);
            console.log(`Capítulo: ${chapter} - ${currentChapterLabel}`);
            console.log(`Status: Completado (REST API Streaming Fallback exitoso)`);
            console.log(`Longitud del Markdown generado: ${totalLength} caracteres`);
            console.log(`------------------------------------------------------\n`);
          }

          if (!accumulatedText.trim()) {
            throw new Error("INVALID_PROVIDER_RESPONSE_EMPTY_MARKDOWN");
          }

          await assertTaskingCurrent();
          terminalEvent = buildGenerateProfileCompleteEvent(accumulatedText);
          generationStatus = terminalEvent.status;
        } catch (e: any) {
          generationStatus = classifyGenerateProfileProviderError(e);
          generationError = generationStatus;
          terminalEvent = buildGenerateProfileErrorEvent(generationStatus);
          console.error("[api/generate-profile] Provider generation failed:", {
            chapter,
            chapterLabel: currentChapterLabel,
            status: generationStatus,
            message: e?.message || String(e),
          });
        } finally {
          if (keepAlive) clearInterval(keepAlive);
          let aiAnalyticalOutput: unknown = null;
          try {
            aiAnalyticalOutput = buildGenerateProfileOutputTrace({
              projectId,
              chapter,
              chapterLabel: currentChapterLabel,
              provider: generationProvider,
              model: generationModel,
              prompt: systemPrompt,
              safeBody,
              iic,
              visualEvidenceMatrix,
              territorialEvidenceMatrix,
              aceReport,
              cieData,
              generationError,
            });
          } catch (traceErr) {
            generationStatus = "INTERNAL_ERROR";
            generationError = generationStatus;
            terminalEvent = buildGenerateProfileErrorEvent(generationStatus);
            aiAnalyticalOutput = {
              outputType: outputTypeForChapter(chapter),
              provider: generationProvider,
              model: generationModel,
              promptId: `generate-profile:chapter-${chapter}`,
              limitations: ["AI_ANALYTICAL_OUTPUT_TRACE_UNAVAILABLE"],
            };
          }
          finalizer.finalize({
            generationStatus,
            terminalEvent: terminalEvent || buildGenerateProfileErrorEvent("INTERNAL_ERROR"),
            aiAnalyticalOutput,
          });
        }
      }
    });

    return new Response(stream, {
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Transfer-Encoding": "chunked",
        "X-Accel-Buffering": "no",
        "Cache-Control": "no-cache, no-transform, must-revalidate"
      }
    });
  } catch (err: any) {
    console.error("[api/generate-profile] General error:", err);
    return NextResponse.json(
      { error: "Error al generar el dictamen táctico con inteligencia artificial.", details: err.message },
      { status: 500 }
    );
  }
}
