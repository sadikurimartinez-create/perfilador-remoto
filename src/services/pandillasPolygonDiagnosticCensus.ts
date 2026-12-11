import 'server-only';
import {createHash} from 'crypto';
import {resolveInegiDiagnosticSourceCoverage} from '@/lib/inegiMultiunitResolver';
import {catalog} from '@/lib/scinceCatalogCore.cjs';
import {projectScinceDesktopExtension} from '@/lib/scinceDesktopExtension';
import {projectUrbanEnvironment2020} from '@/lib/inegiUrbanEnvironment2020';
import {POLYGON_CENSUS_INDICATORS,CHILD_POPULATION_CODES} from '@/modules/pandillas/polygonCensusIndicators';
import type {CanonicalProjectGeography} from '@/utils/canonicalProjectGeography';
import type {ReportTerritoryGeometry} from '@/modules/pandillas/pandillasTerritoryGeometry';
import type {DiagnosticCensus,DiagnosticSource} from '@/modules/pandillas/polygonDiagnostic';
/** Exact boundary entry: deliberately no radius configuration or enclosing circle. */
export async function queryPolygonDiagnosticCensus(projectId:string,cvegeo:string,geometry:ReportTerritoryGeometry){
 const geography:CanonicalProjectGeography={geographyId:'polygon-diagnostic:'+cvegeo,type:'POLYGON',geometry,source:'MAP_VECTOR',validationStatus:'VALID',createdAt:0,updatedAt:0};
 const result=await resolveInegiDiagnosticSourceCoverage(projectId,geography);
 if(!result.success)return {view:{status:'UNAVAILABLE',reason:result.code} as DiagnosticSource<DiagnosticCensus>,evidence:null,diagnostics:{stage:result.stage??null,code:result.technicalCode??result.code,payloadBytes:result.payloadBytes??null}};
 const o=result.observation,selected=o.partitionEvidence.sourceReferences,selectedIds=new Set(selected);
 if(!o.officialBaseProfile2020||o.dataset.year!==2020)return {view:{status:'UNAVAILABLE',reason:'SCINCE_NORMALIZED_PROFILE_REQUIRED'} as DiagnosticSource<DiagnosticCensus>,evidence:null};
 const extension=projectScinceDesktopExtension(o),urban=projectUrbanEnvironment2020(o.unitDetails);
 const evidence={dataset:o.dataset,geographyBinding:o.geographyBinding,partitionEvidence:o.partitionEvidence,topology:o.topology,
  units:o.unitDetails,sourceRows:o.sourceRows,profile:o.officialBaseProfile2020,desktopExtension:extension.evidence,urbanEnvironment:urban.evidence};
 const fingerprint=createHash('sha256').update(JSON.stringify(evidence)).digest('hex');
 const valuesByCode=new Map<string,Map<string,unknown>>();
 for(const indicator of o.indicators){if(!selectedIds.has(indicator.observationId))continue;
  if(!valuesByCode.has(indicator.name))valuesByCode.set(indicator.name,new Map());
  valuesByCode.get(indicator.name)!.set(indicator.observationId,indicator.value);
 }
 const additive=o.partitionEvidence.sameLevel&&o.partitionEvidence.disjointInteriors;
 const indicators=POLYGON_CENSUS_INDICATORS.map(([code,label,section])=>{
  const extended=extension.indicators.find(i=>i.code===code);
  if(extended)return {...extended,label,section};
  if(code==='P_0A14_DERIVED'){
   const byUnit=selected.map(id=>CHILD_POPULATION_CODES.map(name=>valuesByCode.get(name)?.get(id)));
   const values=byUnit.filter(v=>v.every(n=>typeof n==='number'&&Number.isSafeInteger(n)&&n>=0)).map(v=>v.reduce<number>((sum,n)=>sum+(n as number),0)).sort((a,b)=>a-b),count=values.length;
   const aggregates=CHILD_POPULATION_CODES.map(name=>o.aggregates.find(a=>a.name===name));
   const total=aggregates.every(a=>a?.method==='SUM_FULL_DISJOINT_UNITS'&&typeof a.value==='number')?aggregates.reduce((sum,a)=>sum+a!.value!,0):null;
   return {code,label,section,total,unitSum:additive&&count>0?values.reduce((sum,n)=>sum+n,0):null,median:count?(count%2?values[(count-1)/2]:(values[count/2-1]+values[count/2])/2):null,availableUnits:count};
  }
  const variable=catalog.variables.find(v=>v.variableCode===code),aggregate=o.aggregates.find(a=>a.name===code);
  const values=[...(valuesByCode.get(code)?.values()??[])].filter((v):v is number=>typeof v==='number'&&Number.isFinite(v)&&v>=0).sort((a,b)=>a-b),n=values.length;
  return {code,label:variable?.officialName??label,section,total:aggregate?.method==='SUM_FULL_DISJOINT_UNITS'?aggregate.value:null,
   unitSum:additive&&n>0?values.reduce((sum,n)=>sum+n,0):null,median:n?(n%2?values[(n-1)/2]:(values[n/2-1]+values[n/2])/2):null,availableUnits:n};
 });
 const view:DiagnosticSource<DiagnosticCensus>={status:'READY',data:{year:2020,datasetId:o.dataset.datasetId,datasetVersion:o.dataset.version,fingerprint,
  selectedUnits:selected.length,partialUnits:o.sourceRows.filter(r=>selectedIds.has(r.observationId)&&!['ANALYSIS_COVERS_UNIT','EQUAL_FOOTPRINT'].includes(r.relationToAnalysis)).length,
  sourceLevel:o.sourceRows.find(r=>selectedIds.has(r.observationId))?.demographicGeographicLevel??null,...(o.referenceUnitGeometry?{referenceUnitGeometry:o.referenceUnitGeometry}:{}),...(o.referenceUnitFootprints?{referenceUnitFootprints:o.referenceUnitFootprints}:{}),indicators,urbanEnvironment:urban.view,
  limitations:['Censo 2020; sin estimación al año actual.','Los totales de referencia suman valores publicados de unidades del mismo nivel y sin solapamiento. Cuando hay manzanas parcialmente intersectadas, su suma describe las manzanas asociadas y no un total exacto de la colonia.',
   'Un total admisible corresponde solo a unidades completas seleccionadas; no certifica cobertura total de la colonia.','No se prorratean cifras por superficie ni se suman cifras entre colonias.',
   'La población de 0 a 14 años suma 0–2, 3–5, 6–11 y 12–14 por unidad; un componente ausente impide la suma.',
   `Complemento SCINCE 2020 de escritorio: ${extension.evidence.sourceUrl}; SHA-256 ${extension.evidence.packageSha256}. ${extension.missingUnits} unidades sin correspondencia compatible de clave, población y viviendas.`,
   'Edad 30–59 suma POB14 (30–49) y POB15 (50–59) únicamente cuando ambos datos están disponibles en la misma unidad. VIV14 significa más de tres ocupantes por cuarto, conforme a su definición oficial.',
   'Las marcas negativas de la fuente no se convierten en cero, no se estiman y no se reconstruyen datos reservados. El entorno vial requiere su producto oficial específico; no se sustituye por interpretación visual.']}};
 return {view,evidence};
}
