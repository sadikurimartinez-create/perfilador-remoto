import type { GeoEvidence } from '@/types/geointEvidence';
import { calculateHaversineDistanceMeters, isSameLocation } from './geoResolver';

export type ComparisonScene = { center: {lat:number;lng:number}; radiusMeters:number; confirmed:boolean };
export function evidenceComparisonMode(a?: GeoEvidence | null,b?: GeoEvidence | null) {
  if(!a || !b)return 'Seleccione dos imágenes';
  const fieldA=a.source==='FIELD_PHOTO',fieldB=b.source==='FIELD_PHOTO';
  return fieldA && fieldB ? 'In situ contra in situ' : !fieldA && !fieldB ? 'StreetView contra StreetView' : 'In situ contra StreetView';
}
/** A camera position is not the position of the photographed scene. Keep that distinction explicit. */
export function evidenceComparisonCompatibility(a:GeoEvidence|null|undefined,b:GeoEvidence|null|undefined,toleranceMeters=50,scene?:ComparisonScene){
  const exact=isSameLocation(a,b,toleranceMeters);
  if(exact.isCompatible || !a || !b || !Number.isFinite(exact.distanceMeters))return exact;
  if(!scene || !Number.isFinite(scene.radiusMeters) || scene.radiusMeters<=0)return exact;
  const within=[a,b].every(e=>calculateHaversineDistanceMeters(Number(e.coordinates.lat),Number(e.coordinates.lng),scene.center.lat,scene.center.lng)<=scene.radiusMeters);
  if(!within)return {...exact,reason:'Una imagen está fuera del radio de interés de la geografía. Revise sus coordenadas.'};
  return {...exact,isCompatible:scene.confirmed,reason:scene.confirmed
    ? `Escena confirmada por el analista dentro del área de interés. Posiciones de captura separadas ${exact.distanceMeters} m; no acredita igualdad de coordenadas.`
    : 'Las posiciones de captura son distintas. Confirme que ambas imágenes muestran la misma escena antes de comparar.'};
}
