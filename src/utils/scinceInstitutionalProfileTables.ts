import {scinceReferenceTotals,formatScinceReferenceTotal,SCINCE_REFERENCE_TOTAL_METHOD} from './scinceReferenceTotals';
import {scinceRecentMunicipalReferences} from './scinceRecentMunicipalReferences';
import {scinceSpatialReferenceEnvelope} from './scinceReferenceTotals';
import catalog from '../data/scince/inegi-cpv2020-catalog.json';
import type {ScinceDocumentContext} from './scinceDocumentContext';
export interface ScinceProfileTable {title:string;year:number;rows:Array<{code:string;label:string;value:string;method:string}>}
const groups:[string,string[]][]=[
 ['Población',['POBTOT','POBFEM','POBMAS','POB0_14','POB15_64','POB65_MAS','P_60YMAS','PCON_DISC']],
 ['Viviendas',['VIVTOT','TVIVPAR','VIVPAR_HAB','VIVPAR_DES','VIVPAR_UT']],
 ['Características de las viviendas particulares habitadas',['VPH_PISODT','VPH_PISOTI','VPH_3YMASC','VPH_C_ELEC','VPH_EXCSA','VPH_DRENAJ','VPH_AGUADV','VPH_C_SERV','VPH_INTER']],
 ['Escolaridad',['P15YM_AN','P15YM_SE','GRAPROES']],
 ['Actividad económica',['PEA','POCUPADA','PDESOCUP']],
 ['Salud',['PDER_SS','PSINDER']],
];
export function scinceSociodemographicTables(context?:ScinceDocumentContext):ScinceProfileTable[]{
 if(context?.publicationStatus!=='PUBLISHABLE')return [];
 const m=context.snapshot.multiunit,p=m?.officialBaseProfile2020;if(!m||!p)return [];
 const envelope=scinceSpatialReferenceEnvelope(context);
 const unitStatistics=new Map(scinceReferenceTotals(context).map(s=>[s.code,s]));
 const selected=new Set(m.partitionEvidence?.sourceReferences||[]),format=new Intl.NumberFormat('es-MX',{maximumFractionDigits:2});
 return groups.map(([title,codes])=>({title,year:Number(p.referenceYear),rows:codes.flatMap(code=>{
  const variable=catalog.variables.find(v=>v.variableCode===code);if(!variable)return [];
  const aggregate=p.admissibleAggregates.find(a=>a.name===code&&a.method==='SUM_FULL_DISJOINT_UNITS');
  let value='NO DISPONIBLE',method='Sin agregado publicable para las unidades seleccionadas.';
  if(variable.statisticalType==='COUNT'&&aggregate&&typeof aggregate.value==='number'&&Number.isFinite(aggregate.value)&&aggregate.sourceReferences.length){value=format.format(aggregate.value);method='Suma de unidades fuente completas y disjuntas seleccionadas.';}
  else if(variable.statisticalType!=='COUNT'){
   const originals=p.rawIndicators.filter(o=>o.variableCode===code&&selected.has(o.sourceReference));
   if(originals.length===1&&typeof originals[0].typedValue==='number'&&Number.isFinite(originals[0].typedValue)){value=format.format(originals[0].typedValue);method='Valor oficial de una sola unidad fuente; sin promediar promedios.';}
   else method='No se promedian tasas o promedios de varias unidades.';
  }
  if(value==='NO DISPONIBLE'&&unitStatistics.has(code)){value=formatScinceReferenceTotal(unitStatistics.get(code)!);method=SCINCE_REFERENCE_TOTAL_METHOD;}
  if(variable.statisticalType!=='COUNT'&&value==='NO DISPONIBLE')return [];
  return [...(code==='POBTOT'&&envelope?[{code:'POBTOT_SPATIAL_RANGE',label:'Población del área contextual · horquilla espacial 2020',value:envelope.lower.toLocaleString('es-MX')+' a '+envelope.upper.toLocaleString('es-MX'),method:'Suma de manzanas incluidas y referencia envolvente con las parciales; sin prorrateo ni promedio.'}]:[]),{code,label:code==='POBTOT'&&envelope?'Población de las manzanas consultadas · total de referencia':variable.officialName,value,method}];
 })})).filter(t=>t.rows.length).concat(scinceRecentMunicipalReferences(context).map(r=>({title:`Contexto municipal 2025 · ${r.name} · municipio completo`,year:2025,rows:r.indicators.filter(i=>i.unit==='personas').map(i=>({code:i.variable,label:i.label,value:i.value.toLocaleString('es-MX'),method:r.note+' Fuente: '+r.sourceUrl+' · Consulta: '+r.retrievedAt+' · SHA-256: '+r.responseSha256}))})));
}
export function scinceSociodemographicNotes(context?:ScinceDocumentContext):string[]{
 if(context?.publicationStatus!=='PUBLISHABLE'||!context.snapshot.multiunit?.officialBaseProfile2020)return [];
 return ['Fuente: INEGI, Censo de Población y Vivienda 2020 / SCINCE. Año de referencia: 2020.',SCINCE_REFERENCE_TOTAL_METHOD,
 'Los promedios y tasas oficiales de varias unidades no se suman ni se promedian. Los indicadores sin datos se identifican; nunca se convierten en cero.',
 ...scinceRecentMunicipalReferences(context).map(r=>r.note+' Fuente: '+r.sourceUrl+' · Consulta: '+r.retrievedAt+' · SHA-256: '+r.responseSha256),
 'El detalle completo y sus fuentes se conserva en los datos integrados al PDF y en la trazabilidad del expediente.'];
}
