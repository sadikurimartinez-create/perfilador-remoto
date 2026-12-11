'use client';
import {useId,useState,type ReactNode} from 'react';

export function ReportActionHelp({label,children}:{label:string;children:ReactNode}){
 const id=useId(),[open,setOpen]=useState(false);
 return <span className="relative inline-flex shrink-0" onMouseEnter={()=>setOpen(true)} onMouseLeave={()=>setOpen(false)} onFocus={()=>setOpen(true)} onBlur={()=>setOpen(false)}>
  <button type="button" aria-label={`Ayuda: ${label}`} aria-describedby={id} aria-expanded={open}
   onClick={()=>setOpen(true)} onKeyDown={e=>{if(e.key==='Escape')setOpen(false);}}
   className="flex h-7 w-7 items-center justify-center rounded-full border border-slate-500 text-sm text-cyan-200 focus:outline-none focus:ring-2 focus:ring-cyan-400">?</button>
  <span id={id} role="tooltip" hidden={!open} className="absolute left-1/2 top-full z-50 mt-2 w-64 max-w-[70vw] -translate-x-1/2 rounded-lg border border-slate-500 bg-slate-900 p-3 text-left text-sm font-normal text-slate-100 shadow-xl">{children}</span>
 </span>;
}
const labels=['Guardar','Revisar área','Comprobar','Ejecutar','Resultados'];
const descriptions=[
 'Consulta la versión existente y guarda el objetivo, las pandillas y las fuentes que seleccionaste. Guardar no ejecuta consultas.',
 'Revisa las colonias y sus polígonos guardados. Esta revisión no aprueba radios ni inicia barridos.',
 'Comprueba requisitos generales y muestra pendientes. Los permisos del ensayo limitado se verifican de nuevo al ejecutar.',
 'Solicita el barrido guardado una sola vez, con confirmación expresa. Puede consumir servicios. Actualmente el ensayo admite una pandilla autorizada y SCINCE o DENUE.',
 'Consulta recibos y evidencias sin repetir consultas. Revisa los resultados antes de preparar documentos o exportar.'
];
export function PandillasReportWorkflow({savedMatches,children}:{savedMatches:boolean;children:ReactNode[]}){
 const [step,setStep]=useState(0),[furthest,setFurthest]=useState(0),id=useId();
 // Keep panels mounted: changing tabs must never reset an attempted acquisition,
 // discard a receipt or abort a request. Navigation itself performs no I/O.
 const active=savedMatches?step:0;
 return <div className="space-y-4">
  <nav aria-label="Pasos del informe" className="flex flex-wrap gap-3">
   {labels.map((label,index)=><div key={label} className="flex items-center gap-2">
    <button type="button" aria-current={active===index?'step':undefined} aria-controls={`${id}-${index}`}
     disabled={index>0&&(!savedMatches||index!==4&&index>furthest+1)} onClick={()=>{setStep(index);if(index!==4)setFurthest(Math.max(furthest,index));}}
     className={`rounded-lg border px-3 py-2 text-sm font-semibold disabled:opacity-40 ${active===index?'border-cyan-400 bg-cyan-950 text-cyan-100':'border-slate-600 bg-slate-900'}`}>
     {index+1}. {label}</button><ReportActionHelp label={label}>{descriptions[index]}</ReportActionHelp>
   </div>)}
  </nav>
  <p className="text-xs text-slate-400">Paso {active+1} de 5 · {labels[active]}{!savedMatches?' · Guarda los cambios para continuar.':''}</p>
  {children.map((child,index)=><div key={index} id={`${id}-${index}`} hidden={active!==index} aria-label={`Paso ${index+1}: ${labels[index]}`}>{child}</div>)}
 </div>;
}
