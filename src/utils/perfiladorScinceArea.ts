import {perfiladorAnalysisArea,PERFILADOR_AREA_POLICY} from './perfiladorAnalysisArea';
import {serializeCanonicalGeographyForFirestore,type CanonicalProjectGeography} from './canonicalProjectGeography';
import type {ScinceAnalysisArea,ScinceRadiusConfiguration} from '../types/scinceAnalysisArea';
export const PERFILADOR_SCINCE_METHOD='PERFILADOR_CANONICAL_CENTROID_SPHERICAL_128_V3';
export function perfiladorScinceConfiguration(canonicalGeography:unknown):ScinceRadiusConfiguration|null {
 const area=perfiladorAnalysisArea({canonicalGeography});if(!area)return null;
 return {version:'SCINCE_RADIUS_CONFIG_V1',governanceReference:PERFILADOR_AREA_POLICY+':'+area.geography.geographyId,
 individualBaseRadiusMeters:area.radiusMeters,lineContextExpansionMeters:0,polygonContextExpansionMeters:0};
}
export function buildPerfiladorScinceArea(canonical:CanonicalProjectGeography,fingerprint:string,config:ScinceRadiusConfiguration):ScinceAnalysisArea {
 const area=perfiladorAnalysisArea({canonicalGeography:canonical});if(!area)throw Error('SCINCE_CANONICAL_GEOGRAPHY_INVALID');
 const construction=area.radiusMeters/Math.cos(Math.PI/128),delta=construction/6371008.8,r=Math.PI/180;
 const lat=area.center.lat*r,lng=area.center.lng*r;
 const ring:Array<[number,number]>=Array.from({length:128},(_,i)=>{
  const bearing=i*2*Math.PI/128;
  const phi=Math.asin(Math.sin(lat)*Math.cos(delta)+Math.cos(lat)*Math.sin(delta)*Math.cos(bearing));
  const lambda=lng+Math.atan2(Math.sin(bearing)*Math.sin(delta)*Math.cos(lat),Math.cos(delta)-Math.sin(lat)*Math.sin(phi));
  return [((lambda/r+540)%360)-180,phi/r];
 });ring.push([...ring[0]]);
 const geometry=serializeCanonicalGeographyForFirestore({...canonical,type:'POLYGON',geographyId:canonical.geographyId+':scince-area',geometry:{type:'Polygon',coordinates:[ring]}})!;
 return {version:'SCINCE_ANALYSIS_AREA_V1',center:area.center,coverageRadiusMeters:area.coverageRadiusMeters,
 contextExpansionMeters:area.radiusMeters-area.coverageRadiusMeters,analysisRadiusMeters:area.radiusMeters,constructionRadiusMeters:construction,
 approximateAreaSquareMeters:Math.PI*area.radiusMeters**2,geometryType:'Polygon',geometry,sourceGeometryRevision:fingerprint,sourceGeographyId:canonical.geographyId,
 calculationMethod:PERFILADOR_SCINCE_METHOD,centerMethod:canonical.type==='INDIVIDUAL'?'SOURCE_POINT':'CANONICAL_CENTROID',
 projection:'SPHERE_R6371008_8',configuration:config,containmentVerified:true};
}
/** Recompute all geometry-bearing fields; a stored flag alone never certifies the current circle. */
export function validPerfiladorScinceArea(value:ScinceAnalysisArea,canonical:CanonicalProjectGeography,fingerprint:string):boolean {
 const config=perfiladorScinceConfiguration(canonical);if(!config)return false;
 const expected=buildPerfiladorScinceArea(canonical,fingerprint,config);
 const stable=(v:any):string=>Array.isArray(v)?'['+v.map(stable).join(',')+']':v&&typeof v==='object'?'{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+stable(v[k])).join(',')+'}':JSON.stringify(v);
 return Object.entries(expected).every(([key,item])=>key==='approximateAreaSquareMeters'
  ?Number.isFinite(value.approximateAreaSquareMeters)&&value.approximateAreaSquareMeters>0
  :stable(value[key as keyof ScinceAnalysisArea])===stable(item));
}
