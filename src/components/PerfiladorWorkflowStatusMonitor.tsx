'use client';
import {useEffect,useRef,useState} from 'react';
import {usePerfiladorWorkflow} from './PerfiladorWorkflow';
import {useProject} from '@/context/ProjectContext';
import {useAuth} from '@/context/AuthContext';
import {canonicalSemanticDigest} from '@/utils/canonicalSemanticDigest';
import {photoReviewContext} from '@/utils/institutionalEvidenceReview';
import type {WorkflowReadiness} from '@/utils/perfiladorWorkflowReadiness';
import type {PerfiladorFlowStep} from '@/utils/perfiladorWorkflow';
export function PerfiladorWorkflowStatusMonitor(){
 const flow=usePerfiladorWorkflow(),{project,album,documents,isReadOnly,loadProject}=useProject(),{user}=useAuth(),[error,setError]=useState(''),latest=useRef({project,album,documents,isReadOnly,loadProject});latest.current={project,album,documents,isReadOnly,loadProject};
 const scope=flow?.projectId+'/'+String(user?.id??''),current=useRef(scope);current.current=scope;
 const projectId=flow?.projectId,setStatus=flow?.setStatus,setLocalPending=flow?.setLocalPending,setConfirm=flow?.setConfirm;
 useEffect(()=>{
  if(!projectId||!setStatus||!setLocalPending||!setConfirm||!user)return;
  const controller=new AbortController();let timer:ReturnType<typeof setTimeout>,version=0,locked=false;
  const valid=()=>!controller.signal.aborted&&current.current===scope&&latest.current.project?.id===projectId;
  const accept=(value:WorkflowReadiness)=>{if(!valid()||value.projectId!==projectId||!Array.isArray(value.steps)||value.steps.length!==14||!Array.isArray(value.contextVersions))return false;setStatus(value);setError('');return true;};
  const refresh=async()=>{const request=++version;try{const response=await fetch('/api/expedientes/'+encodeURIComponent(projectId)+'/workflow-readiness',{cache:'no-store',signal:AbortSignal.any([controller.signal,AbortSignal.timeout(35000)])});if(!response.ok)throw Error();const value=await response.json();if(request===version)accept(value);}catch{if(valid()&&request===version){setStatus(null);setError('No se pudo comprobar el mínimo de los bloques. Los datos siguen editables.');}}};
  const confirm=async(step:PerfiladorFlowStep)=>{
   if(locked||!valid()||latest.current.isReadOnly)throw Error('La confirmación no está disponible.');
   locked=true;
   try{const read=await fetch('/api/expedientes/'+encodeURIComponent(projectId)+'/workflow-readiness',{cache:'no-store',signal:AbortSignal.any([controller.signal,AbortSignal.timeout(35000)])});if(!read.ok)throw Error();const live:WorkflowReadiness=await read.json();if(!valid()||!accept(live))throw Error();const selected=live.steps.find(v=>v.step===step);if(!selected?.canConfirm)throw Error('Completa la información pendiente de este bloque.');
    const local=latest.current.album.filter(p=>!p.deleted&&!p.replacedByInitialPhotoId).some(p=>{const expected=live.contextVersions.find(v=>v.locator===(p.sourceDocumentId?'DOCUMENT_PHOTO/'+p.sourceDocumentId:'PHOTO/'+p.id));return expected&&expected.sha256!==canonicalSemanticDigest(photoReviewContext(p));});
    if(local&&['album','report'].includes(step))throw Error('Guarda primero los cambios de contexto del álbum.');
    const response=await fetch('/api/expedientes/'+encodeURIComponent(projectId)+'/workflow-readiness',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({step,basis:selected.basis}),signal:AbortSignal.any([controller.signal,AbortSignal.timeout(35000)])});const value=await response.json();if(!response.ok)throw Error(response.status===409?'La información cambió. Revisa el bloque y vuelve a confirmar.':'No se confirmó el bloque. Revisa su información y reintenta.');if(!valid())return;accept(value);
    try{await latest.current.loadProject(projectId);}catch{if(valid())setError('El mínimo se guardó, pero falta actualizar la vista. Vuelve a comprobar los bloques.');}
    if(valid())window.dispatchEvent(new CustomEvent('perfilador:workflow-changed',{detail:{projectId}}));
   }finally{locked=false;}
  };
  setConfirm(()=>confirm);
  const schedule=(event?:Event)=>{if(event&&event.type!=='focus'&&(event as CustomEvent).detail?.projectId!==projectId)return;setStatus(null);clearTimeout(timer);timer=setTimeout(()=>void refresh(),500);};
  const names=['focus','perfilador:workflow-changed','perfilador:ordered-source-ready','perfilador:ordered-analysis-ready'];names.forEach(name=>window.addEventListener(name,schedule));schedule();
  const planningDrafts=new Set<string>();
  const planning=(event:Event)=>{const detail=(event as CustomEvent).detail;if(detail?.projectId!==projectId||!['objective','tasking'].includes(detail.source))return;if(detail.pending)planningDrafts.add(detail.source);else planningDrafts.delete(detail.source);setLocalPending(previous=>{const next={...previous};if(planningDrafts.size)next.objective='Hay cambios de planeación sin guardar. Revisa el objetivo y confirma el encargo antes de generar el informe.';else delete next.objective;return next;});};
  window.addEventListener('perfilador:planning-draft',planning);
  return()=>{controller.abort();clearTimeout(timer);names.forEach(name=>window.removeEventListener(name,schedule));window.removeEventListener('perfilador:planning-draft',planning);setConfirm(null);setStatus(null);};
 },[projectId,scope,user?.id,setConfirm,setStatus,setLocalPending]);
 useEffect(()=>{
  if(!flow?.status||!setLocalPending||project?.id!==projectId)return;
  const changed=album.filter(p=>!p.deleted&&!p.replacedByInitialPhotoId).some(p=>{const saved=flow.status!.contextVersions.find(v=>v.locator===(p.sourceDocumentId?'DOCUMENT_PHOTO/'+p.sourceDocumentId:'PHOTO/'+p.id));return saved&&saved.sha256!==canonicalSemanticDigest(photoReviewContext(p));});
  setLocalPending(previous=>{const next={...previous};if(changed)next.album='Hay cambios de contexto sin guardar. Confírmalos en la imagen correspondiente.';else delete next.album;return previous.album===next.album?previous:next;});
 },[album,project?.id,projectId,flow?.status,setLocalPending]);
 useEffect(()=>{if(!projectId)return;window.dispatchEvent(new CustomEvent('perfilador:workflow-changed',{detail:{projectId}}));},[projectId,project,documents]);
 return error?<p role="alert" className="rounded border border-red-500 bg-red-950 p-3 text-red-100">{error}<button type="button" className="ml-2 underline" onClick={()=>window.dispatchEvent(new CustomEvent('perfilador:workflow-changed',{detail:{projectId}}))}>Comprobar bloques</button></p>:null;
}
