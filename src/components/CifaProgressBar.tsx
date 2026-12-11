import React from 'react';
type ProgressRun={status:string;sourceCursor:number;totalSources:number;analysisCursor:number;totalBatches:number|null;stale?:boolean};

export function CifaProgressBar({run,busy}:{run:ProgressRun|null;busy:boolean}){
 if(!run&&!busy)return null;
 const complete=run?.status==='COMPLETED',preparing=!run||Boolean(busy&&run.stale),sources=Boolean(run&&run.sourceCursor<run.totalSources);
 const title=preparing?'Preparando antecedentes':complete?'Barrido completado':sources?'Consulta de fuentes':'Análisis de resultados';
 const total=preparing?null:complete?1:sources?run!.totalSources:run!.totalBatches;
 const completed=preparing?0:complete?1:sources?run!.sourceCursor:run!.analysisCursor;
 const known=typeof total==='number'&&Number.isFinite(total)&&total>0;
 const value=known?Math.max(0,Math.min(completed,total)):undefined;
 const detail=known?(complete?'100%':`${value} / ${total} · ${Math.round(value!/total*100)}%`):'En curso';
 const label=(run?.stale&&!preparing?'Avance guardado · ':'')+title;
 return <div className="space-y-2" aria-label="Avance de CIFA">
  <div className="flex items-center justify-between gap-3 text-sm"><span>{label}</span><span className="tabular-nums">{detail}</span></div>
  <progress aria-label={label} aria-valuetext={detail} max={known?total:1} value={value} className="block h-3 w-full overflow-hidden rounded-full" style={{accentColor:'#4f46e5'}}>{detail}</progress>
 </div>;
}
