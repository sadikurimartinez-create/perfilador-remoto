"use client";

import {AdditionalEvidenceCapture} from './AdditionalEvidenceCapture';
import {additionalEvidenceKind,isAdditionalCaptureQueueItem} from '@/utils/additionalEvidenceIntake';
import { shouldRetryCabinetIntegration } from "@/utils/firebaseStorageFailure";
import { useRef, useState, useEffect } from "react";
import exifr from "exifr";
import {useAuth} from "@/context/AuthContext";
import {parseFieldCoordinates} from "@/services/fieldProjectDraftStore";
import {newEvidenceCaptureId,queueEvidence,listQueuedEvidence,removeQueuedEvidence,readCabinetBridge,saveCabinetBridge,removeCabinetBridge,type QueuedEvidence,type CabinetEvidenceBridge} from "@/services/projectEvidenceQueue";
import { useProject } from "@/context/ProjectContext";
import { CEIPOLButton } from "./ui/CEIPOLButton";
import { CEIPOLCard } from "./ui/CEIPOLCard";
import { CEIPOLToast } from "./ui/CEIPOLToast";
import { isAdditionalPhotoEvidence } from "@/utils/institutionalProductsUi";
import { mapStreetViewToAlbumPhoto } from "@/modules/streetView/streetViewMapper";
import type { CabinetCompletionResult } from "./cabinet/cabinetCompletionContract";

function getFallbackLocation(): Promise<{ lat: number; lng: number }> {
  return new Promise((resolve, reject) => {
    if (typeof navigator?.geolocation?.getCurrentPosition !== "function") {
      reject(new Error("El navegador de este celular no soporta geolocalización."));
      return;
    }
    // Aumentamos el tiempo a 40 segundos para dar más tiempo a dispositivos móviles e iOS en interiores
    const timeout = setTimeout(() => reject(new Error("Tiempo de espera agotado buscando satélites GPS. Revise los permisos de Safari/Chrome o salga a un área despejada.")), 40000);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        clearTimeout(timeout);
        resolve({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
        });
      },
      (err) => {
        clearTimeout(timeout);
        let errMsg = "Error de GPS.";
        if (err.code === 1) errMsg = "Permiso de ubicación DENEGADO. Active el GPS en Ajustes > Privacidad para su navegador.";
        if (err.code === 2) errMsg = "Posición no disponible. Intente salir a un área despejada.";
        if (err.code === 3) errMsg = "Tiempo de espera agotado por el sensor GPS del dispositivo.";
        reject(new Error(errMsg));
      },
      { enableHighAccuracy: true, timeout: 35000, maximumAge: 30000 }
    );
  });
}

function getDeviceLocation(): Promise<{ lat: number; lng: number; accuracy: number | null; timestamp: number | null }> {
  return new Promise((resolve, reject) => {
    if (typeof navigator?.geolocation?.getCurrentPosition !== "function") {
      reject(new Error("El navegador de este celular no soporta geolocalización."));
      return;
    }
    const timeout = setTimeout(() => reject(new Error("Tiempo de espera agotado buscando satélites GPS. Revise los permisos de Safari/Chrome o salga a un área despejada.")), 40000);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        clearTimeout(timeout);
        resolve({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy: pos.coords.accuracy ?? null,
          timestamp: pos.timestamp ?? Date.now(),
        });
      },
      (err) => {
        clearTimeout(timeout);
        let errMsg = "Error de GPS.";
        if (err.code === 1) errMsg = "Permiso de ubicación DENEGADO. Active el GPS en Ajustes > Privacidad para su navegador.";
        if (err.code === 2) errMsg = "Posición no disponible. Intente salir a un área despejada.";
        if (err.code === 3) errMsg = "Tiempo de espera agotado por el sensor GPS del dispositivo.";
        reject(new Error(errMsg));
      },
      { enableHighAccuracy: true, timeout: 35000, maximumAge: 0 } // Desactivar caché de ubicación para forzar sensor físico
    );
  });
}

function getCoordinatesDistance(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371000; // Radio de la Tierra en metros
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLng = (lng2 - lng1) * Math.PI / 180;
  const a = 
    Math.sin(dLat/2) * Math.sin(dLat/2) +
    Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * 
    Math.sin(dLng/2) * Math.sin(dLng/2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
  return R * c;
}

function coordinatesMatch(lat1: number, lng1: number, lat2: number, lng2: number, thresholdMeters: number = 100): boolean {
  const distance = getCoordinatesDistance(lat1, lng1, lat2, lng2);
  return distance <= thresholdMeters;
}

function generateSafeId(): string {
  if (typeof crypto !== "undefined" && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;
}

function ElapsedTime({ running }: { running: boolean }) {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    if (!running) {
      setSeconds(0);
      return;
    }
    const interval = setInterval(() => setSeconds(s => s + 1), 1000);
    return () => clearInterval(interval);
  }, [running]);
  if (!running) return null;
  const m = Math.floor(seconds / 60).toString().padStart(2, '0');
  const s = (seconds % 60).toString().padStart(2, '0');
  return <span className="font-mono bg-black/20 px-1.5 py-0.5 rounded inline-block ml-1">{m}:{s}</span>;
}

interface ManualQueueItem {
  queueId?:string;
  file: File;
  diagnosticLogs: string;
  exifLat: number | null;
  exifLng: number | null;
  gpsLat: number | null;
  gpsLng: number | null;
  gpsAccuracy: number | null;
  gpsTimestamp: number | null;
}

interface PendingProjectPhotoBridgeItem {
  tipo?: string;
  geometryRole?: string;
  territorialRef?: import("@/utils/territorialEvidenceReference").TerritorialEvidenceReference | null;
  file: File;
  captureSource?: "CAMERA_IN_SITU" | "GALLERY_IMPORT";
  lat?: number | null;
  lng?: number | null;
  gpsSource?: string;
  gpsAccuracy?: number | null;
  gpsTimestamp?: number | null;
}

function isLegacyFile(value: unknown): value is File {
  return typeof File !== "undefined" && value instanceof File;
}

function isPendingProjectPhotoBridgeItem(value: unknown): value is PendingProjectPhotoBridgeItem {
  if (!value || typeof value !== "object") return false;
  const item = value as PendingProjectPhotoBridgeItem;
  return (
    isLegacyFile(item.file)
  );
}

export function CaptureAndAddPhoto() {
  const { uploadAndAddPhoto, createGeographicEntity, project, album, uploadDocument,isReadOnly } = useProject();
  const {user}=useAuth();
  const minimumPhotos = {
    individual: 1,
    lineal: 2,
    poligono: 3,
  } as const;

  const geom = (project?.geometryType as keyof typeof minimumPhotos) || "individual";
  const requiredPhotos =
    minimumPhotos[geom] || 1;

  const currentPhotos = album.filter((photo) => !isAdditionalPhotoEvidence(photo)&&Boolean(photo.territorialRef)).length;
  const additionalPhotos=album.filter(isAdditionalPhotoEvidence).length;

  const remainingPhotos =
    requiredPhotos - currentPhotos;

  const hasMinimumPhotos =
    currentPhotos >= requiredPhotos;
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ type: 'success' | 'warning' | 'error' | 'info'; message: string } | null>(null);
  const [isFetchingGPS, setIsFetchingGPS] = useState(false);
  const galleryInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const pendingProcessed = useRef(false);
  const pendingRoleMetadata = useRef(new Map<File, PendingProjectPhotoBridgeItem>());
  const cabinetProcessing = useRef(false);
  const [cabinetRetryNonce, setCabinetRetryNonce] = useState(0);
  
  const [isUploadingEvidencia, setIsUploadingEvidencia] = useState(false);
  
  // Estados para el Fallback Manual
  const [manualQueue, setManualQueue] = useState<ManualQueueItem[]>([]);
  const [manualCoords, setManualCoords] = useState({ lat: "", lng: "" });

  const [pendingEvidence,setPendingEvidence]=useState<QueuedEvidence[]>([]);
  const processingEvidence=useRef(false);
  const evidenceScope=useRef("");evidenceScope.current=String(user?.id??"")+":"+String(project?.id??"");
  const [isIntegratingCabinet,setIsIntegratingCabinet]=useState(false);
  const [cabinetPending,setCabinetPending]=useState<CabinetEvidenceBridge|null>(null);
  useEffect(()=>{
    if(!project?.id||!user?.id)return;let cancelled=false;
    setPendingEvidence([]);setManualQueue([]);setCabinetPending(null);pendingProcessed.current=false;processingEvidence.current=false;cabinetProcessing.current=false;setIsFetchingGPS(false);setIsIntegratingCabinet(false);
    void listQueuedEvidence(String(user.id),project.id).then(items=>{
      if(cancelled)return;items=items.filter(item=>item.metadata?.inputSurface!=="PHOTO_ALBUM_ADDITIONAL"&&item.metadata?.inputSurface!=="CABINET_MATERIALIZED"&&!isAdditionalCaptureQueueItem(item));setPendingEvidence(items);
      const manual=items.filter(item=>item.needsLocation).map(item=>({queueId:item.id,file:item.file,
        diagnosticLogs:String(item.metadata?.diagnosticLogs||""),exifLat:null,exifLng:null,gpsLat:null,gpsLng:null,gpsAccuracy:null,gpsTimestamp:null}));
      setManualQueue(manual);
      if(items.length)setError("Hay archivos pendientes conservados en este dispositivo. Puedes reintentar su guardado.");
    }).catch(()=>{if(!cancelled)setError("No se pudo leer la captura pendiente del dispositivo.");});
    void readCabinetBridge(String(user.id),project.id).then(bridge=>{if(!cancelled)setCabinetPending(bridge||null);}).catch(()=>{});
    return()=>{cancelled=true;};
  },[project?.id,user?.id]);


  // FASE 1: Secuencialidad. Validar que el proyecto tenga Nombre, Geometría y Explicación.
  const isProjectReady = Boolean(
    // Utilizamos type assertion (any) y fallback para evitar errores de TS y empatar con la DB
    ((project as any)?.nombre || (project as any)?.name)?.trim() &&
    project?.geometryType
  );

  const isIndividual = project?.geometryType === 'individual';


  const processFiles=async(files:File[],isLiveCapture=false,kind:'PHOTO'|'DOCUMENT'|'MIXED'='PHOTO',restored?:QueuedEvidence[])=>{
    if(!project||!user||isReadOnly||processingEvidence.current)return false;
    processingEvidence.current=true;setIsFetchingGPS(true);setError(null);
    const actorId=String(user.id),projectId=project.id,scope=String(user.id)+":"+project.id;
    const items:QueuedEvidence[]=restored??files.map(file=>{
      const previous=pendingRoleMetadata.current.get(file);
      return {id:newEvidenceCaptureId(),actorId,projectId,file,kind:kind==='MIXED'?additionalEvidenceKind(file):kind,live:isLiveCapture,createdAt:Date.now(),
        context:kind==='DOCUMENT'?'PENDIENTE DE CONTEXTUALIZAR EN GABINETE':undefined,
        metadata:previous?{tipo:previous.tipo,geometryRole:previous.geometryRole,territorialRef:previous.territorialRef,
          gpsSource:previous.gpsSource,gpsAccuracy:previous.gpsAccuracy,gpsTimestamp:previous.gpsTimestamp}:{inputSurface:"CAPTURE_PANEL"},
        lat:previous?.lat??null,lng:previous?.lng??null} satisfies QueuedEvidence;
    });
    let queued=false;
    try{
      for(const item of items)await queueEvidence(item);
      queued=true;if(evidenceScope.current===scope)setPendingEvidence((await listQueuedEvidence(actorId,projectId)).filter(item=>item.metadata?.inputSurface!=="PHOTO_ALBUM_ADDITIONAL"&&item.metadata?.inputSurface!=="CABINET_MATERIALIZED"&&!isAdditionalCaptureQueueItem(item)));
      let device:{lat:number;lng:number;accuracy:number|null;timestamp:number|null}|null=null;
      if(!restored&&items.some(item=>!isAdditionalCaptureQueueItem(item)&&item.kind==='PHOTO'&&item.live&&(item.lat==null||item.lng==null))){
        try{device=await getDeviceLocation();}catch{/* Missing GPS requires explicit manual placement. */}
      }
      const manual:ManualQueueItem[]=[];
      for(const item of items){
        if(evidenceScope.current!==scope)throw Error("La carga quedó pendiente en su expediente de origen.");
        if(item.actorId!==actorId||item.projectId!==projectId)throw Error("La captura no pertenece a este expediente.");
        if(isAdditionalCaptureQueueItem(item)){window.dispatchEvent(new CustomEvent('perfilador:additional-evidence-queue-changed',{detail:{actorId,projectId}}));continue;}
        let exif:{latitude:number;longitude:number}|null=null;
        try{const candidate=item.kind==='PHOTO'?await exifr.gps(item.file):null;if(candidate&&Number.isFinite(candidate.latitude)&&Number.isFinite(candidate.longitude)&&Math.abs(candidate.latitude)<=90&&Math.abs(candidate.longitude)<=180)exif=candidate;}catch{/* The original file remains queued. */}
        let lat=item.lat??null,lng=item.lng??null,gpsSource=item.metadata?.gpsSource||"SIN_GEOLOCALIZACION",validated=Boolean(item.metadata?.validado);
        const metadata:Record<string,any>={...item.metadata};
        if(lat===null||lng===null){
          if(item.live&&device){lat=device.lat;lng=device.lng;gpsSource="DEVICE_GPS";validated=!exif||coordinatesMatch(device.lat,device.lng,exif.latitude,exif.longitude);metadata.gpsAccuracy=device.accuracy;metadata.gpsTimestamp=device.timestamp;}
          else if(exif){lat=exif.latitude;lng=exif.longitude;gpsSource="EXIF_GPS";validated=true;}
        }
        const logs=lat!==null&&lng!==null?"Ubicación conservada de la captura o del EXIF original.":"Sin ubicación de captura; requiere asignación manual. No se usa el GPS actual para ubicar fotos importadas.";
        item.lat=lat;item.lng=lng;item.metadata={...metadata,gpsSource,validado:validated,exifLat:exif?.latitude??null,exifLng:exif?.longitude??null,diagnosticLogs:logs};item.needsLocation=lat===null||lng===null;
        await queueEvidence(item);
        if(item.needsLocation){
          manual.push({queueId:item.id,file:item.file,diagnosticLogs:logs,exifLat:exif?.latitude??null,exifLng:exif?.longitude??null,gpsLat:null,gpsLng:null,gpsAccuracy:null,gpsTimestamp:null});
          continue;
        }
        if(item.kind==='DOCUMENT'){
          await uploadDocument(item.file,item.context||"PENDIENTE DE CONTEXTUALIZAR EN GABINETE",{captureId:item.id,deferAnalysis:true,location:{lat:lat!,lng:lng!,source:"MANUAL"}});
          await removeQueuedEvidence(item.id);continue;
        }
        await uploadAndAddPhoto(item.file,lat!,lng!,{
          ...item.metadata,initialCaptureId:item.id,
          tipo:item.metadata.tipo||"Evidencia Fotográfica Adicional",geometryRole:item.metadata.geometryRole||"NONE",
          gpsSource,gpsLat:item.live?lat:null,gpsLng:item.live?lng:null,validado:validated,
          evidenceOrigin:item.live?"FIELD":undefined
        });
        await removeQueuedEvidence(item.id);pendingRoleMetadata.current.delete(item.file);
      }
      if(evidenceScope.current!==scope)return queued;
      setManualQueue(manual);
      if(manual.length)setError("Hay archivos que necesitan ubicación. Se conservaron para que puedas completarlos.");
      else setToast({type:'success',message:'Archivos guardados. Continúa con su contexto en el Álbum fotográfico.'});
    }catch(error){
      if(evidenceScope.current===scope)setError(error instanceof Error?error.message:"No se pudo guardar la imagen. Las capturas permanecen pendientes para reintentar.");
      if(!queued&&evidenceScope.current===scope)setPendingEvidence(previous=>[...previous,...items.filter(item=>!previous.some(p=>p.id===item.id))]);
    }finally{
      if(evidenceScope.current===scope){if(queued)setPendingEvidence((await listQueuedEvidence(actorId,projectId).catch(()=>items)).filter(item=>item.metadata?.inputSurface!=="PHOTO_ALBUM_ADDITIONAL"&&item.metadata?.inputSurface!=="CABINET_MATERIALIZED"&&!isAdditionalCaptureQueueItem(item)));
      processingEvidence.current=false;setIsFetchingGPS(false);}
    }
    return queued;
  };
  const handlePhotoUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    isLiveCapture: boolean = false
  ) => {
    let files = e.target.files ? Array.from(e.target.files) : [];
    await processFiles(files, isLiveCapture, isLiveCapture?"PHOTO":"MIXED");
    e.target.value = "";
  };

  useEffect(() => {
    if (!project || !user || isReadOnly || cabinetProcessing.current) return;

    const pending=cabinetPending;

    if (!pending) return;
    if (pending.projectId !== project.id) return;

    if (pending.result.geometryType !== "individual" && pending.result.geometryType !== "lineal" && pending.result.geometryType !== "poligono") {
      console.warn(
        "[CaptureAndAddPhoto] Puente Gabinete recibido para geometría todavía no habilitada:",
        pending.result.geometryType
      );
      return;
    }

    if (pending.result.contextPois.length>0&&!createGeographicEntity) {
      setError("No está disponible el servicio rector para persistir POIs de Gabinete.");
      return;
    }

    const cabinetScope=String(user.id)+":"+project.id;
    cabinetProcessing.current = true;setIsIntegratingCabinet(true);

    const processCabinetData = async () => {
      try {
        const completedEvidenceIndexes = Array.isArray(pending.completedEvidenceIndexes)
          ? pending.completedEvidenceIndexes
          : [];

        const completedPoiIds = Array.isArray(pending.completedPoiIds)
          ? pending.completedPoiIds
          : [];

        pending.completedEvidenceIndexes = completedEvidenceIndexes;
        pending.completedPoiIds = completedPoiIds;

        for (let index = 0; index < pending.result.streetViewEvidence.length; index++) {
          if(evidenceScope.current!==cabinetScope)return;
          if (completedEvidenceIndexes.includes(index)) continue;

          const evidence = pending.result.streetViewEvidence[index];

          const capture = {
            ...evidence.capture,
            geographyId:
              evidence.capture.geographyId ??
              project.canonicalGeography?.geographyId ??
              null,
          };

          const albumPhoto = mapStreetViewToAlbumPhoto(capture);

          const cached=(await listQueuedEvidence(String(user.id),project.id)).find(item=>item.id===pending.captureIds[index]);
          let file=cached?.file;
          if(!file){
            const blobResponse=await fetch(albumPhoto.previewUrl);
            if(!blobResponse.ok)throw Error("No se pudo recuperar la imagen de gabinete. Puedes reintentar.");
            const blob=await blobResponse.blob();
            file=new File([blob],"Gabinete_StreetView_"+project.id+"_"+(index+1)+".jpg",{type:blob.type||"image/jpeg"});
            await queueEvidence({id:pending.captureIds[index],actorId:String(user.id),projectId:project.id,file,kind:"PHOTO",live:false,createdAt:Date.now(),metadata:{inputSurface:"CABINET_MATERIALIZED"}});
          }

          await uploadAndAddPhoto(
            file,
            albumPhoto.lat as number,
            albumPhoto.lng as number,
            {
              initialCaptureId:pending.captureIds[index],
              initialEvidenceOrigin:"CABINET",
              tipo: albumPhoto.tipo,
              comentario: albumPhoto.comentario,
              gpsAccuracy: albumPhoto.gpsAccuracy ?? null,
              gpsTimestamp: albumPhoto.gpsTimestamp ?? null,
              gpsSource: albumPhoto.gpsSource,
              validado: albumPhoto.validado ?? true,
              isIndependentPoi: albumPhoto.isIndependentPoi ?? true,
              territorialRef: evidence.territorialRef,
              evidenceOrigin: albumPhoto.evidenceOrigin,
              collectionMethod: albumPhoto.collectionMethod,
              evidenceCategoryClass: albumPhoto.evidenceCategoryClass,
              sourceProvider: albumPhoto.sourceProvider,
              confidenceLevel: albumPhoto.confidenceLevel,
              confidencePercentage: albumPhoto.confidencePercentage,
              confidenceFactors: albumPhoto.confidenceFactors,
              streetViewCategory: albumPhoto.streetViewCategory,
              streetViewSource: albumPhoto.streetViewSource,
              streetViewMetadata: albumPhoto.streetViewMetadata,
              humanValidationStatus: albumPhoto.humanValidationStatus,
              validationSource: albumPhoto.validationSource,
              lineage: albumPhoto.lineage,
              lineageStatus: albumPhoto.lineageStatus,
              aiAnalyticalOutput: albumPhoto.aiAnalyticalOutput,
            }
          );

          completedEvidenceIndexes.push(index);
          await saveCabinetBridge(pending);
          await removeQueuedEvidence(pending.captureIds[index]);
        }

        for (const poi of pending.result.contextPois) {
          if(evidenceScope.current!==cabinetScope)return;
          if (completedPoiIds.includes(poi.id)) continue;

          if(!createGeographicEntity)throw Error("No está disponible el guardado de puntos de gabinete.");
          await createGeographicEntity({
            lat: poi.point.lat,
            lng: poi.point.lng,
            type: "POI",
            sourceOperationId:pending.poiIds[poi.id],
            name: poi.label,
            comentario: poi.description || poi.label,
            isIndependentPoi: true,
            isVertex: false,
          });

          completedPoiIds.push(poi.id);
          await saveCabinetBridge(pending);
        }

        if(evidenceScope.current!==cabinetScope)return;
        pending.retryCount = 0;
        for(const id of pending.captureIds)await removeQueuedEvidence(id);
        await removeCabinetBridge(String(user.id),project.id);
        if((window as any).pendingCabinetProjectData?.projectId===project.id)delete (window as any).pendingCabinetProjectData;
        setCabinetPending(null);

        setError(null);
        setToast({
          type: "success",
          message: "Expediente Gabinete integrado: geometría, Street View y POIs persistidos correctamente.",
        });
      } catch (err) {
        console.error(
          "[CaptureAndAddPhoto] Error integrando datos pendientes de Gabinete:",
          err
        );

        if(evidenceScope.current!==cabinetScope)return;
        const nextRetryCount = (pending.retryCount ?? 0) + 1;
        pending.retryCount = nextRetryCount;
        await saveCabinetBridge(pending).catch(()=>{});

        if (nextRetryCount < 3 && shouldRetryCabinetIntegration(err)) {
          setError(
            `Error temporal integrando Gabinete. Reintento ${nextRetryCount + 1} de 3 en curso.`
          );

          window.setTimeout(() => {
            setCabinetRetryNonce((value) => value + 1);
          }, 1500);
        } else {
          setError(
            err instanceof Error
              ? `${err.message} Las imágenes y el avance de gabinete se conservaron para reintentar.`
              : "Error al integrar la evidencia pendiente de Gabinete. Se agotaron 3 intentos automáticos."
          );
        }
      } finally {
        if(evidenceScope.current===cabinetScope){cabinetProcessing.current = false;setIsIntegratingCabinet(false);}
      }
    };

    void processCabinetData();
  }, [project, user, isReadOnly, uploadAndAddPhoto, createGeographicEntity, cabinetRetryNonce, cabinetPending]);


  useEffect(()=>{
    const pending=(window as any).pendingProjectPhotos;
    if(!project||!user||!pending?.length||pendingProcessed.current)return;
    if((window as any).pendingProjectPhotosProjectId!==project.id||(window as any).pendingProjectPhotosActorId!==String(user.id))return;
    pendingProcessed.current=true;
    const items=Array.isArray(pending)?[...pending]:[];
    const enriched=items.filter(isPendingProjectPhotoBridgeItem),legacy=items.filter(isLegacyFile);
    enriched.forEach(item=>pendingRoleMetadata.current.set(item.file,item));
    void processFiles([...legacy,...enriched.map(item=>item.file)],false).then(queued=>{
      if(queued){delete (window as any).pendingProjectPhotos;delete (window as any).pendingProjectPhotosProjectId;delete (window as any).pendingProjectPhotosActorId;}
      else pendingProcessed.current=false;
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  },[project?.id,user?.id]);

  const handleManualSubmit=async()=>{
    if(!project||!user||isReadOnly||processingEvidence.current||!manualQueue.length)return;
    const point=parseFieldCoordinates(manualCoords.lat,manualCoords.lng);
    if(!point){setError("Completa latitud y longitud válidas.");return;}
    processingEvidence.current=true;setIsFetchingGPS(true);
    const scope=String(user.id)+":"+project.id;
    const current=manualQueue[0],queued=pendingEvidence.find(item=>item.id===current.queueId);
    try{
      if(!queued)throw Error("La fotografía pendiente no está disponible; reintenta la recuperación.");
      queued.lat=point.lat;queued.lng=point.lng;queued.needsLocation=false;
      queued.metadata={...queued.metadata,gpsSource:"MANUAL",validado:false,diagnosticLogs:current.diagnosticLogs+" Ubicación indicada por el usuario; no es un GPS extraído de la fotografía."};await queueEvidence(queued);
      if(queued.kind==='DOCUMENT'){
        await uploadDocument(current.file,queued.context||"PENDIENTE DE CONTEXTUALIZAR EN GABINETE",{captureId:queued.id,deferAnalysis:true,location:{lat:point.lat,lng:point.lng,source:"MANUAL"}});
      }else{
      await uploadAndAddPhoto(current.file,point.lat,point.lng,{...queued.metadata,initialCaptureId:queued.id,
        tipo:queued.metadata?.tipo||"Evidencia Fotográfica Adicional",geometryRole:queued.metadata?.geometryRole||"NONE",
        gpsSource:"MANUAL",validado:false,diagnosticLogs:queued.metadata.diagnosticLogs});
      }
      await removeQueuedEvidence(queued.id);if(evidenceScope.current!==scope)return;setPendingEvidence((await listQueuedEvidence(String(user.id),project.id)).filter(item=>item.metadata?.inputSurface!=="PHOTO_ALBUM_ADDITIONAL"&&item.metadata?.inputSurface!=="CABINET_MATERIALIZED"&&!isAdditionalCaptureQueueItem(item)));
      setManualQueue(previous=>previous.slice(1));setManualCoords({lat:"",lng:""});setError(null);
    }catch(error){if(evidenceScope.current===scope)setError(error instanceof Error?error.message:"No se pudo guardar; la fotografía sigue pendiente.");}
    finally{if(evidenceScope.current===scope){processingEvidence.current=false;setIsFetchingGPS(false);}}
  };
  const handleEvidenciaComplementaria=async(e:React.ChangeEvent<HTMLInputElement>)=>{
    const files=e.target.files?Array.from(e.target.files):[];e.target.value="";
    if(!files.length)return;setIsUploadingEvidencia(true);
    try{await processFiles(files,false,"DOCUMENT");}finally{setIsUploadingEvidencia(false);}
  };

  return (
  <>

    {project && !hasMinimumPhotos && (
      <CEIPOLCard variant="alert" className="mb-4 border-l-4 border-l-amber-500 bg-amber-950/20 p-4 rounded-xl text-sm text-amber-200">
        
        <div className="font-semibold mb-1">
          Fotografías vinculadas al territorio
        </div>

        <div>
          La geometría{" "}
          <strong>{project.geometryType?.toUpperCase()}</strong>{" "}
          requiere mínimo{" "}
          <strong>{requiredPhotos}</strong>{" "}
          evidencia(s) fotográfica(s) georreferenciada(s).
        </div>

        <div className="mt-1">
          Actualmente hay{" "}
          <strong>{currentPhotos}</strong>{" "}
          evidencia(s) cargada(s).
        </div>

        {additionalPhotos>0&&<p className="mt-1">{additionalPhotos} imagen(es) adicional(es) ya guardadas en el expediente.</p>}
        {remainingPhotos > 0 && (
          <div className="mt-1">
            Faltan{" "}
            <strong>{remainingPhotos}</strong>{" "}
            fotografía(s) vinculadas a nodos. Clasifícalas en el álbum para acreditar el territorio.
          </div>
        )}

      </CEIPOLCard>
    )}

    <CEIPOLCard variant="glass" className="p-4 md:p-6 space-y-4 col-span-full w-full border border-slate-900 shadow-2xl relative overflow-hidden">
      {(isFetchingGPS||isIntegratingCabinet) && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/80 backdrop-blur-sm">
          <div className="flex flex-col items-center bg-slate-800 p-8 rounded-2xl shadow-2xl border border-slate-700">
            <div className="relative w-16 h-16 mb-4">
              <div className="absolute inset-0 border-4 border-sky-500/20 rounded-full"></div>
              <div className="absolute inset-0 border-4 border-sky-500 border-t-transparent rounded-full animate-spin"></div>
            </div>
          <p className="text-lg text-slate-200 font-semibold tracking-tight flex items-center justify-center gap-2">
            Procesando imagen... <ElapsedTime running={isFetchingGPS||isIntegratingCabinet} />
          </p>
            <p className="text-sm text-slate-400 mt-1">Conservando y guardando las imágenes del expediente</p>
          </div>
        </div>
      )}
      <header className="space-y-1">
        <h3 className="text-lg font-semibold text-slate-100">
          Evidencia Fotográfica
        </h3>
        <p className="text-sm text-slate-400">
          Las evidencias adicionales conservan su original y su contexto. Su ubicación es opcional.
        </p>
      </header>

      {(pendingEvidence.length>0||cabinetPending)&&(
        <div className="rounded-xl border border-amber-600/50 p-4 space-y-3" aria-label="Imágenes pendientes de guardar">
          <p className="text-sm text-amber-200">Hay imágenes pendientes conservadas en este dispositivo.</p>
          {pendingEvidence.length>0&&<p className="text-xs text-slate-300">{pendingEvidence.map(item=>item.file.name).join(" · ")}</p>}
          {pendingEvidence.length>0&&<CEIPOLButton type="button" disabled={isReadOnly||isFetchingGPS} onClick={()=>void processFiles([],false,"PHOTO",pendingEvidence)}>Reintentar archivos pendientes</CEIPOLButton>}
          {cabinetPending&&<CEIPOLButton type="button" disabled={isReadOnly||isIntegratingCabinet} onClick={()=>{cabinetPending.retryCount=0;setCabinetRetryNonce(n=>n+1);}}>Reintentar integración de gabinete</CEIPOLButton>}
          {pendingEvidence.length>0&&<CEIPOLButton type="button" variant="secondary" disabled={isReadOnly||isFetchingGPS} onClick={async()=>{
            if(!confirm("¿Retirar las imágenes pendientes de este expediente? Las imágenes ya guardadas se conservarán."))return;
            for(const item of pendingEvidence)await removeQueuedEvidence(item.id);setPendingEvidence([]);setManualQueue([]);setError(null);
          }}>Retirar imágenes pendientes</CEIPOLButton>}
        </div>
      )}

      {/* MODAL / SECCIÓN DE INGRESO MANUAL */}
      {manualQueue.length > 0 && (
        <CEIPOLCard variant="glass" className="mt-4 p-5 border border-sky-500/50 bg-slate-950/60 rounded-xl space-y-4">
          <p className="text-sm text-sky-400 font-bold uppercase tracking-wider flex items-center gap-1.5">
            🛰️ Acción Requerida: Ubicación Manual ({manualQueue.length} pendiente{manualQueue.length > 1 ? "s" : ""})
          </p>
          <p className="text-xs text-slate-400 leading-relaxed">
            El archivo <strong className="text-slate-200">&quot;{manualQueue[0].file.name}&quot;</strong> no contiene metadatos GPS válidos. Por favor, indique las coordenadas del lugar al que corresponde. Esta ubicación será una referencia del analista; no se atribuirá al GPS original del archivo.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-[10px] font-black uppercase tracking-wider text-slate-500">Latitud</label>
              <input type="number" placeholder="ej. 21.8853" value={manualCoords.lat} onChange={(e) => setManualCoords({ ...manualCoords, lat: e.target.value })} className="w-full p-2.5 bg-slate-950 border border-slate-850 hover:border-slate-800 focus:border-cyan-500/50 focus:ring-1 focus:ring-cyan-500/30 rounded-xl text-sm text-slate-100 outline-none transition-all" />
            </div>
            <div className="space-y-1">
              <label className="text-[10px] font-black uppercase tracking-wider text-slate-500">Longitud</label>
              <input type="number" placeholder="ej. -102.2916" value={manualCoords.lng} onChange={(e) => setManualCoords({ ...manualCoords, lng: e.target.value })} className="w-full p-2.5 bg-slate-950 border border-slate-850 hover:border-slate-800 focus:border-cyan-500/50 focus:ring-1 focus:ring-cyan-500/30 rounded-xl text-sm text-slate-100 outline-none transition-all" />
            </div>
          </div>
          <div className="flex flex-col gap-3 mt-2">
            <CEIPOLButton 
              onClick={async () => {
                setError("Buscando señal GPS...");
                try {
                  const loc = await getFallbackLocation();
                  setManualCoords({ lat: loc.lat.toString(), lng: loc.lng.toString() });
                  setError(null);
                } catch (err: any) {
                  setError(err.message);
                }
              }}
              variant="confirm"
              className="w-full py-2.5 font-bold shadow-lg"
            >
              📍 Obtener Mi Ubicación Actual
            </CEIPOLButton>
            <div className="flex gap-3">
              <CEIPOLButton disabled={isReadOnly||isFetchingGPS} onClick={handleManualSubmit} variant="primary" className="flex-1 py-2.5 font-bold shadow-lg">
                Guardar y Subir
              </CEIPOLButton>
              <CEIPOLButton onClick={() => { setManualQueue([]); setError(null); setManualCoords({ lat: "", lng: "" }); }} variant="secondary" className="flex-1 py-2.5 font-bold">
                Resolver después
              </CEIPOLButton>
            </div>
          </div>
        </CEIPOLCard>
      )}

      <AdditionalEvidenceCapture/>

      {error && <p className="text-sm text-red-400 mt-2">{error}</p>}

      {toast && (
        <CEIPOLToast
          type={toast.type}
          message={toast.message}
          onClose={() => setToast(null)}
        />
      )}
    </CEIPOLCard>
  </>
  );
}
