'use client';
import {useRef} from 'react';
import {plannedReportOutline} from '../pandillasReportOutline';
import {REPORT_MAP_CATALOG,REPORT_SOURCE_CATALOG,type PandillasReportPlan} from '../pandillasReportPlan';
import {plannedReportMaps} from '../pandillasReportMapRequirements';
export function PandillasReportOutlinePreview({plan}:{plan:PandillasReportPlan}) {
  const dialog=useRef<HTMLDialogElement|null>(null);
  return <div id="report-planned-content"><button type="button" onClick={()=>dialog.current?.showModal()} className="rounded border border-slate-600 px-3 py-2 text-sm text-slate-200">Ver contenido del informe</button>
   <dialog ref={dialog} aria-label="Contenido previsto del informe" className="max-h-[85vh] w-[min(52rem,95vw)] overflow-auto rounded-xl border border-slate-700 bg-slate-950 p-4 text-slate-200 backdrop:bg-black/70">
    <form method="dialog" className="flex justify-between"><h3 className="font-semibold">Contenido previsto del informe</h3><button type="submit">Cerrar</button></form>
    <p className="my-3 text-xs text-slate-400">Capitulado alineado con el documento de referencia. Esta vista organiza lo solicitado; los capítulos finales dependerán de los insumos obtenidos y revisados.</p>
    <ol className="space-y-3">{plannedReportOutline(plan).map(chapter=><li key={chapter.id} className="rounded border border-slate-800 p-3 text-sm">
      <strong>{/^\d+$/.test(chapter.id)?`${chapter.id}. `:''}{chapter.title}</strong>
      {chapter.conditional&&<span className="text-xs text-slate-400"> · Cuando exista respaldo documental</span>}
      {!!chapter.plannedSources.length&&<p className="text-xs mt-1">Fuentes solicitadas: {chapter.plannedSources.map(id=>REPORT_SOURCE_CATALOG.find(source=>source.id===id)!.label).join(', ')}.</p>}
      {!!chapter.plannedMaps.length&&<p className="text-xs mt-1">Mapas previstos: {chapter.plannedMaps.map(id=>REPORT_MAP_CATALOG.find(map=>map.id===id)!.label).join(', ')}.</p>}
      {chapter.plannedMaps.includes('members')&&<p className="text-xs text-amber-300 mt-1">Los domicilios se revisarán como anexo restringido y requieren autorización para su inclusión.</p>}
    </li>)}</ol>
    <section aria-label="Requisitos de los mapas seleccionados" className="mt-4 space-y-3">
     <h3 className="font-semibold">Mapas solicitados y requisitos pendientes</h3>
     <p className="text-xs">Seleccionar mapas no los genera ni los incorpora al informe. El visor de candidatos no sustituye una lámina revisada.</p>
     {!plan.selectedMaps.length&&<p>No seleccionó mapas para este borrador.</p>}
     {plannedReportMaps(plan).map(map=><details key={map.id} className="border border-slate-700 rounded p-2 text-sm">
      <summary>{map.label} · No generado{map.restrictedAnnex?' · Anexo restringido':''}</summary>
      {map.sourceSelectionMissing&&<p>Falta seleccionar alguna fuente compatible: {map.sourceOptions.map(id=>REPORT_SOURCE_CATALOG.find(s=>s.id===id)!.label).join(', ')}.</p>}
      {!!map.pendingSources.length&&<p>Fuentes seleccionadas pendientes: {map.pendingSources.map(id=>REPORT_SOURCE_CATALOG.find(s=>s.id===id)!.label).join(', ')}.</p>}
      <ul className="list-disc pl-5">{map.requirements.map(r=><li key={r}>{r}</li>)}</ul>
      {map.limitations.map(r=><p key={r} className="text-xs mt-1">{r}</p>)}
     </details>)}
    </section>
  </dialog></div>;
}
