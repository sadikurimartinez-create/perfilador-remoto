"use client";
import {useEffect,useRef} from 'react';
import {AnalysisHelpButton as Action} from './AnalysisHelpButton';
export function AnalysisReviewNotice({items,onClose,onComment,onSources}:{items:string[];onClose:()=>void;onComment:()=>void;onSources:()=>void}){
 const ref=useRef<HTMLDialogElement>(null);
 useEffect(()=>{const dialog=ref.current;dialog?.showModal();return()=>dialog?.close();},[]);
 return <dialog ref={ref} aria-labelledby="incidence-review-notice" onCancel={onClose} onClose={onClose} className="relative w-[min(92vw,620px)] rounded border border-slate-600 bg-slate-900 p-5 text-slate-100 backdrop:bg-black/60">
 <button data-mining-auxiliary type="button" aria-label="Cerrar observaciones" onClick={onClose} className="absolute right-3 top-2 text-xl">×</button>
 <h2 id="incidence-review-notice" className="pr-6">Antes de generar los productos</h2>
 <ul className="my-4 grid gap-2">{items.map((item,index)=><li key={index}>{item}</li>)}</ul>
 <div className="flex flex-wrap gap-3"><Action help="Vuelve al comentario para precisar el alcance y preparar otra versión del resumen." onClick={onComment}>Precisar resumen</Action><Action help="Abre las fuentes y los anexos para corregir los datos que hacen falta." onClick={onSources}>Revisar fuentes y anexos</Action></div>
 </dialog>;
}
