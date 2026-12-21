"use client";
import {PerfiladorFlowSection,usePerfiladorFlowStep,usePerfiladorWorkflow} from './PerfiladorWorkflow';
import {workflowStepForTitle} from '@/utils/perfiladorWorkflow';
import type {PerfiladorFlowStep} from '@/utils/perfiladorWorkflow';
import { useId, useState, useRef, useEffect, type ReactNode } from 'react';
export function CollapsibleWorkspaceModule({title,children,id,step}: {title:string;children:ReactNode;id?:string;step?:PerfiladorFlowStep}) {
  const flow=usePerfiladorWorkflow(),currentStep=usePerfiladorFlowStep(),route=step??workflowStepForTitle(title);
  const generated=useId(),contentId=generated+'-content';
  const [open,setOpen]=useState(true),section=useRef<HTMLElement>(null);
  useEffect(()=>{const reveal=()=>{const id=decodeURIComponent(window.location.hash.slice(1)),target=id&&document.getElementById(id);if(target&&section.current&&(section.current.contains(target)||target.contains(section.current))){setOpen(true);setTimeout(()=>target.scrollIntoView({behavior:'smooth',block:'start'}),50);}};window.addEventListener('hashchange',reveal);reveal();return()=>window.removeEventListener('hashchange',reveal);},[]);
  const content=<section ref={section} id={id} className="scroll-mt-52 my-4 w-full rounded-xl border border-slate-700">
    {!(flow&&route)&&<h2><button type="button" aria-expanded={open} aria-controls={contentId} onClick={()=>setOpen(value=>!value)}
      className="flex min-h-12 w-full items-center justify-between gap-4 rounded-t-xl bg-slate-900 px-4 py-3 text-left text-sm font-semibold text-slate-100">
      <span>{title}</span><span aria-hidden="true" className="ml-auto shrink-0">{open?'▴':'▾'}</span>
    </button></h2>}
    <div id={contentId} hidden={flow&&route?false:!open} className="p-3">{children}</div>
  </section>;
  return flow&&route&&currentStep!==route?<PerfiladorFlowSection step={route}>{content}</PerfiladorFlowSection>:content;
}
