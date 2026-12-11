"use client";
import {useState} from 'react';
import type {AnalysisAttachment} from '@/modules/incidence-analysis/model';
import type {FileInspection} from '@/modules/incidence-analysis/workflow';
import {AnalysisHelpButton as Action} from './AnalysisHelpButton';
const field='w-full rounded border border-slate-600 bg-slate-900 p-3 text-sm';
export function AnalysisAttachmentCard({attachment:a,index,inspection,inspecting,error,issues,onChange,onPick,onDownload,onRemove,onRetry}:{attachment:AnalysisAttachment;index:number;inspection?:FileInspection;inspecting:boolean;error?:string;issues:string[];onChange:(attachment:AnalysisAttachment)=>void;onPick:()=>void;onDownload:()=>void;onRemove:()=>void;onRetry:()=>void}){
  const [advanced,setAdvanced]=useState(false);
  return <fieldset id={'incidence-attachment-'+a.id} className="grid gap-4 rounded border border-slate-700 p-4">
    <legend className="px-2 text-sm">{a.file?.name||'Archivo '+(index+1)}</legend>
    <div className="flex flex-wrap gap-3">
      <Action help="Conserva el original y verifica su integridad. La carga admite cualquier extensión y transfiere los archivos grandes por partes, hasta 2 GB. El lector indica su compatibilidad sin fingir contenido procesado." onClick={onPick}>{a.file?'Cambiar archivo':'Cargar archivo'}</Action>
      <Action help="Retira este archivo de la solicitud y conserva los resúmenes históricos." onClick={onRemove}>Retirar archivo</Action>
    </div>
    {a.file&&<>
      <label className="grid gap-2 text-sm">Archivo guardado<input className={field} readOnly value={a.file.name}/></label>
      {inspecting&&<output aria-live="polite" className="text-xs">Preparando archivo…</output>}
      {error&&<div className="grid gap-2"><p role="alert" className="text-sm text-amber-300">{error}</p><Action help="Revisa de nuevo el archivo guardado sin volver a cargarlo." onClick={onRetry}>Revisar archivo</Action></div>}
      {/\.(xlsx?|csv|cvs|tsv)$/i.test(a.file.name)&&<p className="text-sm">Se revisa el archivo completo: todas las filas del CSV y todas las hojas con datos del Excel. El periodo y el objetivo se aplican después de la lectura.</p>}
      <label className="grid gap-2 text-sm">¿Qué quieres obtener de este archivo?<textarea className={field} rows={3} maxLength={12000} value={a.purpose} onChange={event=>onChange({...a,purpose:event.target.value})}/></label>
      <label className="grid gap-2 text-sm">Qué contiene<textarea className={field} rows={2} maxLength={12000} value={a.description} onChange={event=>onChange({...a,description:event.target.value})}/></label>
      <label className="grid gap-2 text-sm">Cómo se utilizará<select className={field} value={a.role||'CONTEXT'} onChange={event=>onChange({...a,role:event.target.value as 'EVENTS'|'CONTEXT'})}>
        <option value="EVENTS">Datos de eventos individuales</option><option value="CONTEXT">Documento de referencia o tabla agregada</option>
      </select></label>
      <Action aria-expanded={advanced} help="Permite ajustar el tipo y declarar cobertura cuando esté acreditada, o descargar el original. La preparación automática no declara meses completos." onClick={()=>setAdvanced(!advanced)}>{advanced?'Cerrar opciones':'Opciones del archivo'}</Action>
      {advanced&&<div className="grid gap-4">
        <label className="grid gap-2 text-sm">Tipo de archivo<input className={field} maxLength={100} value={a.type} onChange={event=>onChange({...a,type:event.target.value})}/></label>
        {a.role==='EVENTS'&&<div className="grid grid-cols-2 gap-4">{(['coverageFrom','coverageTo'] as const).map(key=><label key={key} className="grid gap-2 text-sm">{key==='coverageFrom'?'Cobertura declarada desde':'Cobertura declarada hasta'}<input type="date" className={field} value={a[key]||''} onChange={event=>onChange({...a,[key]:event.target.value})}/></label>)}</div>}
        <Action help="Descarga el original guardado bajo este registro." onClick={onDownload}>Descargar archivo</Action>
      </div>}
    </>}
    {issues.map((issue,i)=><p key={i} role="alert" className="text-sm text-amber-300">{issue}</p>)}
  </fieldset>;
}
