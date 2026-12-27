export type CifaSearchWindow={from:string;to:string};
export interface CifaGeographicScope {
  schema:'CANONICAL_CIFA_SCOPE_V1';geographyId:string;center:{lat:number;lng:number};radiusMeters:number;
  location:string;locationSource:'GOOGLE_REVERSE_GEOCODING'|'PERSISTED_CASE_LOCATION'|'UNAVAILABLE';
  labels:{locality:string|null;municipality:string|null;state:string|null;neighborhood:string|null};
  spatialFilter:'LEXICAL_CONTEXT_NOT_RADIUS_FILTER';
}
const label=(v:unknown)=>typeof v==='string'&&v.trim()&&v.length<=250?v.trim():null;
/** GoogleProvider wraps UnifiedGeoDataset, whose payload contains the address. */
export function resolveCifaGeographicScope(geography:{geographyId:string;center:{lat:number;lng:number};radiusMeters:number},response:unknown,persistedLocation?:unknown):CifaGeographicScope {
  const r=response as any,raw=r?.payload?.payload??r?.payload;
  const components=r?.status==='ok'&&Array.isArray(raw?.address_components)?raw.address_components:[];
  const part=(type:string)=>label(components.find((c:any)=>Array.isArray(c.types)&&c.types.includes(type))?.long_name);
  const labels={locality:part('locality'),municipality:part('administrative_area_level_2'),state:part('administrative_area_level_1'),neighborhood:part('neighborhood')??part('sublocality_level_1')};
  const location=[...new Set([labels.locality,labels.municipality,labels.state].filter(Boolean))].join(', ')||label(persistedLocation)||'';
  return {schema:'CANONICAL_CIFA_SCOPE_V1',...geography,location,locationSource:components.length&&location?'GOOGLE_REVERSE_GEOCODING':location?'PERSISTED_CASE_LOCATION':'UNAVAILABLE',labels,spatialFilter:'LEXICAL_CONTEXT_NOT_RADIUS_FILTER'};
}
export function validCifaSearchWindow(value:unknown):CifaSearchWindow|undefined {
  if(value==null)return undefined;const v=value as CifaSearchWindow;
  if(!v||typeof v!=='object'||Array.isArray(v)||!['from','to'].every(k=>typeof (v as any)[k]==='string'&&Number.isFinite(Date.parse((v as any)[k])))||Date.parse(v.from)>Date.parse(v.to))throw Error('CIFA_TEMPORAL_SCOPE_INVALID');
  return {from:new Date(v.from).toISOString(),to:new Date(v.to).toISOString()};
}
export function cifaRequestedScope(project:any){return {canonicalGeography:project?.canonicalGeography??null,persistedLocation:[project?.osintRssLocationName,project?.locationName].find(v=>typeof v==='string'&&v.trim())?.trim()??null,searchWindow:validCifaSearchWindow(project?.osintSearchWindow)??null};}
export function cifaEffectiveCoverage(source:string,asOf:string,requested?:CifaSearchWindow,nativeCoverage?:{from:string;to:string;timeStatus?:string}){
  if(source==='gdelt_ngrams'||source==='gdelt_gkg')return {policy:'CIFA_PROVIDER_COVERAGE_V1',requested:requested??null,effectiveWindow:nativeCoverage&&nativeCoverage.timeStatus!=='FUTURE_PARTITION_LABEL'?{from:nativeCoverage.from,to:nativeCoverage.to}:null,windowStatus:nativeCoverage?.timeStatus==='FUTURE_PARTITION_LABEL'?'UNVERIFIED_PARTITION_CLOCK':nativeCoverage?'NATIVE_INDEX_PARTITION':'NOT_ACQUIRED',requestedWindowApplied:false,spatialFilter:'LEXICAL_CONTEXT_NOT_RADIUS_FILTER',completeness:'PARTIAL_PROVIDER_COVERAGE',absenceOfAntecedentsEstablished:false,limitation:'Sólo la partición nativa consultada; su fecha es la del índice, no fecha verificada de publicación u ocurrencia. Una etiqueta de partición adelantada queda sin ventana temporal acreditada. Sin coincidencias no acredita ausencia de antecedentes.'};
  const days=source.startsWith('gdelt_')?1:source==='rss_regional'?30:source==='x_twitter'?7:source==='news_api'&&!requested?30:null;
  const supportsRequested=['news_api','youtube','google_dorks'].includes(source);
  const window=days?{from:new Date(Date.parse(asOf)-days*86400000).toISOString(),to:asOf}:supportsRequested&&requested?requested:null;
  return {policy:'CIFA_PROVIDER_COVERAGE_V1',requested:requested??null,effectiveWindow:window,windowStatus:window?'BOUNDED': 'PROVIDER_INDEX_UNBOUNDED',
    requestedWindowApplied:Boolean(requested&&supportsRequested),spatialFilter:'LEXICAL_CONTEXT_NOT_RADIUS_FILTER',
    completeness:'PARTIAL_PROVIDER_COVERAGE',absenceOfAntecedentsEstablished:false,
    limitation:'Sin resultados sólo describe esta consulta y la cobertura disponible del proveedor; no acredita ausencia de antecedentes. Fechas y pertinencia geográfica requieren revisión.'};
}
/** One bounded fallback relaxes phrase matching without dropping location terms. */
export function relaxedCifaQuery(query:string){const normalized=query.replace(/\s+/g,' ').trim();if(/\bOR\b|[()]/.test(normalized))return normalized;return normalized.replace(/"([^"]+)"/g,'$1').replace(/\s+AND\s+/gi,' ').trim();}

/** Legacy audit text stays archived; publication reads the structured summary. */
export function cifaEditorialSummary(row:any):string|undefined {
  if(row?.origin!=='PERFILADOR_CIFA_SWEEP')return undefined;
  if(typeof row.cifaResult?.analysis==='string'&&row.cifaResult.analysis.trim())return row.cifaResult.analysis.trim();
  const joined=Array.isArray(row.results)?row.results.map((r:any)=>typeof r.summary==='string'?r.summary:'').join('\n'):'';
  return joined.split(/\n\s*(?:Consultas y cobertura|Referencias de adquisición):\s*\n/)[0].trim()||undefined;
}
