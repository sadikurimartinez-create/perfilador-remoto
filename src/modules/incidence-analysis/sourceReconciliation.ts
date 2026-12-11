import type {AnalysisInput} from './model';
import type {PreparedAnalysis,SourceSnapshot} from './executionTypes';
import {normalizeLabel,topicOf} from './eventAttributes';
import {MINING_PREPARATION_VERSION} from './configuration';
/** Applies after an explicit municipality match and a dominant local cluster.
 * Reported coordinates remain preserved; no values are repaired or inferred. */
export function auditLocalCoordinates(source:SourceSnapshot){
 const located=source.rows.filter(r=>r.lat!==null&&r.lng!==null);if(located.length<20)return;
 const lats=located.map(r=>r.lat!).sort((a,b)=>a-b),lngs=located.map(r=>r.lng!).sort((a,b)=>a-b);
 if(lats.at(-1)!-lats[0]<=5&&lngs.at(-1)!-lngs[0]<=5)return;
 const lat=lats[Math.floor(lats.length/2)],lng=lngs[Math.floor(lngs.length/2)];
 const central=located.filter(r=>Math.abs(r.lat!-lat)<=2.5&&Math.abs(r.lng!-lng)<=2.5);
 if(central.length/located.length<0.99)return;
 const kept=new Set(central),outliers=located.filter(r=>!kept.has(r));if(!outliers.length)return;
 for(const row of outliers){row.reportedLat=row.lat!;row.reportedLng=row.lng!;row.lat=null;row.lng=null;row.spatialExclusion='OUTSIDE_LOCAL_CLUSTER_REVIEW';source.qualityIssues=source.qualityIssues||[];source.qualityIssues.push({locator:row.locator,code:row.spatialExclusion});}
 source.profile.spatialOutliers=(source.profile.spatialOutliers||0)+outliers.length;source.profile.missingCoordinates+=outliers.length;
 source.limitations.push('Control de coherencia espacial municipal: '+outliers.length+' coordenadas fuera de la agrupación local quedan pendientes de cotejo y no se usan en mapas o cruces espaciales. Los registros permanecen en conteos y series; sus coordenadas reportadas se conservan en CSV y en el original. Regla: separación mayor a 2.5 grados del centro mediano cuando al menos 99 % de las coordenadas forma una agrupación local. Es un control de plausibilidad, no una delimitación municipal oficial ni un porcentaje de exactitud.');
}
export function reconcileSources(prepared:PreparedAnalysis,input:AnalysisInput):PreparedAnalysis{
 prepared={...prepared,sources:prepared.sources.map(source=>({...source,rows:source.rows.map(row=>({...row})),blocks:[...source.blocks],limitations:[...source.limitations],profile:{...source.profile,columns:{...source.profile.columns}}}))};
 const copies=new Map<string,SourceSnapshot>();
 const requested=normalizeLabel(input.territory+' '+input.objective),municipal=requested.match(/MUNICIPIO(?: DE)? ([A-Z ]+)/)?.[1]||'';
 for(const source of prepared.sources){
  const key=source.origin==='ATTACHMENT'?[source.sha256,source.role,source.sheetName||''].join('|'):null;
  if(key&&copies.has(key)){const original=copies.get(key)!;source.duplicateOf=original.id;original.aliases=[...(original.aliases||[]),{id:source.id,name:source.name}];source.profile.excludedDuplicateSource=source.rows.length||source.blocks.length;source.rows=[];source.blocks=[];source.limitations.push('Copia idéntica de '+original.name+'. Se conserva la procedencia y se cuenta una sola vez.');continue;}
  if(key)copies.set(key,source);
  if(source.role==='EVENTS')for(const row of source.rows)if(!row.topic)row.topic=topicOf(row.offence+' '+(row.classification||''));
  if(source.role==='EVENTS'&&municipal){
   const names=[...new Set(source.rows.map(row=>row.municipality).filter((name):name is string=>!!name))];
   const matches=names.filter(name=>municipal===normalizeLabel(name)||municipal.startsWith(normalizeLabel(name)+' '));
   if(matches.length===1){const before=source.rows.length;source.rows=source.rows.filter(row=>row.municipality===matches[0]);source.profile.excludedByTerritory=before-source.rows.length;source.territorialSelection={requested:input.territory||'Municipio indicado en el objetivo',basis:'SOURCE_MUNICIPALITY',value:matches[0]};source.limitations.push('Selección municipal por el campo del archivo: '+matches[0]+'. No equivale a certificación por polígono oficial.');}
   else source.territorialSelection={requested:input.territory||'Municipio indicado en el objetivo',basis:'UNVERIFIED',value:null};
  }
  if(source.territorialSelection?.basis==='SOURCE_MUNICIPALITY')auditLocalCoordinates(source);
  source.topics=[...new Set(source.rows.map(row=>row.topic||row.offence))];
 }
 prepared.preparationVersion=MINING_PREPARATION_VERSION;return prepared;
}
