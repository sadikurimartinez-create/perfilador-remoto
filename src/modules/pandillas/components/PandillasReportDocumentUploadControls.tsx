'use client';
import {useEffect,useRef,useState} from 'react';
import {reportUploadMime,uploadReportDocument,type ReportDocumentUploadReceipt} from '../pandillasReportDocumentUploadClient';
import {PandillasReportFileSelectionControls} from './PandillasReportFileSelectionControls';
type Entry={file:File;operationId:string;status:'PENDING'|'UPLOADING'|'UNCONFIRMED'|'STORED';receipt?:ReportDocumentUploadReceipt};
export function PandillasReportDocumentUploadControls({projectId,version,inputKey,savedMatches,disabled,sourceSelected}:{projectId:string|null;version:number|null;inputKey:string;savedMatches:boolean;disabled:boolean;sourceSelected:boolean}){
 const [entries,setEntries]=useState<Entry[]>([]),[busy,setBusy]=useState(false),[notice,setNotice]=useState('');
 const generation=useRef(0),controller=useRef<AbortController|null>(null),running=useRef(false),picker=useRef<HTMLInputElement|null>(null);
 const scope=JSON.stringify([projectId,version,inputKey,savedMatches,disabled,sourceSelected]);
 const latest=useRef(scope);latest.current=scope;
 useEffect(()=>{generation.current++;controller.current?.abort();running.current=false;setEntries([]);setBusy(false);setNotice('');if(picker.current)picker.current.value='';return()=>{generation.current++;controller.current?.abort();};},[scope]);
 const enabled=!!projectId&&!!version&&savedMatches&&!disabled&&sourceSelected;
 async function send(){if(!enabled||running.current||!entries.some(e=>e.status!=='STORED'))return;running.current=true;setBusy(true);setNotice('');const ticket=generation.current,expected=scope,abort=new AbortController();controller.current=abort;
  const current=entries.map(e=>({...e}));const timer=setTimeout(()=>abort.abort(),120000);
  try{for(const e of current){if(e.status==='STORED')continue;if(latest.current!==expected||abort.signal.aborted)throw Error('Carga interrumpida.');e.status='UPLOADING';setEntries([...current]);
   try{e.receipt=await uploadReportDocument(projectId!,version!,e.operationId,e.file,abort.signal);if(latest.current!==expected||ticket!==generation.current)return;e.status='STORED';setEntries([...current]);}
   catch{if(latest.current!==expected||ticket!==generation.current)return;e.status='UNCONFIRMED';setEntries([...current]);setNotice('Carga sin confirmar. Puede comprobarla con un reintento explícito usando la misma operación. El archivo podría haberse guardado.');return;}
  }if(latest.current===expected&&ticket===generation.current)setNotice('Archivos guardados para revisión. Todavía no se seleccionan para barrido ni se analizan.');
  }finally{clearTimeout(timer);if(ticket===generation.current){running.current=false;setBusy(false);}}}
 return <section aria-label="Documentos privados del informe" className="rounded border border-slate-700 p-3 space-y-2">
  <p>Documentos privados · TXT, DOCX o PDF. Hasta 3 archivos por selección y 4 MiB por archivo. Cargar no inicia análisis ni incorpora citas al informe.</p>
  {!enabled&&<p>Seleccione Carpetas documentales, guarde los campos y consulte la versión vigente del borrador.</p>}
  <input ref={picker} type="file" multiple accept=".txt,.docx,.pdf" aria-label="Elegir documentos del informe" disabled={!enabled||busy} onChange={event=>{try{const files=Array.from(event.target.files??[]);if(files.length>3)throw Error('Seleccione hasta 3 archivos.');files.forEach(reportUploadMime);setEntries(files.map(file=>({file,operationId:crypto.randomUUID(),status:'PENDING'})));setNotice('');}catch(e){setEntries([]);event.target.value='';setNotice(e instanceof Error?e.message:'Selección no válida.');}}}/>
  <button aria-busy={!!(busy)} type="button" disabled={!enabled||busy||!entries.some(e=>e.status!=='STORED')} onClick={()=>void send()}>Cargar o comprobar archivos seleccionados</button>
  <ul>{entries.map(e=><li key={e.operationId}>{e.file.name} · {e.status==='STORED'?'Guardado, pendiente de revisión':e.status==='UNCONFIRMED'?'Sin confirmar':e.status==='UPLOADING'?'Cargando':'Pendiente'}<br/>Operación: {e.operationId}{e.receipt&&<><br/>Documento: {e.receipt.documentId} · Huella: {e.receipt.sha256}</>}</li>)}</ul>
  <p role="status" aria-live="polite">{busy?'Procesando carga…':notice}</p>
  <PandillasReportFileSelectionControls projectId={projectId} version={version} scopeKey={inputKey} enabled={enabled&&!busy} candidates={entries.flatMap(e=>e.receipt?[{documentId:e.receipt.documentId,revision:e.receipt.revision,sha256:e.receipt.sha256}]:[])}/>
 </section>;
}
