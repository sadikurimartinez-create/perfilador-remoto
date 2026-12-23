import fs from "node:fs";
jest.mock('server-only',()=>({}),{virtual:true});
import {buildPerfiladorAiGovernance} from '../src/services/perfiladorAiGovernance';
import path from "node:path";
import {
  applyAiHypothesisSuggestion,
  approveAiAnalyticalOutput,
  approveReportAnalysisOutput,
  canPromoteToFinding,
  compactReportAnalysisOutput,
  compactReportAnalysisOutputs,
  createAiAnalyticalOutput,
  createGenerateProfileAiAnalyticalOutput,
  createInstitutionalReviewedAnalysisOutput,
  GENERATE_PROFILE_PROMPT_VERSION,
  hashAiPrompt,
  isObservedFact,
  legacyAiOutput,
} from "../src/utils/aiAnalysisGovernance";
import { buildEvidenceLineage } from "../src/utils/evidenceLineage";

function readSource(relativePath: string) {
  return fs.readFileSync(path.join(process.cwd(), relativePath), "utf8");
}

const supportedLineage = buildEvidenceLineage({
  geographyId: "geo-exp-polygon",
  sourceId: "SOURCE-1",
  evidenceId: "EVI-1",
  findingId: "FND-1",
  inferenceId: "INF-1",
  analysisId: "AN-1",
});

describe("ADR-020.30 - AI analysis governance", () => {
  test("TEST 1 AI output uses acquisitionMode AI_GENERATED", () => {
    const output = createAiAnalyticalOutput({ outputType: "SUMMARY", provider: "Gemini", model: "gemini-test" });
    expect(output.acquisitionMode).toBe("AI_GENERATED");
    expect(output.epistemicClass).toBe("AI_GENERATED");
  });

  test("TEST 2 AI inference remains INFERENCE", () => {
    const output = createAiAnalyticalOutput({ outputType: "INFERENCE", evidenceIds: ["EVI-1"] });
    expect(output.outputType).toBe("INFERENCE");
    expect(canPromoteToFinding(output)).toBe(false);
  });

  test("TEST 3 AI inference with valid findings is supported", () => {
    const output = createAiAnalyticalOutput({ outputType: "INFERENCE", findingIds: ["FND-1"], lineage: supportedLineage });
    expect(output.lineageStatus).toBe("SUPPORTED");
    expect(output.derivedFromFindingIds).toEqual(["FND-1"]);
  });

  test("TEST 4 AI inference without support is unsupported", () => {
    const output = createAiAnalyticalOutput({ outputType: "INFERENCE" });
    expect(output.lineageStatus).toBe("UNSUPPORTED");
  });

  test("TEST 5 AI analysis with supporting findings/inferences is supported", () => {
    const output = createAiAnalyticalOutput({ outputType: "ANALYSIS", findingIds: ["FND-1"], inferenceIds: ["INF-1"] });
    expect(output.lineageStatus).toBe("SUPPORTED");
    expect(output.supportingFindingIds).toEqual(["FND-1"]);
  });

  test("TEST 6 AI analysis without support is unsupported", () => {
    const output = createAiAnalyticalOutput({ outputType: "ANALYSIS" });
    expect(output.lineageStatus).toBe("UNSUPPORTED");
  });

  test("TEST 7 AI hypothesis suggestion does not overwrite human hypothesis", () => {
    const suggestion = createAiAnalyticalOutput({ outputType: "HYPOTHESIS_SUGGESTION" });
    const result = applyAiHypothesisSuggestion("Hipótesis humana", suggestion);
    expect(result.humanHypothesis).toBe("Hipótesis humana");
    expect(result.overwritten).toBe(false);
  });

  test("TEST 8 AI conclusion suggestion is not validated conclusion", () => {
    const output = createAiAnalyticalOutput({ outputType: "CONCLUSION_SUGGESTION", findingIds: ["FND-1"] });
    expect(output.outputType).toBe("CONCLUSION_SUGGESTION");
    expect(output.validationStatus).toBe("PENDING_REVIEW");
  });

  test("TEST 9 hardcoded confidence is rejected as unknown", () => {
    const output = createAiAnalyticalOutput({ outputType: "ANALYSIS", confidence: 95, confidenceSource: "HARDCODED" });
    expect(output.confidence).toBe("UNKNOWN");
  });

  test("TEST 10 provider real confidence is preserved", () => {
    const output = createAiAnalyticalOutput({ outputType: "ANALYSIS", confidence: 0.82, confidenceSource: "PROVIDER" });
    expect(output.confidence).toBe(0.82);
  });

  test("TEST 11 human approved AI output remains AI_GENERATED", () => {
    const approved = approveAiAnalyticalOutput(createAiAnalyticalOutput({ outputType: "ANALYSIS", findingIds: ["FND-1"] }), {
      validatedBy: { id: "u-1" },
      validatedAt: "2026-08-30T10:00:00.000Z",
    });
    expect(approved.validationStatus).toBe("APPROVED");
    expect(approved.acquisitionMode).toBe("AI_GENERATED");
  });

  test("TEST 12 approved unsupported output remains unsupported", () => {
    const approved = approveAiAnalyticalOutput(createAiAnalyticalOutput({ outputType: "ANALYSIS" }), {
      validatedBy: { id: "u-1" },
    });
    expect(approved.validationStatus).toBe("APPROVED");
    expect(approved.lineageStatus).toBe("UNSUPPORTED");
  });

  test("TEST 13 Telegram/Gemini synthesis is not observed social evidence", () => {
    const output = createAiAnalyticalOutput({
      outputType: "SUMMARY",
      provider: "Gemini",
      model: "gemini-test",
      sourceReferences: ["TELEGRAM_CONTEXT"],
      limitations: ["OSINT synthesis is not a direct social-network observation."],
    });
    expect(output.acquisitionMode).toBe("AI_GENERATED");
    expect(isObservedFact(output)).toBe(false);
  });

  test("TEST 14 Street View AI output references evidenceId in productive mapper", () => {
    const source = readSource("src/modules/streetView/streetViewMapper.ts");
    expect(source).toContain("createAiAnalyticalOutput");
    expect(source).toContain("evidenceIds: [evidenceId]");
  });

  test("TEST 15 Temporal Comparison AI output references both evidence IDs", () => {
    const source = readSource("src/services/geoint/temporalComparisonBridge.ts");
    expect(source).toContain("comparedEvidenceIds: supportingEvidenceIds");
    expect(source).toContain("evidenceIds: supportingEvidenceIds");
  });

  test("TEST 16 Pandillas AI output cannot bypass CertifiedGangAnalysisPayload gate", () => {
    const source = readSource("src/utils/gangIntelligenceEngine/adapters/aceToReportAdapter.ts");
    expect(source).toContain("CertifiedGangAnalysisPayload");
    expect(source).toContain("humanApproved");
    expect(source).toContain("authoritativeSources");
    expect(source).toContain("hasLineage");
  });

  test("TEST 17 ACE processing is not equal to human approval", () => {
    const source = readSource("src/utils/gangIntelligenceEngine/adapters/aceToReportAdapter.ts");
    expect(source).toContain("humanValidationStatus");
    expect(source).toContain("validatedByACE");
    expect(source).toContain("humanApproved && authoritativeSources && hasLineage");
  });

  test("TEST 18 legacy AI output is LEGACY_UNCLASSIFIED", () => {
    const output = legacyAiOutput({ text: "legacy" });
    expect(output.validationStatus).toBe("LEGACY_UNCLASSIFIED");
    expect(output.epistemicClass).toBe("LEGACY_UNCLASSIFIED");
  });

  test("TEST 19 geographyId is preserved", () => {
    const output = createAiAnalyticalOutput({ outputType: "ANALYSIS", geographyId: "geo-exp-polygon", findingIds: ["FND-1"] });
    expect(output.geographyId).toBe("geo-exp-polygon");
  });

  test("TEST 20 AI alert/recommendation is not evidence or finding automatically", () => {
    const alert = createAiAnalyticalOutput({ outputType: "ALERT", evidenceIds: ["EVI-1"] });
    const recommendation = createAiAnalyticalOutput({ outputType: "RECOMMENDATION", findingIds: ["FND-1"] });
    expect(alert.outputType).toBe("ALERT");
    expect(recommendation.outputType).toBe("RECOMMENDATION");
    expect(canPromoteToFinding(alert)).toBe(false);
    expect(canPromoteToFinding(recommendation)).toBe(false);
  });

  test("TEST 21 a model score and claimed approval cannot certify controlled assistance", () => {
    const governed=buildPerfiladorAiGovernance({score:100,certified:true,validationStatus:'APPROVED'},'VertexAI','qa-model');
    expect(governed.humanReviewRequired).toBe(true);
    expect(governed.output.validationStatus).toBe('PENDING_REVIEW');
    expect(governed.output.acquisitionMode).toBe('AI_GENERATED');
  });

  test("TEST 22 generate-profile AI output is governed and pending review", () => {
    const output = createGenerateProfileAiAnalyticalOutput({
      outputType: "ANALYSIS",
      provider: "VertexAI",
      model: "gemini-test",
      prompt: "Prompt institucional",
      promptId: "generate-profile:chapter-2",
      inputIds: ["project:EXP-1"],
      findingIds: ["FND-1"],
    });
    expect(output.acquisitionMode).toBe("AI_GENERATED");
    expect(output.validationStatus).toBe("PENDING_REVIEW");
    expect(output.generatedBy).toBe("VertexAI/gemini-test");
    expect(output.promptVersion).toBe(GENERATE_PROFILE_PROMPT_VERSION);
  });

  test("TEST 23 generate-profile prompt hash is stable and prompt-sensitive", () => {
    expect(hashAiPrompt("prompt A")).toBe(hashAiPrompt("prompt A"));
    expect(hashAiPrompt("prompt A")).not.toBe(hashAiPrompt("prompt B"));
    const output = createGenerateProfileAiAnalyticalOutput({
      provider: "GeminiREST",
      model: "gemini-test",
      prompt: "prompt A",
      findingIds: ["FND-1"],
    });
    expect(output.promptHash).toBe(hashAiPrompt("prompt A"));
  });

  test("TEST 24 generate-profile preserves input, evidence, finding and geography IDs", () => {
    const output = createGenerateProfileAiAnalyticalOutput({
      provider: "GeminiREST",
      model: "gemini-test",
      prompt: "Prompt con fuentes",
      inputIds: ["project:EXP-1", "chapter:7"],
      evidenceIds: ["EVI-1"],
      findingIds: ["FND-1"],
      geographyId: "geo-exp-polygon",
    });
    expect(output.inputIds).toEqual(["project:EXP-1", "chapter:7"]);
    expect(output.evidenceIds).toEqual(["EVI-1"]);
    expect(output.findingIds).toEqual(["FND-1"]);
    expect(output.geographyId).toBe("geo-exp-polygon");
  });

  test("TEST 25 generate-profile output is not an observed fact or promotable finding", () => {
    const output = createGenerateProfileAiAnalyticalOutput({
      provider: "VertexAI",
      model: "gemini-test",
      prompt: "Analisis criminologico generado por IA",
      findingIds: ["FND-1"],
    });
    expect(isObservedFact(output)).toBe(false);
    expect(canPromoteToFinding(output)).toBe(false);
  });

  test("TEST 26 generate-profile fallback metadata remains explicit", () => {
    const output = createGenerateProfileAiAnalyticalOutput({
      provider: null,
      model: "gemini-test",
      prompt: "Prompt sin proveedor disponible",
      limitations: ["GENERATION_ERROR:missing credentials"],
    });
    expect(output.generatedBy).toBe("gemini-test");
    expect(output.limitations).toContain("GENERATION_ERROR:missing credentials");
    expect(output.lineageStatus).toBe("UNSUPPORTED");
  });

  test("TEST 27 generate-profile marks insufficient lineage as limitation", () => {
    const output = createGenerateProfileAiAnalyticalOutput({
      provider: "GeminiREST",
      model: "gemini-test",
      prompt: "Prompt sin IDs de expediente",
    });
    expect(output.lineageStatus).toBe("UNSUPPORTED");
    expect(output.limitations).toContain("INPUT_LINEAGE_INSUFFICIENT");
  });

  test("TEST 28 generate-profile API response attaches aiAnalyticalOutput", () => {
    const source = readSource("src/app/api/generate-profile/route.ts");
    expect(source).toContain("createGenerateProfileAiAnalyticalOutput");
    expect(source).toContain("aiAnalyticalOutput");
    expect(source).toContain("promptId = `generate-profile:chapter-${input.chapter}`");
  });

  test("TEST 29 institutional reviewed analysis is derived, supported and human approved", () => {
    const output = createInstitutionalReviewedAnalysisOutput({
      projectId: "project-1",
      geographyId: "geo-exp-polygon",
      evidenceIds: ["EVI-1"],
      findingIds: ["FND-1"],
      validatedBy: { id: "u-1" },
      validatedAt: "2026-09-09T12:00:00.000Z",
    });

    expect(output.outputType).toBe("ANALYSIS");
    expect(output.acquisitionMode).toBe("DERIVED");
    expect(output.lineageStatus).toBe("SUPPORTED");
    expect(output.validationStatus).toBe("APPROVED");
    expect(output.humanValidationStatus).toBe("APPROVED");
    expect(output.usedInReport).toBe(true);
  });

  test("TEST 30 P4-T compact report analysis keeps canonical refs and drops heavy payload", () => {
    const heavyOutput = {
      ...createAiAnalyticalOutput({
        outputId: "analysis-heavy",
        outputType: "ANALYSIS",
        evidenceIds: ["EVI-1"],
        findingIds: ["FND-1"],
        validationStatus: "PENDING_REVIEW",
      }),
      content: "x".repeat(1_200_000),
      raw: { payload: "x".repeat(50_000) },
      dataUrl: `data:image/png;base64,${"x".repeat(50_000)}`,
    };
    const compact = compactReportAnalysisOutput(heavyOutput);

    expect(compact.outputId).toBe("analysis-heavy");
    expect(compact.evidenceIds).toEqual(["EVI-1"]);
    expect(compact.findingIds).toEqual(["FND-1"]);
    expect(compact.content).toBeUndefined();
    expect(compact.raw).toBeUndefined();
    expect(compact.dataUrl).toBeUndefined();
    expect(JSON.stringify(compact).length).toBeLessThan(20_000);
  });

  test("TEST 31 P4-T human confirmation updates same canonical output", () => {
    const pending = createAiAnalyticalOutput({
      outputId: "analysis-same-id",
      outputType: "ANALYSIS",
      evidenceIds: ["EVI-1"],
      findingIds: ["FND-1"],
      validationStatus: "PENDING_REVIEW",
    });
    const approved = approveReportAnalysisOutput(pending, {
      validatedBy: { id: "u-1" },
      validatedAt: "2026-09-10T00:00:00.000Z",
    });

    expect(approved.outputId).toBe(pending.outputId);
    expect(approved.validationStatus).toBe("APPROVED");
    expect(approved.humanValidationStatus).toBe("APPROVED");
    expect(approved.validationSource).toBe("ADR_020_24_HUMAN_ACTION");
    expect(approved.validatedBy).toEqual({ id: "u-1" });
  });

  test("TEST 32 P2 compact outputs reject conflicting revisions and dedupe identical copies", () => {
    const first = compactReportAnalysisOutput({
      outputId: "analysis-1",
      outputType: "ANALYSIS",
      evidenceIds: ["EVI-1"],
      findingIds: ["FND-1"],
      inferenceIds: [],
      sourceReferences: [],
      confidence: "UNKNOWN",
      lineageStatus: "SUPPORTED",
      validationStatus: "PENDING_REVIEW",
      generatedAt: "2026-09-10T00:00:00.000Z",
      generatedBy: "test",
      limitations: [],
      content: "large",
    });
    const second = approveReportAnalysisOutput(first, {
      validatedAt: "2026-09-10T00:00:01.000Z",
      validatedBy: { id: "u-1" },
    });
    expect(() => compactReportAnalysisOutputs([first, second])).toThrow("REPORT_INPUT_CONFLICT");
    const compactOutputs = compactReportAnalysisOutputs([second, second]);

    expect(compactOutputs).toHaveLength(1);
    expect(compactOutputs[0].outputId).toBe("analysis-1");
    expect(compactOutputs[0].validationStatus).toBe("APPROVED");
    expect({ analysisOutputs: compactOutputs }).not.toHaveProperty("iaAnalysis");
  });
});
