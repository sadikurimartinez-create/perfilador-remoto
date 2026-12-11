'use client';
import {useEffect,useRef} from 'react';
import {useScopedPandillasAnalysis} from '../useScopedPandillasAnalysis';
import {requestReportPlateReceipts,type ReportPlateReceiptsView} from '../pandillasReportPlateReceiptsClient';
import {PandillasReportPlatePreview} from './PandillasReportPlatePreview';
import {PandillasReportMapDocumentSelectionControls} from './PandillasReportMapDocumentSelectionControls';
export function PandillasReportPlateReceiptControls({projectId,version,inputKey,savedMatches,disabled}:{projectId:string|null;version:number|null;inputKey:string;savedMatches:boolean;disabled:boolean}){
 const scope=JSON.stringify([projectId,version,inputKey,savedMatches,disabled]),controller=useRef<AbortController|null>(null);
 const [state,setState,isCurrent]=useScopedPandillasAnalysis<{pending?:boolean;message?:string;view?:ReportPlateReceiptsView}>(scope);
 useEffect(()=>()=>{controller.current?.abort();controller.current=null;},[scope]);
 const query=async()=>{if(!projectId||!version||!savedMatches||disabled||controller.current)return;
  const abort=new AbortController();controller.current=abort;setState({pending:true});const timer=setTimeout(()=>abort.abort(),30000);
  try{const view=await requestReportPlateReceipts(projectId,version,abort.signal);if(isCurrent()&&!abort.signal.aborted)setState({view});}
  catch(e){if(isCurrent())setState({message:abort.signal.aborted?'La consulta de láminas no terminó a tiempo.':e instanceof Error?e.message:'No fue posible consultar las láminas.'});}
  finally{clearTimeout(timer);if(controller.current===abort)controller.current=null;}
 };
 return <section aria-label="Recibos privados de láminas" className="border-t border-slate-700 pt-3 space-y-2">
  <button aria-busy={!!(state?.pending)} type="button" disabled={disabled||!projectId||!version||!savedMatches||state?.pending} onClick={()=>void query()}>Consultar recibos de láminas del borrador</button>
  <p className="text-xs">Consulta recibos de sus láminas de esta versión. La previsualización requiere una comprobación independiente; consultar no genera ni incorpora imágenes al informe.</p>
  <div role="status" aria-live="polite">{state?.pending&&'Consultando recibos…'}{state?.message}</div>
  {state?.view&&<>
   {!state.view.items.length?<p>No hay láminas registradas para su borrador vigente.</p>:<ul>{state.view.items.map(r=><li key={r.receiptId} className="break-words">
    <strong>Colonias y radios · borrador pendiente de revisión</strong><p>Generado: {r.generatedAt} · {r.bytes} bytes de paquete privado.</p>
    <details><summary>Huellas del recibo</summary><p>Recibo: {r.receiptId}</p><p>SVG SHA-256: {r.svgSha256}</p><p>Manifiesto SHA-256: {r.manifestSha256}</p></details>
    <PandillasReportPlatePreview projectId={state.view!.projectId} version={state.view!.draftVersion} receiptId={r.receiptId} svgHash={r.svgSha256} manifestHash={r.manifestSha256} enabled={r.artifactReadEnabled}/>
   </li>)}</ul>}
   {state.view.moreAvailable&&<p>Se muestran hasta 25 recibos. Hay más registros; esta lista no acredita el inventario completo.</p>}
   <PandillasReportMapDocumentSelectionControls view={state.view}/>
   <p className="text-xs">El recibo o la previsualización no acreditan revisión humana ni autorización de inclusión.</p>
  </>}
 </section>;
}
