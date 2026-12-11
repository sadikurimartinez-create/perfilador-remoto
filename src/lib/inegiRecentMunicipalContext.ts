import 'server-only';
import source from '@/data/inegi/eic2025-ags-context.json';
import type {RecentMunicipalCensusContext} from '@/modules/pandillas/polygonDiagnostic';
export function readRecentMunicipalCensusContext(codes:string[]):RecentMunicipalCensusContext[]{
 const selected=new Set(codes.map(code=>'01'+code));
 if(source.referenceYear!==2025||source.definition.serie!=='2025'||source.records.length!==11)throw Error('RECENT_CENSUS_SOURCE_INVALID');
 return source.records.filter(row=>selected.has(row.cvegeo)).map(row=>({cvegeo:row.cvegeo,name:row.name,scope:'MUNICIPIO',referenceYear:2025,
  sourceUrl:source.sourceUrl,retrievedAt:source.retrievedAt,responseSha256:row.responseSha256,metadataSha256:source.metadataSha256,
  indicators:row.indicators.map(i=>({label:i.label,value:i.value,unit:i.unit})),
  note:'INEGI. Encuesta Intercensal 2025, difundida en 2026. Contexto del municipio completo: no es una estimación de la colonia ni se suma entre colonias. La población en viviendas particulares habitadas tiene un universo distinto de la población total del Censo 2020.'}));
}
