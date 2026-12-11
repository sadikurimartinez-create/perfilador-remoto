import 'server-only';
import source from '@/data/inegi/scince2020-ags-extended.json';
import type {ScinceMultiunitObservation} from '@/types/scinceMultiunit';

export function projectScinceDesktopExtension(observation:ScinceMultiunitObservation,records:Record<string,number[]>=source.records){
 const ids=observation.partitionEvidence.sourceReferences,selected=new Set(ids);
 const rows=observation.sourceRows.filter(row=>selected.has(row.observationId));
 const accepted=rows.map(row=>{
  const raw=records[row.geographicCode]??null,population=row.demographics?.populationTotal,housing=row.demographics?.housingTotal;
  const compatible=!!raw&&typeof population==='number'&&population>=0&&typeof housing==='number'&&housing>=0&&raw[0]===population&&raw[1]===housing;
  return {observationId:row.observationId,cvegeo:row.geographicCode,raw,compatible};
 });
 const full=observation.partitionEvidence.sameLevel&&observation.partitionEvidence.disjointInteriors&&ids.length>0&&rows.length===ids.length&&rows.every(row=>['ANALYSIS_COVERS_UNIT','EQUAL_FOOTPRINT'].includes(row.relationToAnalysis));
 const count=(raw:number[]|null,indices:number[])=>raw&&indices.every(i=>Number.isSafeInteger(raw[i])&&raw[i]>=0)?indices.reduce((sum,i)=>sum+raw[i],0):null;
 const indicators=[['SCINCE2020_POB11',[2]],['SCINCE2020_POB14_POB15',[3,4]],['SCINCE2020_VIV14',[5]]] as const;
 return {indicators:indicators.map(([code,indices])=>{
  const values=accepted.map(row=>row.compatible?count(row.raw,[...indices]):null).filter((v):v is number=>v!==null).sort((a,b)=>a-b),n=values.length;
  return {code,unitSum:observation.partitionEvidence.sameLevel&&observation.partitionEvidence.disjointInteriors&&n>0?values.reduce((sum,n)=>sum+n,0):null,total:full&&n===ids.length?values.reduce((sum,n)=>sum+n,0):null,median:n?(n%2?values[(n-1)/2]:(values[n/2-1]+values[n/2])/2):null,availableUnits:n};
 }),evidence:{schemaVersion:source.schemaVersion,referenceYear:2020,sourceUrl:source.sourceUrl,packageSha256:source.packageSha256,tableSha256:source.tableSha256,columns:source.columns,rows:accepted},
 missingUnits:Math.max(0,ids.length-accepted.filter(row=>row.compatible).length)};
}
