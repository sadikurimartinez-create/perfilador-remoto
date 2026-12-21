'use client';
import {useEffect,useRef,useState} from 'react';
import {useProject} from '@/context/ProjectContext';
import {useAuth} from '@/context/AuthContext';
import {readAnalysisObjective,saveAnalysisObjective} from '@/services/analysisObjectiveClient';
import {isAnalysisObjective} from '@/types/analysisObjective';
import {IntelligenceTaskingPanel} from '@/components/IntelligenceTaskingPanel';
import {ValidationField,focusValidationTarget} from './FieldValidation';
export function AnalysisObjectivePanel(){
 const {project,isReadOnly,applyAnalysisObjective}=useProject(),{user}=useAuth();
 const id=project?.id||'',objective=isAnalysisObjective(project?.analysisObjective,id)?project.analysisObjective:null;
 const [text,setText]=useState(''),[baseline,setBaseline]=useState({text:'',version:0}),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const [proposal,setProposal]=useState<{suggestion:string;rationale:string;limitations:string[];model:string}|null>(null);
 const operation=useRef<AbortController|null>(null),scope=useRef('');scope.current=`${id}:${user?.id}`;
 const activeScope=scope.current;
 const draftRef=useRef(text);draftRef.current=text;
 useEffect(()=>{operation.current?.abort();operation.current=null;setProposal(null);setText(objective?.text||'');setBaseline({text:objective?.text||'',version:objective?.version||0});setError('');setNotice('');setBusy(false);return()=>operation.current?.abort();},[id,user?.id]);
 useEffect(()=>{if(text===baseline.text){setText(objective?.text||'');setBaseline({text:objective?.text||'',version:objective?.version||0});}},[objective?.contentSha256]);
 async function reload(){if(!id||operation.current)return;const controller=new AbortController();operation.current=controller;setBusy(true);setError('');try{
  const record=await readAnalysisObjective(id,controller.signal);if(controller.signal.aborted||scope.current!==activeScope)return;
  applyAnalysisObjective(id,record,'LOADED');if(text===baseline.text){setText(record?.text||'');setBaseline({text:record?.text||'',version:record?.version||0});}
  else setNotice('La versión guardada se actualizó. Tu borrador se conserva; puedes compararlo antes de guardar.');
 }catch{if(!controller.signal.aborted)setError('No se confirmó la consulta del objetivo. Conserva tu borrador y reintenta.');}finally{if(operation.current===controller){operation.current=null;setBusy(false);}}}
 useEffect(()=>{if(id&&project?.analysisObjectiveStatus!=='LOADED')void reload();},[id,user?.id]);
 useEffect(()=>{const pending=text!==baseline.text;window.dispatchEvent(new CustomEvent('perfilador:planning-draft',{detail:{projectId:id,source:'objective',pending}}));return()=>{window.dispatchEvent(new CustomEvent('perfilador:planning-draft',{detail:{projectId:id,source:'objective',pending:false}}));};},[id,text,baseline.text]);
 async function save(){if(!id||isReadOnly||operation.current)return;if(text.trim().length<10){setError('Escribe un objetivo de al menos 10 caracteres.');focusValidationTarget('objective-text');return;}const controller=new AbortController();operation.current=controller;setBusy(true);setError('');setNotice('');try{
  const record=await saveAnalysisObjective(id,text,baseline.version,controller.signal);if(controller.signal.aborted||scope.current!==activeScope)return;
  applyAnalysisObjective(id,record,'LOADED');setText(record.text);setBaseline({text:record.text,version:record.version});setProposal(null);setNotice('Objetivo guardado y confirmado. Los próximos análisis usarán esta versión; revisa la pertinencia de resultados anteriores.');
 }catch(e){if(!controller.signal.aborted)setError(e instanceof Error&&e.message==='ANALYSIS_OBJECTIVE_VERSION_CONFLICT'?'Otra persona modificó el objetivo. Tu borrador se conserva. Actualiza la versión guardada antes de resolver la diferencia.':'El servidor no confirmó el guardado. Tu borrador se conserva; puedes reintentar.');}finally{if(operation.current===controller){operation.current=null;setBusy(false);}}}
 const legacy=project?.canonicalHypothesis?.text||project?.hipotesis;
 async function suggest(){if(!id||isReadOnly||operation.current||text.trim().length<10)return;const controller=new AbortController();operation.current=controller;const input=text;setBusy(true);setError('');setProposal(null);setNotice('La IA está revisando el objetivo y los antecedentes guardados…');try{
  const response=await fetch('/api/refine-context',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({mode:'objective-suggestion',projectId:id,context:input}),signal:AbortSignal.any([controller.signal,AbortSignal.timeout(110000)])});
  if(!response.ok)throw Error('OBJECTIVE_AI_NOT_CONFIRMED');const data=await response.json();
  if(data.success!==true||data.origin!=='AI_SUGGESTION'||data.reviewStatus!=='PENDING_HUMAN_ACCEPTANCE'||typeof data.suggestion!=='string'||data.suggestion.trim().length<10||typeof data.rationale!=='string'||!Array.isArray(data.limitations)||data.limitations.some((value:unknown)=>typeof value!=='string')||typeof data.model!=='string')throw Error('OBJECTIVE_AI_RESPONSE_INVALID');
  if(controller.signal.aborted||scope.current!==activeScope)return;
  if(draftRef.current!==input){setNotice('El borrador cambió mientras la IA lo revisaba. Solicita una nueva propuesta para el texto actual.');return;}
  setProposal(data);setNotice('Propuesta de IA lista para revisión. El objetivo guardado no se ha modificado.');
 }catch{if(!controller.signal.aborted){setError('No se obtuvo una propuesta confirmada de IA. Tu texto se conserva y puedes guardar el objetivo o reintentar la asistencia.');setNotice('');}}finally{if(operation.current===controller){operation.current=null;setBusy(false);}}}
 const editor=<div className="space-y-3 rounded border border-slate-600 p-3">
  <p>Define la meta del informe y qué debe buscar la IA. El objetivo orienta los análisis; la evidencia y los hallazgos conservan su propia revisión.</p>
  {objective&&<p className="text-sm">Versión {objective.version} · {objective.authorUsername} · <time dateTime={objective.createdAt}>{new Date(objective.createdAt).toLocaleString('es-MX',{timeZone:'America/Mexico_City'})}</time></p>}
  {project?.analysisObjectiveStatus==='UNAVAILABLE'&&<p role="alert">No se pudo comprobar el objetivo guardado. Actualiza su consulta antes de iniciar análisis.</p>}
  <ValidationField prefix="objective" path="text" label="Objetivo que quedará registrado" error={error&&text.trim().length<10?'Escribe un objetivo de al menos 10 caracteres.':undefined} hint="Se conserva el texto existente. Preparar un borrador no lo sustituye hasta que lo revises y guardes."><textarea aria-label="Objetivo del Análisis" rows={4} className="block w-full rounded border border-slate-600 bg-slate-900 p-3" value={text} maxLength={12000} readOnly={isReadOnly} disabled={busy} onChange={event=>{setText(event.target.value);setProposal(null);setNotice('');}} placeholder="Indica qué necesitas determinar, en qué territorio y para qué decisión servirá el informe."/></ValidationField>
  {error&&<p role="alert">{error}</p>}{notice&&<p role="status">{notice}</p>}
  <div className="flex flex-wrap gap-2"><button type="button" disabled={busy||isReadOnly} onClick={()=>void save()} className="min-h-11 rounded bg-sky-700 px-4 disabled:opacity-50">{busy?'Procesando objetivo…':'Guardar objetivo revisado'}</button>
   <button type="button" disabled={busy} onClick={()=>void reload()} className="min-h-11 rounded border px-3">Actualizar versión guardada</button>
   <button type="button" disabled={busy||isReadOnly||text.trim().length<10} onClick={()=>void suggest()} className="min-h-11 rounded border px-3">Precisar objetivo con IA</button>
   {objective&&objective.version!==baseline.version&&<button type="button" disabled={busy} onClick={()=>{setText(objective.text);setBaseline({text:objective.text,version:objective.version});setError('');setNotice('Se abrió la versión guardada.');}} className="min-h-11 rounded border px-3">Usar versión guardada</button>}
  </div>
  {proposal&&<article className="space-y-2 rounded border border-sky-600 p-3"><p className="font-medium">Propuesta de IA · {proposal.model}</p><p className="whitespace-pre-wrap">{proposal.suggestion}</p><p className="text-sm">{proposal.rationale}</p>{proposal.limitations.map((text,i)=><p key={i} className="text-sm">{text}</p>)}<button type="button" disabled={busy||isReadOnly} onClick={()=>{setText(proposal.suggestion);setProposal(null);setNotice('Propuesta copiada al borrador. Revisa el texto y pulsa Guardar objetivo para confirmar tu intención.');}} className="min-h-11 rounded border px-3">Usar propuesta como borrador</button></article>}
  {typeof legacy==='string'&&legacy&&<details><summary>Hipótesis histórica conservada</summary><p className="whitespace-pre-wrap">{legacy}</p>{!isReadOnly&&<button type="button" disabled={busy} onClick={()=>{setText(legacy);setProposal(null);setNotice('Se copió como borrador. Revísalo y guarda el objetivo para confirmar su propósito actual.');}} className="min-h-11 rounded border px-3">Usar como borrador del objetivo</button>}</details>}
  </div>;
 return <section id="report-readiness-hypothesis" className="scroll-mt-52"><IntelligenceTaskingPanel objectiveEditor={editor} onComposeObjective={value=>{if(isReadOnly||busy)return;setText(value);setProposal(null);setNotice('Borrador preparado con lo que declaraste. Revisa el objetivo y guárdalo para confirmar su propósito.');focusValidationTarget('objective-text');}}/></section>;
}
