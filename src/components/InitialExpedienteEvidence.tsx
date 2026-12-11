"use client";

import {PerfiladorFlowSection} from './PerfiladorWorkflow';
import { imageDeletionBlockReason } from "@/utils/expedienteImageDeletion";
import { useRef, useState } from "react";
import { useAuth } from "@/context/AuthContext";
import { useProject, type AlbumPhoto } from "@/context/ProjectContext";
import { GeointTemporalComparativeEngine } from "@/modules/geoint/GeointTemporalComparativeEngine";
import { TemporalComparisonHistory } from './TemporalComparisonHistory';
import { newEvidenceCaptureId } from "@/services/projectEvidenceQueue";
import { initialGeographyImageSlots,initialEvidenceLabel, initialReplacementHistory, initialTemporalEvidence, INITIAL_REPLACEMENT_RADIUS_METERS } from "@/utils/initialExpedienteEvidence";
import { getCanonicalGeographyCoordinates } from "@/utils/canonicalProjectGeography";
import { replaceExpedienteNode, replacementImagePoint, resolveExpedienteImageLocation, type ExpedienteImageInput } from "@/utils/expedienteImageInput";
import type { GeoEvidence } from "@/types/geointEvidence";

type PendingReplacement = { photo: AlbumPhoto; file: File; method: ExpedienteImageInput; captureId: string };
type ReplacementState = { capture: PendingReplacement; stage: "ready" | "locating" | "saving"; error?: string };

export function InitialExpedienteEvidence({ projectId }: { projectId: string }) {
  const { project, album, isReadOnly, uploadAndAddPhoto, removePhotoFromAlbum } = useProject();
  const { user } = useAuth();
  const [replacements, setReplacements] = useState<Record<string, ReplacementState>>({});
  const activeReplacements = useRef(new Map<string, AbortController>());
  const [addition, setAddition] = useState<{ file: File; method: ExpedienteImageInput; captureId: string; kind: "POI" | "NODE" } | null>(null);
  const [fileCoordinates, setFileCoordinates] = useState({ lat: "", lng: "" });
  const [afterOrder, setAfterOrder] = useState(1);
  const [pair, setPair] = useState<{ current: GeoEvidence; historical: GeoEvidence } | null>(null);
  const [historyRevision,setHistoryRevision]=useState(0);
  const [viewedHistoryId, setViewedHistoryId] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);
  const slots=initialGeographyImageSlots(project?.canonicalGeography,album);
  const initial=slots.flatMap(slot=>slot.photo?[slot.photo]:[]);

  const locate = (signal?: AbortSignal) => new Promise<GeolocationPosition>((resolve, reject) => {
    if (!navigator.geolocation) { reject(Error("Activa la ubicación del dispositivo para confirmar la captura.")); return; }
    const timeoutError = Error("El GPS tardó demasiado. Mantén esta pantalla abierta y reintenta desde el punto de captura.");
    // Some mobile browsers suspend the native timeout while waiting for permission.
    const timer = window.setTimeout(() => {
      cleanup();
      reject(timeoutError);
    }, 32000);
    function cleanup() {
      window.clearTimeout(timer);
      signal?.removeEventListener("abort", abort);
    }
    function abort() {
      cleanup();
      reject(new DOMException("Captura cancelada", "AbortError"));
    }
    signal?.addEventListener("abort", abort, { once: true });
    navigator.geolocation.getCurrentPosition(position => {
      cleanup();
      resolve(position);
    }, error => {
      cleanup();
      if (error.code === 1) {
        reject(Error("El navegador no tiene permiso de ubicación. Actívalo para este sitio y vuelve a confirmar."));
      } else if (error.code === 3) {
        reject(timeoutError);
      } else {
        reject(Error("El celular no pudo determinar tu ubicación. Comprueba que la localización esté activa y vuelve a confirmar."));
      }
    }, { enableHighAccuracy: true, maximumAge: 0, timeout: 30000 });
  });

  function clearReplacement(photoId: string) {
    activeReplacements.current.get(photoId)?.abort();
    activeReplacements.current.delete(photoId);
    setReplacements(previous => {
      const next = { ...previous };
      delete next[photoId];
      return next;
    });
  }

  async function replace(pending: PendingReplacement) {
    const photoId = pending.photo.id;
    if (isReadOnly || project?.id !== projectId || activeReplacements.current.has(photoId)) return;
    const attempt = new AbortController();
    activeReplacements.current.set(photoId, attempt);
    const update = (stage: ReplacementState["stage"], error?: string) => {
      setReplacements(previous => ({ ...previous, [photoId]: { capture: pending, stage, error } }));
    };
    update(pending.method === "CAMERA" ? "locating" : "saving");
    setMessage("");
    try {
      const point = replacementImagePoint(pending.photo, project.canonicalGeography);
      if (!point) throw Error("La imagen no tiene coordenadas válidas para reemplazarla.");
      const { latitude, longitude, accuracy, timestamp, gpsSource } = await resolveExpedienteImageLocation(pending.method, point, fileCoordinates, () => locate(attempt.signal), true);
      if (attempt.signal.aborted) return;
      const destination = { lat: latitude, lng: longitude };
      const geography = project.canonicalGeography;
      const ref = pending.photo.isIndependentPoi ? null : pending.photo.territorialRef;
      if (ref && geography) replaceExpedienteNode(projectId, geography, ref, destination);
      update("saving");
      await uploadAndAddPhoto(pending.file, latitude, longitude, {
        initialCaptureId: pending.captureId,
        initialEvidenceOrigin: pending.method === "FILE" ? "CABINET" : "FIELD",
        imageInputMethod: pending.method,
        collectionMethod: pending.method === "FILE" ? "DESKTOP_ANALYSIS" : "IN_PERSON",
        replacesInitialPhotoId: pending.photo.id,
        geometryRole: pending.photo.geometryRole,
        territorialRef: pending.photo.territorialRef,
        isIndependentPoi: pending.photo.isIndependentPoi,
        tipo: initialEvidenceLabel(pending.photo),
        evidenceOrigin: pending.method === "FILE" ? "REMOTE" : "FIELD",
        gpsSource,
        gpsLat: pending.method === "CAMERA" ? latitude : null,
        gpsLng: pending.method === "CAMERA" ? longitude : null,
        gpsAccuracy: accuracy,
        gpsTimestamp: timestamp,
      });
      clearReplacement(photoId);
      setMessage("Imagen guardada. La imagen reemplazada está disponible en la cintilla del Reloj.");
    } catch (error) {
      if (!attempt.signal.aborted) update("ready", error instanceof Error ? error.message : "No se pudo guardar la captura. Puedes reintentar.");
    } finally {
      if (activeReplacements.current.get(photoId) === attempt) activeReplacements.current.delete(photoId);
    }
  }

  async function addImage() {
    if (!addition || isReadOnly || project?.id !== projectId || inFlight.current) return;
    inFlight.current = true; setBusy(true); setMessage("");
    try {
      const { latitude, longitude, accuracy, timestamp, gpsSource } = await resolveExpedienteImageLocation(addition.method, null, fileCoordinates, locate);
      await uploadAndAddPhoto(addition.file, latitude, longitude, {
        initialCaptureId: addition.captureId, initialEvidenceOrigin: addition.method === "FILE" ? "CABINET" : "FIELD", evidenceOrigin: addition.method === "FILE" ? "REMOTE" : "FIELD",
        imageInputMethod: addition.method, collectionMethod: addition.method === "FILE" ? "DESKTOP_ANALYSIS" : "IN_PERSON",
        gpsSource, gpsLat: addition.method === "CAMERA" ? latitude : null, gpsLng: addition.method === "CAMERA" ? longitude : null, gpsAccuracy: accuracy, gpsTimestamp: timestamp,
        isIndependentPoi: addition.kind === "POI", geometryRole: addition.kind === "POI" ? "NONE" : project.geometryType === "lineal" ? "INTERMEDIATE" : "VERTEX",
        tipo: addition.kind === "POI" ? "POI" : project.geometryType === "lineal" ? "Nodo Intermedio" : "Vértice",
        ...(addition.kind === "NODE" ? { addAfterTerritorialOrder: afterOrder } : {}),
      });
      setAddition(null); setMessage("Imagen guardada. La geografía y sus imágenes están actualizadas.");
    } catch (error) { setMessage(error instanceof Error ? error.message : "No se pudo guardar la imagen. Puedes reintentar."); }
    finally { inFlight.current = false; setBusy(false); }
  }
  const points = getCanonicalGeographyCoordinates(project?.canonicalGeography);
  const canAddNode = project?.canonicalGeography?.geometry.type === "LineString" || project?.canonicalGeography?.geometry.type === "Polygon";

  return <section id="expediente-imagenes-iniciales" aria-labelledby="initial-evidence-title" className="scroll-mt-52 space-y-4 rounded-2xl border border-sky-500/70 bg-slate-900 p-4 sm:p-6">
    <h2 id="initial-evidence-title" className="text-lg font-semibold text-slate-100">Imágenes de la geografía</h2>
    <p className="text-sm text-slate-300">Agrega o reemplaza imágenes desde archivo o con la cámara del celular. Las imágenes anteriores se conservan en la cintilla del Reloj.</p>
    <p className="text-sm text-slate-300">{initial.length} fotografías vigentes. Cada tarjeta corresponde al número del vértice o nodo en el mapa.</p>
    <PerfiladorFlowSection step="clock"><p className="text-sm text-slate-300">Selecciona una toma anterior para contraponerla con la vigente. Si no hay fotografías anteriores, puedes continuar con el expediente.</p></PerfiladorFlowSection>
    {message && <p role="status" className="text-sm text-slate-200">{message}</p>}
    {initial.length === 0 && <p className="text-sm text-slate-300">Aún no hay imágenes iniciales guardadas.</p>}
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {slots.map(slot => {
        const photo=slot.photo;
        if(!photo)return <article key={slot.key} data-missing-geography-image={slot.order} className="space-y-3 rounded-xl border border-amber-500 p-3 text-slate-100"><h3 className="font-semibold">{slot.label}</h3><p className="text-sm">Este vértice o nodo está guardado en el mapa, pero no tiene una fotografía vigente vinculada. Las tomas anteriores se conservan en el historial.</p></article>;
        const history = initialReplacementHistory(photo, album).filter(item => item.previewUrl && !item.deleted);
        const viewed = history.find(item => item.id === viewedHistoryId);
        const historical = viewed && initialTemporalEvidence(viewed, true);
        const current = initialTemporalEvidence(photo, false);
        const replacement = replacements[photo.id];
        const replacing = Boolean(replacement && replacement.stage !== "ready");
        const deletionBlocked = imageDeletionBlockReason(projectId, project?.canonicalGeography, photo);
        return <article key={photo.id} className="space-y-3 overflow-hidden rounded-xl border border-slate-600 p-3 text-slate-100">
          <h3 className="font-semibold">{initialEvidenceLabel(photo)}</h3>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {photo.previewUrl?<img src={photo.previewUrl} alt={initialEvidenceLabel(photo)} loading="lazy" className="aspect-video w-full rounded-lg bg-slate-950 object-contain" />:<p className="text-sm">La fotografía está vinculada, pero su vista previa no está disponible.</p>}
          {photo.initialEvidenceOrigin && <p className="text-sm text-slate-300">{photo.imageInputMethod === "FILE" ? "Archivo aportado" : photo.initialEvidenceOrigin === "CABINET" ? "Gabinete" : "En campo"}</p>}
          <p className="text-xs text-slate-400">{photo.lat?.toFixed(6)}, {photo.lng?.toFixed(6)}</p>
          {!isReadOnly && !replacement && !addition && <div className="flex flex-wrap gap-2">
            {(["FILE", "CAMERA"] as const).map(method => <label key={method} className="flex min-h-11 cursor-pointer items-center rounded-xl border border-sky-400 px-3 py-2 text-sm font-semibold focus-within:ring-2 focus-within:ring-sky-400">
              {method === "FILE" ? "Reemplazar desde archivo / galería" : "Reemplazar con cámara del celular"}
              <input type="file" accept="image/*" {...(method === "CAMERA" ? { capture: "environment" as const } : {})} className="sr-only" onChange={event => {
                const file = event.target.files?.[0]; event.target.value = "";
                if (!file) return;
                const capture = { photo, file, method, captureId: newEvidenceCaptureId() };
                setReplacements(previous => ({ ...previous, [photo.id]: { capture, stage: "ready" } }));
              }} />
            </label>)}
          </div>}
          {!isReadOnly && !replacement && !addition && <div className="space-y-1">
            <button type="button" disabled={busy || Boolean(deletionBlocked)} title={deletionBlocked || "Retirar imagen y actualizar la geografía"} className="min-h-11 rounded-xl border border-red-400 px-3 py-2 text-sm text-red-200 disabled:opacity-40" onClick={async () => {
              if (inFlight.current || !window.confirm("¿Borrar esta imagen? Si corresponde a un nodo o vértice adicional, se retirará también del trazado. La geografía debe permanecer válida.")) return;
              inFlight.current=true;setBusy(true);setMessage("");
              try { await removePhotoFromAlbum(photo.id);setMessage("Imagen retirada. La geografía conserva su integridad."); }
              catch(error) { setMessage(error instanceof Error ? error.message : "No se pudo borrar la imagen."); }
              finally {inFlight.current=false;setBusy(false);}
            }}>Borrar imagen</button>
            {deletionBlocked && <p className="text-xs text-slate-400">{deletionBlocked}</p>}
          </div>}
          {replacement && <div className="space-y-2 text-sm">
            <p className="break-words">{replacement.capture.file.name}</p>
            {replacing && <p role="status">{replacement.stage === "locating" ? "Validando ubicación GPS…" : "Guardando reemplazo…"}</p>}
            {replacement.error && <p role="alert" className="text-amber-200">{replacement.error}</p>}
            {!replacing && !isReadOnly && <>
              <p>{replacement.capture.method === "FILE" ? "El archivo se asignará a las coordenadas de esta imagen." : "Se usará la ubicación del celular y se verificará la coherencia de la geografía."}</p>
              <button type="button" onClick={() => void replace(replacement.capture)} className="min-h-11 rounded-xl bg-sky-600 px-3 text-white">{replacement.error ? "Reintentar reemplazo" : replacement.capture.method === "CAMERA" ? "Confirmar ubicación y reemplazar" : "Confirmar reemplazo"}</button>
            </>}
            {replacement.stage !== "saving" && !isReadOnly && <button type="button" onClick={() => clearReplacement(photo.id)} className="min-h-11 px-3 underline">Cancelar y elegir otra foto</button>}
          </div>}
          <PerfiladorFlowSection step="clock">{history.length>0&&<article data-clock-source={photo.id} className="my-4 space-y-3 rounded-xl border border-slate-600 p-4"><h3 className="font-semibold text-slate-100">{initialEvidenceLabel(photo)}</h3>{history.length > 0 && <div aria-label="Cintilla del Reloj" className="flex gap-2 overflow-x-auto">
            {history.map(previous => (
              <button key={previous.id} type="button" aria-expanded={viewed?.id === previous.id} className="w-28 shrink-0 rounded border border-sky-400 p-1 text-xs" onClick={() => setViewedHistoryId(viewed?.id === previous.id ? null : previous.id)}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={previous.previewUrl} alt="" className="h-16 w-full object-contain" />Ver toma anterior<br />{previous.gpsTimestamp ? new Date(previous.gpsTimestamp).toLocaleDateString("es-MX") : "Fecha no disponible"}
              </button>
            ))}
          </div>}{viewed&&<div className="space-y-3"><div className="grid gap-3 sm:grid-cols-2"><figure><figcaption className="mb-2 text-sm">Fotografía vigente</figcaption><img src={photo.previewUrl} alt="Fotografía vigente para comparar" className="h-72 w-full object-contain bg-black"/></figure><figure><figcaption className="mb-2 text-sm">Fotografía anterior</figcaption><img src={viewed.previewUrl} alt="Fotografía anterior para comparar" className="h-72 w-full object-contain bg-black"/></figure></div><a href={viewed.previewUrl} target="_blank" rel="noreferrer" className="text-sm text-sky-300 underline">Abrir foto anterior a tamaño completo</a>{current&&historical&&<button type="button" className="ml-3 min-h-11 rounded bg-sky-700 px-3 text-sm text-white" onClick={()=>setPair({current,historical})}>Analizar comparación con IA</button>}</div>}</article>}</PerfiladorFlowSection>
        </article>;
      })}
    </div>
    {!isReadOnly && <div className="space-y-3 border-t border-slate-700 pt-4">
      {!addition && <div className="flex flex-wrap gap-3">
        {(["POI", ...(canAddNode ? ["NODE"] : [])] as Array<"POI" | "NODE">).map(kind => <div key={kind} className="space-y-2 rounded-xl border border-slate-600 p-3">
          <p className="text-sm font-semibold text-slate-100">{kind === "POI" ? "Agregar POI" : project?.geometryType === "lineal" ? "Agregar nodo intermedio" : "Agregar vértice"}</p>
          <div className="flex flex-wrap gap-2">{(["FILE", "CAMERA"] as const).map(method => <label key={method} className="min-h-11 cursor-pointer rounded-xl border border-sky-400 px-3 py-2 text-sm text-slate-100 focus-within:ring-2 focus-within:ring-sky-400">
            {method === "FILE" ? "Archivo / galería" : "Cámara del celular"}
            <input type="file" accept="image/*" {...(method === "CAMERA" ? { capture: "environment" as const } : {})} className="sr-only" onChange={event => { const file = event.target.files?.[0]; event.target.value = ""; if (file) { setAddition({ file, method, captureId: newEvidenceCaptureId(), kind }); setFileCoordinates({lat:"",lng:""}); setAfterOrder(1); setMessage(""); } }} />
          </label>)}</div>
        </div>)}
      </div>}
      {addition && <div className="space-y-3 text-sm text-slate-100">
        <p>{addition.file.name}</p>
        {addition.kind === "NODE" && project?.geometryType !== "lineal" && <label className="block">Insertar después de
          <select className="ml-2 rounded bg-slate-800 p-2" disabled={busy} value={afterOrder} onChange={event => setAfterOrder(Number(event.target.value))}>
            {points.map((_, index) => <option key={index} value={index + 1}>Vértice {index + 1}</option>)}
          </select>
        </label>}
        {addition.kind === "NODE" && project?.geometryType === "lineal" && <p>La línea se ajustará automáticamente por ubicación entre el nodo inicial y el final.</p>}
        {addition.method === "FILE" ? <div className="space-y-2">
          <p>Indica las coordenadas del punto al que corresponde el archivo.</p>
          <div className="grid gap-2 sm:grid-cols-2">
            <label>Latitud<input type="number" step="any" min="-90" max="90" disabled={busy} value={fileCoordinates.lat} onChange={event => setFileCoordinates(previous => ({...previous,lat:event.target.value}))} className="block w-full rounded bg-slate-800 p-2" /></label>
            <label>Longitud<input type="number" step="any" min="-180" max="180" disabled={busy} value={fileCoordinates.lng} onChange={event => setFileCoordinates(previous => ({...previous,lng:event.target.value}))} className="block w-full rounded bg-slate-800 p-2" /></label>
          </div>
        </div> : <p>Se utilizará tu ubicación GPS actual. Confirma estando en el punto de captura.</p>}
        <button type="button" disabled={busy} className="min-h-11 rounded-xl bg-sky-600 px-3 disabled:opacity-50" onClick={() => void addImage()}>{busy ? "Guardando…" : "Confirmar imagen y ubicación"}</button>
        <button type="button" disabled={busy} className="min-h-11 px-3 underline" onClick={() => setAddition(null)}>Cancelar</button>
      </div>}
    </div>}
    <PerfiladorFlowSection step="clock"><TemporalComparisonHistory projectId={projectId} revision={historyRevision} /></PerfiladorFlowSection>
    {pair && <PerfiladorFlowSection step="clock"><GeointTemporalComparativeEngine isOpen autoAnalyze projectId={projectId} analystName={user?.username}
      evidenceA={pair.current} evidenceB={pair.historical} toleranceMeters={INITIAL_REPLACEMENT_RADIUS_METERS} onComparisonGenerated={() => setHistoryRevision(v=>v+1)} onClose={() => {setPair(null);setHistoryRevision(v=>v+1);}} /></PerfiladorFlowSection>}
  </section>;
}
