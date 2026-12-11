import {rectorDistance} from './perfiladorAnalysisArea';
export const DENUE_POINT_COVERAGE_NOTE='DENUE selecciona establecimientos por sus coordenadas dentro del círculo de interés. La cobertura censal por unidades completas se consulta en SCINCE.';
/** Preserve the stored original while giving automatic consumers a scoped view. */
export function scopeDenueCirclePois<T extends {sourceEvidenceId?:unknown;lat?:unknown;lng?:unknown}>(rows:T[],area:{center:{lat:number;lng:number};radiusMeters:number}){
 const unique=new Map<string,T>();let outsideRadius=0,invalid=0,duplicates=0;
 for(const row of rows){const {lat,lng}=row??{};
  if(typeof row?.sourceEvidenceId!=='string'||!row.sourceEvidenceId.trim()||typeof lat!=='number'||typeof lng!=='number'||!Number.isFinite(lat)||!Number.isFinite(lng)||Math.abs(lat)>90||Math.abs(lng)>180){invalid++;continue;}
  if(rectorDistance(area.center,{lat,lng})>area.radiusMeters){outsideRadius++;continue;}
  if(unique.has(row.sourceEvidenceId)){duplicates++;continue;}unique.set(row.sourceEvidenceId,row);
 }
 return {pois:[...unique.values()],outsideRadius,invalid,duplicates};
}
