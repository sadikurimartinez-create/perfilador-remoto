/** Bounded documentary context for the chapter engine; never a raw member dossier. */
export function projectPandillasChapterContext(value:any):Record<string,unknown>|null{
 if(!value||typeof value!=='object'||Array.isArray(value))return null;
 const text=(v:unknown,n=1500)=>typeof v==='string'?v.slice(0,n):undefined;
 if(value.schema==='PERFILADOR_PANDILLAS_CROSS_V1'){
  return {source:'INSTITUTIONAL_PANDILLAS',scope:'DOCUMENTARY_CATALOG_CROSS',queriedAt:text(value.queriedAt,50),summary:text(value.summary,12000),status:value.status,
   matched_gangs:(value.matches??[]).slice(0,50).map((m:any)=>({name:text(m.name,200),reasons:(m.reasons??[]).slice(0,5).map((r:any)=>text(r,200)),memberMatches:m.memberMatches,distanceMeters:m.distanceMeters})),
   limitations:(value.limitations??[]).slice(0,8).map((v:any)=>text(v,500)),traceabilityId:text(value.fingerprint,64)};
 }
 return {nombre:text(value.nombre||value.name,200),zonaInfluencia:text(value.zonaInfluencia||value.territorio||value.territory,500),
  resumen:text(value.resumenInteligencia||value.resumen||value.summary,3000),
  matched_gangs:Array.isArray(value.matched_gangs)?value.matched_gangs.slice(0,50).map((m:any)=>({name:text(m.name,200),match_strength:typeof m.match_strength==='number'?m.match_strength:undefined})):[],
  confidence_score:typeof value.confidence_score==='number'?value.confidence_score:undefined,risk_classification:text(value.risk_classification,30),
  observedLocationCount:Array.isArray(value.detected_locations)?value.detected_locations.length:0,
  source:'PERSISTED_PROJECT_LINK',scope:'HISTORICAL_LINK_CONTEXT'};
}
