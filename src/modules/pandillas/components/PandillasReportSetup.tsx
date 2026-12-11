'use client';
import {useState,type ReactNode} from 'react';
import { REPORT_SOURCE_CATALOG, REPORT_MAP_CATALOG, reportPlanIssues, type PandillasReportPlan } from '../pandillasReportPlan';
import {buildReportAcquisitionRequirements} from '../pandillasReportAcquisitionPlan';
import {CONTEXT_INDICATORS,scinceContextWarning} from '../pandillasSocioeconomicContext';
import {PandillasReportMapRequest} from './PandillasReportMapRequest';
import type {ReportDraftView} from '../pandillasReportDraftContract';
export function PandillasReportSetup({value,onChange,territory,draftControls,contextControls,attachments,sourceControls,onSave}:{value:PandillasReportPlan;onChange:(value:PandillasReportPlan)=>void;territory?:ReactNode;draftControls?:ReactNode;contextControls?:ReactNode;attachments?:ReactNode;sourceControls?:ReactNode;onSave?:()=>Promise<ReportDraftView>}) {
  const issues=reportPlanIssues(value);
  const [advancedOpen,setAdvancedOpen]=useState(false);
  const requirements=issues.length?[]:buildReportAcquisitionRequirements(value);
  return <section aria-label="Preparación del Informe Georreferenciado" className="rounded-xl border border-slate-700 bg-slate-950/60 p-5 space-y-4 text-slate-200">
    {territory}
    <h2 id="report-objective" className="scroll-mt-4 text-lg font-bold">2. Objetivo</h2>
    <label className="block text-sm">Objetivo del Informe
      <textarea value={value.objective} maxLength={3000} rows={3} onChange={e=>onChange({...value,objective:e.target.value})}
        placeholder="Describa la pregunta que debe responder el informe, con énfasis en los hechos que interesa analizar."
        className="mt-1 w-full rounded border border-slate-700 bg-slate-900 p-2" />
    </label>
    <label id="report-hypothesis" className="block text-sm">Hipótesis inicial para contrastar
      <textarea value={value.initialHypothesis} maxLength={3000} rows={2} onChange={e=>onChange({...value,initialHypothesis:e.target.value})}
        className="mt-1 w-full rounded border border-slate-700 bg-slate-900 p-2" />
    </label>
    <h2 className="font-bold">3. Periodo del informe</h2><div className="flex flex-wrap gap-4 text-sm">
      <label>Desde <input type="date" value={value.startDate} onChange={e=>onChange({...value,startDate:e.target.value})} className="rounded border border-slate-700 bg-slate-900 p-2" /></label>
      <label>Hasta <input type="date" value={value.endDate} onChange={e=>onChange({...value,endDate:e.target.value})} className="rounded border border-slate-700 bg-slate-900 p-2" /></label>
    </div>
    {contextControls}
    <section id="report-sources" className="scroll-mt-4 rounded border border-slate-700 p-3"><h2 className="font-semibold">5. Fuentes y solicitudes ({value.selectedSources.length})</h2>
    <fieldset className="space-y-2"><legend className="font-semibold">Fuentes y solicitudes de barrido</legend>
      <p className="text-xs text-slate-400">Defina qué buscar en cada fuente. Esta configuración no inicia consultas ni certifica resultados.</p>
      <div className="grid gap-3 md:grid-cols-2">{REPORT_SOURCE_CATALOG.map(source=><div key={source.id} className="rounded border border-slate-800 p-3">
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={value.selectedSources.includes(source.id)}
          onChange={e=>onChange({...value,selectedSources:e.target.checked?[...value.selectedSources,source.id]:value.selectedSources.filter(id=>id!==source.id)})} />
          {source.label}{'pending' in source&&source.pending?' · Pendiente':''}</label>
        <p className="text-xs text-slate-400 my-1">{source.description}</p>
        {source.id==='scince'&&value.areaClassifications&&value.selectedSources.includes('scince')&&<p role="status" className="text-xs text-amber-200">
          Solicitud adicional al contexto: indique códigos de indicadores no incluidos (por ejemplo, GRAPROES). {scinceContextWarning(value.sourceInstructions.scince??'',CONTEXT_INDICATORS)}
        </p>}
        {value.selectedSources.includes(source.id)&&<textarea aria-label={`Qué buscar en ${source.label}`} rows={2} maxLength={2000}
          placeholder="Indique temas, indicadores, lugares o factores de interés."
          value={value.sourceInstructions[source.id]??''} onChange={e=>onChange({...value,sourceInstructions:{...value.sourceInstructions,[source.id]:e.target.value}})}
          className="w-full rounded border border-slate-700 bg-slate-900 p-2 text-sm" />}
      </div>)}</div>
      {value.selectedSources.includes('incidence')&&<label className="block text-sm">Delitos a consultar · nombres exactos separados por coma o punto y coma
        <input value={value.incidenceOffences} maxLength={2000} onChange={e=>onChange({...value,incidenceOffences:e.target.value})}
          className="mt-1 w-full rounded border border-slate-700 bg-slate-900 p-2" /></label>}
    </fieldset>
    {attachments}
    {sourceControls}
    </section>
    <section id="report-maps" className="scroll-mt-4 rounded border border-slate-700 p-3"><h2 className="font-semibold">6. Mapas para el informe ({value.selectedMaps.length})</h2>
    <fieldset className="space-y-2"><legend className="font-semibold">Mapas para incluir en el informe</legend>
      <div className="grid gap-2 md:grid-cols-2">{REPORT_MAP_CATALOG.map(map=><div key={map.id}><label className="inline-flex gap-2 text-sm">
        <input type="checkbox" checked={value.selectedMaps.includes(map.id)} onChange={e=>onChange({...value,selectedMaps:e.target.checked?[...value.selectedMaps,map.id]:value.selectedMaps.filter(id=>id!==map.id)})} />{map.label}
      </label>{value.selectedMaps.includes(map.id)&&<PandillasReportMapRequest mapId={map.id} label={map.label} value={value.mapInstructions?.[map.id]??''}
       onChange={text=>onChange({...value,mapInstructions:{...value.mapInstructions,[map.id]:text}})} save={onSave}/>}</div>)}</div>
    </fieldset>
    </section>
    <details className="rounded border border-slate-800 p-3" onToggle={event=>setAdvancedOpen(event.currentTarget.open)}><summary className="cursor-pointer text-sm text-slate-400">Herramientas avanzadas de revisión</summary><div hidden={!advancedOpen}>{draftControls}</div></details>
    <label className="flex gap-2 text-sm"><input type="checkbox" checked={value.allowAdditionalFactors}
      onChange={e=>onChange({...value,allowAdditionalFactors:e.target.checked})} />Permitir que IA proponga otros factores relevantes, con su evidencia y revisión humana.</label>
    <p className="text-xs text-slate-400">Los domicilios requieren acceso autorizado. La concentración de registros no demuestra control territorial ni responsabilidad de una pandilla.</p>
    {!!issues.length&&<details><summary className="text-sm">Campos pendientes de completar ({issues.length})</summary><ul className="list-disc pl-5 text-xs">{issues.map(issue=><li key={issue}>{issue}</li>)}</ul></details>}
    {!!requirements.length&&<details className="text-sm"><summary>Revisar solicitudes preparadas ({requirements.length})</summary>
      <p className="my-2 text-xs text-slate-400">Borrador sin ejecutar. El periodo solicitado no cambia el año de referencia de los datos ni garantiza imágenes históricas disponibles.</p>
      <ul className="space-y-3">{requirements.map(item=><li key={item.source} className="rounded border border-slate-800 p-3">
        <strong>{REPORT_SOURCE_CATALOG.find(source=>source.id===item.source)?.label}</strong>
        {item.prerequisites.includes('PENDING_PROVIDER')&&<span> · Proveedor pendiente</span>}
        <p className="text-xs">Periodo solicitado: {item.requestedPeriod.from} a {item.requestedPeriod.to}.</p>
        <pre className="mt-2 whitespace-pre-wrap font-sans text-xs">{item.instruction}</pre>
      </li>)}</ul>
    </details>}
  </section>;
}
