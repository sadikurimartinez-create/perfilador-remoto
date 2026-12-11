'use client';
import {useEffect,useRef,useState} from 'react';
import {requestReportDocumentSelection} from '../pandillasReportDocumentSelectionClient';
import type {ReportDocumentSelectionView,ReportSelectedDocument} from '../pandillasReportDocumentSelectionContract';
import {requestReportDocumentCatalog} from '../pandillasReportDocumentCatalogClient';
import type {ReportDocumentCatalogView} from '../pandillasReportDocumentCatalogContract';
export function PandillasReportFileSelectionControls({projectId,version,scopeKey,enabled,candidates}:{projectId:string|null;version:number|null;scopeKey:string;enabled:boolean;candidates:ReportSelectedDocument[]}){
 const [remote,setRemote]=useState<ReportDocumentSelectionView|null>(null),[selected,setSelected]=useState<string[]>([]),[busy,setBusy]=useState(false),[notice,setNotice]=useState('');
 const [catalog,setCatalog]=useState<ReportDocumentCatalogView|null>(null);
 const generation=useRef(0),running=useRef(false),abort=useRef<AbortController|null>(null),scope=JSON.stringify([projectId,version,scopeKey,enabled]);
 const latest=useRef(scope);latest.current=scope;
 useEffect(()=>{generation.current++;abort.current?.abort();running.current=false;setRemote(null);setCatalog(null);setSelected([]);setBusy(false);setNotice('');return()=>{generation.current++;abort.current?.abort();};},[scope]);
 const options=[...(remote?.documents??[]),...(catalog?.items??[]),...candidates].filter((d,i,a)=>a.findIndex(v=>v.documentId===d.documentId)===i);
 async function loadCatalog(){if(!enabled||!projectId||!version||running.current)return;running.current=true;setBusy(true);setNotice('');const ticket=generation.current,expected=scope,controller=new AbortController();abort.current=controller;const timer=setTimeout(()=>controller.abort(),30000);
  try{const view=await requestReportDocumentCatalog(projectId,version,controller.signal);if(ticket===generation.current&&latest.current===expected)setCatalog(view);}
  catch{if(ticket===generation.current&&latest.current===expected){setCatalog(null);setNotice('No se pudo comprobar el catálogo. Puede consultar de nuevo sin repetir cargas.');}}
  finally{clearTimeout(timer);if(ticket===generation.current){running.current=false;setBusy(false);}}}
 async function query(save=false){if(!enabled||!projectId||!version||running.current||save&&!remote)return;running.current=true;setBusy(true);setNotice('');const ticket=generation.current,expected=scope,controller=new AbortController();abort.current=controller;const timer=setTimeout(()=>controller.abort(),60000);
  try{const docs=selected.map(id=>{const d=options.find(d=>d.documentId===id);if(!d)throw Error();return {documentId:d.documentId,revision:d.revision,sha256:d.sha256};});
   const view=await requestReportDocumentSelection(projectId,version,controller.signal,save?{expectedRevision:remote!.selectionRevision,documents:docs}:undefined);
   if(ticket!==generation.current||latest.current!==expected)return;setRemote(view);setSelected(view.documents.map(d=>d.documentId));setNotice(save?'Selección guardada. No inicia análisis.':view.matchesDraft?'Selección vigente recuperada.':'Sin selección vigente para esta versión; confirme los archivos que usará.');
  }catch{if(ticket===generation.current&&latest.current===expected){setRemote(null);setNotice('Selección sin confirmar. Consulte nuevamente antes de guardar; no se repetirán operaciones automáticamente.');}}
  finally{clearTimeout(timer);if(ticket===generation.current){running.current=false;setBusy(false);}}}
 return <section aria-label="Selección de documentos del informe" className="border-t border-slate-700 pt-2 space-y-2"><p>Archivos elegidos para esta versión del informe · hasta 5. Cargar un archivo no lo selecciona automáticamente.</p>
  <button aria-busy={!!(busy)} type="button" disabled={!enabled||busy} onClick={()=>void query()}>Consultar selección de documentos</button>
  <ul>{options.map(d=><li key={d.documentId}><label><input type="checkbox" disabled={!enabled||busy||!remote||!selected.includes(d.documentId)&&selected.length>=5} checked={selected.includes(d.documentId)} onChange={e=>setSelected(ids=>e.target.checked?[...ids,d.documentId]:ids.filter(id=>id!==d.documentId))}/>{catalog?.items.find(i=>i.documentId===d.documentId)?.name??'Documento '+d.documentId} · versión {d.revision}</label></li>)}</ul>
  <button aria-busy={!!(busy)} type="button" disabled={!enabled||busy||!remote} onClick={()=>void query(true)}>Guardar selección de documentos</button>
  <button aria-busy={!!(busy)} type="button" disabled={!enabled||busy} onClick={()=>void loadCatalog()}>Consultar archivos cargados</button>
  {catalog&&<p>Catálogo de metadatos: {catalog.items.length} archivos mostrados. Los bytes se comprueban al guardar la selección.{catalog.moreAvailable?' Hay más registros; esta muestra no es el historial completo ni garantiza mostrar los más recientes.':''}{catalog.skippedRegistrations?` ${catalog.skippedRegistrations} registros requieren revisión y no se ofrecen para selección.`:''}{!catalog.items.length?' No hay archivos elegibles en la muestra consultada; no acredita ausencia de cargas históricas.':''}</p>}
  <p role="status">{busy?'Comprobando documentos…':notice}</p></section>;
}
