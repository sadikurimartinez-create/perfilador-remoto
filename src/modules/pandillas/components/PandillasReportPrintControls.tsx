'use client';
import {useEffect,useRef,useState} from 'react';import type {ReportDraftView} from '../pandillasReportDraftContract';
import {prepareGovernedDocument} from '@/utils/documentGovernanceClient';
export function PandillasReportPrintControls({draft,save}:{draft:ReportDraftView|null;save:()=>Promise<ReportDraftView>}){
 const [format,setFormat]=useState<'DOCX'|'PDF'>('DOCX'),[busy,setBusy]=useState(false),[notice,setNotice]=useState('');const lock=useRef(false),controller=useRef<AbortController|null>(null);
 useEffect(()=>()=>{controller.current?.abort();},[]);
 const print=async(downloadFormat?:'DOCX'|'PDF')=>{if(!draft||lock.current)return;lock.current=true;setBusy(true);setNotice('');const abort=new AbortController();controller.current=abort;
  try{const selected=downloadFormat??format;const saved=await save(),governance=downloadFormat?await prepareGovernedDocument(saved.projectId,'Pan'):null,response=await fetch(downloadFormat?'/api/pandillas/report-download':'/api/pandillas/report-print',{method:'POST',credentials:'same-origin',cache:'no-store',signal:abort.signal,headers:{'Content-Type':'application/json'},body:JSON.stringify({projectId:saved.projectId,expectedVersion:saved.version,format:selected,...(governance?{documentRequestId:governance.requestId}:{})})});
   if(!response.ok){setNotice(downloadFormat?'Genere primero el contexto y guarde los campos actuales.':'El informe final todavía no está listo para imprimir: requiere terminar los análisis, incorporar el contexto y completar su revisión.');return;}
   const expected=selected==='PDF'?'application/pdf':'application/vnd.openxmlformats-officedocument.wordprocessingml.document';if(response.headers.get('content-type')!==expected)throw Error();
   const blob=await response.blob();if(abort.signal.aborted)return;const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=/filename="([^"\\/]+)"/.exec(response.headers.get('content-disposition')||'')?.[1]||'informe.'+(selected==='PDF'?'pdf':'docx');a.click();setTimeout(()=>URL.revokeObjectURL(url),60000);setNotice(downloadFormat?'Borrador descargado con el contexto disponible.':'Archivo verificado descargado para impresión.');
  }catch{setNotice('No se pudo confirmar la descarga del informe.');}finally{lock.current=false;setBusy(false);}
 };
 return <section aria-label="Impresión del informe final" className="rounded-xl border border-cyan-800 bg-slate-950 p-4 text-slate-200">
  <div className="mb-4 flex flex-wrap gap-3">{(['DOCX','PDF'] as const).map(f=><button aria-busy={!!(busy)} type="button" key={f} disabled={!draft||busy} onClick={()=>void print(f)} className="rounded bg-cyan-700 px-4 py-2 disabled:opacity-40">Descargar informe en {f==='DOCX'?'Word':'PDF'}</button>)}</div>
  <p className="mb-3 text-sm text-slate-400">Las descargas contienen el borrador y su contexto disponible. El informe final requiere completar su revisión.</p>
  <div className="flex flex-wrap items-center gap-3">{(['DOCX','PDF'] as const).map(f=><button aria-busy={!!(busy)} type="button" key={f} aria-pressed={format===f} disabled={busy} onClick={()=>setFormat(f)} className={`rounded border px-4 py-2 ${format===f?'border-cyan-400 bg-cyan-950':'border-slate-600'}`}>{f==='DOCX'?'Word':'PDF'}</button>)}
   <button aria-busy={busy} type="button" disabled={!draft||busy} onClick={()=>void print()} className="rounded bg-cyan-700 px-4 py-2 font-semibold disabled:opacity-40">{busy?'Comprobando informe…':'Imprimir informe final'}</button>
  </div><p role="status" className="mt-2 text-sm">{notice}</p>
 </section>;
}
