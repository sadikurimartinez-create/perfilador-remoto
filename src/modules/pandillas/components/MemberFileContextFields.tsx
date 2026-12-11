'use client';
import {memberFileCategories,type MemberFileDetails} from '../memberFileDetails';
export function MemberFileContextFields({name,details,onChange,disabled=false}:{name:string;details:MemberFileDetails;onChange:(value:MemberFileDetails)=>void;disabled?:boolean}){
 return <div className="space-y-2 rounded border border-slate-700 p-3">
  <p className="break-words text-sm font-semibold">{name}</p>
  <label className="block text-sm">Tipo de contenido<select aria-label={`Tipo de contenido: ${name}`} value={details.contentCategory} disabled={disabled} onChange={event=>onChange({...details,contentCategory:event.target.value as MemberFileDetails['contentCategory']})} className="block w-full rounded border border-slate-700 bg-slate-950 p-2">{Object.entries(memberFileCategories).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label>
  <label className="block text-sm">Contenido y motivo de incorporación (obligatorio)<textarea aria-label={`Contexto del archivo: ${name}`} value={details.context} maxLength={500} disabled={disabled} placeholder="Describa qué contiene, su relación con el expediente y por qué se incorpora." onChange={event=>onChange({...details,context:event.target.value})} className="block w-full rounded border border-slate-700 bg-slate-950 p-2"/></label>
 </div>;
}
