'use client';
import React,{createContext,useCallback,useContext,useEffect,useMemo,useState,useSyncExternalStore,type ReactNode} from 'react';
import {createPortal} from 'react-dom';
import {PERFILADOR_FLOW_STEPS,PERFILADOR_FLOW_AREAS,type PerfiladorFlowStep} from '@/utils/perfiladorWorkflow';
import {focusValidationTarget} from './FieldValidation';
import {processClockStore} from '@/utils/processClock';
import type {WorkflowReadiness} from '@/utils/perfiladorWorkflowReadiness';
type WorkflowSlot=PerfiladorFlowStep|'report-actions';
type Slots=Partial<Record<WorkflowSlot,HTMLDivElement>>;
const Workflow=createContext<{projectId:string;slots:Slots;register:(id:WorkflowSlot,node:HTMLDivElement|null)=>void;status:WorkflowReadiness|null;setStatus:React.Dispatch<React.SetStateAction<WorkflowReadiness|null>>;localPending:Partial<Record<PerfiladorFlowStep,string>>;setLocalPending:React.Dispatch<React.SetStateAction<Partial<Record<PerfiladorFlowStep,string>>>>;confirm:((step:PerfiladorFlowStep)=>Promise<void>)|null;setConfirm:React.Dispatch<React.SetStateAction<((step:PerfiladorFlowStep)=>Promise<void>)|null>>}|null>(null);
const CurrentStep=createContext<PerfiladorFlowStep|null>(null);
const emptyProcesses:ReturnType<typeof processClockStore.getSnapshot>=[];
export function PerfiladorWorkflow({projectId,children}:{projectId:string;children:ReactNode}){
 const [slots,setSlots]=useState<Slots>({}),[status,setStatus]=useState<WorkflowReadiness|null>(null),[localPending,setLocalPending]=useState<Partial<Record<PerfiladorFlowStep,string>>>({}),[confirm,setConfirm]=useState<((step:PerfiladorFlowStep)=>Promise<void>)|null>(null);
 const register=useCallback((id:WorkflowSlot,node:HTMLDivElement|null)=>setSlots(previous=>{
  if(previous[id]===(node??undefined))return previous;
  const next={...previous};if(node)next[id]=node;else delete next[id];return next;
 }),[]);
 const value=useMemo(()=>({projectId,slots,register,status,setStatus,localPending,setLocalPending,confirm,setConfirm}),[projectId,slots,register,status,localPending,confirm]);
 return <Workflow.Provider value={value}>{children}</Workflow.Provider>;
}
export function usePerfiladorWorkflow(){return useContext(Workflow);}
export function usePerfiladorFlowStep(){return useContext(CurrentStep);}
/** Move the existing controls into the final host; generation remains in PhotoAlbum. */
export function PerfiladorReportActions({children}:{children:ReactNode}){
 const flow=usePerfiladorWorkflow();if(!flow)return <>{children}</>;
 const target=flow.slots['report-actions'];return target?createPortal(children,target):null;
}
export function PerfiladorReportActionsHost(){
 const register=usePerfiladorWorkflow()?.register;
 const ref=useCallback((node:HTMLDivElement|null)=>register?.('report-actions',node),[register]);
 return <div ref={ref} className="scroll-mt-28 print:hidden" data-perfilador-final-report/>;
}
export function PerfiladorFlowSection({step,children}:{step:PerfiladorFlowStep;children:ReactNode}){
 const flow=usePerfiladorWorkflow();
 if(!flow)return <>{children}</>;
 const target=flow.slots[step];
 return target?createPortal(<CurrentStep.Provider value={step}>{children}</CurrentStep.Provider>,target):null;
}
function StepHost({step,number}:{step:typeof PERFILADOR_FLOW_STEPS[number];number:number}){
 const flow=usePerfiladorWorkflow()!,[open,setOpen]=useState(number===1||step.id==='objective'||step.id==='report'),[saving,setSaving]=useState(false),[error,setError]=useState('');
 const state=flow.status?.steps.find(v=>v.step===step.id),local=flow.localPending[step.id],messages=[...(state?.pending??[]),...(local?[local]:[])],complete=state?.confirmed===true&&messages.length===0;
 const confirm=async()=>{if(!flow.confirm||saving)return;setSaving(true);setError('');try{await flow.confirm(step.id);}catch(e){setError(e instanceof Error?e.message:'No se confirmó el bloque.');}finally{setSaving(false);}};
 const ref=useCallback((node:HTMLDivElement|null)=>flow.register(step.id,node),[flow.register,step.id]);
 useEffect(()=>{const reveal=(event?:Event)=>{const requested=(event as CustomEvent<{targetId?:string}>|undefined)?.detail?.targetId;const target=document.getElementById(requested||decodeURIComponent(location.hash.slice(1)));const section=document.getElementById('perfilador-step-'+step.id);if(target&&section&&(target===section||section.contains(target))){setOpen(true);section.querySelectorAll('details').forEach(detail=>{if(detail.contains(target))detail.open=true;});}};window.addEventListener('hashchange',reveal);window.addEventListener('perfilador:reveal',reveal);reveal();return()=>{window.removeEventListener('hashchange',reveal);window.removeEventListener('perfilador:reveal',reveal);};},[step.id]);
 return <section id={'perfilador-step-'+step.id} data-perfilador-step={step.id} className="scroll-mt-28 rounded-xl border border-slate-700 bg-slate-900/30" style={complete?{borderColor:'#16a34a'}:undefined}>
  <h2><button type="button" aria-expanded={open} aria-controls={'perfilador-content-'+step.id} onClick={()=>setOpen(v=>!v)} className="flex min-h-12 w-full items-center gap-3 p-4 text-left font-semibold text-slate-100" style={complete?{background:'#dcfce7',color:'#14532d'}:undefined}><span className="rounded bg-sky-900 px-2 py-1 text-sm" style={complete?{background:'#bbf7d0',color:'#14532d'}:undefined}>{number}</span>{step.label}{complete&&<span className="rounded border border-green-600 px-2 py-1 text-xs font-bold">COMPLETO</span>}<span className="ml-auto" aria-hidden="true">{open?'▴':'▾'}</span></button></h2>
  {(messages.length>0||state)&&<div className="mx-3 mb-3 rounded border p-3 text-sm" style={{borderColor:messages.length?'#ef4444':complete?'#16a34a':'#64748b',background:messages.length?'#450a0a':complete?'#dcfce7':'#0f172a',color:complete?'#14532d':'#f1f5f9'}}>
   {complete&&<strong className="mb-1 block">COMPLETO</strong>}
   {messages.length>0?<div role="alert"><strong>Información pendiente</strong>{[...new Set(messages)].map(m=><p key={m}>{m}</p>)}</div>:<p role="status">{state?.confirmed?'Paso confirmado'+(state.confirmedBy?' por '+state.confirmedBy:'')+'. Puedes seguir editando.':state?.optional?'Revisa la información disponible. Esta confirmación no afirma que se haya realizado un barrido.':'Confirma los datos requeridos de este paso.'}</p>}
   {flow.status?.writable&&<button type="button" disabled={saving||messages.length>0||!state?.canConfirm||state.confirmed||!flow.confirm} onClick={()=>void confirm()} className="mt-2 rounded border px-3 py-2 disabled:opacity-50">{saving?'Confirmando…':state?.confirmed&&!local?'Paso confirmado':'Confirmar este paso'}</button>}
   {error&&<p role="alert">{error}</p>}
  </div>}
  <div id={'perfilador-content-'+step.id} hidden={!open} className="p-3"><div ref={ref}/></div>
 </section>;
}
export function PerfiladorFlowNavigation(){
 const flow=usePerfiladorWorkflow();
 const next=PERFILADOR_FLOW_STEPS.find(step=>flow?.localPending[step.id]||flow?.status?.steps.find(s=>s.step===step.id)?.pending.length);
 return <nav aria-label="Flujo ordenado del expediente" className="print:hidden rounded-xl border border-slate-600 bg-slate-900 p-4"><button type="button" className="mb-3 rounded border border-cyan-500 px-4 py-2 font-semibold" onClick={()=>focusValidationTarget('institutional-report-downloads')}>Ir a generar PDF o Word</button><div className="mb-3 flex flex-wrap items-center justify-between gap-2"><p className="font-semibold text-slate-100">Flujo del análisis</p>{next&&<button type="button" className="rounded border border-red-400 px-3 py-2 text-sm" onClick={()=>focusValidationTarget('perfilador-step-'+next.id)}>Ir al siguiente pendiente</button>}</div><ol className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{PERFILADOR_FLOW_AREAS.map((area,i)=><li key={area.id} className="rounded-lg border border-slate-600 p-3"><a className="font-semibold" href={'#perfilador-area-'+area.id}>{i+1}. {area.label}</a><ul className="mt-2 space-y-1">{area.steps.map(id=>{const step=PERFILADOR_FLOW_STEPS.find(s=>s.id===id)!,state=flow?.status?.steps.find(v=>v.step===id),pending=Boolean(flow?.localPending[id]||state?.pending.length),complete=state?.confirmed===true&&!pending;return <li key={id}><a className={'block rounded p-2 text-xs '+(pending?'text-red-200':complete?'text-green-300':'text-slate-200')} href={'#perfilador-step-'+id} onClick={event=>{event.preventDefault();focusValidationTarget('perfilador-step-'+id);}}>{step.label}{pending?' · Pendiente':complete?' · Completo':''}</a></li>;})}</ul></li>)}</ol></nav>;
}
export function PerfiladorFlowHosts(){
 const active=useSyncExternalStore(processClockStore.subscribe,processClockStore.getSnapshot,()=>emptyProcesses);
 return <div className="space-y-5" data-perfilador-workflow>
  {active.length>0&&<div role="status" aria-live="polite" className="sticky top-4 z-40 rounded-xl border border-sky-500 bg-slate-950 p-4 text-sky-100"><span className="mr-2 inline-block h-4 w-4 animate-spin rounded-full border-2 border-current border-r-transparent" aria-hidden="true"/>{active.map(p=>p.title).join(' · ')}</div>}
  {PERFILADOR_FLOW_AREAS.map((area,i)=><section key={area.id} id={'perfilador-area-'+area.id} className="scroll-mt-24 space-y-4"><h2 className="border-b border-slate-600 pb-2 text-lg font-semibold">{i+1}. {area.label}</h2>{area.steps.map(id=>{const number=PERFILADOR_FLOW_STEPS.findIndex(s=>s.id===id);return <StepHost key={id} step={PERFILADOR_FLOW_STEPS[number]} number={number+1}/>;})}</section>)}
 </div>;
}
