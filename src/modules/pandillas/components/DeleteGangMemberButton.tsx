'use client';
import React,{useRef,useState} from 'react';
/** Two explicit confirmations followed by the versioned institutional save. */
export function DeleteGangMemberButton({memberName,gangName,disabled,onDelete}:{memberName:string;gangName:string;disabled:boolean;onDelete:()=>void|Promise<void>}){
 const [pending,setPending]=useState(false);
 const lock=useRef(false);
 const remove=async()=>{if(disabled||lock.current)return;lock.current=true;
  try{const target=`${memberName||'Integrante sin nombre'} — ${gangName||'Pandilla seleccionada'}`;
   if(!window.confirm(`Primera confirmación\n\n¿Desea eliminar del dossier a ${target}?`))return;
   if(!window.confirm(`Confirmación final\n\nSe guardará la baja de ${target} y los cambios provisionales de la pandilla en el servidor.\n\n¿Confirma la eliminación y el guardado?`))return;
   setPending(true);
   await onDelete();
  }catch{window.alert('No se pudo confirmar la eliminación. Verifique el registro antes de reintentar.');}
  finally{lock.current=false;setPending(false);}
 };
 return <button aria-busy={pending} type="button" disabled={disabled||pending} onClick={remove} aria-label={`Eliminar integrante ${memberName}`} title="Solo administradores. Requiere dos confirmaciones y guarda en el servidor." className="rounded border border-red-800 bg-red-950 px-3 py-2 text-xs font-bold text-red-200 disabled:cursor-not-allowed disabled:opacity-40">{pending?'Guardando baja…':'Eliminar integrante'}</button>;
}
