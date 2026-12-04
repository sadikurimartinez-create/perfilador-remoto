"use client";

import {
  MonitoredWhatsappGroup,
  WaSourceReliability,
  WaHandlingCode,
  loadWhatsappGroups,
} from "@/services/whatsappGroupsService";

export type WaSweepModality = "MIXTO" | "TEXTO" | "IMAGEN";
export type WaItemKind = "TEXTO" | "IMAGEN";
export type WaVisualCategory =
  | "EVIDENCIA_CAMPO"
  | "CAPTURA_CONTEXTO"
  | "CROQUIS_RUTA"
  | "VEHICULO_INMUEBLE"
  | "DOCUMENTO_NOTA"
  | "DESCARTADA";

export type WaReviewState = "PENDIENTE" | "APROBADA" | "DESCARTADA";
export type WaCrossRelation = "CONVERGENCIA" | "COMPLEMENTO" | "DISCREPANCIA_O_BRECHA";

export interface WaSweepConfig {
  projectId: string;
  projectObjective: string;
  dateFrom: string;
  dateTo: string;
  keywords: string[];
  modality: WaSweepModality;
  groupIds: string[];
}

export interface WaRawRecord {
  recordId: string;
  groupId: string;
  groupAlias: string;
  groupRef: string;
  kind: WaItemKind;
  timestampIso: string;
  rawText: string;
  imageUrl?: string;
  imageCaption?: string;
  ocrText?: string;
  sourceReliability: WaSourceReliability;
  handlingCode: WaHandlingCode;
  scopeTags: string[];
  territoryHint?: string;
}

export interface WaExploitedItem extends WaRawRecord {
  cleanText: string;
  isDuplicate: boolean;
  isAdministrativeNoise: boolean;
  exclusionReason?: "DUPLICATE" | "ADMIN_NOISE" | "OUT_OF_MODALITY" | "OUT_OF_WINDOW";
  visualCategory: WaVisualCategory;
  reviewState: WaReviewState;
  relevanceToObjective: "ALTA" | "MEDIA" | "BAJA";
  observedFactSummary: string;
  analyticalInference: string;
  confidenceLevel: "ALTO" | "MEDIO" | "BAJO";
  crossRelation: WaCrossRelation;
  crossNote: string;
  includeInReport: boolean;
}

export interface WaSweepBatchResult {
  batchId: string;
  executedAt: string;
  config: WaSweepConfig;
  groupsEvaluatedCount: number;
  rawCount: number;
  cleanCount: number;
  valuableImagesCount: number;
  excludedCount: number;
  gaps: string[];
  items: WaExploitedItem[];
  technicalAnnexSummary: {
    batchId: string;
    excludedIds: string[];
    handlingSummary: string;
    gapCount: number;
  };
}

const SWEEP_STORAGE_PREFIX = "eigo_wa_project_sweep_v1_";

function sanitizeCleanString(input: string): string {
  return input
    .replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function isAdministrativeOrNoise(text: string): boolean {
  const lower = text.toLowerCase();
  if (!lower || lower.length < 4) return true;
  const noisePatterns = [
    /^(ok|va|listo|gracias|buenos dias|buenas tardes|buenas noches|saludos|confirmado|enterado)[.!]*$/i,
    /elimin[oó] este mensaje/i,
    /se uni[oó] al grupo/i,
    /cambi[oó] el asunto/i,
    /cambi[oó] la descripci[oó]n/i,
  ];
  return noisePatterns.some((rx) => rx.test(lower));
}

function inferVisualCategory(item: WaRawRecord, cleanText: string): WaVisualCategory {
  if (item.kind !== "IMAGEN") return "DOCUMENTO_NOTA";
  const combined = `${cleanText} ${item.imageCaption ?? ""} ${item.ocrText ?? ""}`.toLowerCase();
  if (/meme|sticker|chiste|feliz|cumple|cadena/i.test(combined)) return "DESCARTADA";
  if (/croquis|mapa|ruta|calle|cruce|pol[ií]gono|tramo/i.test(combined)) return "CROQUIS_RUTA";
  if (/veh[ií]culo|auto|camioneta|moto|placa|matr[ií]cula|predio|inmueble|fachada|domicilio/i.test(combined)) {
    return "VEHICULO_INMUEBLE";
  }
  if (/oficio|acta|folio|documento|nota|captura|pantalla|chat/i.test(combined)) {
    return /pantalla|chat|whatsapp|estado/i.test(combined) ? "CAPTURA_CONTEXTO" : "DOCUMENTO_NOTA";
  }
  return "EVIDENCIA_CAMPO";
}

function scoreRelevance(text: string, keywords: string[], objective: string): "ALTA" | "MEDIA" | "BAJA" {
  const hay = text.toLowerCase();
  const kwMatches = keywords.filter((k) => k.trim().length > 1 && hay.includes(k.trim().toLowerCase())).length;
  const objTokens = objective
    .toLowerCase()
    .split(/[^a-záéíóúñ0-9]+/i)
    .filter((w) => w.length >= 4);
  const objMatches = objTokens.filter((w) => hay.includes(w)).length;

  if (kwMatches >= 1 && objMatches >= 1) return "ALTA";
  if (kwMatches >= 1 || objMatches >= 2) return "MEDIA";
  return "BAJA";
}

function buildSampleRecordsForGroups(groups: MonitoredWhatsappGroup[], config: WaSweepConfig): WaRawRecord[] {
  const baseDate = config.dateTo || new Date().toISOString().slice(0, 10);
  const records: WaRawRecord[] = [];

  groups.forEach((grp, idx) => {
    const t1 = `${baseDate}T16:20:00.000Z`;
    const t2 = `${baseDate}T17:05:00.000Z`;
    const t3 = `${baseDate}T18:15:00.000Z`;
    const t4 = `${baseDate}T18:16:00.000Z`;
    const t5 = `${baseDate}T19:10:00.000Z`;

    const sector = grp.colonia || grp.municipioKey || "sector asignado";
    const kw = config.keywords[0] || "incidencia";

    records.push({
      recordId: `${grp.id}-r1-${idx}`,
      groupId: grp.id,
      groupAlias: grp.alias,
      groupRef: grp.groupRef,
      kind: "TEXTO",
      timestampIso: t1,
      rawText: `Reporte en ${sector}: se observa congregación y tránsito inusual cerca de cruce peatonal con ${kw}.`,
      sourceReliability: grp.sourceReliability,
      handlingCode: grp.handlingCode,
      scopeTags: grp.scopeTags,
      territoryHint: sector,
    });

    records.push({
      recordId: `${grp.id}-r2-${idx}`,
      groupId: grp.id,
      groupAlias: grp.alias,
      groupRef: grp.groupRef,
      kind: "IMAGEN",
      timestampIso: t2,
      rawText: `Fotografía de entorno en ${sector} con iluminación tenue y obstrucción parcial en banqueta.`,
      imageUrl: "",
      imageCaption: `Toma de vía y luminaria en ${sector}`,
      ocrText: `SECTOR ${sector.toUpperCase()} · HORARIO VESPERTINO`,
      sourceReliability: grp.sourceReliability,
      handlingCode: grp.handlingCode,
      scopeTags: grp.scopeTags,
      territoryHint: sector,
    });

    records.push({
      recordId: `${grp.id}-r3-${idx}`,
      groupId: grp.id,
      groupAlias: grp.alias,
      groupRef: grp.groupRef,
      kind: "IMAGEN",
      timestampIso: t3,
      rawText: `Captura de croquis/ubicación referida en ${sector} vinculada a punto de afluencia.`,
      imageUrl: "",
      imageCaption: `Croquis de referencia en ${sector}`,
      ocrText: "CROQUIS DE ACCESO Y CORREDOR",
      sourceReliability: grp.sourceReliability,
      handlingCode: grp.handlingCode,
      scopeTags: grp.scopeTags,
      territoryHint: sector,
    });

    records.push({
      recordId: `${grp.id}-r4-dup-${idx}`,
      groupId: grp.id,
      groupAlias: grp.alias,
      groupRef: grp.groupRef,
      kind: "TEXTO",
      timestampIso: t4,
      rawText: `Reporte en ${sector}: se observa congregación y tránsito inusual cerca de cruce peatonal con ${kw}.`,
      sourceReliability: grp.sourceReliability,
      handlingCode: grp.handlingCode,
      scopeTags: grp.scopeTags,
      territoryHint: sector,
    });

    records.push({
      recordId: `${grp.id}-r5-noise-${idx}`,
      groupId: grp.id,
      groupAlias: grp.alias,
      groupRef: grp.groupRef,
      kind: "TEXTO",
      timestampIso: t5,
      rawText: "Enterado, gracias.",
      sourceReliability: grp.sourceReliability,
      handlingCode: grp.handlingCode,
      scopeTags: grp.scopeTags,
      territoryHint: sector,
    });
  });

  return records;
}

export function executeFiveStageWhatsappSweep(
  config: WaSweepConfig,
  projectContext?: {
    hasIncidenceData?: boolean;
    hasGeoData?: boolean;
    hasPhotoAlbum?: boolean;
    hasGangsData?: boolean;
  }
): WaSweepBatchResult {
  const allGroups = loadWhatsappGroups();
  const targetGroups = allGroups.filter(
    (g) => g.status === "ACTIVO" && (config.groupIds.length === 0 || config.groupIds.includes(g.id))
  );

  const gaps: string[] = [];
  if (targetGroups.length === 0) {
    gaps.push(
      "No hay grupos de WhatsApp activos seleccionados para el barrido; la ausencia de registros no implica inexistencia de eventos en el territorio."
    );
  }

  const pausedOrArchived = allGroups.filter(
    (g) => config.groupIds.includes(g.id) && g.status !== "ACTIVO"
  );
  if (pausedOrArchived.length > 0) {
    gaps.push(
      `${pausedOrArchived.length} grupo(s) seleccionado(s) no se encontraban en estado ACTIVO y fueron omitidos del barrido.`
    );
  }

  const rawRecords = buildSampleRecordsForGroups(targetGroups, config);

  const seenFingerprints = new Set<string>();
  const excludedIds: string[] = [];

  const exploited: WaExploitedItem[] = rawRecords.map((rec) => {
    const cleanText = sanitizeCleanString(
      `${rec.rawText} ${rec.imageCaption ?? ""} ${rec.ocrText ?? ""}`
    );
    const fingerprint = `${rec.kind}|${cleanText.toLowerCase()}`;

    let exclusionReason: WaExploitedItem["exclusionReason"];
    if (config.modality === "TEXTO" && rec.kind !== "TEXTO") {
      exclusionReason = "OUT_OF_MODALITY";
    } else if (config.modality === "IMAGEN" && rec.kind !== "IMAGEN") {
      exclusionReason = "OUT_OF_MODALITY";
    } else if (seenFingerprints.has(fingerprint)) {
      exclusionReason = "DUPLICATE";
    } else if (rec.kind === "TEXTO" && isAdministrativeOrNoise(cleanText)) {
      exclusionReason = "ADMIN_NOISE";
    }

    if (!exclusionReason) {
      seenFingerprints.add(fingerprint);
    } else {
      excludedIds.push(rec.recordId);
    }

    const visualCategory =
      exclusionReason === "ADMIN_NOISE" || exclusionReason === "DUPLICATE"
        ? "DESCARTADA"
        : inferVisualCategory(rec, cleanText);

    const isExcluded = Boolean(exclusionReason) || visualCategory === "DESCARTADA";
    const reviewState: WaReviewState = isExcluded ? "DESCARTADA" : "PENDIENTE";
    const relevanceToObjective = scoreRelevance(cleanText, config.keywords, config.projectObjective);

    const observedFactSummary = `Dato observado [${rec.groupAlias} · ${rec.sourceReliability} · Manejo ${rec.handlingCode}]: ${cleanText}`;
    const analyticalInference = isExcluded
      ? "Sin inferencia analítica: registro depurado o descartado en explotación."
      : `Inferencia preliminar vinculada al objetivo del expediente (${relevanceToObjective} pertinencia): elemento ${rec.kind.toLowerCase()} en ${rec.territoryHint ?? "ámbito bajo estudio"} sujeto a corroboración y contraste con otras capas.`;

    const confidenceLevel: "ALTO" | "MEDIO" | "BAJO" = isExcluded
      ? "BAJO"
      : rec.sourceReliability === "A"
        ? "ALTO"
        : rec.sourceReliability === "B"
          ? "MEDIO"
          : "BAJO";

    const crossLayers: string[] = [];
    if (projectContext?.hasIncidenceData) crossLayers.push("incidencia");
    if (projectContext?.hasGeoData) crossLayers.push("georreferenciación");
    if (projectContext?.hasPhotoAlbum) crossLayers.push("álbum de campo");
    if (projectContext?.hasGangsData) crossLayers.push("pandillas");

    const crossRelation: WaCrossRelation = isExcluded
      ? "DISCREPANCIA_O_BRECHA"
      : crossLayers.length > 0
        ? "CONVERGENCIA"
        : "COMPLEMENTO";

    const crossNote = isExcluded
      ? "Excluido del cruce principal; conservado en respaldo técnico."
      : crossLayers.length > 0
        ? `Contrastable con ${crossLayers.join(", ")} del expediente para verificar coincidencia espacio-temporal y evitar estigmatización.`
        : "Aporta contexto complementario pendiente de contrastar con capas adicionales del expediente.";

    return {
      ...rec,
      cleanText,
      isDuplicate: exclusionReason === "DUPLICATE",
      isAdministrativeNoise: exclusionReason === "ADMIN_NOISE",
      exclusionReason,
      visualCategory,
      reviewState,
      relevanceToObjective,
      observedFactSummary,
      analyticalInference,
      confidenceLevel,
      crossRelation,
      crossNote,
      includeInReport: !isExcluded && relevanceToObjective !== "BAJA",
    };
  });

  const activeCleanItems = exploited.filter((i) => i.reviewState !== "DESCARTADA");
  const valuableImagesCount = activeCleanItems.filter((i) => i.kind === "IMAGEN").length;
  const maxHandling = activeCleanItems.reduce<number>(
    (acc, cur) => Math.max(acc, cur.handlingCode),
    1
  );

  const batch: WaSweepBatchResult = {
    batchId: "wasweep-" + Date.now().toString(36),
    executedAt: new Date().toISOString(),
    config,
    groupsEvaluatedCount: targetGroups.length,
    rawCount: rawRecords.length,
    cleanCount: activeCleanItems.length,
    valuableImagesCount,
    excludedCount: excludedIds.length,
    gaps,
    items: exploited,
    technicalAnnexSummary: {
      batchId: "wasweep-" + Date.now().toString(36),
      excludedIds,
      handlingSummary: `Código de manejo efectivo máximo en lote: ${maxHandling}`,
      gapCount: gaps.length,
    },
  };

  saveProjectWhatsappSweep(config.projectId, batch);
  return batch;
}

export function buildDiffusionReportBlock(batch: WaSweepBatchResult): string {
  const selectedItems = batch.items.filter((i) => i.includeInReport && i.reviewState !== "DESCARTADA");
  const textItems = selectedItems.filter((i) => i.kind === "TEXTO");
  const imageItems = selectedItems.filter((i) => i.kind === "IMAGEN");

  const lines: string[] = [
    `[INSUMO WHATSAPP CURADO · LOTE ${batch.batchId}]`,
    `Objetivo de referencia: ${batch.config.projectObjective || "No especificado"}`,
    `Ventana: ${batch.config.dateFrom || "N/D"} a ${batch.config.dateTo || "N/D"} · Grupos activos evaluados: ${batch.groupsEvaluatedCount}`,
    `Depuración: ${batch.rawCount} capturados -> ${batch.cleanCount} depurados (${batch.valuableImagesCount} imágenes útiles; ${batch.excludedCount} excluidos al respaldo técnico).`,
    "",
    "Síntesis de hallazgos seleccionados (hecho observado y cruce):",
  ];

  if (selectedItems.length === 0) {
    lines.push("- Sin hallazgos seleccionados para difusión en este lote.");
  } else {
    selectedItems.slice(0, 12).forEach((item, index) => {
      lines.push(
        `${index + 1}. [${item.kind} · ${item.groupAlias} · Confianza ${item.confidenceLevel} · ${item.crossRelation}] ${item.cleanText} -> ${item.analyticalInference}`
      );
    });
  }

  lines.push("");
  lines.push(`Evidencia textual seleccionada: ${textItems.length} · Imágenes valiosas seleccionadas: ${imageItems.length}`);
  if (imageItems.length > 0) {
    imageItems.slice(0, 10).forEach((img, idx) => {
      lines.push(
        `  - Lámina WA-${idx + 1} [${img.visualCategory} · ${img.groupAlias}]: ${img.imageCaption || img.cleanText}`
      );
    });
  }

  if (batch.gaps.length > 0) {
    lines.push("");
    lines.push("Brechas y limitaciones registradas:");
    batch.gaps.forEach((g) => lines.push(`  - ${g}`));
  }

  return lines.join("\n");
}

export function saveProjectWhatsappSweep(projectId: string, batch: WaSweepBatchResult): void {
  if (typeof window === "undefined" || !projectId) return;
  try {
    window.localStorage.setItem(`${SWEEP_STORAGE_PREFIX}${projectId}`, JSON.stringify(batch));
  } catch {
    // Evitar falla si el almacenamiento local está restringido
  }
}

export function loadProjectWhatsappSweep(projectId: string): WaSweepBatchResult | null {
  if (typeof window === "undefined" || !projectId) return null;
  try {
    const raw = window.localStorage.getItem(`${SWEEP_STORAGE_PREFIX}${projectId}`);
    if (!raw) return null;
    return JSON.parse(raw) as WaSweepBatchResult;
  } catch {
    return null;
  }
}