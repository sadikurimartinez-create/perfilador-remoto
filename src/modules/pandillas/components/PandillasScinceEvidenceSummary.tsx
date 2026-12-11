import type {ScinceReviewView} from '@/types/scinceCompactSnapshot';

/** Presentation only: consumes the verified server projection, never queries. */
export function PandillasScinceEvidenceSummary({payload}:{payload:unknown}){
 const p=payload as any,v=p?.result?.circle as ScinceReviewView|undefined;
 if(p?.source!=='INEGI_SCINCE'||v?.version!=='SCINCE_REVIEW_VIEW_V1'||!Array.isArray(v.aggregateIndicators)||!v.coverageSummary)return null;
 const value=(i:ScinceReviewView['aggregateIndicators'][number])=>i.status==='ADMISSIBLE'&&typeof i.value==='number'&&Number.isFinite(i.value)?
  new Intl.NumberFormat('es-MX',{maximumFractionDigits:2}).format(i.value):'Sin agregado admisible';
 const main=v.aggregateIndicators.filter(i=>['POBTOT','POBFEM','POBMAS','P_18YMAS','VIVTOT','TVIVHAB'].includes(i.code));
 const available=v.aggregateIndicators.filter(i=>i.status==='ADMISSIBLE'&&i.value!==null).length;
 const distribution=p.result.sourceUnitDistribution;
 const rows=distribution?.version==='SCINCE_SOURCE_UNIT_DISTRIBUTION_V1'&&distribution.representsPopulationInsideRadius===false&&Array.isArray(distribution.indicators)?distribution.indicators:[];
 const display=(n:unknown)=>typeof n==='number'&&Number.isFinite(n)?new Intl.NumberFormat('es-MX',{maximumFractionDigits:2}).format(n):'Sin dato';
 return <section aria-label="Contexto sociodemográfico recuperado" className="space-y-3 rounded-lg border border-cyan-800 bg-slate-900 p-4">
  <h3 className="font-semibold text-cyan-200">Contexto sociodemográfico · INEGI 2020</h3>
  <p className="text-sm">{v.unitCount} unidades territoriales · {available} indicadores con agregado admisible.</p>
  <p className="text-xs text-slate-300">Unidades completas: {v.coverageSummary.FULL_UNIT} · Parciales: {v.coverageSummary.PARTIAL_UNIT} · Solo borde: {v.coverageSummary.TOUCHED_UNIT}.</p>
  {available===0&&<p className="text-sm text-amber-200">No se calculó un total de población del área: no se acreditó una partición completa y disjunta que permita sumar sus cifras. Esto no significa que la población sea cero.</p>}
  {available>0&&!!main.length&&<dl className="grid gap-3 sm:grid-cols-2">{main.map(i=><div key={i.code} className="rounded border border-slate-700 p-2"><dt className="text-xs text-slate-300">{i.name}</dt><dd className="font-semibold">{value(i)}</dd></div>)}</dl>}
  {!!rows.length&&<div className="space-y-2">
   <h4 className="font-semibold">Perfil de las unidades censales relacionadas</h4>
   <p className="text-xs">Distribución entre {distribution.selectedUnits} unidades de nivel {distribution.sourceLevel==='MANZANA'?'manzana':'AGEB'}; {distribution.partiallyIntersectingUnits} intersectan parcialmente el área. Cada cifra describe una unidad fuente completa, incluyendo su parte exterior al círculo. La mediana es el valor central entre unidades con dato; no es una cifra de toda la colonia.</p>
   <div className="overflow-x-auto"><table className="w-full text-left text-xs"><thead><tr><th className="p-2">Indicador</th><th className="p-2">Unidades con dato</th><th className="p-2">Mínimo</th><th className="p-2">Mediana</th><th className="p-2">Máximo</th></tr></thead>
    <tbody>{rows.map((i:any)=><tr key={i.code} className="border-t border-slate-700"><td className="p-2">{i.name}</td><td className="p-2">{i.availableUnits}</td><td className="p-2">{display(i.minimum)}</td><td className="p-2">{display(i.median)}</td><td className="p-2">{display(i.maximum)}</td></tr>)}</tbody></table></div>
   <p className="text-xs text-slate-300">Cálculo descriptivo sobre datos INEGI 2020; no es un total oficial del área, una estimación actual ni un prorrateo espacial. Se excluyen del cálculo los datos reservados o ausentes.</p>
  </div>}
  <p className="text-xs text-amber-200">Las cifras admisibles corresponden a unidades censales completas seleccionadas; no son una estimación exacta de habitantes dentro del círculo. Los valores no agregables no se convierten en cero. Datos de 2020, sin actualización a 2026.</p>
  <details><summary className="cursor-pointer">Todos los indicadores ({v.aggregateIndicators.length})</summary>
   <div className="max-h-80 overflow-auto"><table className="w-full text-left text-xs"><thead><tr><th className="p-2">Indicador</th><th className="p-2">Resultado</th></tr></thead><tbody>{v.aggregateIndicators.map(i=><tr key={i.code} className="border-t border-slate-700"><td className="p-2">{i.name}</td><td className="p-2">{value(i)}</td></tr>)}</tbody></table></div>
  </details>
  <details><summary className="cursor-pointer">Alcance y limitaciones</summary><ul className="list-disc pl-5 text-xs">{v.limitations.map((text,index)=><li key={index}>{text}</li>)}</ul></details>
  <p className="text-xs text-slate-300">Pendiente de revisión. Este contexto no demuestra relación con robos ni responsabilidad de personas o pandillas.</p>
 </section>;
}
