import {scinceRecentMunicipalReferences} from './scinceRecentMunicipalReferences';
import {summarizeDenueActivities} from './denueEconomicProfile';
import {canonicalJsonChunks} from './canonicalJsonChunks';
import {zipDataStreams} from './institutionalDataArchive';
import catalog from '../data/scince/inegi-cpv2020-catalog.json';
import type {InstitutionalPdfTrace} from './institutionalPdfRenderer';
/** Complete admitted source data and traceability, outside the readable report body. */
export function scinceDataAttachment(trace:InstitutionalPdfTrace):Uint8Array|null;
export function scinceDataAttachment(trace:InstitutionalPdfTrace,native:true):Promise<Uint8Array|null>;
export function scinceDataAttachment(trace:InstitutionalPdfTrace,native=false):Uint8Array|null|Promise<Uint8Array|null>{
 if(trace.kind!=='TECHNICAL_ANNEX'&&!trace.integratedDocument)return native?Promise.resolve(null):null;
 const registry=(trace.semanticIntegrity as any)?.sourceRegistry||[];
 const snapshot=registry.map((entry:any)=>entry.source?.snapshot).find((s:any)=>s?.multiunit?.officialBaseProfile2020?.rawIndicators);
 if(!snapshot)return native?Promise.resolve(null):null;const observations=snapshot.multiunit.officialBaseProfile2020.rawIndicators as any[],encoder=new TextEncoder(),labels=new Map(catalog.variables.map(v=>[v.variableCode,v.officialName]));
 const quote=(value:unknown)=>'"'+String(value??'').replace(/"/g,'""')+'"';
 const denueRows=registry.map((entry:any)=>entry.source).filter((source:any)=>source?.provider==='INEGI_DENUE'&&source.source==='DENUE');
 function* denueCsv(){yield encoder.encode('actividad,establecimientos,porcentaje\r\n');for(const row of summarizeDenueActivities(denueRows).activities)yield encoder.encode([row.label,row.count,row.share].map(quote).join(',')+'\r\n');}
 function* auditCsv(){yield encoder.encode('afirmacion,estado,fuentes,evidencias,analisis,visuales,validacion\r\n');for(const c of (trace.semanticIntegrity as any)?.narrativeClaims||[])yield encoder.encode([c.claimId,c.state,(c.sourceIds||[]).join('; '),(c.evidenceIds||[]).join('; '),(c.analysisIds||[]).join('; '),(c.visualIds||[]).join('; '),JSON.stringify(c.validation||[])].map(quote).join(',')+'\r\n');}
 function* csv(){yield encoder.encode('\ufeffcodigo,indicador,nivel,unidad,valor_original,valor,estado,motivo,fuente,anio\r\n');let buffer='';for(const row of observations){buffer+=[row.variableCode,labels.get(row.variableCode)||row.variableCode,row.geographicLevel,row.sourceRowKey,row.rawValue,row.typedValue,row.valueStatus,row.nullReason,row.sourceReference,snapshot.dataset.year].map(quote).join(',')+'\r\n';if(buffer.length>=32768){yield encoder.encode(buffer);buffer='';}}if(buffer)yield encoder.encode(buffer);}
 const recent=scinceRecentMunicipalReferences({publicationStatus:'PUBLISHABLE',territorialFreshness:'CURRENT',snapshot,reason:null});
 const entries=[{name:'EIC2025-contexto-municipal.json',chunks:canonicalJsonChunks(recent)},{name:'SCINCE-observacion-completa.json',chunks:canonicalJsonChunks(snapshot)},{name:'SCINCE-indicadores-por-unidad.csv',chunks:csv()},{name:'Trazabilidad-afirmaciones.csv',chunks:auditCsv()},{name:'Trazabilidad-afirmaciones.json',chunks:canonicalJsonChunks((trace.semanticIntegrity as any)?.narrativeClaims||[])},{name:'DENUE-establecimientos.json',chunks:canonicalJsonChunks(denueRows)},{name:'DENUE-actividades.csv',chunks:denueCsv()},{name:'Barrido-GEOINT-revisado.json',chunks:canonicalJsonChunks(((trace.dataAppendixModel||trace.documentModel) as any)?.technicalMetadata?.reviewedPerfiladorSweepLines||[])},{name:'LEEME.txt',chunks:[encoder.encode('Detalle íntegro del contexto SCINCE, establecimientos y actividades DENUE, barrido GEOINT revisado y trazabilidad de afirmaciones admitidas al expediente. Año censal: '+snapshot.dataset.year+'.\r\nEl archivo JSON conserva los valores, estados de disponibilidad, unidades territoriales, geometrías, fuentes, método y limitaciones. El CSV facilita la consulta de los indicadores por unidad.\r\nLas cifras son de unidades fuente completas; no estiman población exacta de intersecciones parciales ni población actual. Este adjunto conserva la clasificación de acceso del informe.\r\n')]}];
 return native?import('./institutionalNativeDataArchive').then(m=>m.zipDataStreamsNative(entries)):zipDataStreams(entries);
}
