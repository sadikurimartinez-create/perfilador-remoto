import catalog from '../data/scince/inegi-cpv2020-catalog.json';
import type {ScinceDocumentContext} from './scinceDocumentContext';
import type {ScinceTypedObservation} from '../types/scinceCatalog';
export interface ScinceReferenceTotal {code:string;label:string;dimension:string;total:number;unitCount:number;availableUnits:number;missingUnits:number;sourceReferences:string[];observations:any[];method:'CENSUS_UNIT_REFERENCE_TOTAL_V1';universe:string;}
/** Counts residents assigned to distinct official census keys, not polygon intersections.
 * This is a contextual 2020 reference total, never an admitted exact area aggregate or a temporal projection. */
export function scinceReferenceTotals(context?:ScinceDocumentContext):ScinceReferenceTotal[]{
 if(context?.publicationStatus!=='PUBLISHABLE'||context.territorialFreshness!=='CURRENT')return [];
 const m=context.snapshot.multiunit,p=m?.officialBaseProfile2020;
 if(!m||!p||m.humanReviewStatus!=='INCORPORATED'||m.partitionEvidence.sameLevel!==true)return [];
 return scinceSourceReferenceTotals(p.rawIndicators,m.partitionEvidence.sourceReferences,m.partitionEvidence.sameLevel);
}
/** Pure source arithmetic, also used for the pending-review transport summary.
 * Human review remains mandatory at the document admission boundary above. */
export function scinceSourceReferenceTotals(observations:ScinceTypedObservation[],sourceReferences:Iterable<string>,sameLevel:boolean):ScinceReferenceTotal[]{
 if(!sameLevel)return [];const refs=new Set(sourceReferences);if(!refs.size)return [];
 const levels=new Set<string>(),byVariable=new Map<string,ScinceTypedObservation[]>();for(const row of observations){if(!refs.has(row.sourceReference))continue;levels.add(row.geographicLevel);const rows=byVariable.get(row.variableCode)||[];rows.push(row);byVariable.set(row.variableCode,rows);}if(levels.size!==1)return [];
 return catalog.variables.flatMap(v=>{
  if(v.statisticalType!=='COUNT'||v.aggregationPolicy!=='SUM_FULL_DISJOINT_SAME_LEVEL')return [];
  const rows=new Map<string,ScinceTypedObservation>(),seenRefs=new Set<string>();
  for(const row of byVariable.get(v.variableCode)||[]){
   if(!row.sourceRowKey||seenRefs.has(row.sourceReference))return [];
   seenRefs.add(row.sourceReference);
   const old=rows.get(row.sourceRowKey);
   if(old&&(old.typedValue!==row.typedValue||old.valueStatus!==row.valueStatus))return [];
   rows.set(row.sourceRowKey,row);
  }
  const available=[...rows.values()].filter(o=>(o.valueStatus==='VALUE'||o.valueStatus==='ZERO')&&typeof o.typedValue==='number'&&Number.isSafeInteger(o.typedValue)&&o.typedValue>=0);
  if(!available.length)return [];
  return [{code:v.variableCode,label:v.officialName,dimension:v.dimension,total:available.reduce((n,o)=>n+Number(o.typedValue),0),unitCount:refs.size,availableUnits:available.length,missingUnits:refs.size-available.length,sourceReferences:available.map(o=>o.sourceReference),observations:available,method:'CENSUS_UNIT_REFERENCE_TOTAL_V1' as const,universe:v.universe}];
 });
}
export function formatScinceReferenceTotal(row:ScinceReferenceTotal):string {return `${row.missingUnits?'Al menos ': 'Aprox. '}${row.total.toLocaleString('es-MX')}${row.missingUnits?` · ${row.missingUnits} unidades sin dato publicable`:''}`;}
export const SCINCE_CENSUS_COVERAGE_NOTE='El censo se presenta por unidades censales completas (manzanas cuando están disponibles); algunas rebasan el radio de análisis. Las cifras no se recortan ni se prorratean por superficie.';
export const SCINCE_REFERENCE_TOTAL_METHOD='Totales de referencia 2020 del conjunto de claves censales únicas de un mismo nivel intersectadas por el área. Se suman sólo conteos disponibles de unidades completas, sin duplicar claves ni mezclar AGEB y manzanas. Incluyen la parte exterior de las unidades parcialmente intersectadas; no equivalen a un total exacto dentro del radio ni a población actual. Al menos indica un subtotal observado con datos faltantes o suprimidos. No se prorratea por superficie ni se extrapola al año de emisión. '+SCINCE_CENSUS_COVERAGE_NOTE;

export interface ScinceSpatialReferenceEnvelope {
 method:'UNIQUE_CENSUS_KEY_SPATIAL_RANGE_V1';referenceYear:2020;lower:number;upper:number;
 fullUnits:number;partialUnits:number;sourceReferences:string[];topologicalDisjointnessVerified:boolean;
}
/** Descriptive envelope of the admitted census keys, not a statistical confidence
 * interval, temporal estimate or new exact-area aggregate. Partial units are
 * counted only in the outer reference, never weighted by area or centroid. */
export function scinceSpatialReferenceEnvelope(context?:ScinceDocumentContext):ScinceSpatialReferenceEnvelope|null{
 const total=scinceReferenceTotals(context).find(row=>row.code==='POBTOT');
 if(!total||total.missingUnits||total.observations.some(row=>row.geographicLevel!=='MANZANA')||context?.publicationStatus!=='PUBLISHABLE')return null;
 const m=context.snapshot.multiunit;
 if(!m?.scinceAnalysisArea?.containmentVerified||!m.unitDetails?.length||Number(m.dataset?.year)!==2020||Number(m.officialBaseProfile2020?.referenceYear)!==2020)return null;
 const details=new Map<string,typeof m.unitDetails[number]>();
 for(const detail of m.unitDetails){const key=detail.unitType+':'+detail.inegiCode;if(details.has(key))return null;details.set(key,detail);}
 let lower=0,upper=0,fullUnits=0,partialUnits=0;const seen=new Set<string>();
 for(const row of total.observations){
  const key=row.geographicLevel+':'+String(row.sourceRowKey).replace(/:/g,'');
  const detail=details.get(key);if(!detail||seen.has(key))return null;seen.add(key);
  const value=row.typedValue;if(typeof value!=='number'||!Number.isSafeInteger(value)||value<0)return null;
  if(detail.intersectionType==='FULL_UNIT'&&['ANALYSIS_COVERS_UNIT','EQUAL_FOOTPRINT'].includes(detail.relation)){lower+=value;fullUnits++;}
  else if(detail.intersectionType==='PARTIAL_UNIT'&&['INTERIOR_INTERSECTION','UNIT_COVERS_ANALYSIS'].includes(detail.relation)){partialUnits++;}
  else return null;
  upper+=value;
 }
 if(!fullUnits||seen.size!==total.unitCount||upper!==total.total||lower>upper)return null;
 return {method:'UNIQUE_CENSUS_KEY_SPATIAL_RANGE_V1',referenceYear:2020,lower,upper,fullUnits,partialUnits,sourceReferences:total.sourceReferences,topologicalDisjointnessVerified:m.partitionEvidence.disjointInteriors===true};
}
export function scinceSpatialEnvelopeReading(e:ScinceSpatialReferenceEnvelope):string{
 const n=(v:number)=>v.toLocaleString('es-MX');
 return `Aproximación espacial censal 2020 del área contextual: de ${n(e.lower)} a ${n(e.upper)} habitantes de referencia. El primer valor suma ${n(e.fullUnits)} manzanas totalmente incluidas; el segundo añade ${n(e.partialUnits)} manzanas parcialmente intersectadas. Es una horquilla descriptiva de las unidades consultadas, no un intervalo de confianza ni una cifra actual. No se reparte población por superficie, no se asignan residentes mediante centroides y no se calcula un promedio entre extremos.${e.topologicalDisjointnessVerified?'':' La partición no acredita disjunción geométrica completa; la horquilla conserva esta limitación cartográfica y no certifica un total exacto dentro del círculo.'}`;
}
