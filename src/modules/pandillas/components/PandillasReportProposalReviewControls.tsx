'use client';
import {useEffect,useRef,useState} from 'react';
import {saveProposalReview,listProposalReviews,type ReviewKind,type ProposalReviewList} from '../pandillasReportProposalReviewClient';
import {useScopedPandillasAnalysis} from '../useScopedPandillasAnalysis';
import {RELATION_REVIEW_DECISIONS,type RelationReviewRequest} from '../pandillasReportRelationReview';
export function PandillasReportProposalReviewControls({projectId,version,proposalId}:{projectId:string;version:number;proposalId:string}){
 const [relation,setRelation]=useState(''),[decision,setDecision]=useState(''),[consulted,setConsulted]=useState(false);
 const relationReview:RelationReviewRequest|undefined=relation&&decision&&consulted?{relationIndex:Number(relation)-1,decision:decision as RelationReviewRequest['decision'],citationsConsulted:true}:undefined;
 const ready=!relation||!!relationReview;
 const [note,setNote]=useState(''),[kind,setKind]=useState<ReviewKind>('COMMENT'),controller=useRef<AbortController|null>(null),operation=useRef<{scope:string;id:string}|null>(null),scope=JSON.stringify([projectId,version,proposalId,note,kind,relation,decision,consulted]);
 const [state,setState,isCurrent]=useScopedPandillasAnalysis<{pending?:boolean;receipt?:string;list?:ProposalReviewList;message?:string}>(scope);
 useEffect(()=>()=>{controller.current?.abort();controller.current=null;},[scope]);
 async function perform(save=false){if(controller.current||save&&(!ready||!note.trim()||note.length>2000))return;const abort=new AbortController();controller.current=abort;setState({pending:true});const timer=setTimeout(()=>abort.abort(),90000);
  try{if(save){if(operation.current?.scope!==scope)operation.current={scope,id:crypto.randomUUID()};const receipt=await saveProposalReview(projectId,version,proposalId,operation.current.id,kind,note,abort.signal,relationReview);if(isCurrent()&&!abort.signal.aborted)setState({receipt});}else{const list=await listProposalReviews(projectId,version,proposalId,abort.signal);if(isCurrent()&&!abort.signal.aborted)setState({list});}}
  catch{if(isCurrent())setState({message:'Operación no confirmada. Consulte las observaciones antes de volver a guardar; no se repitió automáticamente.'});}
  finally{clearTimeout(timer);if(controller.current===abort)controller.current=null;}}
 return <section aria-label="Observaciones de revisión de la propuesta" className="space-y-2 border-t border-slate-700 pt-3">
  <p>Registre una observación o solicite correcciones. No acredita hechos, cambia la propuesta original, aprueba su incorporación ni publica el informe.</p>
  <label>Alcance de la revisión<select aria-label="Relación a revisar" value={relation} disabled={state?.pending} onChange={e=>{setRelation(e.target.value);setDecision('');setConsulted(false);}}><option value="">Observación general</option>{Array.from({length:12},(_,i)=><option key={i} value={i+1}>Relación {i+1} de la propuesta abierta</option>)}</select></label>
  {relation&&<><p>Use la numeración de la propuesta abierta y consulte todas sus citas. El servidor rechaza relaciones inexistentes. La decisión evalúa el soporte de la relación, no la veracidad de las fuentes.</p><label>Decisión sobre las citas<select aria-label="Decisión sobre la relación" value={decision} disabled={state?.pending} onChange={e=>setDecision(e.target.value)}><option value="">Seleccione una decisión</option>{Object.entries(RELATION_REVIEW_DECISIONS).map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label><label><input type="checkbox" checked={consulted} disabled={state?.pending} onChange={e=>setConsulted(e.target.checked)}/>Consulté todas las citas de esta relación</label></>}
  <label>Tipo de observación<select aria-label="Tipo de observación" value={kind} disabled={state?.pending} onChange={e=>setKind(e.target.value as ReviewKind)}><option value="COMMENT">Observación</option><option value="REQUEST_CHANGES">Solicitar correcciones</option></select></label>
  <label>Nota de revisión<textarea aria-label="Nota de revisión" maxLength={2000} value={note} disabled={state?.pending} onChange={e=>setNote(e.target.value)}/></label>
  <button aria-busy={!!(state?.pending)} type="button" disabled={!ready||!note.trim()||state?.pending||!!state?.receipt} onClick={()=>void perform(true)}>Guardar observación de revisión</button>
  <button aria-busy={!!(state?.pending)} type="button" disabled={state?.pending} onClick={()=>void perform()}>Consultar mis observaciones</button>
  <div role="status">{state?.pending?'Verificando propuesta y revisión…':state?.message}{state?.receipt&&'Observación guardada. La propuesta sigue pendiente de revisión; no se concedió aprobación.'}</div>
  {state?.list&&<><p>Selección limitada a cinco observaciones, sin garantía de orden ni historial completo.</p>{!state.list.items.length&&<p>Sin observaciones en esta consulta.</p>}{state.list.moreAvailable&&<p>Hay más observaciones.</p>}<ul>{state.list.items.map(r=><li key={r.reviewId}>{r.kind==='COMMENT'?'Observación':'Solicitud de correcciones'} · {r.createdAt}<p>{r.relationReview&&('Relación '+(r.relationReview.relationIndex+1)+' · '+RELATION_REVIEW_DECISIONS[r.relationReview.decision]+' · huella '+r.relationReview.relationFingerprint)}</p><p className="whitespace-pre-wrap break-words">{r.note}</p></li>)}</ul></>}
 </section>;
}
