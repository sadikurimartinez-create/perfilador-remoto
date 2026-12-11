import 'server-only';
import {createHash} from 'crypto';
import {gzipSync,gunzipSync} from 'zlib';
import {buildScinceReviewView} from '@/utils/scinceCompactSnapshot';
import type {ScinceCompactSnapshotV2,ScinceReviewView} from '@/types/scinceCompactSnapshot';
import {catalog,parseTypedValue} from './scinceCatalogCore.cjs';
export interface ScinceReportArchive {
 schemaVersion:'SCINCE_PRIVATE_REPORT_ARCHIVE_V1';encoding:'gzip+base64';decodedBytes:number;decodedSha256:string;
 snapshotFingerprint:string;encodedSnapshot:string;review:ScinceReviewView;
}
const MAX_TRANSPORT=800000,MAX_TRANSIENT=2*1024*1024;
const hash=(b:Buffer|string)=>createHash('sha256').update(b).digest('hex');
const canonical=(v:any):string=>Array.isArray(v)?'['+v.map(canonical).join(',')+']':v&&typeof v==='object'?'{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+canonical(v[k])).join(',')+'}':JSON.stringify(v);
/** Lossless private binary archive. The normal V2 query/Firestore budget remains
 * unchanged; REPORT-only transient material is never returned as an expanded DTO. */
export function archiveScinceReport(snapshot:ScinceCompactSnapshotV2):ScinceReportArchive{
 // The shared review builder performs the full V2 validation. Do not run the
 // same expensive normalization a second time for an unchanged object.
 const review=buildScinceReviewView(snapshot);
 const raw=Buffer.from(JSON.stringify(snapshot));if(raw.length>MAX_TRANSIENT)throw Error('SCINCE_REPORT_TRANSIENT_LIMIT');
 const archive:ScinceReportArchive={schemaVersion:'SCINCE_PRIVATE_REPORT_ARCHIVE_V1',encoding:'gzip+base64',decodedBytes:raw.length,decodedSha256:hash(raw),
  snapshotFingerprint:snapshot.audit.contentFingerprint,encodedSnapshot:gzipSync(raw).toString('base64'),review};
 if(Buffer.byteLength(JSON.stringify(archive))>=MAX_TRANSPORT)throw Error('SCINCE_REPORT_ARCHIVE_LIMIT');return archive;
}
/** Server-only verification/materialization, never a browser response. */
export function readScinceReportArchive(archive:ScinceReportArchive):ScinceCompactSnapshotV2{
 if(!archive||Object.keys(archive).sort().join()!=='decodedBytes,decodedSha256,encodedSnapshot,encoding,review,schemaVersion,snapshotFingerprint'
  ||archive.schemaVersion!=='SCINCE_PRIVATE_REPORT_ARCHIVE_V1'||archive.encoding!=='gzip+base64'||!Number.isSafeInteger(archive.decodedBytes)||archive.decodedBytes<1||archive.decodedBytes>MAX_TRANSIENT
  ||typeof archive.encodedSnapshot!=='string'||archive.encodedSnapshot.length>MAX_TRANSPORT||Buffer.byteLength(JSON.stringify(archive))>=MAX_TRANSPORT)throw Error('SCINCE_REPORT_ARCHIVE_INVALID');
 const compressed=Buffer.from(archive.encodedSnapshot,'base64');if(compressed.toString('base64')!==archive.encodedSnapshot)throw Error('SCINCE_REPORT_ARCHIVE_INVALID');
 const raw=gunzipSync(compressed,{maxOutputLength:MAX_TRANSIENT});if(raw.length!==archive.decodedBytes||hash(raw)!==archive.decodedSha256)throw Error('SCINCE_REPORT_ARCHIVE_INTEGRITY');
 const snapshot=JSON.parse(raw.toString('utf8')) as ScinceCompactSnapshotV2;
 const review=buildScinceReviewView(snapshot);
 if(snapshot.audit.contentFingerprint!==archive.snapshotFingerprint
  ||canonical(review)!==canonical(archive.review))throw Error('SCINCE_REPORT_ARCHIVE_INTEGRITY');return snapshot;
}

/** The durable evidence keeps the complete archive; reviewers and language
 * models receive its verified review projection, never compressed binary text. */
export function projectScinceReportEvidence(payload:unknown):unknown{
 const value=payload as any;
 if(value?.source!=='INEGI_SCINCE'||!value.result?.officialSnapshotArchive)return payload;
 const archive=value.result.officialSnapshotArchive as ScinceReportArchive;
 const snapshot=readScinceReportArchive(archive);
 const {encodedSnapshot:unused,review,...identity}=archive;
 const projected={...value,result:{...value.result,circle:review,sourceUnitDistribution:scinceSourceUnitDistribution(snapshot),officialSnapshotArchive:{...identity,
  projection:'VERIFIED_REVIEW_ONLY',completeArchiveLocation:'PRIVATE_EVIDENCE_OBJECT'}}};
 if(Buffer.byteLength(JSON.stringify(projected))>250000)throw Error('SCINCE_REPORT_REVIEW_LIMIT');return projected;
}

/** Descriptive distribution across whole source units, NOT an areal population
 * estimate, additive total, official INEGI aggregate or admission decision. */
export function scinceSourceUnitDistribution(snapshot:ScinceCompactSnapshotV2){
 const selected=snapshot.partitionEvidence.selectedObservationIndexes.map(index=>snapshot.observations[index]);
 const variables=catalog.variables.filter(v=>['POBTOT','POBFEM','POBMAS','P_0A2','P_3A5','P_6A11','P_12A14','P_15A17','P_18YMAS','VIVTOT','TVIVHAB','VIVPAR_HAB'].includes(v.variableCode));
 return {version:'SCINCE_SOURCE_UNIT_DISTRIBUTION_V1' as const,referenceYear:2020,method:'UNWEIGHTED_MIN_MEDIAN_MAX_WHOLE_SOURCE_UNITS' as const,
  sourceFingerprint:snapshot.audit.contentFingerprint,selectedUnits:selected.length,sourceLevel:selected[0]?.geographicLevel??null,
  partiallyIntersectingUnits:selected.filter(o=>!['ANALYSIS_COVERS_UNIT','EQUAL_FOOTPRINT'].includes(o.relationToAnalysis)).length,
  representsPopulationInsideRadius:false,additiveTotalCalculated:false,estimatedCurrentPopulation:false,
  indicators:variables.map(variable=>{
   const index=catalog.variables.findIndex(v=>v.variableCode===variable.variableCode),values:number[]=[],statuses:Record<string,number>={};
   for(const observation of selected){const parsed=parseTypedValue(observation.rawValues?.[index]??null,variable,observation.geographicLevel);
    statuses[parsed.valueStatus]=(statuses[parsed.valueStatus]??0)+1;
    if(['VALUE','ZERO'].includes(parsed.valueStatus)&&typeof parsed.typedValue==='number'&&Number.isFinite(parsed.typedValue))values.push(parsed.typedValue);
   }
   values.sort((a,b)=>a-b);const n=values.length;
   return {code:variable.variableCode,name:variable.officialName,unit:variable.unit,availableUnits:n,statusCounts:statuses,
    minimum:n?values[0]:null,median:n?(n%2?values[(n-1)/2]:(values[n/2-1]+values[n/2])/2):null,maximum:n?values[n-1]:null};
  })};
}

/** Paired ratios describe a typical source block, never a pooled area total. */
export function scinceContextProfile(snapshot:ScinceCompactSnapshotV2):string[]{
 const selected=snapshot.partitionEvidence.selectedObservationIndexes.map(i=>snapshot.observations[i]);
 const value=(o:typeof selected[number],code:string)=>{const i=catalog.variables.findIndex(v=>v.variableCode===code);if(i<0)return null;
  const p=parseTypedValue(o.rawValues?.[i]??null,catalog.variables[i],o.geographicLevel);
  return ['VALUE','ZERO'].includes(p.valueStatus)&&typeof p.typedValue==='number'&&Number.isFinite(p.typedValue)?p.typedValue:null;};
 const fmt=(n:number)=>new Intl.NumberFormat('es-MX',{maximumFractionDigits:1}).format(n);
 const rows:string[]=[];
 const ratios:[string,string[],string][]=[['Mujeres',['POBFEM'],'POBTOT'],['Hombres',['POBMAS'],'POBTOT'],
 ['Niñas y niños de 0 a 11 años',['P_0A2','P_3A5','P_6A11'],'POBTOT'],['Adolescentes de 12 a 17 años',['P_12A14','P_15A17'],'POBTOT'],
 ['Personas de 18 años y más',['P_18YMAS'],'POBTOT'],['Viviendas habitadas',['TVIVHAB'],'VIVTOT']];
 for(const [label,codes,denominator] of ratios){const values:number[]=[];
  for(const o of selected){const d=value(o,denominator),parts=codes.map(c=>value(o,c));if(d===null||d<=0||parts.some(p=>p===null||p<0))continue;
   const n=(parts as number[]).reduce((a,b)=>a+b,0);if(n<=d)values.push(100*n/d);}
  values.sort((a,b)=>a-b);const n=values.length;if(!n)continue;
  const median=n%2?values[(n-1)/2]:(values[n/2-1]+values[n/2])/2;
  rows.push(`${label}: ${fmt(median)}% como mediana por manzana (${n} de ${selected.length} manzanas con datos compatibles).`);
 }
 return ['PERFIL DEMOGRÁFICO Y DE VIVIENDA',...rows,
  'Lectura: los porcentajes describen la manzana típica del entorno consultado; no son porcentajes de toda la colonia. Cada indicador usa únicamente numerador y denominador válidos de la misma manzana. Los datos reservados o sin información se excluyen; no se convierten en cero.',
  'Alcance: se incluyen manzanas completas que intersectan el círculo, incluidas las de su borde. No se calcula población exacta del círculo ni de la colonia. Referencia censal: 2020; el periodo del informe no actualiza estas cifras.',
  'Este insumo describe demografía y vivienda. No permite concluir ingresos, pobreza o condiciones económicas sin indicadores adicionales, ni atribuir delitos a habitantes o pandillas.'];
}
