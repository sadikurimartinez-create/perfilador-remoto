'use client';
import {useEffect,useRef,useState} from 'react';
import {requestPandillasFinalGeneration,FINAL_GENERATION_UNCERTAIN,type FinalReportFormat} from '../pandillasReportFinalGenerationClient';
import type {SelectedGenerationRequest} from '../pandillasReportSelectedGenerationContract';
import {PandillasReportPackageReviewControls} from './PandillasReportPackageReviewControls';
type Props={projectId:string|null;version:number|null;inputKey:string;savedMatches:boolean;disabled:boolean;selection?:Pick<SelectedGenerationRequest,'reviewedRefs'|'analysisIds'>};
export function PandillasReportFinalGenerationControls(props:Props){
 return <GenerationAttempt key={JSON.stringify([props.projectId,props.version,props.inputKey,props.savedMatches,props.disabled,props.selection])} {...props}/>;
}
function GenerationAttempt({projectId,version,savedMatches,disabled,selection}:Props){
 const [format,setFormat]=useState<FinalReportFormat>('DOCX'),[confirmed,confirm]=useState(false),[attempted,setAttempted]=useState(false),[message,setMessage]=useState('');
 const [files,setFiles]=useState<Array<{filename:string;url:string}>>([]),urls=useRef<string[]>([]),controller=useRef<AbortController|null>(null),mounted=useRef(true),lock=useRef(false);
 const [generatedPackage,setGeneratedPackage]=useState<string|null>(null);
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;controller.current?.abort();urls.current.forEach(url=>URL.revokeObjectURL(url));urls.current=[];};},[]);
 async function generate(){
  if(lock.current||disabled||!savedMatches||!projectId||!version||!confirmed)return;
  lock.current=true;setAttempted(true);setMessage('Generando y verificando los archivos del expediente…');
  const abort=new AbortController();controller.current=abort;const timer=setTimeout(()=>abort.abort(),180000);
  try{const result=await requestPandillasFinalGeneration(projectId,version,format,abort.signal,selection);if(!mounted.current||abort.signal.aborted)return;
   if(result.status==='BLOCKED'){setMessage('Faltan insumos institucionales admitidos. No se generaron archivos.');return;}
   const links=result.files.map(file=>{const url=URL.createObjectURL(file.blob);urls.current.push(url);return {filename:file.filename,url};});
   setFiles(links);setGeneratedPackage(result.packageId);setMessage(`Paquete ${result.packageId} generado. Archivos verificados contra el manifiesto. Pendiente de certificación y publicación.`);
  }catch{if(mounted.current)setMessage(FINAL_GENERATION_UNCERTAIN);}
  finally{clearTimeout(timer);}
 }
 const unavailable=disabled||!savedMatches||!projectId||!version||attempted;
 return <section aria-label={selection?'Generación institucional de la selección':'Generación institucional del expediente'} className="border-t border-slate-700 pt-3 space-y-2">
  <h4 className="font-semibold">{selection?'Word y PDF de la selección':'Word y PDF del expediente'}</h4>
  <p>{selection?'Utiliza solo los insumos revisados y análisis elegidos. Sus soportes deben estar dentro de la selección; las propuestas pendientes no se convierten en hechos. Generar no certifica ni publica.':'Utiliza todos los insumos institucionales admitidos del expediente. La selección y las propuestas del borrador no se incorporan automáticamente como hechos. Generar no certifica ni publica.'}</p>
  <label>Formato <select aria-label="Formato del informe" value={format} disabled={!!unavailable} onChange={e=>setFormat(e.target.value as FinalReportFormat)} className="bg-slate-900 border border-slate-600 rounded p-1"><option value="DOCX">Word</option><option value="PDF">PDF</option><option value="ALL">Word y PDF</option></select></label>
  <label className="flex gap-2"><input type="checkbox" checked={confirmed} disabled={!!unavailable} onChange={e=>confirm(e.target.checked)}/>Solicito generar los archivos. La materialización de mapas puede consumir servicios del proveedor.</label>
  <button type="button" disabled={!!unavailable||!confirmed} onClick={()=>void generate()} className="rounded border border-slate-600 px-3 py-2 disabled:opacity-50">{selection?'Generar archivos de la selección':'Generar archivos del expediente'}</button>
  {!savedMatches&&<p>Consulte y guarde los campos actuales antes de solicitar la generación.</p>}
  {message&&<p role="status">{message}</p>}
  {!!files.length&&<ul>{files.map(file=><li key={file.filename}><a href={file.url} download={file.filename} className="underline">Descargar {file.filename}</a></li>)}</ul>}
  {!!selection&&!!projectId&&!!generatedPackage&&<PandillasReportPackageReviewControls projectId={projectId} packageId={generatedPackage}/>}
  {attempted&&<p>Sin reintentos automáticos. Si no se confirmó el resultado, revise los paquetes del expediente antes de una nueva solicitud.</p>}
 </section>;
}
