import { isValidCoordinate } from './geoResolver';
/** Display only persisted observations with real coordinates; names never imply criminal evidence. */
export function perfiladorMapPois(project:any){
 const denue=project?.denueContextStatus==='STALE'||project?.denueContextStatus==='UNAVAILABLE'?[]:project?.denuePois||[];
 const rows=[...denue.filter((r:any)=>r.expedienteId===project.id&&r.epistemicIntegrity?.acquisitionMode==='OBSERVED'&&r.epistemicIntegrity?.acquisitionStatus==='ACQUIRED'&&r.epistemicIntegrity?.isSimulated!==true),
  ...(project?.osintFindings||[]).filter((r:any)=>r.epistemicIntegrity?.acquisitionMode==='OBSERVED'&&r.epistemicIntegrity?.acquisitionStatus==='ACQUIRED'&&r.epistemicIntegrity?.isSimulated!==true)];
 return rows.flatMap((r:any)=>{
  const lat=r.lat??r.latitude??r.coordinates?.lat,lng=r.lng??r.longitude??r.coordinates?.lng;
  if(!isValidCoordinate(lat,lng))return [];
  return [{...r,id:r.sourceEvidenceId||r.id,lat:Number(lat),lng:Number(lng),name:r.name||r.title||'Observación documentada',category:r.provider==='INEGI_DENUE'?'Establecimiento DENUE · contexto económico':'Publicación de fuente abierta · ubicación documentada'}];
 });
}
