'use client';
import {createContext,useContext,useState,type ReactNode} from 'react';
import type {JointDraftSelection} from '@/services/pandillasReportJointDraftService';
import {parseReviewedInputRefs,type ReviewedInputRef} from '../pandillasReportReviewedInputContract';
import {parseFindingSupportReviewRefs,type FindingSupportReviewRef} from '../pandillasReportSupportReviewSelection';
type Basket={projectId:string;version:number;selection:JointDraftSelection;notice:string;setTasks:(p:string,v:number,run:string,ids:number[])=>void;setCitations:(p:string,v:number,run:string,index:number,ids:string[])=>void;setMaps:(p:string,v:number,ids:string[])=>void;toggleProposal:(p:string,v:number,run:string,id:string)=>void;toggleReviewed:(p:string,v:number,ref:ReviewedInputRef)=>void;toggleSupportReview:(p:string,v:number,ref:FindingSupportReviewRef)=>void;clear:()=>void};
const Context=createContext<Basket|null>(null);
export const useReportJointSelection=()=>useContext(Context);
const empty=():JointDraftSelection=>({runId:'',taskIndices:[],citations:[],receiptIds:[]});
export function PandillasReportJointSelectionProvider({projectId,version,children}:{projectId:string;version:number;children:ReactNode}){
 const [state,setState]=useState(()=>({selection:empty(),notice:''}));const {selection,notice}=state;
 function update(p:string,v:number,run:string|null,change:(s:JointDraftSelection)=>JointDraftSelection){if(p!==projectId||v!==version)return;
  setState(previous=>{if(run&&previous.selection.runId&&previous.selection.runId!==run)return {...previous,notice:'La selección pertenece a otro recibo. Vacíela antes de elegir otro.'};
   const next=change({...previous.selection,runId:run??previous.selection.runId});if((next.supportReviewRefs?.length??0)>5||(next.reviewedRefs?.length??0)>10||(next.proposalIds?.length??0)>2||next.taskIndices.length>5||next.receiptIds.length>3||next.citations.reduce((n,c)=>n+c.citationIds.length,0)>5)return {...previous,notice:'Límite conjunto: cinco tareas, cinco citas, tres láminas, dos propuestas, diez insumos revisados y cinco revisiones de soporte.'};
   return {selection:next,notice:'Selección actualizada para el borrador conjunto. No se inició ningún barrido.'};});}
 return <Context.Provider value={{projectId,version,selection,notice,
  setTasks:(p,v,run,ids)=>update(p,v,run,s=>({...s,taskIndices:[...ids].sort((a,b)=>a-b)})),
  setCitations:(p,v,run,index,ids)=>update(p,v,run,s=>({...s,citations:[...s.citations.filter(c=>c.taskIndex!==index),...(ids.length?[{taskIndex:index,citationIds:[...ids].sort()}]:[])].sort((a,b)=>a.taskIndex-b.taskIndex)})),
  setMaps:(p,v,ids)=>update(p,v,null,s=>({...s,receiptIds:[...ids].sort()})),
  toggleProposal:(p,v,run,id)=>update(p,v,run,s=>({...s,proposalIds:s.proposalIds?.includes(id)?s.proposalIds.filter(x=>x!==id):[...(s.proposalIds??[]),id]})),
  toggleReviewed:(p,v,ref)=>{try{const [r]=parseReviewedInputRefs([ref]);update(p,v,null,s=>({...s,reviewedRefs:s.reviewedRefs?.some(x=>x.source===r.source&&x.id===r.id)?s.reviewedRefs.filter(x=>x.source!==r.source||x.id!==r.id):[...(s.reviewedRefs??[]),r],...(s.supportReviewRefs?{supportReviewRefs:[]}: {})}));}catch{/* Invalid references cannot enter the basket. */}},
  toggleSupportReview:(p,v,ref)=>{try{const [r]=parseFindingSupportReviewRefs([ref]);update(p,v,null,s=>s.reviewedRefs?.some(i=>i.source==='STREETVIEW_FINDING'&&i.id===r.findingId)?{...s,supportReviewRefs:s.supportReviewRefs?.some(i=>i.reviewId===r.reviewId)?s.supportReviewRefs.filter(i=>i.reviewId!==r.reviewId):[...(s.supportReviewRefs??[]),r]}:s);}catch{/* Caller-supplied content and invalid references are ignored. */}},
  clear:()=>{setState({selection:empty(),notice:'Selección vacía.'});}}}>{children}</Context.Provider>;
}
