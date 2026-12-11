'use client';
import {useEffect,useRef,useState} from 'react';
import type {ReportDraftView} from '../pandillasReportDraftContract';
export function PandillasReportAttachments({draft,save}:{draft:ReportDraftView|null;save:()=>Promise<ReportDraftView>}){
 const folder=useRef<HTMLInputElement|null>(null),files=useRef<HTMLInputElement|null>(null),controller=useRef<AbortController|null>(null),lease=useRef(0),lock=useRef(false);
 const [criteria,setCriteria]=useState(''),[selected,setSelected]=useState<File[]>([]),[mode,setMode]=useState<'TEXT_FOLDER'|'FILES'>('FILES'),[busy,setBusy]=useState(false),[notice,setNotice]=useState(''),[receipts,setReceipts]=useState<any[]>([]);
 useEffect(()=>{const picker=folder.current;if(picker){picker.setAttribute('webkitdirectory','');picker.setAttribute('directory','');}},[]);
 useEffect(()=>{const ticket=++lease.current,abort=new AbortController();controller.current=abort;
  if(draft?.reportIdentity)void fetch(`/api/pandillas/report-attachment?${new URLSearchParams({projectId:draft.projectId,expectedVersion:String(draft.version)})}`,{credentials:'same-origin',cache:'no-store',signal:abort.signal}).then(r=>r.ok?r.json():null).then(body=>{if(ticket===lease.current&&Array.isArray(body?.receipts))setReceipts(body.receipts);}).catch(()=>{});
  return()=>{lease.current++;abort.abort();controller.current?.abort();};
 },[draft?.reportIdentity?.id,draft?.projectId]);
 const pick=(input:HTMLInputElement,current:'FILES'|'TEXT_FOLDER')=>{const all=Array.from(input.files??[]),eligible=current==='TEXT_FOLDER'?all.filter(f=>/\.(txt|pdf|docx|csv|tsv|json|md|log|xml|html|rtf|yaml|yml)$/i.test(f.name)):all;
  if(!eligible.length||eligible.length>10||eligible.some(f=>f.size<1||f.size>4194304)){setSelected([]);setNotice('Seleccione hasta diez archivos, de hasta 4 MiB cada uno. Las carpetas admiten documentos con texto extraíble.');return;}
  setMode(current);setSelected(eligible);setNotice(all.length>eligible.length?`${all.length-eligible.length} archivos de la carpeta se excluyeron por no ser documentos de texto.`:'');input.value='';};
 const analyze=async()=>{if(lock.current||!selected.length||criteria.trim().length<3)return;lock.current=true;setBusy(true);setNotice('');
  const abort=new AbortController(),ticket=lease.current;controller.current=abort;
  try{const saved=await save();for(const file of selected){if(abort.signal.aborted)throw Error('Carga interrumpida.');
    const r=await fetch('/api/pandillas/report-attachment',{method:'POST',credentials:'same-origin',cache:'no-store',signal:abort.signal,headers:{'Content-Type':'application/octet-stream','x-report-attachment':encodeURIComponent(JSON.stringify({projectId:saved.projectId,expectedVersion:saved.version,name:file.name,mode,criteria}))},body:await file.arrayBuffer()});
    const body=await r.json();if(!r.ok)throw Error('No se confirmó el análisis. Los originales guardados y el intento se conservan; no se repetirá automáticamente.');
    if(body?.receipt?.reportId!==saved.reportIdentity?.id||typeof body.receipt.contentSha256!=='string')throw Error('Recibo no verificable.');
    if(ticket===lease.current)setReceipts(prior=>[...prior.filter(p=>p.id!==body.receipt.id),body.receipt]);
   }if(ticket===lease.current){setSelected([]);setNotice('Selección procesada. Revise los resultados de cada archivo.');}
  }catch(error){if(ticket===lease.current)setNotice(error instanceof Error?error.message:'No se confirmó el análisis.');}
  finally{if(ticket===lease.current)setBusy(false);lock.current=false;}
 };
 return <section aria-label="Carpetas y archivos del informe" className="space-y-3 rounded border border-slate-700 p-3">
  <h3 className="font-semibold">Carpetas y documentos</h3>
  <div className="flex gap-3"><button aria-busy={!!(busy)} type="button" disabled={!draft||busy} onClick={()=>folder.current?.click()} className="rounded border border-cyan-700 px-3 py-2">Cargar carpeta de textos</button>
   <button aria-busy={!!(busy)} type="button" disabled={!draft||busy} onClick={()=>files.current?.click()} className="rounded border border-cyan-700 px-3 py-2">Cargar archivos</button></div>
  <input hidden ref={folder} type="file" multiple onChange={e=>pick(e.currentTarget,'TEXT_FOLDER')} aria-label="Carpeta de documentos de texto"/>
  <input hidden ref={files} type="file" multiple onChange={e=>pick(e.currentTarget,'FILES')} aria-label="Archivos de cualquier extensión"/>
  <label className="block">Criterios de búsqueda<textarea value={criteria} maxLength={2000} rows={2} disabled={busy} onChange={e=>setCriteria(e.target.value)} className="mt-1 w-full rounded border border-slate-700 bg-slate-900 p-2" placeholder="Indique qué debe localizar IA en los documentos o archivos."/></label>
  <p className="text-xs text-slate-400">Hasta 10 archivos de 4 MiB por selección. Los formatos sin extractor se conservan sin afirmar que fueron analizados. El análisis utiliza el proveedor de IA y requiere revisión.</p>
  {!!selected.length&&<p>{selected.map(f=>f.name).join(', ')}</p>}
  <button aria-busy={busy} type="button" disabled={busy||!selected.length||criteria.trim().length<3} onClick={()=>void analyze()} className="rounded bg-cyan-800 px-3 py-2 disabled:opacity-40">{busy?'Analizando selección…':'Cargar y analizar selección'}</button>
  <p role="status">{notice}</p>
  {receipts.map((r,index)=><details key={r.id??index} className="rounded border border-slate-700 p-2"><summary>{r.name} · {r.status==='READY'?'Propuesta de análisis':r.status==='STORED_UNSUPPORTED'?'Guardado · formato sin extractor':r.status==='NO_TEXT'?'Sin texto extraíble':'Resultado sin confirmar'}</summary>
   <p className="text-xs">Criterios: {r.criteria}</p>{r.analysis&&<><p className="whitespace-pre-wrap">{r.analysis.summary}</p><ul>{r.analysis.matches?.map((m:any,i:number)=><li key={i} className="my-2"><p>{m.excerpt}</p><p className="text-xs">Referencia declarada: {m.locator||'No establecida'} · {m.relevance}</p></li>)}</ul>{r.analysis.limitations?.map((l:string,i:number)=><p className="text-xs" key={i}>{l}</p>)}<p className="text-xs">Pendiente de revisión. No se incorpora automáticamente como hecho al informe.</p></>}
  </details>)}
 </section>;
}
