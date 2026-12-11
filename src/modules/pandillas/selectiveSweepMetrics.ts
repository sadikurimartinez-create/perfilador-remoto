import {sweepCellReferenceId,sweepOffenceLabel,type SelectiveSweepResult} from './selectiveSweep';

/** Descriptive indicators from the complete statistical union; never sum target overlaps. */
export function sweepMetrics(result:SelectiveSweepResult){
 const s=result.statistics,total=s?.total??0;
 const share=(n:number,denominator=total)=>denominator>0?Math.round(n/denominator*1000)/10:0;
 const months=new Map<string,number>();
 for(const row of result.crosses.byOffenceMonth)months.set(row.month,(months.get(row.month)??0)+row.records);
 const cells=new Map<string,number>();
 for(const c of result.map.cells)cells.set(c.cellId,(cells.get(c.cellId)??0)+c.records);
 const concentrations=[...cells].map(([id,records])=>({reference:sweepCellReferenceId(result,id),records,percent:share(records)})).sort((a,b)=>b.records-a.records);
 const categories=(s?.byOffence??[]).map(r=>{
  const observed=result.crosses.byOffenceMonth.filter(m=>m.offence===r.value&&m.records>0);
  const peak=[...observed].sort((a,b)=>b.records-a.records||a.month.localeCompare(b.month))[0];
  return {label:sweepOffenceLabel(r.value??'Sin categoría'),records:r.records,percent:share(r.records),monthsPresent:new Set(observed.map(m=>m.month)).size,peakMonth:peak?.month??null,peakRecords:peak?.records??0};
 }).sort((a,b)=>b.records-a.records);
 const hours=(s?.byHour??[]).filter(r=>r.value!==null).map(r=>({label:String(r.value).padStart(2,'0')+':00',records:r.records,percent:share(r.records)})).sort((a,b)=>b.records-a.records);
 const unknownHours=(s?.byHour??[]).filter(r=>r.value===null).reduce((n,r)=>n+r.records,0);
 // Source windows describe declared coverage, not completeness for each category.
 const coverageWarnings=(s?.datasets??[]).filter(d=>d.start>result.request.from||d.end<result.request.to).map(d=>d.name+': cobertura declarada '+d.start+' a '+d.end+', menor que el periodo solicitado.');
 if(!s?.datasets?.length)coverageWarnings.push('No se dispone de ventanas de cobertura verificables.');
 return {total,categories,concentrations,hours,unknownHours,months:[...months].sort(([a],[b])=>a.localeCompare(b)),coverageWarnings,mapPercent:share(result.map.representedRecords),topThreePercent:share(concentrations.slice(0,3).reduce((n,r)=>n+r.records,0))};
}

export function sweepMetricFacts(result:SelectiveSweepResult){
 const m=sweepMetrics(result);
 return [
  ...m.coverageWarnings.map(w=>'Advertencia de cobertura: '+w+' No interpretar intervalos sin datos como cero ni comparar años incompletos.'),
  ...m.categories.map(c=>c.label+': '+c.percent+'% del total de registros únicos; presencia en '+c.monthsPresent+' meses con reportes; mayor conteo mensual observado '+(c.peakMonth??'no disponible')+' ('+c.peakRecords+'). Presencia no demuestra persistencia ni estacionalidad.'),
  'Las tres celdas con mayor conteo visible reúnen '+m.topThreePercent+'% del total estadístico; cobertura de símbolos '+m.mapPercent+'%. La supresión y el límite cartográfico impiden clasificar celdas no representadas.',
  ...m.hours.slice(0,3).map(h=>'Hora de recepción '+h.label+': '+h.records+' reportes, '+h.percent+'% del total; no equivale a la hora del hecho.'),
 ];
}
