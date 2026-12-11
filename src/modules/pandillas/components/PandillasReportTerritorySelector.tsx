'use client';
import {selectableReportGangs,type ReportGangOption} from '../pandillasReportGangSelection';
import {REPORT_AREA_CLASSES,type ReportAreaClass} from '../pandillasReportPlan';
export {selectableReportGangs} from '../pandillasReportGangSelection';
/** Names remain the legacy map's view keys. Persisted IDs and custody are still
 * reconstructed and authorized by the server before analysis. */
export function PandillasReportTerritorySelector({gangs,selectedNames,onChange,palette,classifications,onClassify}:{
  gangs:readonly ReportGangOption[];selectedNames:readonly string[];onChange:(names:string[])=>void;palette:Readonly<Record<string,string>>;
  classifications?:Record<string,ReportAreaClass[]>;onClassify?:(id:string,kinds:ReportAreaClass[])=>void;
}) {
  const selectable=selectableReportGangs(gangs),eligible=new Set(selectable.map(gang=>gang.nombre));
  const selected=selectable.filter(gang=>selectedNames.includes(gang.nombre));
  const stale=selectedNames.filter(name=>!eligible.has(name)).length;
  return <fieldset id="report-territory" className="scroll-mt-4 rounded-xl border border-slate-700 p-4 space-y-3">
    <legend className="px-2 font-semibold">1. Pandillas y áreas de interés</legend>
    <p className="text-xs text-slate-400">Seleccione las pandillas para el informe. Se muestran sus referencias de colonia; el sombreado requiere límites cartográficos verificados.</p>
    <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
      <label className="flex gap-2"><input type="checkbox" disabled={!selectable.length}
        checked={!!selectable.length&&selected.length===selectable.length&&!stale}
        onChange={e=>onChange(e.target.checked?selectable.map(gang=>gang.nombre):[])} />Seleccionar Todas</label>
      <span>{selected.length} {selected.length===1?'pandilla seleccionada':'pandillas seleccionadas'}</span>
      <button type="button" disabled={!selectedNames.length} onClick={()=>onChange([])} className="rounded border border-slate-600 px-3 py-1 disabled:opacity-50">Limpiar selección</button>
    </div>
    {!gangs.length&&<p className="text-sm">No hay pandillas disponibles en el catálogo.</p>}
    {gangs.length>selectable.length&&<p role="status" className="text-xs text-amber-300">Hay referencias sin identidad única que requieren revisión antes de seleccionarlas.</p>}
    {!!stale&&<p role="status" className="text-xs text-amber-300">Cambió el catálogo. Revise o limpie las referencias seleccionadas que ya no están disponibles.</p>}
    {!!selected.length&&<div><p className="text-xs text-slate-400">Leyenda de la selección · las pandillas permanecen en la lista</p><ul aria-label="Leyenda de pandillas y colonias" className="flex flex-wrap gap-3 text-xs">{selected.map(gang=><li key={gang.id} className="flex items-center gap-2">
      <span aria-hidden="true" className="inline-block h-3 w-3 rounded-sm" style={{backgroundColor:palette[gang.id!]??'#64748b'}}/>{gang.nombre}
    </li>)}</ul></div>}
    <div className="grid gap-2 md:grid-cols-2 max-h-80 overflow-y-auto">{selectable.map(gang=><label key={gang.id}
      className="flex items-start gap-3 rounded border border-slate-700 p-3 cursor-pointer" style={{borderLeft:`4px solid ${palette[gang.id!]??'#64748b'}`}}>
      <input type="checkbox" aria-label={`Seleccionar ${gang.nombre}`} checked={selectedNames.includes(gang.nombre)}
        onChange={e=>onChange(e.target.checked?[...selectedNames,gang.nombre]:selectedNames.filter(name=>name!==gang.nombre))}/>
      <span className="min-w-0"><strong className="block text-sm break-words">{gang.nombre}</strong>
        <span className="block text-xs text-slate-400">{gang.coloniasAsociadas?.filter(name=>name.trim()).join(', ')||'Colonia pendiente de asignar'}</span>
      </span>
    </label>)}</div>
    {onClassify&&!!selected.length&&<div className="space-y-2">{selected.map(gang=><fieldset key={gang.id} className="rounded border border-slate-700 p-3 text-sm">
      <legend>Clasificación de áreas · {gang.nombre}</legend><div className="flex flex-wrap gap-3">{REPORT_AREA_CLASSES.map(c=><label key={c.id} className="flex gap-2">
       <input type="checkbox" checked={classifications?.[gang.id!]?.includes(c.id)??false}
        onChange={e=>onClassify(gang.id!,e.target.checked?[...(classifications?.[gang.id!]??[]),c.id]:(classifications?.[gang.id!]??[]).filter(kind=>kind!==c.id))}/>{c.label}
      </label>)}</div></fieldset>)}<p className="text-xs text-slate-400">Clasificaciones solicitadas para las colonias seleccionadas; no acreditan presencia ni control territorial ni cambian sus límites.</p></div>}
  </fieldset>;
}
