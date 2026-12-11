import { isNearbyFieldReplacement, INITIAL_REPLACEMENT_RADIUS_METERS } from "./initialExpedienteEvidence";
import { getCanonicalGeographyCoordinates, type CanonicalProjectGeography } from "./canonicalProjectGeography";
import { geographicEvidenceCoordinates } from "./geographicEvidencePresentation";
import type { TerritorialEvidenceReference } from "./territorialEvidenceReference";
export { replaceExpedienteNode } from "./expedienteGeographyEditing";

export type ExpedienteImageInput = "FILE" | "CAMERA";
type Point = { lat: number; lng: number };

export function replacementImagePoint(photo: {
  lat?: unknown;
  lng?: unknown;
  gpsLat?: unknown;
  gpsLng?: unknown;
  territorialRef?: TerritorialEvidenceReference | null;
}, geography?: CanonicalProjectGeography | null): Point | null {
  const ref = photo.territorialRef;
  if (ref && geography) {
    const order = geography.sourceRefs?.find(source => source.id === ref.nodeId)?.order ?? ref.order;
    const point = getCanonicalGeographyCoordinates(geography)[order - 1];
    if (validImagePoint(point)) return point;
  }
  return geographicEvidenceCoordinates(photo);
}
export function validImagePoint(point: { lat?: unknown; lng?: unknown } | null | undefined): point is Point {
  return typeof point?.lat === "number" && typeof point.lng === "number" && Number.isFinite(point.lat) && Number.isFinite(point.lng) && Math.abs(point.lat) <= 90 && Math.abs(point.lng) <= 180;
}

export async function resolveExpedienteImageLocation(method: ExpedienteImageInput, original: { lat?: unknown; lng?: unknown } | null, coordinates: { lat: string; lng: string }, locate: () => Promise<GeolocationPosition>, validateAgainstGeography = false) {
  if (method === "FILE") {
    const point = original ?? (coordinates.lat.trim() && coordinates.lng.trim() ? { lat: Number(coordinates.lat), lng: Number(coordinates.lng) } : null);
    if (!validImagePoint(point)) throw Error("Indica una latitud y longitud válidas para ubicar la imagen.");
    return { latitude: point.lat, longitude: point.lng, accuracy: null, timestamp: null, gpsSource: "FILE_UPLOAD" };
  }
  const location = await locate();
  const { latitude, longitude, accuracy } = location.coords;
  if (!validImagePoint({ lat: latitude, lng: longitude })) throw Error("La cámara requiere coordenadas GPS válidas.");
  if (!validateAgainstGeography && (!Number.isFinite(accuracy) || accuracy <= 0 || accuracy > INITIAL_REPLACEMENT_RADIUS_METERS)) throw Error("Se requiere una ubicación GPS con precisión de 25 m o mejor.");
  if (!validateAgainstGeography && original && !isNearbyFieldReplacement(original, latitude, longitude, accuracy, "DEVICE_GPS")) throw Error("Acércate a las coordenadas de la imagen. Se requiere una distancia de hasta 25 m y precisión GPS de 25 m o mejor.");
  return { latitude, longitude, accuracy: Number.isFinite(accuracy) && accuracy > 0 ? accuracy : null, timestamp: location.timestamp, gpsSource: "DEVICE_GPS" };
}

export function validExpedienteReplacement(original: { lat?: unknown; lng?: unknown }, lat: number, lng: number, metadata: { imageInputMethod?: ExpedienteImageInput; gpsSource?: string; gpsAccuracy?: number | null; evidenceOrigin?: string; collectionMethod?: string }, validateAgainstGeography = false) {
  if (metadata.imageInputMethod === "FILE") return validImagePoint(original) && original.lat === lat && original.lng === lng && metadata.gpsSource === "FILE_UPLOAD" && metadata.evidenceOrigin === "REMOTE" && metadata.collectionMethod === "DESKTOP_ANALYSIS";
  if (validateAgainstGeography) return metadata.gpsSource === "DEVICE_GPS" && validImagePoint({ lat, lng });
  return isNearbyFieldReplacement(original, lat, lng, metadata.gpsAccuracy, metadata.gpsSource);
}
