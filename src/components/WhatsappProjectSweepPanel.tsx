"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  MonitoredWhatsappGroup,
} from "@/services/whatsappGroupsService";
import {
  WaSweepBatchResult,
  WaSweepModality,
  WaVisualCategory,
  WaReviewState,
  WaExploitedItem,
  buildDiffusionReportBlock,
  saveProjectWhatsappSweep,
} from "@/services/whatsappSweepWorkflowService";

interface Props {
  projectId: string;
  project: any;
  onAppendToAnalysis?: (text: string) => void;
  hasIncidenceData?: boolean;
  hasGeoData?: boolean;
  hasPhotoAlbum?: boolean;
  hasGangsData?: boolean;
}

type StageKey = "recopilacion" | "explotacion" | "analisis" | "cruce" | "difusion";

const STAGE_TABS: { key: StageKey; label: string }[] = [
  { key: "recopilacion", label: "1. Recopilación" },
  { key: "explotacion", label: "2. Explotación (Texto e Imágenes)" },
  { key: "analisis", label: "3. Análisis" },
  { key: "cruce", label: "4. Cruce e integración" },
  { key: "difusion", label: "5. Difusión al informe" },
];

const VISUAL_CATEGORIES: WaVisualCategory[] = [
  "EVIDENCIA_CAMPO",
  "CAPTURA_CONTEXTO",
  "CROQUIS_RUTA",
  "VEHICULO_INMUEBLE",
  "DOCUMENTO_NOTA",
  "DESCARTADA",
];

const PAGE_SIZE_ITEMS = 6;

export const WhatsappProjectSweepPanel: React.FC<Props> = ({
  projectId,
  project,
  onAppendToAnalysis,
}) => {
  const [stage, setStage] = useState<StageKey>("recopilacion");
  const [groups, setGroups] = useState<MonitoredWhatsappGroup[]>([]);
  const [selectedGroupIds, setSelectedGroupIds] = useState<string[]>([]);

  const defaultObjective =
    project?.objetivo || project?.objective || project?.descripcion || project?.description || "";
  const todayStr = new Date().toISOString().slice(0, 10);

  const [objective, setObjective] = useState<string>(defaultObjective);
  const [dateFrom, setDateFrom] = useState<string>(todayStr);
  const [dateTo, setDateTo] = useState<string>(todayStr);
  const [keywordsText, setKeywordsText] = useState<string>("incidencia, corredor, vía");
  const [modality, setModality] = useState<WaSweepModality>("MIXTO");

  const [batch, setBatch] = useState<WaSweepBatchResult | null>(null);
  const [kindFilter, setKindFilter] = useState<"ALL" | "TEXTO" | "IMAGEN">("ALL");
  const [reviewFilter, setReviewFilter] = useState<"ALL" | WaReviewState>("ALL");
  const [pageIndex, setPageIndex] = useState<number>(0);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);

  useEffect(() => {
    let active = true;
    fetch('/api/whatsapp-grupos', {credentials:'same-origin',cache:'no-store'})
      .then(async response => {
        if (!response.ok) throw Error(response.status === 403 ? 'WA_ACCESS_DENIED' : 'WA_CATALOG_UNAVAILABLE');
        return response.json();
      })
      .then(result => {
        if (!active) return;
        const current = Array.isArray(result.groups) ? result.groups as MonitoredWhatsappGroup[] : [];
        setGroups(current);
        setSelectedGroupIds(current.filter(group => group.status === 'ACTIVO').map(group => group.id));
        if (!current.length) setStatusMsg('No hay grupos autorizados en el catálogo operativo. Revisa el colector y el alta de grupos; un lote vacío no acredita ausencia de hechos.');
      })
      .catch(error => { if (active) setStatusMsg(error instanceof Error && error.message === 'WA_ACCESS_DENIED'
        ? 'La sincronización operativa requiere permiso de administración. Puedes consultar los reportes disponibles en la curación institucional V1.'
        : 'No se pudo leer el catálogo del colector. Comprueba la conexión y vuelve a cargar; no se ejecutó ningún barrido.'); });
    return () => { active = false; };
  }, [projectId]);

  useEffect(() => {
    if (!objective && defaultObjective) {
      setObjective(defaultObjective);
    }
  }, [defaultObjective, objective]);

  const toggleGroupSelection = (id: string) => {
    setSelectedGroupIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleRunSweep = async () => {
    const selected = groups.filter(group => group.status === 'ACTIVO' && selectedGroupIds.includes(group.id));
    if (!selected.length) {setStatusMsg('Selecciona al menos un grupo activo del catálogo operativo. No se inició ninguna captura.');return;}
    setSyncing(true);
    setStatusMsg(null);
    try {
      const response = await fetch('/api/whatsapp-grupos/sync', {method:'POST',credentials:'same-origin',cache:'no-store',
        headers:{'Content-Type':'application/json'},body:JSON.stringify({requestId:crypto.randomUUID(),groupIds:selected.map(group=>group.id)})});
      if (!response.ok) throw Error(response.status === 403 ? 'WA_ACCESS_DENIED' : 'WA_SYNC_UNAVAILABLE');
      const result = await response.json();
      if (!Array.isArray(result.jobs)) throw Error('WA_SYNC_UNAVAILABLE');
      setStatusMsg(result.jobs.length > 0
        ? `${result.jobs.length} barrido(s) operativo(s) encolado(s). La captura y depuración aún no han terminado. Consulta los resultados mediante la curación institucional V1 con un encargo confirmado.`
        : 'El colector no encoló barridos para los grupos seleccionados. Comprueba que siguen activos; no se ha acreditado ausencia de reportes.');
    } catch (error) {
      setStatusMsg(error instanceof Error && error.message === 'WA_ACCESS_DENIED'
        ? 'Tu sesión no puede iniciar barridos operativos. Solicita el permiso de administración y consulta los reportes desde la curación institucional V1.'
        : 'No se pudo iniciar el barrido en el colector. No se capturaron datos en esta operación; revisa la conexión o el estado del servicio.');
    } finally { setSyncing(false); }
  };

  const mutateBatchItems = (updater: (item: WaExploitedItem) => WaExploitedItem) => {
    if (!batch) return;
    const updatedItems = batch.items.map(updater);
    const activeClean = updatedItems.filter((i) => i.reviewState !== "DESCARTADA");
    const valuableImagesCount = activeClean.filter((i) => i.kind === "IMAGEN").length;
    const excludedIds = updatedItems
      .filter((i) => i.reviewState === "DESCARTADA")
      .map((i) => i.recordId);

    const nextBatch: WaSweepBatchResult = {
      ...batch,
      cleanCount: activeClean.length,
      valuableImagesCount,
      excludedCount: excludedIds.length,
      items: updatedItems,
      technicalAnnexSummary: {
        ...batch.technicalAnnexSummary,
        excludedIds,
      },
    };

    setBatch(nextBatch);
    saveProjectWhatsappSweep(projectId, nextBatch);
  };

  const handleSetReviewState = (recordId: string, reviewState: WaReviewState) => {
    mutateBatchItems((item) => {
      if (item.recordId !== recordId) return item;
      return {
        ...item,
        reviewState,
        includeInReport: reviewState === "APROBADA" ? true : reviewState === "DESCARTADA" ? false : item.includeInReport,
      };
    });
  };

  const handleSetVisualCategory = (recordId: string, visualCategory: WaVisualCategory) => {
    mutateBatchItems((item) => {
      if (item.recordId !== recordId) return item;
      const discarded = visualCategory === "DESCARTADA";
      return {
        ...item,
        visualCategory,
        reviewState: discarded ? "DESCARTADA" : item.reviewState === "DESCARTADA" ? "PENDIENTE" : item.reviewState,
        includeInReport: discarded ? false : item.includeInReport,
      };
    });
  };

  const handleToggleIncludeInReport = (recordId: string) => {
    mutateBatchItems((item) => {
      if (item.recordId !== recordId || item.reviewState === "DESCARTADA") return item;
      return {
        ...item,
        includeInReport: !item.includeInReport,
      };
    });
  };

  const filteredItems = useMemo(() => {
    if (!batch) return [];
    return batch.items.filter((item) => {
      if (kindFilter !== "ALL" && item.kind !== kindFilter) return false;
      if (reviewFilter !== "ALL" && item.reviewState !== reviewFilter) return false;
      return true;
    });
  }, [batch, kindFilter, reviewFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredItems.length / PAGE_SIZE_ITEMS));
  const safePage = Math.min(pageIndex, totalPages - 1);
  const pagedItems = useMemo(
    () => filteredItems.slice(safePage * PAGE_SIZE_ITEMS, (safePage + 1) * PAGE_SIZE_ITEMS),
    [filteredItems, safePage]
  );

  const selectedForReportCount = useMemo(
    () => (batch ? batch.items.filter((i) => i.includeInReport && i.reviewState !== "DESCARTADA").length : 0),
    [batch]
  );

  const diffusionPreview = useMemo(() => {
    if (!batch) return "";
    return buildDiffusionReportBlock(batch);
  }, [batch]);

  const handleSendToReport = () => {
    if (!batch || !onAppendToAnalysis) return;
    onAppendToAnalysis(diffusionPreview);
    setStatusMsg("Bloque curado de WhatsApp integrado al análisis/informe del expediente.");
  };

  return (
    <section
      aria-label="Módulo independiente de barridos y resultados de WhatsApp"
      className="rounded-2xl border border-slate-300 bg-white p-5 shadow-sm dark:border-slate-700 dark:bg-slate-900"
    >
      <div className="flex flex-col justify-between gap-3 border-b border-slate-200 pb-4 dark:border-slate-800 md:flex-row md:items-center">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-sky-700 dark:text-sky-400">
            Módulo Independiente · Barridos y Resultados WhatsApp
          </p>
          <h3 className="mt-1 text-lg font-bold text-slate-900 dark:text-slate-100">
            Proceso Curado de WhatsApp (Recopilación, Explotación, Análisis, Cruce y Difusión)
          </h3>
          <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
            Solicita la sincronización del colector autorizado. La evaluación, el vínculo al encargo y la emisión gobernada se realizan en Grupos WhatsApp · curación institucional V1.
          </p>
        </div>
        <Link
          href="/whatsapp-grupos"
          className="inline-flex items-center justify-center rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-800"
        >
          Administrar grupos (Whatsapp Grupos)
        </Link>
      </div>

      {statusMsg && (
        <div
          role="status"
          className="mt-4 rounded-xl border border-sky-500/40 bg-sky-500/10 px-4 py-2.5 text-xs font-medium text-sky-900 dark:text-sky-200"
        >
          {statusMsg}
        </div>
      )}

      {/* Navegación de las 5 etapas */}
      <div className="mt-4 flex flex-wrap gap-2">
        {STAGE_TABS.map((t) => {
          const isCurrent = stage === t.key;
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => setStage(t.key)}
              className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                isCurrent
                  ? "border-sky-600 bg-sky-600 text-white"
                  : "border-slate-300 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300 dark:hover:bg-slate-800"
              }`}
            >
              {t.label}
            </button>
          );
        })}
      </div>

      {/* ETAPA 1: RECOPILACIÓN */}
      {stage === "recopilacion" && (
        <div className="mt-5 space-y-4">
          <p className="text-xs text-amber-700 dark:text-amber-300">Las fechas, modalidad y palabras clave de esta vista local no se envían al colector. La consulta institucional aplica el encargo confirmado. Una solicitud encolada no equivale a mensajes capturados.</p>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <div>
              <label className="block text-xs font-semibold uppercase text-slate-600 dark:text-slate-300">
                Fecha inicio
              </label>
              <input
                type="date"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold uppercase text-slate-600 dark:text-slate-300">
                Fecha fin
              </label>
              <input
                type="date"
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold uppercase text-slate-600 dark:text-slate-300">
                Modalidad de barrido
              </label>
              <select
                value={modality}
                onChange={(e) => setModality(e.target.value as WaSweepModality)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              >
                <option value="MIXTO">Texto + Imágenes</option>
                <option value="TEXTO">Solo Texto</option>
                <option value="IMAGEN">Solo Imágenes</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold uppercase text-slate-600 dark:text-slate-300">
                Objetivo / Requerimiento de referencia del expediente
              </label>
              <input
                type="text"
                value={objective}
                onChange={(e) => setObjective(e.target.value)}
                placeholder="Objetivo del análisis del expediente"
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold uppercase text-slate-600 dark:text-slate-300">
                Criterios / Palabras clave (separadas por coma)
              </label>
              <input
                type="text"
                value={keywordsText}
                onChange={(e) => setKeywordsText(e.target.value)}
                placeholder="Ej. luminaria, cruce, vehículo"
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>
          </div>

          <div>
            <p className="text-xs font-semibold uppercase text-slate-600 dark:text-slate-300">
              Grupos registrados para barrido ({selectedGroupIds.length} seleccionados)
            </p>
            <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {groups.map((grp) => {
                const checked = selectedGroupIds.includes(grp.id);
                return (
                  <label
                    key={grp.id}
                    className={`flex items-center justify-between rounded-xl border p-3 text-xs ${
                      checked
                        ? "border-sky-500 bg-sky-50/50 dark:border-sky-400 dark:bg-sky-950/25"
                        : "border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-950/50"
                    }`}
                  >
                    <span className="flex items-center gap-2 font-semibold text-slate-800 dark:text-slate-200">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleGroupSelection(grp.id)}
                      />
                      <span>{grp.alias}</span>
                    </span>
                    <span className="rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-bold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                      {grp.status}
                    </span>
                  </label>
                );
              })}
            </div>
          </div>

          <div className="flex justify-end pt-2">
            <button
              type="button"
              onClick={handleRunSweep}
              disabled={syncing || selectedGroupIds.length===0}
              className="rounded-lg bg-sky-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-sky-700 disabled:opacity-50"
            >
              {syncing?'Solicitando barrido…':'Solicitar barrido al colector'}
            </button>
          </div>
        </div>
      )}

      {/* Sin resultados aún */}
      {stage !== "recopilacion" && !batch && (
        <div className="mt-5 rounded-xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400">
          Esta vista local no recibe el historial del colector. Consulta los resultados en <a href="#perfilador-wa5-v1" className="underline">Grupos WhatsApp · curación institucional V1</a> con un encargo confirmado.
        </div>
      )}

      {/* ETAPA 2: EXPLOTACIÓN */}
      {stage === "explotacion" && batch && (
        <div className="mt-5 space-y-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/60">
              <p className="text-[11px] font-semibold uppercase text-slate-500">Capturados</p>
              <p className="mt-1 text-lg font-bold">{batch.rawCount}</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/60">
              <p className="text-[11px] font-semibold uppercase text-slate-500">Depurados útiles</p>
              <p className="mt-1 text-lg font-bold text-emerald-700 dark:text-emerald-400">{batch.cleanCount}</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/60">
              <p className="text-[11px] font-semibold uppercase text-slate-500">Imágenes valiosas</p>
              <p className="mt-1 text-lg font-bold text-sky-700 dark:text-sky-400">{batch.valuableImagesCount}</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/60">
              <p className="text-[11px] font-semibold uppercase text-slate-500">Excluidos / Ruido</p>
              <p className="mt-1 text-lg font-bold text-amber-700 dark:text-amber-400">{batch.excludedCount}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-2">
              <select
                value={kindFilter}
                onChange={(e) => {
                  setKindFilter(e.target.value as "ALL" | "TEXTO" | "IMAGEN");
                  setPageIndex(0);
                }}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold dark:border-slate-700 dark:bg-slate-950"
              >
                <option value="ALL">Todos los tipos</option>
                <option value="TEXTO">Solo Texto</option>
                <option value="IMAGEN">Solo Imágenes</option>
              </select>
              <select
                value={reviewFilter}
                onChange={(e) => {
                  setReviewFilter(e.target.value as "ALL" | WaReviewState);
                  setPageIndex(0);
                }}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold dark:border-slate-700 dark:bg-slate-950"
              >
                <option value="ALL">Todos los estados</option>
                <option value="PENDIENTE">PENDIENTE</option>
                <option value="APROBADA">APROBADA</option>
                <option value="DESCARTADA">DESCARTADA</option>
              </select>
            </div>

            <div className="flex items-center gap-2 text-xs">
              <button
                type="button"
                disabled={safePage <= 0}
                onClick={() => setPageIndex((p) => Math.max(0, p - 1))}
                className="rounded-lg border border-slate-300 px-2.5 py-1 font-semibold disabled:opacity-40 dark:border-slate-700"
              >
                Anterior
              </button>
              <span>
                Página <strong>{safePage + 1}</strong> de <strong>{totalPages}</strong>
              </span>
              <button
                type="button"
                disabled={safePage >= totalPages - 1}
                onClick={() => setPageIndex((p) => Math.min(totalPages - 1, p + 1))}
                className="rounded-lg border border-slate-300 px-2.5 py-1 font-semibold disabled:opacity-40 dark:border-slate-700"
              >
                Siguiente
              </button>
            </div>
          </div>

          <div className="space-y-3">
            {pagedItems.map((item) => (
              <div
                key={item.recordId}
                className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 text-xs dark:border-slate-800 dark:bg-slate-950/50"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded bg-slate-900 px-2 py-0.5 font-bold text-white dark:bg-slate-700">
                      {item.kind}
                    </span>
                    <span className="font-semibold text-slate-800 dark:text-slate-200">{item.groupAlias}</span>
                    {item.exclusionReason && (
                      <span className="rounded bg-amber-500/20 px-2 py-0.5 font-semibold text-amber-800 dark:text-amber-300">
                        {item.exclusionReason}
                      </span>
                    )}
                    <span className="rounded border border-slate-300 px-2 py-0.5 font-semibold dark:border-slate-700">
                      {item.reviewState}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {item.kind === "IMAGEN" && (
                      <select
                        aria-label="Clasificación de imagen"
                        value={item.visualCategory}
                        onChange={(e) =>
                          handleSetVisualCategory(item.recordId, e.target.value as WaVisualCategory)
                        }
                        className="rounded border border-slate-300 bg-white px-2 py-1 text-[11px] dark:border-slate-700 dark:bg-slate-900"
                      >
                        {VISUAL_CATEGORIES.map((cat) => (
                          <option key={cat} value={cat}>
                            {cat}
                          </option>
                        ))}
                      </select>
                    )}
                    <button
                      type="button"
                      onClick={() => handleSetReviewState(item.recordId, "APROBADA")}
                      className="rounded border border-emerald-600/40 bg-emerald-600/15 px-2 py-1 font-semibold text-emerald-800 dark:text-emerald-300"
                    >
                      Aprobar
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSetReviewState(item.recordId, "DESCARTADA")}
                      className="rounded border border-rose-600/40 bg-rose-600/15 px-2 py-1 font-semibold text-rose-800 dark:text-rose-300"
                    >
                      Descartar
                    </button>
                  </div>
                </div>

                <p className="mt-2 text-slate-800 dark:text-slate-200">{item.cleanText}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ETAPA 3: ANÁLISIS */}
      {stage === "analisis" && batch && (
        <div className="mt-5 space-y-3">
          <p className="text-xs text-slate-600 dark:text-slate-300">
            Vinculación con el objetivo del expediente, separando dato observado e inferencia con nivel de confianza.
          </p>
          {batch.items
            .filter((i) => i.reviewState !== "DESCARTADA")
            .map((item) => (
              <div
                key={item.recordId}
                className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 text-xs dark:border-slate-800 dark:bg-slate-950/50"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-slate-900 dark:text-slate-100">
                    {item.groupAlias} · {item.kind}
                  </span>
                  <span className="rounded bg-sky-500/15 px-2 py-0.5 font-semibold text-sky-800 dark:text-sky-300">
                    Pertinencia: {item.relevanceToObjective} · Confianza: {item.confidenceLevel}
                  </span>
                </div>
                <p className="mt-1.5 text-slate-700 dark:text-slate-300">{item.observedFactSummary}</p>
                <p className="mt-1 text-slate-800 dark:text-slate-200">
                  <strong>Juicio / inferencia:</strong> {item.analyticalInference}
                </p>
              </div>
            ))}
        </div>
      )}

      {/* ETAPA 4: CRUCE E INTEGRACIÓN */}
      {stage === "cruce" && batch && (
        <div className="mt-5 space-y-3">
          <p className="text-xs text-slate-600 dark:text-slate-300">
            Contraste con demás insumos del expediente y selección de elementos que pasan al informe.
          </p>
          {batch.items
            .filter((i) => i.reviewState !== "DESCARTADA")
            .map((item) => (
              <div
                key={item.recordId}
                className="flex flex-col justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 text-xs dark:border-slate-800 dark:bg-slate-950/50 sm:flex-row sm:items-center"
              >
                <div>
                  <span className="font-bold text-slate-900 dark:text-slate-100">
                    [{item.crossRelation}] {item.groupAlias} — {item.kind}
                  </span>
                  <p className="mt-1 text-slate-700 dark:text-slate-300">{item.crossNote}</p>
                </div>
                <label className="flex items-center gap-2 font-semibold text-slate-800 dark:text-slate-200">
                  <input
                    type="checkbox"
                    checked={item.includeInReport}
                    onChange={() => handleToggleIncludeInReport(item.recordId)}
                  />
                  <span>Incluir en informe</span>
                </label>
              </div>
            ))}
        </div>
      )}

      {/* ETAPA 5: DIFUSIÓN AL INFORME */}
      {stage === "difusion" && batch && (
        <div className="mt-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Elementos seleccionados para difusión: <strong>{selectedForReportCount}</strong>
            </span>
            {onAppendToAnalysis && (
              <button
                type="button"
                onClick={handleSendToReport}
                className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
              >
                Integrar bloque curado al análisis del expediente
              </button>
            )}
          </div>

          <pre className="max-h-80 overflow-auto rounded-xl border border-slate-200 bg-slate-50 p-4 font-mono text-xs text-slate-800 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-200">
            {diffusionPreview}
          </pre>
        </div>
      )}
    </section>
  );
};
