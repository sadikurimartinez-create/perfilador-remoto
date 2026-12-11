import {DEFAULT_ANALYSIS_RADIUS_METERS} from './analysisAreaPolicy';
import { getCanonicalGeographyCoordinates, type CanonicalProjectGeography } from "./canonicalProjectGeography";
import { perfiladorAnalysisArea, rectorDistance, PERFILADOR_AREA_POLICY } from "./perfiladorAnalysisArea";

export const PERFILADOR_SWEEP_RADIUS = DEFAULT_ANALYSIS_RADIUS_METERS;
export const PERFILADOR_PROVIDER_SECTOR_RADIUS=5000;
export const PERFILADOR_MAX_PROVIDER_SECTORS=16;

type Point = { lat: number; lng: number };

export function perfiladorGeographyFingerprint(geography: CanonicalProjectGeography, radiusMeters?: number) {
  const area=perfiladorAnalysisArea({canonicalGeography:geography});
  return JSON.stringify([PERFILADOR_AREA_POLICY,geography.geographyId,geography.type,geography.geometry.type,
    geography.geometry.coordinates,geography.validationStatus,area?.center,area?.radiusMeters]);
}

export function inPerfiladorSweepArea(geography: CanonicalProjectGeography, point: Point, radiusMeters = PERFILADOR_SWEEP_RADIUS) {
  const area=perfiladorAnalysisArea({canonicalGeography:geography});
  return !!area && rectorDistance(area.center,point)<=area.radiusMeters;

}

export function planPerfiladorSweepCoverage(geography: CanonicalProjectGeography, radiusMeters = PERFILADOR_SWEEP_RADIUS) {
  const area=perfiladorAnalysisArea({canonicalGeography:geography});
  if(!area)throw Error("PERFILADOR_SWEEP_GEOGRAPHY_REQUIRED");
  // Use the native 5 km maximum to cover large geometries with fewer calls.
  // This is a provider tile, never a change to the authoritative analysis radius.
  if(area.radiusMeters<=PERFILADOR_PROVIDER_SECTOR_RADIUS)return [{center:area.center,radiusMeters:area.radiusMeters}];
  const step=6500,r=area.radiusMeters,n=Math.ceil(2*r/step);
  if(n*n>PERFILADOR_MAX_PROVIDER_SECTORS || Math.abs(area.center.lat)>80)throw Error("PERFILADOR_SWEEP_AREA_TOO_LARGE");
  const sectors:Array<{center:Point;radiusMeters:number}>=[];
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const dx=-r+(x+.5)*2*r/n,dy=-r+(y+.5)*2*r/n;
    if(Math.hypot(dx,dy)>r+PERFILADOR_PROVIDER_SECTOR_RADIUS)continue;
    sectors.push({center:{lat:area.center.lat+dy/111195,lng:area.center.lng+dx/(111195*Math.cos(area.center.lat*Math.PI/180))},radiusMeters:PERFILADOR_PROVIDER_SECTOR_RADIUS});
  }
  return sectors;
}
