'use client';
import {useEffect,useRef,useState} from 'react';
import {useScopedPandillasAnalysis} from '../useScopedPandillasAnalysis';
import {prepareFindingSupportReview,saveFindingSupportReview,readFindingSupportReview,type FindingSupportContext,type FindingSupportReviewReceipt,type FindingSupportReviewView,type FindingClaimField,type SupportReviewDecision} from '../pandillasReportFindingSupportReviewClient';
import type {ReviewedInputRef} from '../pandillasReportReviewedInputContract';
import type {FindingSupportReviewRef} from '../pandillasReportSupportReviewSelection';
export function PandillasReportFindingSupportReviewControls({projectId,version,references,onSelectReview,selectedReviews=[]}:{projectId:string;version:number;references:ReviewedInputRef[];onSelectReview?:(ref:FindingSupportReviewRef)=>void;selectedReviews?:FindingSupportReviewRef[]}){
 const findings=references.filter(r=>r.source==='STREETVIEW_FINDING').map(r=>r.id),[findingId,setFinding]=useState(findings[0]??''),[field,setField]=useState<FindingClaimField>('descripcion'),[decision,setDecision]=useState<SupportReviewDecision|''>(''),[note,setNote]=useState(''),[consulted,setConsulted]=useState(false);
 const scope=JSON.stringify([projectId,version,references,findingId,field]),controller=useRef<AbortController|null>(null),operation=useRef<{key:string;id:string}|null>(null);
 const [lookupId,setLookupId]=useState('');
 const [state,setState,isCurrent]=useScopedPandillasAnalysis<{pending?:boolean;context?:FindingSupportContext;receipt?:FindingSupportReviewReceipt;recovered?:FindingSupportReviewView;message?:string}>(scope);
 useEffect(()=>{setDecision('');setNote('');setConsulted(false);setLookupId('');operation.current=null;return()=>{controller.current?.abort();controller.current=null;};},[scope]);
 useEffect(()=>{if(!findings.includes(findingId))setFinding(findings[0]??'');},[JSON.stringify(findings),findingId]);
 async function run(save=false){if(controller.current||!findings.includes(findingId))return;const context=state?.context;if(save&&(!context||!decision||!note.trim()||note.length>2000||!consulted||state?.receipt||state?.recovered))return;
  const abort=new AbortController();controller.current=abort;const timer=setTimeout(()=>abort.abort(),90000);setState({pending:true,context:save?context:undefined});
  try{if(save&&context&&decision){const key=JSON.stringify([context.fingerprint,decision,note]);if(operation.current?.key!==key)operation.current={key,id:crypto.randomUUID()};const receipt=await saveFindingSupportReview(context,operation.current.id,decision,note,consulted,abort.signal);if(isCurrent()&&!abort.signal.aborted)setState({context,receipt});}
   else{setConsulted(false);setDecision('');setNote('');const prepared=await prepareFindingSupportReview(projectId,version,references,findingId,field,abort.signal);if(isCurrent()&&!abort.signal.aborted)setState({context:prepared});}
  }catch{if(isCurrent())setState({context:save?context:undefined,message:save?'No se pudo confirmar el guardado. El registro podría haberse conservado; repetir el mismo envío usa la misma operación.':'No se pudo preparar el contexto. Compruebe los originales, soportes y accesos.'});}
  finally{clearTimeout(timer);if(controller.current===abort)controller.current=null;}}
 async function recover(){const context=state?.context;if(!context||controller.current||!/^[a-f0-9]{64}$/.test(lookupId))return;const abort=new AbortController();controller.current=abort;const timer=setTimeout(()=>abort.abort(),90000);setState({pending:true,context});
  try{const recovered=await readFindingSupportReview(context,lookupId,abort.signal);if(isCurrent()&&!abort.signal.aborted)setState({context,recovered});}
  catch{if(isCurrent())setState({context,message:'No se pudo recuperar una revisión vigente para este texto y selección. No se incorporó al borrador.'});}finally{clearTimeout(timer);if(controller.current===abort)controller.current=null;}}
 const saved=state?.receipt??state?.recovered,selected=saved&&selectedReviews.some(r=>r.reviewId===saved.reviewId);
 if(!findings.length)return null;
 return <section aria-label="Revisión humana del soporte de una afirmación" className="space-y-2 border-t border-slate-700 pt-3">
  <p>Revisión humana de una afirmación del hallazgo. No aprueba hechos, certifica el informe ni autoriza publicación.</p>
  <label>Hallazgo <select aria-label="Hallazgo para revisión de soporte" value={findingId} disabled={state?.pending} onChange={e=>setFinding(e.target.value)}>{findings.map(id=><option key={id} value={id}>{id}</option>)}</select></label>
  <label>Campo <select aria-label="Campo de la afirmación" value={field} disabled={state?.pending} onChange={e=>setField(e.target.value as FindingClaimField)}><option value="descripcion">Descripción</option><option value="observaciones_visual">Observaciones visuales</option><option value="description">Descripción alternativa</option></select></label>
  <button aria-busy={!!(state?.pending)} type="button" disabled={state?.pending||!findings.includes(findingId)} onClick={()=>void run()}>Preparar afirmación y soportes para revisión</button>
  <p role="status">{state?.pending?'Comprobando revisión y soportes…':state?.message}</p>
  {state?.context&&<><blockquote className="whitespace-pre-wrap">{state.context.claim}</blockquote>
   <ul>{state.context.supports.map((s,i)=><li key={i}>{s.reference.source} · {s.reference.id} · generación {s.generation} · SHA-256 {s.sha256}</li>)}</ul>
   <p>Consulte los originales en el visor correspondiente antes de decidir. Este panel muestra referencias; no acredita que haya visto las imágenes.</p>
   <label>Referencia de revisión guardada <input aria-label="Referencia de revisión guardada" value={lookupId} maxLength={64} disabled={state.pending} onChange={e=>setLookupId(e.target.value)}/></label>
   <button aria-busy={!!(state.pending)} type="button" disabled={state.pending||!/^[a-f0-9]{64}$/.test(lookupId)} onClick={()=>void recover()}>Recuperar revisión del soporte</button>
   {!saved&&<>
   <label><input type="checkbox" checked={consulted} disabled={state.pending||!!state.receipt} onChange={e=>setConsulted(e.target.checked)}/> Confirmo que consulté los originales identificados y contrasté esta afirmación.</label>
   <label>Decisión <select aria-label="Decisión de soporte" value={decision} disabled={state.pending||!!state.receipt} onChange={e=>setDecision(e.target.value as SupportReviewDecision)}><option value="">Seleccione una decisión</option><option value="SUPPORTS_ASSERTION">Los soportes respaldan esta afirmación</option><option value="DOES_NOT_SUPPORT_ASSERTION">Los soportes no respaldan esta afirmación</option><option value="INSUFFICIENT_SUPPORT">Soporte insuficiente</option></select></label>
   <label>Explicación <textarea aria-label="Explicación de la revisión de soporte" maxLength={2000} value={note} disabled={state.pending||!!state.receipt} onChange={e=>setNote(e.target.value)}/></label>
   <button aria-busy={!!(state.pending)} type="button" disabled={state.pending||!!state.receipt||!consulted||!decision||!note.trim()} onClick={()=>void run(true)}>Registrar revisión del soporte</button>
   </>}
  </>}
  {state?.receipt&&<p>Revisión registrada: {state.receipt.reviewId} · {state.receipt.createdAt}. No otorga aprobación institucional ni publica el informe.</p>}
  {state?.recovered&&<><p>Revisión recuperada: {state.recovered.reviewId} · {state.recovered.createdAt} · decisión {state.recovered.decision}. No otorga aprobación institucional.</p><blockquote className="whitespace-pre-wrap">{state.recovered.note}</blockquote></>}
  {saved&&state?.context&&onSelectReview&&<button type="button" aria-pressed={!!selected} onClick={()=>onSelectReview({reviewId:saved.reviewId,findingId:state.context!.findingId,claimField:state.context!.claimField})}>{selected?'Quitar revisión del soporte del borrador':'Usar revisión del soporte en borrador conjunto'}</button>}
 </section>;
}
