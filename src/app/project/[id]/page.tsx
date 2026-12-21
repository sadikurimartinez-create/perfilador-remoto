"use client";
import {PerfiladorWorkflowStatusMonitor} from '@/components/PerfiladorWorkflowStatusMonitor';
import {PerfiladorWorkflow,PerfiladorFlowNavigation,PerfiladorFlowHosts,PerfiladorFlowSection,PerfiladorReportActionsHost} from '@/components/PerfiladorWorkflow';
import { CollapsibleWorkspaceModule } from "@/components/CollapsibleWorkspaceModule";

import { InitialExpedienteEvidence } from "@/components/InitialExpedienteEvidence";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useProject } from "@/context/ProjectContext";
import { CaptureAndAddPhoto } from "@/components/CaptureAndAddPhoto";
import { PhotoAlbum } from "@/components/PhotoAlbum";
import { GeographicWorkspace } from "@/components/GeographicWorkspace";

import { db } from "@/lib/localDb";
import { useAuth } from "@/context/AuthContext";
import { PandillasOrganizationMount } from "@/modules/pandillas/components/PandillasOrganizationMount";
import {useOrganizationIsolatedMount} from '@/modules/pandillas/organizationLayoutIsolatedUiContext';
import { PandillasService } from "@/modules/pandillas/pandillas.service";
import { GangGeoSweepPanel } from "@/components/GangGeoSweepPanel";
import { WhatsappProjectSweepPanel } from "@/components/WhatsappProjectSweepPanel";
import { PerfiladorWa5InstitutionalPanel } from "@/components/PerfiladorWa5InstitutionalPanel";
import { SweepIntegrationModal } from "@/components/SweepIntegrationModal";
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  updateDoc,
  where,
} from "firebase/firestore";
import { getDb } from "@/lib/firebase";
import { exportToWord } from "@/lib/exportToWord";
import { CEIPOLToast } from "@/components/ui/CEIPOLToast";
import { resolveVisibleNumeroExpediente } from "@/utils/documentIdentity";

type CloudAnalysis = {
  id: string;
  projectId: string;
  content: string;
  createdAt: number;
  createdBy?: string;
  /** URLs pÃºblicas de las fotografÃ­as asociadas a este anÃ¡lisis. */
  attachedPhotos?: string[];
  reportEngineOutput?: boolean;
  source?: string;
  summary?: string;
  editorialPayload?: any;
  briefing?: any;
};

export default function ProjectWorkspacePage() {
  const isolated=useOrganizationIsolatedMount();
  return isolated ? <PandillasOrganizationMount {...isolated} /> : <InstitutionalProjectWorkspacePage />;
}
function InstitutionalProjectWorkspacePage() {
  const params = useParams();
  const router = useRouter();
  const projectId = typeof params.id === "string" ? params.id : null;
  const { project, loadProject, removePhotoFromAlbum, album, renameProject } = useProject();
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const { user, loading: loadingAuth } = useAuth();
  const [isRenaming, setIsRenaming] = useState(false);
  const [renameInput, setRenameInput] = useState("");

  const [analyses, setAnalyses] = useState<CloudAnalysis[]>([]);
  const [previewAnalysis, setPreviewAnalysis] = useState<CloudAnalysis | null>(null);
  const [reportReadinessGuidanceDomains, setReportReadinessGuidanceDomains] = useState<string[]>([]);

  const handleReportReadinessGuidance = useCallback((domains: string[]) => {
    setReportReadinessGuidanceDomains(domains);

    const targetId = domains.includes("GEOGRAPHY")
      ? "perfilador-step-geography"
      : domains.includes("EVIDENCE") || domains.includes("FORENSIC_INTEGRITY")
        ? "perfilador-step-album"
        : domains.includes("FINDING")
          ? "perfilador-step-album"
          : null;

    if (!targetId) return;

    window.dispatchEvent(new CustomEvent('perfilador:reveal',{detail:{targetId}}));
    window.setTimeout(() => {
      document.getElementById(targetId)?.scrollIntoView({
        behavior: "smooth",
        block: "center",
      });
    }, 120);
  }, []);
  const [toast, setToast] = useState<{ type: "success" | "warning" | "error" | "info"; message: string } | null>(null);
  const [pendingDeleteAnalysisId, setPendingDeleteAnalysisId] = useState<string | null>(null);
  const [deletePasswordInput, setDeletePasswordInput] = useState("");
  const [deleteAnalysisStep, setDeleteAnalysisStep] = useState<"password" | "institutional" | "final">("password");
  const [pendingPhotoDeleteId, setPendingPhotoDeleteId] = useState<string | null>(null);
  const [pendingUnlinkGeo, setPendingUnlinkGeo] = useState(false);

  const handleExitWorkspace = (e: React.MouseEvent, targetUrl: string) => {
    if (project && project.sweeps) {
      const pending = project.sweeps.filter((s: any) => s.status === "Pendiente");
      if (pending.length > 0) {
        e.preventDefault();
        setToast({ type: "warning", message: `Bloqueo de gobernanza operativa: existen ${pending.length} barridos pendientes de integrar o descartar.` });
        return;
      }
    }
    router.push(targetUrl);
  };

  const verifyAndPasswordCheck = async (passwordEntered: string): Promise<boolean> => {
    if (!user || !user.username) {
      setToast({ type: "error", message: "No hay ningÃºn usuario autenticado en la sesiÃ³n actual." });
      return false;
    }
    if (!passwordEntered.trim()) {
      setToast({ type: "warning", message: "La contraseÃ±a no puede estar vacÃ­a." });
      return false;
    }
    try {
      const { verifyInstitutionalPassword } = await import("@/lib/institutionalProfileActions");
      if (!(await verifyInstitutionalPassword(passwordEntered))) {
        setToast({ type: "error", message: "ContraseÃ±a incorrecta o identidad institucional no disponible." });
        return false;
      }
      return true;
    } catch (err) {
      console.error("Error al validar contraseÃ±a:", err);
      setToast({ type: "error", message: "Error de comunicaciÃ³n al validar credenciales." });
      return false;
    }
  };

  const handleDeleteAnalysis = async (analysisId: string) => {
    setPendingDeleteAnalysisId(analysisId);
    setDeletePasswordInput("");
    setDeleteAnalysisStep("password");
  };

  const cancelDeleteAnalysis = () => {
    setPendingDeleteAnalysisId(null);
    setDeletePasswordInput("");
    setDeleteAnalysisStep("password");
  };

  const confirmDeleteAnalysisPassword = async () => {
    if (!pendingDeleteAnalysisId) return;
    const verified = await verifyAndPasswordCheck(deletePasswordInput);
    if (!verified) return;
    setDeleteAnalysisStep("institutional");
  };

  const confirmDeleteAnalysisInstitutional = () => {
    if (!pendingDeleteAnalysisId) return;
    setDeleteAnalysisStep("final");
  };

  const confirmDeleteAnalysisFinal = async () => {
    if (!pendingDeleteAnalysisId) return;
    try {
      if (!project?.id) throw new Error("Proyecto no especificado.");
      const { mutateInstitutionalLifecycle } = await import("@/lib/institutionalLifecycleActions");
      await mutateInstitutionalLifecycle({ projectId: project.id, entityId: pendingDeleteAnalysisId, kind: "ANALYSIS", operation: "DELETE", operationId: `delete-analysis:${project.id}:${pendingDeleteAnalysisId}`, reason: "EliminaciÃ³n de anÃ¡lisis tras confirmaciÃ³n institucional" });
      setPendingDeleteAnalysisId(null);
      setDeletePasswordInput("");
      setDeleteAnalysisStep("password");
      setToast({ type: "success", message: "El dictamen oficial ha sido eliminado correctamente." });
    } catch (err: any) {
      setToast({ type: "error", message: "Error al eliminar el dictamen: " + err.message });
    }
  };

  const [geoInputId, setGeoInputId] = useState("");
  const [isLinking, setIsLinking] = useState(false);

  const handleLinkGeoReport = async (geoId: string) => {
    if (!geoId.trim() || !project) return;
    const trimmedId = geoId.trim();

    // Strict validation for CEIPOL-GEO-[NOMBRE]-[RIESGO]-[ID]
    // Allowing letters, numbers, hyphens, and underscores for the sections
    const geoIdRegex = /^CEIPOL-GEO-[A-Z0-9Ã‘_.-]+-[A-Z0-9_.-]+-[A-Z0-9_.-]+$/i;
    if (!geoIdRegex.test(trimmedId)) {
      setToast({ type: "warning", message: "El ID de geointeligencia debe cumplir el formato CEIPOL-GEO-[NOMBRE]-[RIESGO]-[ID]." });
      return;
    }

    setIsLinking(true);
    try {
      const gang = await PandillasService.getGangByGeoReportId(trimmedId);
      if (!gang) {
        setToast({ type: "warning", message: "No se encontrÃ³ ningÃºn informe de geointeligencia con ese ID." });
        setIsLinking(false);
        return;
      }
      const db = getDb();
      const projectRef = doc(db, "projects", project.id);
      await updateDoc(projectRef, {
        linkedGeoReportId: trimmedId,
        linkedGangReport: gang,
      });
      await loadProject(project.id);
      setGeoInputId("");
      setToast({ type: "success", message: "Informe de Geointeligencia vinculado con Ã©xito." });
    } catch (err) {
      console.error(err);
      setToast({ type: "error", message: "Error al vincular el informe." });
    } finally {
      setIsLinking(false);
    }
  };

  const handleUnlinkGeoReport = async () => {
    if (!project) return;
    setPendingUnlinkGeo(true);
  };

  const confirmUnlinkGeoReport = async () => {
    if (!project) return;
    setIsLinking(true);
    try {
      const db = getDb();
      const projectRef = doc(db, "projects", project.id);
      await updateDoc(projectRef, {
        linkedGeoReportId: null,
        linkedGangReport: null,
      });
      await loadProject(project.id);
      setPendingUnlinkGeo(false);
      setToast({ type: "success", message: "Informe de Geointeligencia desvinculado con Ã©xito." });
    } catch (err) {
      console.error(err);
      setToast({ type: "error", message: "Error al desvincular el informe." });
    } finally {
      setIsLinking(false);
    }
  };

  useEffect(() => {
    if (!projectId) return;
    if (!user && !loadingAuth) {
      router.replace("/login");
      return;
    }
    if (!user) return;

    let cancelled = false;
    (async () => {
      try {
        await loadProject(projectId);
      } catch (e) {
        if (!cancelled) setNotFound(true);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [projectId, loadProject, user, loadingAuth, router]);

  // SuscripciÃ³n en tiempo real a los anÃ¡lisis guardados en Firestore
  useEffect(() => {
    if (!projectId) return;
    const db = getDb();
    const q = query(
      collection(db, "analyses"),
      where("projectId", "==", projectId)
    );
    const unsub = onSnapshot(q, (snap) => {
      const list: CloudAnalysis[] = snap.docs
        .map((d) => {
          const data = d.data() as any;
          return {
            id: d.id,
            projectId: data.projectId as string,
            content: (data.content as string) ?? "",
            createdAt: (data.createdAt as number) ?? 0,
            createdBy: data.createdBy as string | undefined,
            attachedPhotos: (data.attachedPhotos as CloudAnalysis["attachedPhotos"]) ?? [],
            reportEngineOutput: data.reportEngineOutput === true,
            source: data.source as string | undefined,
            summary: data.summary as string | undefined,
          };
        })
        .filter((analysis) => analysis.reportEngineOutput === true)
        .sort((a, b) => b.createdAt - a.createdAt);
      setAnalyses(list);
    });
    return () => unsub();
  }, [projectId]);

  const handleDeletePhoto = async (id: string) => {
    setPendingPhotoDeleteId(id);
  };

  const confirmDeletePhoto = async () => {
    if (!pendingPhotoDeleteId) return;
    const id = pendingPhotoDeleteId;
    const photo = album.find((p) => p.id === id);
    if (photo?.previewUrl?.startsWith("blob:")) {
      URL.revokeObjectURL(photo.previewUrl);
    }
    await db.photos.delete(id);
    removePhotoFromAlbum(id);
    setPendingPhotoDeleteId(null);
    setToast({ type: "success", message: "FotografÃ­a eliminada del expediente." });
  };

  const handleRenameActiveProject = async () => {
    if (!renameInput.trim() || !project) return;
    try {
      await renameProject(project.id, renameInput.trim());
      setIsRenaming(false);
      setToast({ type: "success", message: "Nombre del expediente modificado correctamente." });
    } catch (err: any) {
      console.error("Error al renombrar expediente:", err);
      setToast({ type: "error", message: "Error al renombrar: " + err.message });
    }
  };

  if (loading || loadingAuth) {
    return (
      <div className="flex items-center justify-center min-h-[200px] text-slate-400">
        Cargando expedienteâ€¦
      </div>
    );
  }

  if (notFound || !projectId) {
    return (
      <div className="card p-6 text-center">
        <p className="text-slate-400">Expediente no encontrado.</p>
        <Link
          href="/perfilador"
          className="inline-block mt-4 text-sky-400 hover:text-sky-300 text-sm font-medium"
        >
          Volver a Mis Expedientes
        </Link>
      </div>
    );
  }

  if (!project) {
    return null;
  }

  const handleSaveAnalysisToCloud = async (
    content: string,
    attachedPhotos?: CloudAnalysis["attachedPhotos"],
    summary?: string,
    metadata?: { reportEngineOutput?: boolean; source?: string }
  ) => {
    if (!projectId || !user) return;
    if (metadata?.reportEngineOutput !== true || metadata?.source !== "ReportEngine.finalize") {
      console.warn("[ProjectWorkspacePage] Persistencia omitida: solo se guardan salidas finales del Report Engine.");
      return;
    }
    const db = getDb();
    await addDoc(collection(db, "analyses"), {
      projectId,
      content,
      createdAt: Date.now(),
      reportEngineOutput: true,
      source: "ReportEngine.finalize",
      title: "Dictamen CriminolÃ³gico Ambiental Generado",
      summary: summary ?? "",

      // Trazabilidad institucional
      createdBy: user.username,
      createdById: user.id,
      createdByRole: user.role,

      attachedPhotos: attachedPhotos ?? [],
    });
    // Actualizar contador de fotos del proyecto en Firestore
    try {
      const projectRef = doc(db, "projects", projectId);
      await updateDoc(projectRef, {
        photoCount: album.length,
      });
    } catch (e) {
      console.error(
        "[ProjectWorkspacePage] No se pudo actualizar photoCount del proyecto:",
        e
      );
    }
  };

  return (
    <PerfiladorWorkflow key={project.id} projectId={project.id}><div className="w-full p-4 md:p-6 flex flex-col gap-6">
      <header className="w-full">
        <div className="flex flex-wrap items-center justify-between gap-3 w-full">
          <div>
            <a
              href="/perfilador"
              onClick={(e) => handleExitWorkspace(e, "/perfilador")}
              className="text-xs text-slate-500 hover:text-slate-400 mb-1 inline-block"
            >
              â† Volver a Mis Expedientes
            </a>
            <div className="flex items-center gap-2">
              <h2 className="text-xl md:text-2xl font-bold tracking-tight text-slate-100">
                {project.nombre}
              </h2>
              {project.estado !== "CERRADO" && project.estado !== "EN REVISIÃ“N" && (
                <button
                  type="button"
                  onClick={() => {
                    setRenameInput(project.nombre);
                    setIsRenaming(true);
                  }}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-sky-400 hover:bg-slate-800/60 transition-colors text-sm"
                  title="Renombrar expediente"
                >
                  âœï¸
                </button>
              )}
            </div>
            <p className="text-xs text-slate-400 mt-0.5 font-mono tracking-tight text-blue-300/90">
              NÃºmero de expediente: {resolveVisibleNumeroExpediente(project)}
            </p>
          </div>
          <button
            type="button"
            onClick={(e) => handleExitWorkspace(e, "/")}
            className="inline-flex items-center gap-2 rounded-md bg-emerald-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-emerald-700 transition-colors"
          >
            Guardar y Salir a Inicio
          </button>
        </div>
      </header>

      <PerfiladorWorkflowStatusMonitor/><PerfiladorFlowNavigation/><PerfiladorFlowHosts/>

      <div className="w-full space-y-6 overflow-y-auto pb-20 lg:pb-0">
        {(
          <>
            <div id="report-readiness-evidence" className="scroll-mt-52">
              {reportReadinessGuidanceDomains.some((domain) => domain === "EVIDENCE" || domain === "FORENSIC_INTEGRITY") && (
                <div className="mb-4 rounded-xl border border-red-500/60 bg-red-950/40 px-4 py-3 text-left shadow-lg">
                  <p className="text-[10px] font-black uppercase tracking-wider text-red-300">
                    EVIDENCIA OBLIGATORIA PENDIENTE
                  </p>
                  <p className="mt-1 text-xs font-semibold text-red-100">
                    El expediente no cuenta todavÃ­a con evidencia utilizable suficiente o existe una incidencia crÃ­tica de integridad documental.
                  </p>
                  <p className="mt-1 text-[11px] text-red-200/80">
                    AcciÃ³n requerida: incorpore, complete o corrija la evidencia seÃ±alada antes de volver a generar el informe.
                  </p>
                </div>
              )}
              <CollapsibleWorkspaceModule step="geography" title="Imágenes de la geografía y Reloj"><InitialExpedienteEvidence key={project.id} projectId={project.id} /></CollapsibleWorkspaceModule>
              <div className="mt-4"><CollapsibleWorkspaceModule step="capture" title="Capturar y agregar fotografías"><CaptureAndAddPhoto /></CollapsibleWorkspaceModule></div>
            </div>
            
            <PhotoAlbum
              beforeSweepWorkspace={<><PerfiladorFlowSection step="map"><details className="rounded border border-slate-600 p-3"><summary>ConfiguraciÃ³n de geografÃ­a y revisiÃ³n de hallazgos</summary><div id="report-readiness-geography" className="scroll-mt-52">
              {reportReadinessGuidanceDomains.includes("GEOGRAPHY") && (
                <div className="mb-4 rounded-xl border border-red-500/60 bg-red-950/40 px-4 py-3 text-left shadow-lg">
                  <p className="text-[10px] font-black uppercase tracking-wider text-red-300">
                    GEOGRAFÃA DEL EXPEDIENTE PENDIENTE
                  </p>
                  <p className="mt-1 text-xs font-semibold text-red-100">
                    La geografÃ­a territorial del expediente no estÃ¡ confirmada o no cumple todavÃ­a el estado institucional requerido.
                  </p>
                  <p className="mt-1 text-[11px] text-red-200/80">
                    AcciÃ³n requerida: revise y confirme la geografÃ­a del expediente antes de volver a generar el informe.
                  </p>
                </div>
              )}
              <CollapsibleWorkspaceModule step="map" title="Geografía y revisión de hallazgos"><GeographicWorkspace
                showReportReadinessFindingGuidance={false}
              /></CollapsibleWorkspaceModule>
            </div>
</details></PerfiladorFlowSection><PerfiladorFlowSection step="gangs"><div id="perfilador-pandillas-cross" className="scroll-mt-52 rounded-2xl border border-violet-400 bg-violet-950/20 p-2 sm:p-4">
              <GangGeoSweepPanel projectId={project.id} project={project} onUpdateProject={async()=>{await loadProject(project.id);}} />
            </div></PerfiladorFlowSection><PerfiladorFlowSection step="cifa"><div id="perfilador-whatsapp-sweep" className="scroll-mt-52 rounded-2xl border border-sky-500/50 bg-sky-950/15 p-2 sm:p-4">
              <WhatsappProjectSweepPanel projectId={project.id} project={project} hasPhotoAlbum={Array.isArray(album) && album.length > 0} hasGangsData={Boolean((project as any)?.gangs || (project as any)?.pandillas)} />
              <div className="mt-4"><PerfiladorWa5InstitutionalPanel projectId={project.id} /></div>
            </div></PerfiladorFlowSection></>}
              onDeletePhoto={handleDeletePhoto}
              projectId={project.id}
              onReportReadinessGuidance={handleReportReadinessGuidance}
              onSaveAnalysisToCloud={handleSaveAnalysisToCloud}
            />
            
          </>
        )}
      </div>

      <div className="w-full" id="c4-right-column">
        <PerfiladorFlowSection step="saved"><section className="bg-slate-900/60 backdrop-blur-md border border-slate-700/50 shadow-2xl rounded-xl p-4 md:p-6 space-y-3 mt-2">
          <h3 className="text-sm font-semibold text-slate-100">
            DictÃ¡menes oficiales guardados en este expediente
          </h3>
          {analyses && analyses.length > 0 ? (
            <ul className="space-y-2">
              {analyses.map((a) => (
                <li
                  key={a.id}
                  className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 rounded-lg border border-slate-700/50 bg-slate-900/60 backdrop-blur-md p-4 text-xs"
                >
                  <div className="space-y-1.5 text-left">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-slate-200">Fecha y Hora:</span>
                      <span className="text-sky-400 font-mono">
                        {new Date(a.createdAt).toLocaleString("es-MX")}
                      </span>
                    </div>
                    <div>
                      <span className="font-bold text-slate-200">Nombre del Autor:</span>
                      <span className="text-slate-350 ml-1.5">{a.createdBy || "Desconocido"}</span>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          if (!a.editorialPayload) {
                            setToast({ type: "warning", message: "Este expediente histÃ³rico no contiene el dictamen de Word para regenerar." });
                            return;
                          }
                          await exportToWord(
                            {...a.editorialPayload,projectId:project?.id},
                            project?.nombre || (project as any)?.name || 'Expediente',
                            resolveVisibleNumeroExpediente(a.editorialPayload || project),
                            user,
                            { exportMode: "DRAFT" }
                          );
                          setToast({ type: "success", message: "Documento Word generado exitosamente." });
                        } catch (err: any) {
                          setToast({ type: "error", message: "Error al generar Word: " + err.message });
                        }
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 hover:bg-blue-600 px-3.5 py-2 text-xs font-bold text-white shadow-md transition active:scale-95"
                    >
                      ðŸ“ Generar Word
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          if (!a.briefing) {
                            setToast({ type: "warning", message: "Este expediente histÃ³rico no contiene el dictamen de PDF para regenerar." });
                            return;
                          }
                          const { generatePdfProgrammatic } = await import("@/lib/reportEngine");

                          await generatePdfProgrammatic(a.briefing, { exportMode: "DRAFT",documentScopeId:project?.id });
                          setToast({ type: "success", message: "Documento PDF generado exitosamente." });
                        } catch (err: any) {
                          setToast({ type: "error", message: "Error al generar PDF: " + err.message });
                        }
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-sky-700 hover:bg-sky-600 px-3.5 py-2 text-xs font-bold text-white shadow-md transition active:scale-95"
                    >
                      ðŸ“„ Generar PDF
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteAnalysis(a.id)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-red-800 hover:bg-red-755 px-3.5 py-2 text-xs font-bold text-white shadow-md transition active:scale-95"
                    >
                      ðŸ—‘ï¸ Borrar
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-xs text-slate-400 italic">No se han registrado dictÃ¡menes oficiales guardados en este expediente.</p>
          )}
        </section></PerfiladorFlowSection>
      </div>

      <PerfiladorReportActionsHost/>

      <a
        href="#c4-right-column"
        className="fixed bottom-6 right-6 w-14 h-14 bg-emerald-600 rounded-full shadow-lg shadow-emerald-900/50 flex items-center justify-center z-50 text-white hover:bg-emerald-500 transition-transform active:scale-95 lg:hidden"
        aria-label="Ir a mapa y anÃ¡lisis"
      >
        <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z" />
          <circle cx="12" cy="10" r="3" />
        </svg>
      </a>
      {previewAnalysis && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div role="dialog" aria-modal="true" className="cursor-anchored-dialog w-full max-w-4xl bg-slate-900 border border-slate-700 rounded-xl shadow-2xl p-6 md:p-8 max-h-[90vh] overflow-y-auto relative">
            <button
              type="button"
              onClick={() => setPreviewAnalysis(null)}
              className="absolute top-3 right-3 inline-flex items-center justify-center rounded-full bg-slate-800 hover:bg-slate-700 text-slate-200 h-8 w-8 text-sm"
              aria-label="Cerrar vista previa"
            >
              âœ•
            </button>
            <h3 className="text-lg font-bold text-slate-100 mb-4">
              Vista previa del dictamen
            </h3>
            <div className="prose prose-invert prose-sm max-w-none text-slate-100 whitespace-pre-wrap">
              {previewAnalysis.content}
            </div>
            {previewAnalysis.attachedPhotos && previewAnalysis.attachedPhotos.length > 0 && (
              <div className="mt-6">
                <h4 className="text-sm font-semibold text-slate-200 mb-2">
                  Anexo fotogrÃ¡fico
                </h4>
                <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                  {previewAnalysis.attachedPhotos.map((url, idx) => (
                    <div
                      key={idx}
                      className="relative rounded-lg overflow-hidden border border-slate-700 aspect-video bg-black"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={url}
                        alt={`Foto ${idx + 1} del expediente`}
                        className="object-cover w-full h-full"
                      />
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {isRenaming && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div role="dialog" aria-modal="true" className="cursor-anchored-dialog bg-slate-900 border border-slate-800 rounded-xl max-w-md w-full p-6 shadow-2xl relative">
            <h3 className="text-lg font-bold text-white mb-2 flex items-center gap-2">
              âœï¸ Modificar Nombre de Expediente
            </h3>
            <p className="text-xs text-slate-400 mb-4">
              Cambia el nombre de identificaciÃ³n de este expediente de manera permanente.
            </p>
            <div className="space-y-4 mb-6">
              <div>
                <label className="block text-xs font-bold text-slate-400 uppercase tracking-wider mb-2">Nuevo Nombre:</label>
                <input
                  type="text"
                  value={renameInput}
                  onChange={(e) => setRenameInput(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 hover:border-slate-700 focus:border-sky-500 rounded-lg p-2.5 text-sm text-slate-100 outline-none"
                  placeholder="Ej. Aguascalientes Operativo Norte"
                />
              </div>
            </div>
            <div className="flex justify-end gap-3">
              <button
                type="button"
                onClick={() => {
                  setIsRenaming(false);
                  setRenameInput("");
                }}
                className="px-4 py-2 text-xs font-semibold text-slate-400 hover:text-white transition-colors"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleRenameActiveProject}
                disabled={!renameInput.trim() || renameInput.trim() === project.nombre}
                className="px-4 py-2 text-xs font-bold bg-sky-600 hover:bg-sky-500 disabled:bg-slate-800 disabled:text-slate-500 text-white rounded-lg shadow-lg transition-colors"
              >
                Guardar Cambios
              </button>
            </div>
          </div>
        </div>
      )}
      {pendingDeleteAnalysisId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div role="dialog" aria-modal="true" className="cursor-anchored-dialog bg-slate-900 border border-red-900/60 rounded-xl max-w-md w-full p-6 shadow-2xl">
            <h3 className="text-lg font-bold text-white mb-2">Eliminar dictamen oficial</h3>
            {deleteAnalysisStep === "password" && (
              <>
                <p className="text-xs text-slate-300 mb-4">
                  Esta acciÃ³n elimina definitivamente el dictamen guardado. Ingresa tu contraseÃ±a para autorizar la revisiÃ³n de eliminaciÃ³n.
                </p>
                <input
                  type="password"
                  value={deletePasswordInput}
                  onChange={(e) => setDeletePasswordInput(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 focus:border-red-500 rounded-lg p-2.5 text-sm text-slate-100 outline-none mb-5"
                  placeholder="ContraseÃ±a de autorizaciÃ³n"
                />
              </>
            )}
            {deleteAnalysisStep === "institutional" && (
              <p className="text-xs text-slate-300 mb-5">
                ContraseÃ±a validada. Confirma institucionalmente que deseas continuar con la eliminaciÃ³n del dictamen oficial.
              </p>
            )}
            {deleteAnalysisStep === "final" && (
              <p className="text-xs text-red-200 mb-5">
                ConfirmaciÃ³n final requerida. Al seleccionar eliminar definitivamente se ejecutarÃ¡ el borrado permanente del dictamen oficial.
              </p>
            )}
            <div className="flex justify-end gap-3">
              <button
                type="button"
                onClick={cancelDeleteAnalysis}
                className="px-4 py-2 text-xs font-semibold text-slate-400 hover:text-white transition-colors"
              >
                Cancelar
              </button>
              {deleteAnalysisStep === "password" && (
                <button
                  type="button"
                  onClick={confirmDeleteAnalysisPassword}
                  className="px-4 py-2 text-xs font-bold bg-red-700 hover:bg-red-600 text-white rounded-lg shadow-lg transition-colors"
                >
                  Validar ContraseÃ±a
                </button>
              )}
              {deleteAnalysisStep === "institutional" && (
                <button
                  type="button"
                  onClick={confirmDeleteAnalysisInstitutional}
                  className="px-4 py-2 text-xs font-bold bg-red-700 hover:bg-red-600 text-white rounded-lg shadow-lg transition-colors"
                >
                  Confirmar EliminaciÃ³n
                </button>
              )}
              {deleteAnalysisStep === "final" && (
                <button
                  type="button"
                  onClick={confirmDeleteAnalysisFinal}
                  className="px-4 py-2 text-xs font-bold bg-red-700 hover:bg-red-600 text-white rounded-lg shadow-lg transition-colors"
                >
                  Eliminar Definitivamente
                </button>
              )}
            </div>
          </div>
        </div>
      )}
      {pendingPhotoDeleteId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div role="dialog" aria-modal="true" className="cursor-anchored-dialog bg-slate-900 border border-slate-800 rounded-xl max-w-md w-full p-6 shadow-2xl">
            <h3 className="text-lg font-bold text-white mb-2">Eliminar fotografÃ­a</h3>
            <p className="text-xs text-slate-300 mb-5">Confirma la eliminaciÃ³n de esta fotografÃ­a del expediente.</p>
            <div className="flex justify-end gap-3">
              <button type="button" onClick={() => setPendingPhotoDeleteId(null)} className="px-4 py-2 text-xs font-semibold text-slate-400 hover:text-white transition-colors">
                Cancelar
              </button>
              <button type="button" onClick={confirmDeletePhoto} className="px-4 py-2 text-xs font-bold bg-red-700 hover:bg-red-600 text-white rounded-lg shadow-lg transition-colors">
                Eliminar
              </button>
            </div>
          </div>
        </div>
      )}
      {pendingUnlinkGeo && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div role="dialog" aria-modal="true" className="cursor-anchored-dialog bg-slate-900 border border-slate-800 rounded-xl max-w-md w-full p-6 shadow-2xl">
            <h3 className="text-lg font-bold text-white mb-2">Desvincular informe GEOINT</h3>
            <p className="text-xs text-slate-300 mb-5">Confirma la desvinculaciÃ³n del informe de geointeligencia asociado a este expediente.</p>
            <div className="flex justify-end gap-3">
              <button type="button" onClick={() => setPendingUnlinkGeo(false)} className="px-4 py-2 text-xs font-semibold text-slate-400 hover:text-white transition-colors">
                Cancelar
              </button>
              <button type="button" onClick={confirmUnlinkGeoReport} className="px-4 py-2 text-xs font-bold bg-sky-700 hover:bg-sky-600 text-white rounded-lg shadow-lg transition-colors">
                Desvincular
              </button>
            </div>
          </div>
        </div>
      )}

      <SweepIntegrationModal />
      {toast && (
        <CEIPOLToast
          type={toast.type}
          message={toast.message}
          onClose={() => setToast(null)}
        />
      )}
    </div></PerfiladorWorkflow>
  );
}
