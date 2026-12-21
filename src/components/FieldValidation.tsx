'use client';
import React,{Children,cloneElement,isValidElement,type ReactNode} from 'react';
import type {FieldErrors} from '@/utils/taskingFieldValidation';
export const validationId=(prefix:string,path:string)=>prefix+'-'+path.replace(/[^A-Za-z0-9_-]/g,'-');
export function focusValidationTarget(id:string){
 const target=document.getElementById(id);if(!target)return;
 for(let parent=target.parentElement;parent;parent=parent.parentElement)if(parent.tagName==='DETAILS')(parent as HTMLDetailsElement).open=true;
 window.dispatchEvent(new CustomEvent('perfilador:reveal',{detail:{targetId:id}}));
 requestAnimationFrame(()=>{target.scrollIntoView({block:'center',behavior:'smooth'});const control=target.matches('input,textarea,select,button')?target:target.querySelector<HTMLElement>('input:not([disabled]),textarea:not([disabled]),select:not([disabled]),button:not([disabled])');if(!control&&!target.hasAttribute('tabindex'))target.setAttribute('tabindex','-1');(control??target).focus({preventScroll:true});});
}
export function ValidationField({prefix,path,label,error,children,hint}:{prefix:string;path:string;label:string;error?:string;children:ReactNode;hint?:string}){
 const id=validationId(prefix,path),description=id+'-help',errorId=id+'-error';let assigned=false;
 const controls=Children.map(children,child=>{if(isValidElement(child)&&typeof child.type==='string'&&['input','textarea','select'].includes(child.type)){assigned=true;return cloneElement(child as React.ReactElement<any>,{id,'aria-invalid':!!error,'aria-describedby':[hint?description:'',error?errorId:''].filter(Boolean).join(' ')||undefined,style:error?{...((child.props as any).style??{}),borderColor:'#ef4444',outlineColor:'#ef4444'}:undefined});}return child;});
 return <div id={assigned?id+'-field':id} tabIndex={-1} data-field-path={path} role={assigned?undefined:'group'} aria-labelledby={assigned?undefined:id+'-label'} aria-describedby={!assigned&&error?errorId:undefined} className={'space-y-1 rounded p-2 '+(error?'border-2 border-red-500 bg-red-950/15':'border border-transparent')} aria-invalid={!!error}>
  {assigned?<label htmlFor={id} className="block text-sm font-semibold">{label}</label>:<p id={id+'-label'} className="text-sm font-semibold">{label}</p>}
  {controls}{hint&&<p id={description} className="text-xs text-slate-400">{hint}</p>}{error&&<p id={errorId} role="alert" className="text-sm font-medium text-red-300">⚠ {error}</p>}
 </div>;
}
export function ValidationSummary({errors,prefix}:{errors:FieldErrors;prefix:string}){
 const rows=Object.entries(errors);if(!rows.length)return null;
 return <div role="alert" className="rounded border border-red-500 bg-red-950/30 p-3 text-sm"><p className="font-semibold">Hay {rows.length} {rows.length===1?'dato por corregir':'datos por corregir'}.</p><ul className="mt-2 space-y-1">{rows.map(([path,message])=><li key={path}><a className="underline" href={'#'+validationId(prefix,path)} onClick={event=>{event.preventDefault();focusValidationTarget(validationId(prefix,path));}}>{message}</a></li>)}</ul></div>;
}
