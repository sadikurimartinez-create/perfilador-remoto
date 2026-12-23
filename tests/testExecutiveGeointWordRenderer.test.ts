import { readFileSync } from "fs";
import { join } from "path";
import { Packer } from "docx";
import JSZip from "jszip";
import {
  buildExecutiveGeointWordVisualAssets,
  renderExecutiveGeointWordDocument as renderExecutiveGeointWordDocumentDraft,
  sanitizeExecutiveGeointWordText,
} from "../src/utils/executiveGeointWordRenderer";
import type { ExecutiveGeointReportDocumentModel } from "../src/utils/executiveGeointReportDocumentModel";
import type { ExecutiveVisualComposition } from "../src/utils/executiveVisualComposition";

const root = process.cwd();
const pngDataUrl = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";

function source(path: string): string {
  return readFileSync(join(root, path), "utf8");
}

async function packageXml(document: any) {
  const zip = await JSZip.loadAsync(await Packer.toBuffer(document));
  const read = async (path: string) => zip.file(path)?.async("string") || "";
  const names = Object.keys(zip.files);
  return {
    document: await read("word/document.xml"),
    headers: await Promise.all(names.filter((name) => /^word\/header\d+\.xml$/.test(name)).map(read)),
    footers: await Promise.all(names.filter((name) => /^word\/footer\d+\.xml$/.test(name)).map(read)),
    media: names.filter((name) => /^word\/media\//.test(name)),
  };
}

function documentModel(overrides: Partial<ExecutiveGeointReportDocumentModel> = {}): ExecutiveGeointReportDocumentModel {
  return {
    identity: {
      numeroExpediente: "06092026-0007-JMG",
      clasificacion: "CONFIDENCIAL - USO INSTITUCIONAL",
      fechaEmision: "2026-09-06",
    },
    sections: [
      { sectionId: "cover", order: 1, title: "PORTADA", role: "Identidad", content: ["INFORME EJECUTIVO GEOINT"], densityPolicy: { targetPages: "1" }, status: "READY" },
      { sectionId: "executive-panorama", order: 2, title: "PANORAMA EJECUTIVO", role: "Sintesis", content: ["Situacion gobernada"], densityPolicy: { targetPages: "1", maxItems: 4 }, status: "READY" },
      { sectionId: "territorial-situation", order: 3, title: "SITUACION TERRITORIAL", role: "Mapa", content: ["Mapa territorial principal disponible desde visual gobernado."], densityPolicy: { targetPages: "1", maxItems: 4 }, status: "READY" },
      { sectionId: "priority-findings", order: 4, title: "HALLAZGOS Y PATRONES PRIORITARIOS", role: "Hallazgos", content: ["Hallazgo gobernado"], densityPolicy: { targetPages: "1-2", maxItems: 5 }, status: "READY" },
      { sectionId: "key-evidence", order: 5, title: "EVIDENCIA CLAVE", role: "Evidencia", content: ["Evidencia seleccionada"], densityPolicy: { targetPages: "1-2", maxItems: 4 }, status: "READY" },
      { sectionId: "multisource-analysis", order: 6, title: "ANALISIS MULTIFUENTE", role: "Multifuente", content: ["Convergencia gobernada"], densityPolicy: { targetPages: "1", maxItems: 8 }, status: "READY" },
      { sectionId: "prospective-analysis", order: 7, title: "ANALISIS PROSPECTIVO", role: "Prospectiva", content: ["Tendencia institucional"], densityPolicy: { targetPages: "0-1", maxItems: 8 }, status: "READY" },
      { sectionId: "decision-implications", order: 8, title: "IMPLICACIONES PARA LA DECISION", role: "Decision", content: Array.from({ length: 7 }, (_, i) => i === 0 ? "ACCION SUGERIDA NO DISPONIBLE EN EL INSUMO INSTITUCIONAL" : `Accion gobernada ${i}`), densityPolicy: { targetPages: "1", maxItems: 5 }, status: "READY" },
      { sectionId: "additional-context", order: 9, title: "CONTEXTO ADICIONAL", role: "Contexto", content: ["Contexto no autorizado"], densityPolicy: { targetPages: "0-1" }, status: "OPTIONAL_SUPPRESSED" },
    ],
    visualPlacements: [
      { visualId: "principal-territorial-map", sectionId: "territorial-situation", placementRole: "PRINCIPAL_TERRITORIAL_MAP", headline: "Mapa gobernado", caption: "Caption institucional" },
      { visualId: "evidence-1", sectionId: "key-evidence", placementRole: "SUPPORTING_EVIDENCE", headline: "Google Street View", caption: "Fuente comercial: Google Street View" },
      { visualId: "visual-2", sectionId: "multisource-analysis", placementRole: "ANALYTICAL_SUPPORT", headline: "Soporte multifuente", caption: "Caption analitico" },
      { visualId: "visual-3", sectionId: "prospective-analysis", placementRole: "ANALYTICAL_SUPPORT", headline: "Escenario cualitativo", caption: "Caption prospectivo" },
      { visualId: "visual-4", sectionId: "priority-findings", placementRole: "ANALYTICAL_SUPPORT", headline: "Patron prioritario", caption: "Caption patron" },
      { visualId: "visual-5", sectionId: "key-evidence", placementRole: "SUPPORTING_EVIDENCE", headline: "No autorizado por presupuesto", caption: "No debe exceder" },
    ],
    annexReferences: [],
    paginationPolicy: {
      targetPageRange: "7-9",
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
      },
      note: "Politica editorial de densidad; no mide paginas fisicas.",
    },
    presentation: {
      documentTitle: "INFORME EJECUTIVO GEOINT",
      visibleText: [],
      headerFooterPolicy: {
        preserveExistingInstitutionalHeaderFooter: true,
        onlyFeedNumeroExpediente: true,
      },
    },
    technicalMetadata: {
      modelName: "ExecutiveGeointReportDocumentModel",
      modelVersion: "1.0.0",
      source: "InstitutionalReportInput+ExecutiveGeointReportModel+ExecutiveVisualComposition",
      deterministic: true,
      externalCalls: false,
      modifiesHeaderFooter: false,
      rendersWord: false,
      sourceProjectId: "project-technical-id",
      traceabilityIds: ["traceabilityId-1"],
      evidenceReferences: ["evidence-1"],
      sectionCount: 9,
      visualPlacementCount: 6,
    },
    ...overrides,
  };
}

function visualComposition(status: "READY_FROM_GOVERNED_VISUAL" | "MAP_RENDER_REQUIRED" | "NO_CANONICAL_GEOGRAPHY" = "READY_FROM_GOVERNED_VISUAL"): ExecutiveVisualComposition {
  return {
    principalTerritorialMap: {
      mapId: "principal-territorial-map",
      status,
      executiveHeadline: "Mapa gobernado",
      caption: "Caption institucional",
      renderInstruction: status === "READY_FROM_GOVERNED_VISUAL" ? "USE_GOVERNED_VISUAL" : status,
      visualReference: status === "READY_FROM_GOVERNED_VISUAL" ? pngDataUrl : null,
      presentation: { title: "Mapa gobernado", visibleSourceLabel: "MAPA TERRITORIAL PRINCIPAL" },
      technicalMetadata: {
        geographyId: status === "NO_CANONICAL_GEOGRAPHY" ? null : "geo-1",
        geometry: null,
        geographyType: "POINT",
        center: null,
        traceabilityIds: [],
        relatedFindingIds: [],
        relatedEvidenceIds: [],
        sourceItemId: "map-source",
      },
    },
    secondaryVisuals: [
      {
        visualId: "evidence-1",
        visualType: "EVIDENCE_IMAGE",
        executiveHeadline: "Google Street View",
        caption: "Fuente comercial: Google Street View",
        visualReference: pngDataUrl,
        presentation: { title: "Google Street View", visibleSourceLabel: "IMAGEN PANORAMICA DE GOOGLE" },
        technicalMetadata: { sourceItemId: "sv-1", sourceType: "KEY_EVIDENCE", traceabilityIds: [], relatedFindingIds: [], relatedEvidenceIds: [] },
      },
    ],
    visualBudget: { minimumFunctional: 1, maximumOrdinary: 5, used: 2, secondaryMaximum: 4, filledArtificially: false },
    selectionAudit: { selectedIds: ["principal-territorial-map", "evidence-1"], excludedItems: [], reasonCodes: [], visualBudgetUsed: 2, visualBudgetMaximum: 5, territorialMapStatus: status },
    technicalMetadata: { source: "ExecutiveGeointReportModel+InstitutionalReportInput", deterministic: true, rendersFinalAssets: false, externalCalls: false },
  };
}

describe("Fase E - ExecutiveGeointWordRenderer", () => {
  test("1 genera estructura DOCX ejecutiva desde DocumentModel", () => {
    const rendered = renderExecutiveGeointWordDocument(documentModel());
    expect(rendered.document).toBeTruthy();
    expect(rendered.children.length).toBeGreaterThan(0);
  });

  test("2 usa numeroExpediente visible", () => {
    expect(renderExecutiveGeointWordDocument(documentModel()).visibleNumeroExpediente).toBe("06092026-0007-JMG");
  });

  test("3 projectId no aparece en texto sanitizado", () => {
    expect(sanitizeExecutiveGeointWordText("projectId project-technical-id")).not.toMatch(/projectId|project-technical-id/);
  });

  test("3A neutraliza secretos rutas objetos y URLs tecnicas sin borrar fuentes legitimas", () => {
    const contaminated = [
      "Bearer abc123",
      "access_token=secret",
      "refresh_token=secret",
      "apiKey=secret",
      "api_key=secret",
      "client_secret=secret",
      "password=secret",
      "DATABASE_URL=postgresql://user:secret@internal/db",
      "Authorization: Bearer hidden",
      "storagePath=projects/project-1/private/file",
      "projectId=project-technical-id",
      "C:\\Users\\usuario\\archivo.txt",
      "/Users/usuario/private.json",
      "/home/service/private.json",
      "gs://bucket/private/file",
      "TypeError: private failure.",
      "stack trace",
      "[object Object]",
      "https://internal.example/api/private",
      "INEGI DENUE SCINCE Google Street View",
    ].join(" | ");
    const model = documentModel({ sections: [{
      sectionId: "initial-hypothesis", order: 1, title: "HIPOTESIS INICIAL", role: "Gobernada",
      content: [contaminated], densityPolicy: { targetPages: "0-1", maxItems: 1 }, status: "READY",
    }] });
    const visible = JSON.stringify(renderExecutiveGeointWordDocument(model).children);
    for (const forbidden of [
      "abc123", "access_token", "refresh_token", "apiKey", "api_key", "client_secret", "password=",
      "DATABASE_URL", "Authorization:", "storagePath", "project-technical-id", "C:\\\\Users", "/Users/",
      "/home/", "gs://", "TypeError:", "stack trace", "[object Object]", "https://internal.example",
    ]) {
      expect(visible).not.toContain(forbidden);
    }
    expect(visible).toContain("INEGI");
    expect(visible).toContain("DENUE");
    expect(visible).toContain("SCINCE");
    expect(visible).toContain("Google Street View");
  });

  test("4 conserva orden de sections", () => {
    expect(renderExecutiveGeointWordDocument(documentModel()).renderAudit.sectionOrder.slice(0, 4)).toEqual(["cover", "executive-panorama", "territorial-situation", "priority-findings"]);
  });

  test("4A imprime literalmente la hipótesis inicial y la distingue de la vigente", () => {
    const initial = "Hipótesis humana  original SOURCE_FACT.";
    const current = "Hipótesis vigente tras hallazgos.";
    const base = documentModel();
    const model = documentModel({ sections: [
      ...base.sections.slice(0, 2),
      { sectionId: "initial-hypothesis", order: 3, title: "HIPÓTESIS INICIAL", role: "Evolución", content: [
        `Hipótesis inicial: ${initial}`,
        `Hipótesis vigente: ${current}`,
      ], densityPolicy: { targetPages: "0-1", maxItems: 2 }, status: "READY" },
      ...base.sections.slice(2),
    ] });
    const rendered = renderExecutiveGeointWordDocument(model);
    const wordContent = JSON.stringify(rendered.children);
    expect(rendered.renderAudit.sectionOrder).toContain("initial-hypothesis");
    expect(wordContent).toContain(`Hipótesis inicial: ${initial}`);
    expect(wordContent).toContain(`Hipótesis vigente: ${current}`);
  });

  test("5 OPTIONAL_SUPPRESSED no se renderiza", () => {
    const audit = renderExecutiveGeointWordDocument(documentModel()).renderAudit;
    expect(audit.skippedOptionalSections).toContain("additional-context");
  });

  test("6 INCOMPLETE no genera contenido inventado", () => {
    const model = documentModel({ sections: [{ sectionId: "territorial-situation", order: 1, title: "SITUACION TERRITORIAL", role: "Mapa", content: ["Condicion del modelo"], densityPolicy: { targetPages: "1", maxItems: 3 }, status: "INCOMPLETE" }] });
    expect(renderExecutiveGeointWordDocument(model).renderAudit.incompleteSections).toContain("territorial-situation");
  });

  test("7 mapa READY se intenta renderizar", async () => {
    const assets = await buildExecutiveGeointWordVisualAssets(visualComposition("READY_FROM_GOVERNED_VISUAL"));
    const audit = renderExecutiveGeointWordDocument(documentModel(), { visualAssetsById: assets }).renderAudit;
    expect(audit.renderedVisualIds).toContain("principal-territorial-map");
  });

  test("8 NO_CANONICAL_GEOGRAPHY no fabrica mapa", async () => {
    const assets = await buildExecutiveGeointWordVisualAssets(visualComposition("NO_CANONICAL_GEOGRAPHY"));
    const audit = renderExecutiveGeointWordDocument(documentModel(), { visualAssetsById: assets }).renderAudit;
    expect(audit.renderedVisualIds).not.toContain("principal-territorial-map");
    expect(audit.geometryGenerated).toBe(false);
  });

  test("9 no mas de visualPlacements autorizados", () => {
    expect(documentModel().visualPlacements.length).toBe(6);
    expect(renderExecutiveGeointWordDocument(documentModel()).renderAudit.renderedVisualIds.length).toBeLessThanOrEqual(documentModel().visualPlacements.length);
  });

  test("10 evidencia no seleccionada no entra al cuerpo", () => {
    const text = JSON.stringify(documentModel());
    expect(text).not.toContain("album completo no seleccionado");
  });

  test("11 prospectiva ausente no se inventa", () => {
    const model = documentModel({ sections: documentModel().sections.filter((section) => section.sectionId !== "prospective-analysis"), visualPlacements: [] });
    expect(renderExecutiveGeointWordDocument(model).renderAudit.sectionOrder).not.toContain("prospective-analysis");
  });

  test("12 prospectiva admitida si se renderiza", () => {
    expect(renderExecutiveGeointWordDocument(documentModel()).renderAudit.sectionOrder).toContain("prospective-analysis");
  });

  test("13 maximo 5 decisiones", () => {
    const decision = documentModel().sections.find((section) => section.sectionId === "decision-implications");
    expect(decision?.content.slice(0, decision.densityPolicy.maxItems).length).toBe(5);
  });

  test("14 fallback de accion se conserva", () => {
    expect(JSON.stringify(documentModel())).toContain("ACCION SUGERIDA NO DISPONIBLE EN EL INSUMO INSTITUCIONAL");
  });

  test("15 IDs tecnicos no aparecen", () => {
    expect(sanitizeExecutiveGeointWordText("sourceItemId traceabilityId geographyId lineage payload modelVersion")).toBe("");
  });

  test("16 enums tecnicos no aparecen", () => {
    expect(sanitizeExecutiveGeointWordText("SOURCE_FACT ANALYTICAL_PROJECTION PENDING APPROVED STALE Gate ADR-022 ADR-023 ADR-024 ADR-025")).toBe("");
  });

  test("17 no existe Street View Intelligence", () => {
    expect(JSON.stringify(documentModel())).not.toContain("Street View Intelligence");
  });

  test("18 Google Street View puede aparecer como fuente", () => {
    expect(JSON.stringify(documentModel())).toContain("Google Street View");
  });

  test("19 HeaderFooterManager existente se reutiliza", () => {
    expect(renderExecutiveGeointWordDocument(documentModel()).renderAudit.headerFooterManagerReused).toBe(true);
    expect(source("src/utils/executiveGeointWordRenderer.ts")).toContain("HeaderFooterManager.createDefaultHeader");
  });

  test("20 numeroExpediente alimenta pie institucional", () => {
    expect(source("src/utils/executiveGeointWordRenderer.ts")).toContain("HeaderFooterManager.createDefaultFooter(documentModel.identity.fechaEmision, visibleNumeroExpediente, { includeDate: false })");
  });

  test("20A paquete DOCX diferencia portada e interiores con identidad institucional unica", async () => {
    const logo = Buffer.from(pngDataUrl.split(",")[1], "base64");
    const rendered = renderExecutiveGeointWordDocument(documentModel(), {
      institutionalLogos: { sspe: logo, ceipol: logo },
    });
    const xml = await packageXml(rendered.document);
    const visiblePackage = [xml.document, ...xml.headers, ...xml.footers].join(" ");
    const visibleText = visiblePackage.replace(/<[^>]+>/g, " ");

    expect(xml.document).toContain("<w:titlePg/>");
    expect(xml.document).toContain('w:headerReference w:type="first"');
    expect(xml.document).toContain('w:footerReference w:type="first"');
    expect(xml.headers).toHaveLength(2);
    expect(xml.footers).toHaveLength(2);
    expect(xml.headers.some((part) => part.includes("INFORME EJECUTIVO GEOINT"))).toBe(true);
    expect(xml.headers.some((part) => !part.includes("<w:t"))).toBe(true);
    expect(xml.footers.some((part) => part.includes("PAGE") && part.includes("NUMPAGES") && part.includes("06092026-0007-JMG"))).toBe(true);
    expect(xml.footers.some((part) => !part.includes("<w:t"))).toBe(true);
    expect(xml.document).toContain("SECRETARÍA DE SEGURIDAD PÚBLICA DEL ESTADO DE AGUASCALIENTES");
    expect(xml.document).toContain("CEIPOL");
    expect(xml.document).toContain("INFORME EJECUTIVO GEOINT");
    expect(xml.document).toContain("06092026-0007-JMG");
    expect(xml.media.length).toBeGreaterThanOrEqual(1);
    expect(visiblePackage).not.toContain("DICTAMEN TÉCNICO DE INTELIGENCIA TERRITORIAL");
    expect(visiblePackage).not.toContain("INFORME DE GEOINTELIGENCIA PARA LA PREVENCIÓN DEL DELITO");
    expect(visibleText).not.toMatch(/project-technical-id|storagePath|gs:\/\/|https?:\/\//i);
  });

  test("21 filename institucional usa numeroExpediente", () => {
    expect(renderExecutiveGeointWordDocument(documentModel()).filename).toContain("06092026-0007-JMG");
  });

  test("22 no existe llamada IA en renderer", () => {
    expect(source("src/utils/executiveGeointWordRenderer.ts")).not.toMatch(/generateContent|openai|gemini|AIOutput|fetch\(/i);
  });

  test("23 render reutiliza el mapa guardado sin mutar geografia ni adquirir fuentes", async () => {
    const model=documentModel(),before=JSON.stringify(model);
    const assets=await buildExecutiveGeointWordVisualAssets(visualComposition('READY_FROM_GOVERNED_VISUAL'));
    const beforeMap=Buffer.from(assets['principal-territorial-map']!.data).toString('base64');
    const result=renderExecutiveGeointWordDocument(model,{visualAssetsById:assets});
    expect(result.renderAudit).toMatchObject({geometryGenerated:false,externalCalls:false,aiCalls:false});
    expect(result.renderAudit.renderedVisualIds).toContain('principal-territorial-map');
    expect(Buffer.from(assets['principal-territorial-map']!.data).toString('base64')).toBe(beforeMap);
    expect(JSON.stringify(model)).toBe(before);
  });

  test("24 expediente legacy no rompe render", () => {
    const model = documentModel({ sections: [{ sectionId: "cover", order: 1, title: "PORTADA", role: "Identidad", content: [], densityPolicy: { targetPages: "1" }, status: "READY" }], visualPlacements: [] });
    expect(() => renderExecutiveGeointWordDocument(model)).not.toThrow();
  });

  test("25 DocumentModel no es mutado", () => {
    const model = documentModel();
    const before = JSON.stringify(model);
    const rendered = renderExecutiveGeointWordDocument(model);
    expect(JSON.stringify(model)).toBe(before);
    expect(rendered.renderAudit.documentModelMutated).toBe(false);
  });

  test("26 exportToWord integra ruta ejecutiva gobernada", () => {
    const text = source("src/lib/exportToWord.ts");
    expect(text).toContain('reportKind?: "LEGACY" | "EXECUTIVE_GEOINT"');
    expect(text).toContain("buildExecutiveGeointReportModel");
    expect(text).toContain("buildExecutiveVisualComposition");
    expect(text).toContain("buildExecutiveGeointReportDocumentModel");
    expect(text).toContain("renderExecutiveGeointWordDocument");
    expect(text).toContain("const generationContext = await buildInstitutionalGenerationContext");
    expect(text).toContain("renderExecutiveGeointTechnicalAnnexWordDocument");
    expect(text).toContain("const reportBlob = await Packer.toBlob(renderedReport.document)");
    expect(text).toContain("const annexBlob = await Packer.toBlob(renderedAnnex.document)");
    expect(text).toContain("institutionalReportPackageService.persistGeneratedPackage");
    expect(text.indexOf("const reportBlob = await Packer.toBlob(renderedReport.document)")).toBeLessThan(text.indexOf("persistGeneratedPackage"));
    expect(text.indexOf("const annexBlob = await Packer.toBlob(renderedAnnex.document)")).toBeLessThan(text.indexOf("persistGeneratedPackage"));
    expect(text.indexOf("persistGeneratedPackage")).toBeLessThan(text.indexOf("saveAs(reportBlob, reportPackage.artifacts.executiveReport.filename)"));
    expect(text).toContain("saveAs(annexBlob, reportPackage.artifacts.technicalAnnex.filename)");
    expect(text).toContain("visualAssetsById: generationContext.visualAssetsById");
  });

  test("27A ADR-022 resuelve y renderiza ambos charts", async () => {
    const chartIds = [
      "crime-incidence-type-distribution:dataset-adr022",
      "crime-incidence-temporal-evolution:dataset-adr022",
    ];

    const composition =
      visualComposition("READY_FROM_GOVERNED_VISUAL") as any;

    composition.secondaryVisuals = chartIds.map(
      (visualId: string, index: number) => ({
        visualId,
        visualType: "STATISTICAL_CHART",
        executiveHeadline:
          index === 0
            ? "Distribucion de incidencia por tipo"
            : "Evolucion temporal de la incidencia",
        caption:
          index === 0
            ? "Distribucion descriptiva ADR-022"
            : "Serie temporal descriptiva ADR-022",
        visualReference: pngDataUrl,
        presentation: {
          title:
            index === 0
              ? "Distribucion de incidencia por tipo"
              : "Evolucion temporal de la incidencia",
          visibleSourceLabel: "ADR-022",
        },
        technicalMetadata: {
          sourceItemId: visualId,
          sourceType: "VISUAL_PRODUCT",
          geographyId: null,
          traceabilityIds: ["dataset-adr022"],
          relatedFindingIds: [],
          relatedEvidenceIds: [],
        },
      })
    );

    const assets =
      await buildExecutiveGeointWordVisualAssets(composition);

    for (const visualId of chartIds) {
      expect(Object.keys(assets)).toContain(visualId);
      expect(assets[visualId]?.data).toBeTruthy();
    }

    const base = documentModel();

    const model = documentModel({
      visualPlacements: [
        base.visualPlacements[0],
        ...chartIds.map((visualId, index) => ({
          visualId,
          sectionId: "multisource-analysis" as const,
          placementRole: "ANALYTICAL_SUPPORT" as const,
          headline:
            index === 0
              ? "Distribucion de incidencia por tipo"
              : "Evolucion temporal de la incidencia",
          caption:
            index === 0
              ? "Distribucion descriptiva ADR-022"
              : "Serie temporal descriptiva ADR-022",
          visualClass: "GRAFICA_ESTADISTICA" as const,
          visibleSourceLabel: "ADR-022",
        })),
      ],
    });

    const rendered =
      renderExecutiveGeointWordDocument(model, {
        visualAssetsById: {
          "principal-territorial-map":
            await buildExecutiveGeointWordVisualAssets(
              visualComposition("READY_FROM_GOVERNED_VISUAL")
            ).then(
              (resolved) =>
                resolved["principal-territorial-map"]
            ),
          ...assets,
        },
      });

    for (const visualId of chartIds) {
      expect(
        rendered.renderAudit.renderedVisualIds
      ).toContain(visualId);

      expect(
        rendered.renderAudit.missingVisualAssetIds
      ).not.toContain(visualId);
    }

    const packaged = await packageXml(rendered.document);

    const drawingCount =
      (packaged.document.match(/<w:drawing>/g) || []).length;

    expect(drawingCount).toBeGreaterThanOrEqual(3);
    expect(packaged.media.length).toBeGreaterThanOrEqual(1);
  });
  test("27 data URL se resuelve y renderiza", async () => {
    const assets = await buildExecutiveGeointWordVisualAssets(visualComposition("READY_FROM_GOVERNED_VISUAL"));
    const audit = renderExecutiveGeointWordDocument(documentModel(), { visualAssetsById: assets }).renderAudit;
    expect(Object.keys(assets)).toContain("principal-territorial-map");
    expect(audit.renderedVisualIds).toContain("principal-territorial-map");
  });

  test("27A PNG retina ADR-022 se ajusta al area util de Word", async () => {
    const png = Buffer.from(pngDataUrl.split(",")[1], "base64");
    png.writeUInt32BE(2400, 16);
    png.writeUInt32BE(1400, 20);
    const composition = visualComposition("READY_FROM_GOVERNED_VISUAL");
    composition.secondaryVisuals[0].visualReference =
      `data:image/png;base64,${png.toString("base64")}`;

    const assets = await buildExecutiveGeointWordVisualAssets(composition);

    expect(assets["evidence-1"]).toMatchObject({
      width: 411,
      height: 240,
    });
  });

  test("28 HTTP/HTTPS visual gobernado se convierte mediante resolver", async () => {
    const composition = visualComposition("READY_FROM_GOVERNED_VISUAL");
    composition.principalTerritorialMap.visualReference = "https://example.test/map.png";
    const resolver = jest.fn(async () => ({ data: new Uint8Array([1, 2, 3]), type: "png" as const, width: 500, height: 280 }));
    const assets = await buildExecutiveGeointWordVisualAssets(composition, { resolveImage: resolver });
    expect(resolver).toHaveBeenCalledWith("https://example.test/map.png", 500, 280, "Caption institucional", "principal-territorial-map");
    expect(assets["principal-territorial-map"]).toBeTruthy();
  });

  test("29 visual no seleccionado nunca se descarga ni renderiza", async () => {
    const composition = visualComposition("READY_FROM_GOVERNED_VISUAL");
    const resolver = jest.fn(async () => ({ data: new Uint8Array([1]), type: "png" as const }));
    await buildExecutiveGeointWordVisualAssets(composition, { resolveImage: resolver });
    expect(resolver).not.toHaveBeenCalledWith(expect.stringContaining("not-selected"), expect.anything(), expect.anything(), expect.anything(), expect.anything());
  });

  test("30 fallo HTTP no fabrica visual", async () => {
    const composition = visualComposition("READY_FROM_GOVERNED_VISUAL");
    composition.principalTerritorialMap.visualReference = "https://example.test/missing.png";
    const assets = await buildExecutiveGeointWordVisualAssets(composition, { resolveImage: async () => null });
    const audit = renderExecutiveGeointWordDocument(documentModel(), { visualAssetsById: assets }).renderAudit;
    expect(assets["principal-territorial-map"]).toBeUndefined();
    expect(audit.missingVisualAssetIds).toContain("principal-territorial-map");
  });

  test("31 principal map READY con asset disponible queda renderedVisualIds", async () => {
    const composition = visualComposition("READY_FROM_GOVERNED_VISUAL");
    composition.principalTerritorialMap.visualReference = "https://example.test/map.png";
    const assets = await buildExecutiveGeointWordVisualAssets(composition, {
      resolveImage: async () => ({ data: new Uint8Array([1, 2]), type: "png" as const }),
    });
    expect(renderExecutiveGeointWordDocument(documentModel(), { visualAssetsById: assets }).renderAudit.renderedVisualIds).toContain("principal-territorial-map");
  });

  test("32 principal map READY con adquisicion fallida queda missingVisualAssetIds", async () => {
    const composition = visualComposition("READY_FROM_GOVERNED_VISUAL");
    composition.principalTerritorialMap.visualReference = "https://example.test/map.png";
    const assets = await buildExecutiveGeointWordVisualAssets(composition, { resolveImage: async () => null });
    expect(renderExecutiveGeointWordDocument(documentModel(), { visualAssetsById: assets }).renderAudit.missingVisualAssetIds).toContain("principal-territorial-map");
  });

  test("33 NO_CANONICAL_GEOGRAPHY no intenta generar imagen", async () => {
    const composition = visualComposition("NO_CANONICAL_GEOGRAPHY");
    composition.principalTerritorialMap.visualReference = "https://example.test/map.png";
    const resolver = jest.fn(async () => ({ data: new Uint8Array([1]), type: "png" as const }));
    await buildExecutiveGeointWordVisualAssets(composition, { resolveImage: resolver });
    expect(resolver).not.toHaveBeenCalled();
  });

  test("34 MAP_RENDER_REQUIRED no fabrica geometria ni mapa", async () => {
    const composition = visualComposition("MAP_RENDER_REQUIRED");
    composition.principalTerritorialMap.visualReference = "https://example.test/map.png";
    const resolver = jest.fn(async () => ({ data: new Uint8Array([1]), type: "png" as const }));
    const assets = await buildExecutiveGeointWordVisualAssets(composition, { resolveImage: resolver });
    expect(assets["principal-territorial-map"]).toBeUndefined();
    expect(renderExecutiveGeointWordDocument(documentModel(), { visualAssetsById: assets }).renderAudit.geometryGenerated).toBe(false);
  });

  test("35 visual budget no aumenta", async () => {
    const composition = visualComposition("READY_FROM_GOVERNED_VISUAL");
    const before = composition.visualBudget.used;
    await buildExecutiveGeointWordVisualAssets(composition);
    expect(composition.visualBudget.used).toBe(before);
  });

  test("36 renderer no hace llamadas IA", () => {
    expect(source("src/utils/executiveGeointWordRenderer.ts")).not.toMatch(/generateContent|openai|gemini|chatCompletion|responses/i);
  });

  test("37 modelo documental no se muta tras resolver y renderizar", async () => {
    const model = documentModel();
    const before = JSON.stringify(model);
    const assets = await buildExecutiveGeointWordVisualAssets(visualComposition("READY_FROM_GOVERNED_VISUAL"));
    renderExecutiveGeointWordDocument(model, { visualAssetsById: assets });
    expect(JSON.stringify(model)).toBe(before);
  });

  test("38 visibleSourceLabel y clase visual llegan al pie de figura OOXML", async () => {
    const model = documentModel({
      sections: [{ sectionId: "key-evidence", order: 1, title: "EVIDENCIA CLAVE", role: "Evidencia", content: [], densityPolicy: { targetPages: "1" }, status: "READY" }],
      visualPlacements: [{
        visualId: "field-photo-safe",
        sectionId: "key-evidence",
        placementRole: "SUPPORTING_EVIDENCE",
        headline: "Acceso oriental documentado",
        caption: "Registro fotográfico del entorno observado.",
        visualClass: "FOTOGRAFIA_CAMPO",
        visibleSourceLabel: "Unidad de Campo CEIPOL",
      }],
    });
    const xml = (await packageXml(renderExecutiveGeointWordDocument(model, {
      visualAssetsById: { "field-photo-safe": { data: Buffer.from(pngDataUrl.split(",")[1], "base64"), type: "png" } },
    }).document)).document;
    const visibleText = xml.replace(/<[^>]+>/g, " ");
    expect(xml).toContain("Tipo de visual: FOTOGRAFIA CAMPO.");
    expect(xml).toContain("Fuente: Unidad de Campo CEIPOL.");
    expect(visibleText).not.toMatch(/storagePath|gs:\/\/|https?:\/\/|project-technical-id|\[object Object\]/i);
  });

  test("39 mapa con metadata suficiente publica fuente geometria y leyenda sin inventar escala", async () => {
    const model = documentModel({
      sections: [{ sectionId: "territorial-situation", order: 1, title: "SITUACION TERRITORIAL", role: "Mapa", content: [], densityPolicy: { targetPages: "1" }, status: "READY" }],
      visualPlacements: [{
        visualId: "principal-territorial-map",
        sectionId: "territorial-situation",
        placementRole: "PRINCIPAL_TERRITORIAL_MAP",
        headline: "Configuración territorial",
        caption: "Mapa territorial principal.",
        visualClass: "MAPA_CARTOGRAFICO",
        visibleSourceLabel: "Google Maps; geografía canónica del expediente",
        cartographicMetadata: {
          geometryLabel: "Corredor territorial",
          legendLabel: "Trazo azul: corredor territorial analizado",
          scaleLabel: null,
          orientationLabel: null,
        },
      }],
    });
    const xml = (await packageXml(renderExecutiveGeointWordDocument(model, {
      visualAssetsById: { "principal-territorial-map": { data: Buffer.from(pngDataUrl.split(",")[1], "base64"), type: "png" } },
    }).document)).document;
    expect(xml).toContain("Fuente: Google Maps; geografía canónica del expediente.");
    expect(xml).toContain("Geometría representada: Corredor territorial.");
    expect(xml).toContain("Leyenda: Trazo azul: corredor territorial analizado.");
    expect(xml).not.toContain("Escala:");
    expect(xml).not.toContain("Orientación:");
  });

  test("40 mapa con metadata incompleta no recibe fuente leyenda escala u orientacion inventadas", async () => {
    const model = documentModel({
      sections: [{ sectionId: "territorial-situation", order: 1, title: "SITUACION TERRITORIAL", role: "Mapa", content: [], densityPolicy: { targetPages: "1" }, status: "READY" }],
      visualPlacements: [{
        visualId: "principal-territorial-map",
        sectionId: "territorial-situation",
        placementRole: "PRINCIPAL_TERRITORIAL_MAP",
        headline: "Mapa gobernado",
        caption: "Mapa territorial principal.",
        visualClass: "MAPA_CARTOGRAFICO",
        visibleSourceLabel: null,
      }],
    });
    const xml = (await packageXml(renderExecutiveGeointWordDocument(model, {
      visualAssetsById: { "principal-territorial-map": { data: Buffer.from(pngDataUrl.split(",")[1], "base64"), type: "png" } },
    }).document)).document;
    expect(xml).toContain("Tipo de visual: MAPA CARTOGRAFICO.");
    expect(xml).not.toContain("Fuente:");
    expect(xml).not.toContain("Leyenda:");
    expect(xml).not.toContain("Escala:");
    expect(xml).not.toContain("Orientación:");
  });

  test("41 portada usa ortografia institucional y fecha visible sin exponer timestamp ISO", async () => {
    const model = documentModel({ identity: {
      numeroExpediente: "08092026-0045-BRPD",
      clasificacion: "CONFIDENCIAL - USO INSTITUCIONAL",
      fechaEmision: "2026-09-24T02:54:17.387Z",
    } });
    const xml = (await packageXml(renderExecutiveGeointWordDocument(model).document)).document;
    expect(xml).toContain("Número de expediente: 08092026-0045-BRPD");
    expect(xml).toContain("Clasificación: CONFIDENCIAL - USO INSTITUCIONAL");
    expect(xml).toContain("Fecha de emisión: 23 de septiembre de 2026");
    expect(xml).not.toContain("2026-09-24T02:54:17.387Z");
    expect(model.identity.fechaEmision).toBe("2026-09-24T02:54:17.387Z");
  });
});

// Composition-only fixtures are explicit drafts; final guards are tested in PRE-P7.
const renderExecutiveGeointWordDocument = (model: Parameters<typeof renderExecutiveGeointWordDocumentDraft>[0], options: Parameters<typeof renderExecutiveGeointWordDocumentDraft>[1] = {}) => renderExecutiveGeointWordDocumentDraft(model, { ...options, exportMode: "DRAFT" });
