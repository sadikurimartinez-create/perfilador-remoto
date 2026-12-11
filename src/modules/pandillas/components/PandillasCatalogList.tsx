'use client';
import {useState} from 'react';
import type {GangEntity} from '../pandillas.mapper';
import {searchPandillasCatalog} from '../pandillasCatalogSearch';
export function PandillasCatalogList({gangs,selectedId,canEdit,canDelete,onOpen,onEdit,onDelete,onReservation,onExecutive}:{
 gangs:GangEntity[];selectedId:string|null;canEdit:(gang:GangEntity)=>boolean;canDelete:(gang:GangEntity)=>boolean;
 onOpen:(gang:GangEntity)=>void;onEdit:(gang:GangEntity)=>void;onDelete:(gang:GangEntity)=>Promise<void>;onReservation:(gang:GangEntity)=>void;
 onExecutive?:(gang:GangEntity)=>void;
}){
 const [query,setQuery]=useState(''),[deleting,setDeleting]=useState<string|null>(null),[error,setError]=useState('');
 const rows=searchPandillasCatalog(gangs,query);
 return <section aria-label="Lista institucional de pandillas" className="space-y-3">
  <label className="block text-sm text-slate-200">Buscar pandilla
   <input type="search" value={query} onChange={event=>setQuery(event.target.value)} placeholder="Nombre, alias, colonia o ID del registro" className="mt-2 w-full rounded-lg border border-slate-600 bg-slate-950 px-4 py-3 text-slate-100"/>
  </label>
  <p role="status" className="text-xs text-slate-400">{rows.length} de {gangs.length} pandillas{query.trim()?' coinciden con la búsqueda':''}.</p>
  {error&&<p role="alert" className="text-sm text-red-300">{error}</p>}
  <ul className="divide-y divide-slate-700 rounded-lg border border-slate-700">
   {rows.map(gang=><li key={gang.id} data-gang-id={gang.id} className={`flex flex-wrap items-center gap-4 p-4 ${selectedId===gang.id?'bg-sky-950/60':'bg-slate-950/30'}`}>
    <div className="min-w-0 flex-1 basis-64">
     <button type="button" onClick={()=>onOpen(gang)} aria-current={selectedId===gang.id?'true':undefined} className="text-left font-bold text-sky-200 hover:underline break-words">{gang.nombre}</button>
     {gang.informationReservation?.unverified&&<p className="mt-1 text-xs font-bold text-amber-300">Información no validada · pandilla e integrantes · usar con reservas</p>}
     {gang.aliasConocidos&&<p className="text-xs text-slate-400">Alias: {gang.aliasConocidos}</p>}
     <p className="mt-1 text-xs text-slate-300">Zona: {gang.zonaInfluencia||'Sin delimitar'} · {gang.integrantes?.length??0} integrantes · Estado: {gang.estatus||'Sin registrar'} · Peligrosidad: {gang.peligrosidad||'Sin registrar'}</p>
    </div>
    <div className="flex flex-wrap items-center gap-2 text-xs">
     <button type="button" disabled={!onExecutive||!gang.id||gang.id.startsWith('static-gang-')} onClick={()=>onExecutive?.(gang)} aria-label={`Ficha Ejecutiva de ${gang.nombre}`} className="rounded border border-slate-500 bg-slate-800 px-3 py-2 font-semibold text-slate-100 disabled:opacity-40">Ficha Ejecutiva</button>
     <button type="button" onClick={()=>onOpen(gang)} aria-label={`Abrir dossier de ${gang.nombre}`} className="rounded border border-sky-700 px-3 py-2 text-sky-100">Abrir dossier</button>
     <button type="button" disabled={!canEdit(gang)} onClick={()=>onEdit(gang)} aria-label={`Editar pandilla ${gang.nombre}`} className="rounded border border-cyan-700 px-3 py-2 text-cyan-100 disabled:opacity-40">Editar pandilla</button>
     <button type="button" disabled={!canEdit(gang)} onClick={()=>onReservation(gang)} className="rounded border border-amber-700 px-3 py-2 text-amber-200 disabled:opacity-40">{gang.informationReservation?.unverified?'Revisar reserva':'Marcar con reservas'}</button>
     <button aria-busy={deleting===gang.id} type="button" disabled={!canDelete(gang)||deleting!==null} aria-label={`Eliminar pandilla ${gang.nombre}`} title="Seleccione la pandilla y verifique el permiso administrativo para eliminar" onClick={async()=>{
      if(!canDelete(gang)||deleting!==null)return;
      if(!window.confirm(`🚨 ¿Confirma la eliminación permanente de la pandilla "${gang.nombre}" de la base de datos?`))return;
      setDeleting(gang.id!);setError('');try{await onDelete(gang);}catch{setError('No se confirmó la eliminación. Actualice el catálogo antes de reintentar.');}finally{setDeleting(null);}
     }} className="rounded border border-red-900 px-3 py-2 text-red-300 disabled:opacity-40">{deleting===gang.id?'Eliminando…':'Eliminar'}</button>
    </div>
   </li>)}
  </ul>
  {!rows.length&&query.trim()&&<p className="text-sm text-amber-200">No hay coincidencias en el catálogo cargado. Pruebe otro nombre o actualice el catálogo; esta búsqueda no confirma que el alta se haya guardado.</p>}
 </section>;
}
