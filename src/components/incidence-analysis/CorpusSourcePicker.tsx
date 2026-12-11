"use client";
import {useEffect,useRef,useState} from 'react';
import {AnalysisHelpButton as Action} from './AnalysisHelpButton';
import {groupCorpusSources,toggleCorpusSources,type CorpusOption} from '@/modules/incidence-analysis/corpusSelection';
function GroupCheckbox({label,selected,total,onChange}:{label:string;selected:number;total:number;onChange:(checked:boolean)=>void}){
  const ref=useRef<HTMLInputElement>(null);
  const partial=selected>0&&selected<total;
  useEffect(()=>{if(ref.current)ref.current.indeterminate=partial;},[partial]);
  return <input ref={ref} type="checkbox" aria-label={label} aria-checked={partial?'mixed':selected===total&&total>0} checked={selected===total&&total>0} disabled={!total} onChange={event=>onChange(event.target.checked)}/>;
}
export function CorpusSourcePicker({sources,selectedIds,onChange}:{sources:CorpusOption[];selectedIds:string[];onChange:(ids:string[])=>void}){
  const [search,setSearch]=useState('');
  const groups=groupCorpusSources(sources),query=search.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
  return <fieldset className="grid gap-3 rounded border border-slate-700 p-4"><legend>Delitos que quieres analizar</legend>
    <label className="grid gap-2 text-sm">Buscar delito<input maxLength={100} className="w-full rounded border border-slate-600 bg-slate-900 p-3 text-sm" value={search} onChange={event=>setSearch(event.target.value)}/></label>
    <div className="flex flex-wrap gap-3">
      <Action help="Selecciona todos los archivos admitidos de todos los delitos. Cada archivo conserva su identidad y se filtra por el periodo del análisis." onClick={()=>onChange(toggleCorpusSources(selectedIds,sources,true))}>Seleccionar todos los delitos</Action>
      <Action help="Retira la selección de fuentes del acervo de este proceso." onClick={()=>onChange([])}>Limpiar selección</Action>
    </div>
    {groups.filter(group=>group.label.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().includes(query)).map(group=>{
      const eligible=group.sources.filter(source=>source.provenanceStatus==='VERIFIED'||selectedIds.includes(source.id));
      const selected=eligible.filter(source=>selectedIds.includes(source.id)).length;
      return <label key={group.key} className="flex items-center gap-2 rounded border border-slate-700 px-3 py-2 text-sm"><GroupCheckbox label={group.label} selected={selected} total={eligible.length} onChange={checked=>onChange(toggleCorpusSources(selectedIds,group.sources,checked))}/><span>{group.label}</span></label>;
    })}
  </fieldset>;
}
