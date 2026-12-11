import { intermediateNodeLabel } from "./linearSpatialPath";
import { calculateHaversineDistanceMeters } from "@/utils/geoResolver";
import type { AlbumPhoto } from "@/context/ProjectContext";
import type { GeoEvidence } from "@/types/geointEvidence";
import {getCanonicalGeographyCoordinates,type CanonicalProjectGeography} from './canonicalProjectGeography';

export const INITIAL_REPLACEMENT_RADIUS_METERS = 25;

export function initialGeographyImageSlots(geography:CanonicalProjectGeography|null|undefined,album:readonly AlbumPhoto[]){
 const current=album.filter(photo=>!photo.deleted&&!photo.replacedByInitialPhotoId&&(photo.initialEvidenceOrigin||photo.territorialRef||photo.isIndependentPoi));
 const slots:Array<{key:string;order:number;label:string;photo?:AlbumPhoto}>=current.map(photo=>({key:photo.id,order:photo.territorialRef?.order??Infinity,label:initialEvidenceLabel(photo),photo}));
 const points=geography?.validationStatus==='VALID'?getCanonicalGeographyCoordinates(geography):[];
 points.forEach((_point,index)=>{
  const order=index+1,role=geography?.type==='POLYGON'?'VERTEX':geography?.type==='INDIVIDUAL'?'POINT':index===0?'START':index===points.length-1?'END':'INTERMEDIATE';
  if(!current.some(photo=>photo.territorialRef?.order===order&&photo.territorialRef.role===role))slots.push({key:'missing-geography-'+order,order,label:role==='VERTEX'?'Vértice '+order:role==='POINT'?'Imagen central':role==='START'?'Nodo inicial':role==='END'?'Nodo final':'Nodo intermedio '+order});
 });
 return slots.sort((a,b)=>a.order-b.order);
}

export function initialReplacementHistory<T extends Pick<AlbumPhoto, "id" | "replacesInitialPhotoId" | "replacedByInitialPhotoId">>(
  photo: T,
  album: readonly T[],
): T[] {
  const byId = new Map(album.map(item => [item.id, item]));
  const visited = new Set([photo.id]);
  const history: T[] = [];
  let current = photo;
  while (true) {
    const linked = current.replacesInitialPhotoId ? byId.get(current.replacesInitialPhotoId) : undefined;
    const previous = linked ?? album.find(item => item.replacedByInitialPhotoId === current.id);
    if (!previous || visited.has(previous.id) ||
        (previous.replacedByInitialPhotoId && previous.replacedByInitialPhotoId !== current.id)) break;
    history.push(previous);
    visited.add(previous.id);
    current = previous;
  }
  return history;
}

export function isNearbyFieldReplacement(original: { lat?: unknown; lng?: unknown }, lat: number, lng: number, accuracy: number | null | undefined, source: string | null | undefined) {
  return source === "DEVICE_GPS" && typeof accuracy === "number" && Number.isFinite(accuracy) &&
    accuracy > 0 && accuracy <= INITIAL_REPLACEMENT_RADIUS_METERS &&
    typeof original.lat === "number" && typeof original.lng === "number" &&
    calculateHaversineDistanceMeters(original.lat, original.lng, lat, lng) <= INITIAL_REPLACEMENT_RADIUS_METERS;
}

export function initialEvidenceLabel(photo: AlbumPhoto) {
  const ref = photo.territorialRef;
  if (ref?.role === "POINT") return "Imagen central";
  if (ref?.role === "START") return "Nodo inicial";
  if (ref?.role === "END") return "Nodo final";
  if (ref?.geometryType === "lineal") return "Nodo intermedio " + intermediateNodeLabel(ref.nodeId);
  if (ref?.role === "VERTEX") return "Vértice " + ref.order;
  return "Punto de interés";
}

export function initialTemporalEvidence(photo: AlbumPhoto, historical: boolean): GeoEvidence | null {
  if (!photo.previewUrl || !photo.expedienteId || !photo.traceabilityId || !photo.sourceEvidenceId ||
      typeof photo.lat !== "number" || typeof photo.lng !== "number") return null;
  const isStreetView = Boolean(photo.streetViewMetadata || photo.sourceProvider === "GOOGLE_STREET_VIEW");
  const date = isStreetView ? photo.streetViewMetadata?.captureDate : photo.gpsTimestamp;
  const captureDate = date && Number.isFinite(new Date(date).getTime()) ? typeof date === "string" && /^\d{4}-\d{2}$/.test(date) ? date : new Date(date).toISOString().slice(0, 10) : undefined;
  return {
    id: photo.evidenceId || photo.id,
    expedienteId: photo.expedienteId,
    traceabilityId: photo.traceabilityId,
    sourceEvidenceId: photo.sourceEvidenceId,
    geographyId: photo.geographyId,
    source: isStreetView ? (historical ? "STREET_VIEW_HISTORICAL" : "STREET_VIEW_MANUAL") : "FIELD_PHOTO",
    coordinates: { lat: photo.lat, lng: photo.lng },
    captureDate,
    imageReference: photo.previewUrl,
    metadata: { sourceProvider: isStreetView ? "GOOGLE_STREET_VIEW" : historical || photo.imageInputMethod === "FILE" ? undefined : "CEIPOL_FIELD", ...(photo.imageInputMethod === "FILE" ? { category: "FILE_UPLOAD" } : {}) },
    status: "PENDING_REVIEW",
    lineage: photo.lineage,
    lineageStatus: photo.lineageStatus,
  };
}
