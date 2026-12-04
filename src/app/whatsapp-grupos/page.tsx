"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  MonitoredWhatsappGroup,
  WaGroupStatus,
  WaSourceReliability,
  WaHandlingCode,
  loadWhatsappGroups,
  createWhatsappGroup,
  updateWhatsappGroup,
  deleteWhatsappGroup,
  probeWhatsappGroupMonitor,
  describeHandlingCode,
  describeReliabilityCode,
} from "@/services/whatsappGroupsService";

const STATUS_BADGE_CLASSES: Record<WaGroupStatus, string> = {
  ACTIVO: "border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
  PAUSADO: "border-amber-500/40 bg-amber-500/15 text-amber-700 dark:text-amber-300",
  ARCHIVADO: "border-slate-500/40 bg-slate-500/15 text-slate-700 dark:text-slate-300",
};

const HEALTH_LABELS: Record<MonitoredWhatsappGroup["monitorHealth"], string> = {
  EN_LINEA: "Monitoreo activo",
  SIN_ACTIVIDAD_RECIENTE: "Sin actividad reciente",
  BRECHA_ENLACE: "Brecha de enlace / pendiente",
  PAUSADO: "Pausado por control",
};

export default function WhatsappGruposPage() {
  const [groups, setGroups] = useState<MonitoredWhatsappGroup[]>([]);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"ALL" | WaGroupStatus>("ALL");
  const [selectedGroupId, setSelectedGroupId] = useState<string | null>(null);
  const [editingGroupId, setEditingGroupId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Formulario de alta / edición
  const [alias, setAlias] = useState("");
  const [groupRef, setGroupRef] = useState("");
  const [status, setStatus] = useState<WaGroupStatus>("ACTIVO");
  const [sourceReliability, setSourceReliability] = useState<WaSourceReliability>("B");
  const [handlingCode, setHandlingCode] = useState<WaHandlingCode>(4);
  const [scopeTagsInput, setScopeTagsInput] = useState("monitoreo-wa, alerta-territorial");
  const [municipioKey, setMunicipioKey] = useState("Aguascalientes");
  const [colonia, setColonia] = useState("");
  const [captureText, setCaptureText] = useState(true);
  const [captureImages, setCaptureImages] = useState(true);
  const [operationalNotes, setOperationalNotes] = useState("");

  const [checkingMonitor, setCheckingMonitor] = useState(false);
  const [bannerMsg, setBannerMsg] = useState<{ type: "ok" | "warn" | "err"; text: string } | null>(null);

  useEffect(() => {
    const initial = loadWhatsappGroups();
    setGroups(initial);
    if (initial.length > 0) {
      setSelectedGroupId(initial[0].id);
    }
  }, []);

  const resetForm = () => {
    setEditingGroupId(null);
    setAlias("");
    setGroupRef("");
    setStatus("ACTIVO");
    setSourceReliability("B");
    setHandlingCode(4);
    setScopeTagsInput("monitoreo-wa, alerta-territorial");
    setMunicipioKey("Aguascalientes");
    setColonia("");
    setCaptureText(true);
    setCaptureImages(true);
    setOperationalNotes("");
  };

  const handleStartEdit = (group: MonitoredWhatsappGroup) => {
    setEditingGroupId(group.id);
    setSelectedGroupId(group.id);
    setAlias(group.alias);
    setGroupRef(group.groupRef);
    setStatus(group.status);
    setSourceReliability(group.sourceReliability);
    setHandlingCode(group.handlingCode);
    setScopeTagsInput(group.scopeTags.join(", "));
    setMunicipioKey(group.municipioKey ?? "");
    setColonia(group.colonia ?? "");
    setCaptureText(group.captureText);
    setCaptureImages(group.captureImages);
    setOperationalNotes(group.operationalNotes);
    setBannerMsg({ type: "ok", text: `Editando configuración del grupo "${group.alias}".` });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedTags = scopeTagsInput
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);

    if (editingGroupId) {
      const updated = updateWhatsappGroup(groups, editingGroupId, {
        alias,
        groupRef,
        status,
        sourceReliability,
        handlingCode,
        scopeTags: parsedTags,
        municipioKey: municipioKey || null,
        colonia: colonia || null,
        captureText,
        captureImages,
        operationalNotes,
      });
      setGroups(updated);
      setBannerMsg({ type: "ok", text: "Parámetros del grupo actualizados en el control autónomo." });
      resetForm();
      return;
    }

    const res = createWhatsappGroup(groups, {
      alias,
      groupRef,
      status,
      sourceReliability,
      handlingCode,
      scopeTags: parsedTags,
      municipioKey: municipioKey || null,
      colonia: colonia || null,
      captureText,
      captureImages,
      operationalNotes,
    });

    if (res.error) {
      setBannerMsg({ type: "err", text: res.error });
      return;
    }

    setGroups(res.groups);
    if (res.created) setSelectedGroupId(res.created.id);
    setBannerMsg({ type: "ok", text: `Grupo "${res.created?.alias}" dado de alta para monitoreo.` });
    resetForm();
  };

  const handleToggleStatus = (group: MonitoredWhatsappGroup) => {
    const nextStatus: WaGroupStatus = group.status === "ACTIVO" ? "PAUSADO" : "ACTIVO";
    const next = updateWhatsappGroup(groups, group.id, { status: nextStatus });
    setGroups(next);
    setBannerMsg({
      type: "ok",
      text: `Grupo "${group.alias}" cambiado a estado ${nextStatus}.`,
    });
  };

  const handleDelete = (groupId: string) => {
    const target = groups.find((g) => g.id === groupId);
    const next = deleteWhatsappGroup(groups, groupId);
    setGroups(next);
    setConfirmDeleteId(null);
    if (selectedGroupId === groupId) {
      setSelectedGroupId(next[0]?.id ?? null);
    }
    if (editingGroupId === groupId) {
      resetForm();
    }
    setBannerMsg({
      type: "warn",
      text: `Grupo "${target?.alias ?? groupId}" eliminado del registro de monitoreo.`,
    });
  };

  const handleMonitorCheck = async (targetGroupId?: string) => {
    setCheckingMonitor(true);
    try {
      const res = await probeWhatsappGroupMonitor(groups, targetGroupId);
      setGroups(res.groups);
      setBannerMsg({
        type: res.bridgeReachable ? "ok" : "warn",
        text: res.bridgeReachable
          ? "Revisión de estado de monitoreo completada."
          : "Revisión completada con brecha de enlace operativa; la falta de respuesta no implica ausencia de hechos.",
      });
    } finally {
      setCheckingMonitor(false);
    }
  };

  const filteredGroups = useMemo(() => {
    const q = search.trim().toLowerCase();
    return groups.filter((g) => {
      if (statusFilter !== "ALL" && g.status !== statusFilter) return false;
      if (!q) return true;
      return (
        g.alias.toLowerCase().includes(q) ||
        g.groupRef.toLowerCase().includes(q) ||
        (g.municipioKey ?? "").toLowerCase().includes(q) ||
        (g.colonia ?? "").toLowerCase().includes(q) ||
        g.scopeTags.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [groups, search, statusFilter]);

  const selectedGroup = useMemo(
    () => groups.find((g) => g.id === selectedGroupId) ?? filteredGroups[0] ?? null,
    [groups, selectedGroupId, filteredGroups]
  );

  const metrics = useMemo(() => {
    const active = groups.filter((g) => g.status === "ACTIVO").length;
    const paused = groups.filter((g) => g.status === "PAUSADO").length;
    const totalText = groups.reduce((acc, g) => acc + g.indexedTextCount, 0);
    const totalImages = groups.reduce((acc, g) => acc + g.indexedImageCount, 0);
    const totalPending = groups.reduce((acc, g) => acc + g.pendingReviewCount, 0);
    return { total: groups.length, active, paused, totalText, totalImages, totalPending };
  }, [groups]);

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-6 px-4 py-6">
      <section className="rounded-2xl border border-slate-300 bg-white p-5 shadow-sm dark:border-slate-700 dark:bg-slate-900">
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-sky-700 dark:text-sky-400">
              Módulo Autónomo de Control y Monitoreo
            </p>
            <h2 className="mt-1 text-xl font-bold text-slate-900 dark:text-slate-100">
              Whatsapp Grupos
            </h2>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
              Alta, baja, estado operativo y supervisión de grupos de WhatsApp bajo criterios de trazabilidad,
              evaluación de fuente y código de manejo, sin mezclar con otros conectores.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void handleMonitorCheck()}
              disabled={checkingMonitor}
              className="rounded-lg border border-sky-600 bg-sky-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-sky-700 disabled:opacity-50"
            >
              {checkingMonitor ? "Verificando estado..." : "Verificar monitoreo"}
            </button>
          </div>
        </div>

        {bannerMsg && (
          <div
            role="status"
            className={`mt-4 rounded-xl border px-4 py-2.5 text-sm ${
              bannerMsg.type === "ok"
                ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300"
                : bannerMsg.type === "warn"
                  ? "border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-300"
                  : "border-rose-500/40 bg-rose-500/10 text-rose-800 dark:text-rose-300"
            }`}
          >
            {bannerMsg.text}
          </div>
        )}

        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/60">
            <p className="text-[11px] font-semibold uppercase text-slate-500 dark:text-slate-400">Grupos registrados</p>
            <p className="mt-1 text-xl font-bold text-slate-900 dark:text-slate-100">{metrics.total}</p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/60">
            <p className="text-[11px] font-semibold uppercase text-slate-500 dark:text-slate-400">Activos</p>
            <p className="mt-1 text-xl font-bold text-emerald-700 dark:text-emerald-400">{metrics.active}</p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/60">
            <p className="text-[11px] font-semibold uppercase text-slate-500 dark:text-slate-400">Pausados</p>
            <p className="mt-1 text-xl font-bold text-amber-700 dark:text-amber-400">{metrics.paused}</p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/60">
            <p className="text-[11px] font-semibold uppercase text-slate-500 dark:text-slate-400">Mensajes texto</p>
            <p className="mt-1 text-xl font-bold text-slate-900 dark:text-slate-100">{metrics.totalText}</p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/60">
            <p className="text-[11px] font-semibold uppercase text-slate-500 dark:text-slate-400">Imágenes indexadas</p>
            <p className="mt-1 text-xl font-bold text-sky-700 dark:text-sky-400">{metrics.totalImages}</p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/60">
            <p className="text-[11px] font-semibold uppercase text-slate-500 dark:text-slate-400">Pendientes revisión</p>
            <p className="mt-1 text-xl font-bold text-slate-900 dark:text-slate-100">{metrics.totalPending}</p>
          </div>
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Formulario de alta / edición */}
        <section className="rounded-2xl border border-slate-300 bg-white p-5 shadow-sm dark:border-slate-700 dark:bg-slate-900 lg:col-span-5">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
              {editingGroupId ? "Editar grupo de WhatsApp" : "Dar de alta grupo de WhatsApp"}
            </h3>
            {editingGroupId && (
              <button
                type="button"
                onClick={resetForm}
                className="text-xs font-semibold text-sky-700 hover:underline dark:text-sky-400"
              >
                Cancelar edición
              </button>
            )}
          </div>

          <form onSubmit={handleSubmit} className="mt-4 space-y-4">
            <div>
              <label className="block text-xs font-semibold uppercase text-slate-600 dark:text-slate-300">
                Alias / Denominación operativa *
              </label>
              <input
                type="text"
                required
                value={alias}
                onChange={(e) => setAlias(e.target.value)}
                placeholder="Ej. Red Vecinal Sector Norte"
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase text-slate-600 dark:text-slate-300">
                Identificador / Referencia de grupo *
              </label>
              <input
                type="text"
                value={groupRef}
                onChange={(e) => setGroupRef(e.target.value)}
                placeholder="Ej. 120363041122334455@g.us o clave interna"
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label className="block text-xs font-semibold uppercase text-slate-600 dark:text-slate-300">
                  Estado
                </label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as WaGroupStatus)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                >
                  <option value="ACTIVO">ACTIVO</option>
                  <option value="PAUSADO">PAUSADO</option>
                  <option value="ARCHIVADO">ARCHIVADO</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase text-slate-600 dark:text-slate-300">
                  Fuente (4×4)
                </label>
                <select
                  value={sourceReliability}
                  onChange={(e) => setSourceReliability(e.target.value as WaSourceReliability)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                >
                  <option value="A">A — Completa</option>
                  <option value="B">B — Usual</option>
                  <option value="C">C — Limitada</option>
                  <option value="X">X — No calificable</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase text-slate-600 dark:text-slate-300">
                  Manejo (1–5)
                </label>
                <select
                  value={handlingCode}
                  onChange={(e) => setHandlingCode(Number(e.target.value) as WaHandlingCode)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                >
                  <option value={1}>1 — Seg. Pública</option>
                  <option value={2}>2 — Sanitizado</option>
                  <option value={3}>3 — Interinst.</option>
                  <option value={4}>4 — Unidad</option>
                  <option value={5}>5 — Condicionado</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold uppercase text-slate-600 dark:text-slate-300">
                  Municipio (opcional)
                </label>
                <input
                  type="text"
                  value={municipioKey}
                  onChange={(e) => setMunicipioKey(e.target.value)}
                  placeholder="Aguascalientes"
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase text-slate-600 dark:text-slate-300">
                  Colonia / Sector (opcional)
                </label>
                <input
                  type="text"
                  value={colonia}
                  onChange={(e) => setColonia(e.target.value)}
                  placeholder="Referencia territorial"
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase text-slate-600 dark:text-slate-300">
                Etiquetas de alcance (separadas por coma)
              </label>
              <input
                type="text"
                value={scopeTagsInput}
                onChange={(e) => setScopeTagsInput(e.target.value)}
                placeholder="monitoreo-wa, evidencia-visual, vialidad"
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>

            <div className="flex flex-wrap gap-5 pt-1">
              <label className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={captureText}
                  onChange={(e) => setCaptureText(e.target.checked)}
                  className="rounded border-slate-400"
                />
                Observar texto
              </label>
              <label className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={captureImages}
                  onChange={(e) => setCaptureImages(e.target.checked)}
                  className="rounded border-slate-400"
                />
                Observar imágenes
              </label>
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase text-slate-600 dark:text-slate-300">
                Observaciones de control
              </label>
              <textarea
                rows={2}
                value={operationalNotes}
                onChange={(e) => setOperationalNotes(e.target.value)}
                placeholder="Criterios de observación, tipo de reportes o restricciones de manejo..."
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>

            <button
              type="submit"
              className="w-full rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800 dark:bg-sky-600 dark:hover:bg-sky-500"
            >
              {editingGroupId ? "Guardar cambios del grupo" : "Agregar grupo al monitoreo"}
            </button>
          </form>
        </section>

        {/* Listado de grupos y panel de monitoreo */}
        <section className="flex flex-col gap-5 lg:col-span-7">
          <div className="rounded-2xl border border-slate-300 bg-white p-5 shadow-sm dark:border-slate-700 dark:bg-slate-900">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                Grupos dados de alta ({filteredGroups.length})
              </h3>
              <div className="flex flex-wrap gap-2">
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Buscar alias, ID o etiqueta..."
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value as "ALL" | WaGroupStatus)}
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                >
                  <option value="ALL">Todos</option>
                  <option value="ACTIVO">ACTIVO</option>
                  <option value="PAUSADO">PAUSADO</option>
                  <option value="ARCHIVADO">ARCHIVADO</option>
                </select>
              </div>
            </div>

            {filteredGroups.length === 0 ? (
              <p className="mt-6 rounded-xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400">
                No hay grupos que coincidan con el filtro actual.
              </p>
            ) : (
              <div className="mt-4 space-y-3">
                {filteredGroups.map((group) => {
                  const isSelected = selectedGroup?.id === group.id;
                  return (
                    <div
                      key={group.id}
                      onClick={() => setSelectedGroupId(group.id)}
                      className={`cursor-pointer rounded-xl border p-4 transition ${
                        isSelected
                          ? "border-sky-500 bg-sky-50/50 dark:border-sky-400 dark:bg-sky-950/25"
                          : "border-slate-200 bg-slate-50/60 hover:border-slate-400 dark:border-slate-800 dark:bg-slate-950/40 dark:hover:border-slate-600"
                      }`}
                    >
                      <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-start">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-bold text-slate-900 dark:text-slate-100">{group.alias}</span>
                            <span
                              className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${STATUS_BADGE_CLASSES[group.status]}`}
                            >
                              {group.status}
                            </span>
                            <span className="rounded-full border border-slate-300 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
                              {HEALTH_LABELS[group.monitorHealth]}
                            </span>
                          </div>
                          <p className="mt-1 font-mono text-xs text-slate-500 dark:text-slate-400">
                            {group.groupRef} · Fuente {group.sourceReliability} · Manejo {group.handlingCode}
                          </p>
                          <div className="mt-2 flex flex-wrap gap-1.5">
                            {group.scopeTags.map((tag) => (
                              <span
                                key={tag}
                                className="rounded bg-slate-200/80 px-2 py-0.5 text-[11px] text-slate-700 dark:bg-slate-800 dark:text-slate-300"
                              >
                                #{tag}
                              </span>
                            ))}
                          </div>
                        </div>

                        <div
                          className="flex flex-wrap gap-1.5"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            onClick={() => handleToggleStatus(group)}
                            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                          >
                            {group.status === "ACTIVO" ? "Pausar" : "Activar"}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleStartEdit(group)}
                            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                          >
                            Editar
                          </button>
                          {confirmDeleteId === group.id ? (
                            <button
                              type="button"
                              onClick={() => handleDelete(group.id)}
                              className="rounded-lg bg-rose-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-rose-700"
                            >
                              Confirmar baja
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(group.id)}
                              className="rounded-lg border border-rose-300 bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-100 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-300"
                            >
                              Eliminar
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="mt-3 flex flex-wrap gap-4 border-t border-slate-200 pt-2.5 text-xs text-slate-600 dark:border-slate-800 dark:text-slate-400">
                        <span>Texto: <strong>{group.indexedTextCount}</strong></span>
                        <span>Imágenes: <strong>{group.indexedImageCount}</strong></span>
                        <span>Pendientes: <strong>{group.pendingReviewCount}</strong></span>
                        <span>Modalidad: {[group.captureText && "Texto", group.captureImages && "Imágenes"].filter(Boolean).join(" + ") || "Ninguna"}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Ficha de monitoreo detallada del grupo seleccionado */}
          {selectedGroup && (
            <div className="rounded-2xl border border-slate-300 bg-white p-5 shadow-sm dark:border-slate-700 dark:bg-slate-900">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-sm font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                  Monitoreo del grupo: {selectedGroup.alias}
                </h4>
                <button
                  type="button"
                  onClick={() => void handleMonitorCheck(selectedGroup.id)}
                  className="rounded-lg border border-slate-300 px-3 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  Comprobar este grupo
                </button>
              </div>

              <dl className="mt-3 grid grid-cols-1 gap-2.5 text-xs sm:grid-cols-2">
                <div className="rounded-lg bg-slate-50 p-2.5 dark:bg-slate-950/60">
                  <dt className="font-semibold text-slate-500 dark:text-slate-400">Calificación de fuente</dt>
                  <dd className="mt-0.5 text-slate-800 dark:text-slate-200">
                    {describeReliabilityCode(selectedGroup.sourceReliability)}
                  </dd>
                </div>
                <div className="rounded-lg bg-slate-50 p-2.5 dark:bg-slate-950/60">
                  <dt className="font-semibold text-slate-500 dark:text-slate-400">Regla de manejo</dt>
                  <dd className="mt-0.5 text-slate-800 dark:text-slate-200">
                    {describeHandlingCode(selectedGroup.handlingCode)}
                  </dd>
                </div>
                <div className="rounded-lg bg-slate-50 p-2.5 dark:bg-slate-950/60">
                  <dt className="font-semibold text-slate-500 dark:text-slate-400">Ámbito de referencia</dt>
                  <dd className="mt-0.5 text-slate-800 dark:text-slate-200">
                    {[selectedGroup.municipioKey, selectedGroup.colonia].filter(Boolean).join(" · ") || "Sin acotación territorial fija"}
                  </dd>
                </div>
                <div className="rounded-lg bg-slate-50 p-2.5 dark:bg-slate-950/60">
                  <dt className="font-semibold text-slate-500 dark:text-slate-400">Última comprobación</dt>
                  <dd className="mt-0.5 text-slate-800 dark:text-slate-200">
                    {new Date(selectedGroup.lastCheckedAt).toLocaleString("es-MX")}
                  </dd>
                </div>
              </dl>

              <p className="mt-3 rounded-lg border border-slate-200 bg-slate-50/70 p-3 text-xs text-slate-700 dark:border-slate-800 dark:bg-slate-950/40 dark:text-slate-300">
                {selectedGroup.operationalNotes}
              </p>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}