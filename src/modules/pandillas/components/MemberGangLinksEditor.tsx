'use client';
import React,{useEffect,useState} from 'react';
import type {GangEntity,GangMember} from '../pandillas.mapper';
import {memberMembershipNote,type RequestedGangMembership,type GangMembership} from '../sharedMemberModel';

export function MemberGangLinksEditor({member,gangId,gangs,existingMemberships,disabled,onChange,onPendingChange}:{member:Partial<GangMember>;gangId:string;gangs:GangEntity[];existingMemberships?:GangMembership[];disabled:boolean;onChange:(rows:RequestedGangMembership[])=>void;onPendingChange:(pending:boolean)=>void}){
 const [answer,setAnswer]=useState(''),[targetId,setTargetId]=useState(''),[role,setRole]=useState('');
 const requests=member.requestedGangMemberships??[],linked=(member.gangMemberships??existingMemberships??[]).filter(row=>row.gangId!==gangId);
 const excluded=new Set([gangId,...linked.map(row=>row.gangId),...requests.map(row=>row.gangId)]);
 const targets=gangs.filter(row=>row.id&&!row.id.startsWith('static-gang-')&&!excluded.has(row.id)).sort((a,b)=>a.nombre.localeCompare(b.nombre,'es'));
 const target=targets.find(row=>row.id===targetId);
 useEffect(()=>{onPendingChange(answer==='yes');return()=>onPendingChange(false);},[answer,onPendingChange]);
 const add=()=>{
  if(!target?.id||!role.trim())return;
  onChange([...requests,{gangId:target.id,rol:role.trim(),expectedUpdatedAt:target.updatedAt??null}]);
  setTargetId('');setRole('');setAnswer('');
 };
 return <section className="rounded border border-sky-800 p-3 space-y-3" aria-label="Vinculación a otras pandillas">
  <h4 className="text-sm font-bold">Vinculación a otras pandillas</h4>
  {memberMembershipNote({...member,gangMemberships:member.gangMemberships??existingMemberships})&&<p className="text-xs text-sky-200">{memberMembershipNote({...member,gangMemberships:member.gangMemberships??existingMemberships})}</p>}
  {linked.map(row=>{
   const pending=requests.find(request=>request.gangId===row.gangId),catalog=gangs.find(gang=>gang.id===row.gangId);
   return <label key={row.gangId} className="block text-xs">Rol en {row.gangName}<input aria-label={`Rol en ${row.gangName}`} value={pending?.rol??row.rol} maxLength={160} disabled={disabled||!catalog} onChange={e=>onChange([...requests.filter(request=>request.gangId!==row.gangId),{gangId:row.gangId,rol:e.target.value,expectedUpdatedAt:catalog?.updatedAt??null}])} className="block w-full rounded border border-slate-700 bg-slate-950 p-2"/></label>;
  })}
  {requests.filter(row=>!linked.some(existing=>existing.gangId===row.gangId)).map(row=><div key={row.gangId} className="text-xs flex gap-2 justify-between"><span>{gangs.find(gang=>gang.id===row.gangId)?.nombre}: {row.rol} · pendiente de guardar</span><button type="button" disabled={disabled} onClick={()=>onChange(requests.filter(request=>request.gangId!==row.gangId))}>Quitar vínculo pendiente</button></div>)}
  <fieldset disabled={disabled} className="space-y-2">
   <legend className="text-sm">¿El integrante pertenece a otra pandilla?</legend>
   <div className="flex gap-3">
    <button type="button" aria-pressed={answer==='no'} disabled={disabled} onClick={()=>{setAnswer('no');setTargetId('');setRole('');}} className={`min-h-11 min-w-20 rounded border px-4 py-2 text-sm font-bold disabled:opacity-50 ${answer==='no'?'border-sky-300 bg-sky-700 text-white':'border-slate-500 bg-slate-800 text-slate-100'}`}>No</button>
    <button type="button" aria-pressed={answer==='yes'} disabled={disabled} onClick={()=>setAnswer('yes')} className={`min-h-11 min-w-20 rounded border px-4 py-2 text-sm font-bold disabled:opacity-50 ${answer==='yes'?'border-sky-300 bg-sky-700 text-white':'border-slate-500 bg-slate-800 text-slate-100'}`}>Sí</button>
   </div>
   {answer==='no'&&<p role="status" className="text-xs">Puede continuar con la captura del integrante.</p>}
   {answer==='yes'&&<div className="space-y-2">
    <label className="block text-xs">¿Cuál?<select aria-label="¿Cuál pandilla?" value={targetId} onChange={e=>setTargetId(e.target.value)} className="block w-full rounded border border-slate-700 bg-slate-950 p-2"><option value="">Seleccione una pandilla</option>{targets.map(row=><option key={row.id} value={row.id}>{row.nombre}</option>)}</select></label>
    {targetId&&<label className="block text-xs">Rol<input aria-label="Rol en la otra pandilla" value={role} maxLength={160} onChange={e=>setRole(e.target.value)} className="block w-full rounded border border-slate-700 bg-slate-950 p-2"/></label>}
    {!targets.length&&<p className="text-xs">No hay otras pandillas disponibles para vincular.</p>}
    <button type="button" onClick={add} disabled={!target||!role.trim()} className="rounded bg-sky-700 px-3 py-2 text-xs disabled:opacity-40">Agregar vínculo</button>
   </div>}
  </fieldset>
  {disabled&&<p role="status" className="text-xs text-amber-300">La vinculación no está disponible durante el guardado o sin permiso de edición. Espere a que termine el guardado antes de continuar.</p>}
  <p className="text-xs text-slate-400">Los vínculos se aplican al guardar en la nube. La información y las fotografías se comparten; cada pandilla conserva su propio rol.</p>
 </section>;
}
