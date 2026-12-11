import {DEFAULT_ANALYSIS_RADIUS_METERS,ANALYSIS_AREA_POLICY} from './analysisAreaPolicy';
import { deserializeCanonicalGeographyFromFirestore, getCanonicalGeographyCoordinates, getCanonicalMapViewport, type CanonicalProjectGeography } from './canonicalProjectGeography';
export const PERFILADOR_MINIMUM_RADIUS_METERS = DEFAULT_ANALYSIS_RADIUS_METERS;
export const LEGACY_PERFILADOR_RADIUS_METERS = 500;
export const PERFILADOR_AREA_POLICY = ANALYSIS_AREA_POLICY;
type Point = {lat:number;lng:number};
type ProjectAreaInput = {canonicalGeography?:unknown;analysisRadius?:unknown;iaAnalysis?:any};
export function validInterestRadius(value:unknown):value is number{return typeof value==='number'&&Number.isFinite(value)&&value>0;}
export function rectorDistance(a:Point,b:Point):number {const r=Math.PI/180,dlat=(b.lat-a.lat)*r,dlng=(b.lng-a.lng)*r;const h=Math.sin(dlat/2)**2+Math.cos(a.lat*r)*Math.cos(b.lat*r)*Math.sin(dlng/2)**2;return 6371008.8*2*Math.atan2(Math.sqrt(Math.min(1,h)),Math.sqrt(Math.max(0,1-h)));}
/** A point always uses 500 m. Lines/polygons retain their canonical centroid
 * and the smallest whole-metre radius enclosing their complete geometry.
 * Historical/manual radii never override this shared analysis policy. */
export function perfiladorAnalysisArea(project:ProjectAreaInput|null|undefined){
 let geography:CanonicalProjectGeography|null;try{geography=deserializeCanonicalGeographyFromFirestore(project?.canonicalGeography as CanonicalProjectGeography);}catch{return null;}
 if(!geography||geography.validationStatus!=='VALID')return null;const points=getCanonicalGeographyCoordinates(geography);if(!points.length)return null;
 const canonicalCenter=geography.type==='INDIVIDUAL'?points[0]:getCanonicalMapViewport(geography).center;
 if(!canonicalCenter||!Number.isFinite(canonicalCenter.lat)||!Number.isFinite(canonicalCenter.lng))return null;
 const center:Point={lat:canonicalCenter.lat,lng:canonicalCenter.lng},coverageRadiusMeters=Math.max(...points.map(p=>rectorDistance(center,p)));
 const radiusMeters=geography.type==='INDIVIDUAL'?PERFILADOR_MINIMUM_RADIUS_METERS:Math.max(1,Math.ceil(coverageRadiusMeters));
 return {geography,center,radiusMeters,coverageRadiusMeters,policy:PERFILADOR_AREA_POLICY,centerMethod:geography.type==='INDIVIDUAL'?'SOURCE_POINT' as const:'CANONICAL_CENTROID' as const,radiusRule:geography.type==='INDIVIDUAL'?'FIXED_POINT_500M' as const:'COVER_CANONICAL_GEOMETRY' as const};
}
export function perfiladorInterestRadius(project:ProjectAreaInput|null|undefined):number{return perfiladorAnalysisArea(project)?.radiusMeters??PERFILADOR_MINIMUM_RADIUS_METERS;}
