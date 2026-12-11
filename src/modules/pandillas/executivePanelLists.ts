import type {GangEntity} from './pandillas.mapper';
import {executiveMembers} from './executiveSheet';
export type ExecutiveListKind='programs'|'gangs';
export type ExecutiveProgramRow={id:string;institution:string;name:string;objective:string};
export type ExecutiveGangRow={id:string;name:string;leaders:string;influence:string;antagonists:string};
export const EXECUTIVE_LIST_HEADERS={programs:['Institución','Programa','Objetivo general'],gangs:['Nombre de la pandilla','Líder o líderes','Zona de influencia','Pandillas antagónicas']} as const;
const text=(v:unknown)=>typeof v==='string'?v.trim():'';
const present=(v:unknown)=>{const s=text(v);return /^(?:n\/?d|no disponible|sin dato(?:s)?|no determinado)$/i.test(s)?'':s;};
const joined=(items:string[])=>[...new Map(items.filter(Boolean).map(v=>[v.toLocaleLowerCase('es'),v])).values()].join('; ')||'No disponible';
export function executiveGangRows(gangs:GangEntity[]):ExecutiveGangRow[]{
 for(const g of gangs)if(typeof g.id!=='string'||!g.id.trim())throw Error('EXECUTIVE_PANEL_CATALOG_INVALID');
 const names=new Map(gangs.map(g=>[g.id,present(g.nombre)]));
 const resolve=(v:unknown)=>{const s=present(v);return names.get(s)||(/^[-a-f0-9]{36}$/i.test(s)?'':s);};
 return gangs.map(g=>({id:g.id!,name:present(g.nombre)||'No disponible',
  leaders:joined(executiveMembers({...g,integrantes:Array.isArray(g.integrantes)?g.integrantes.filter(m=>m&&typeof m==='object'):[]}).filter(m=>m.leader).map(({member})=>{const name=present(member.nombre),alias=present(member.alias);return name?(alias?name+' («'+alias+'»)':name):alias;})),
  influence:present(g.zonaInfluencia)||joined((Array.isArray(g.coloniasAsociadas)?g.coloniasAsociadas:[]).map(present)),
  antagonists:joined([...(Array.isArray(g.antagonicas)?g.antagonicas:[]).map(resolve),...(Array.isArray(g.relaciones)?g.relaciones:[]).filter(r=>r&&r.tipo==='rival').map(r=>present(r.pandillaNombre)||resolve(r.pandillaId))])
 })).sort((a,b)=>a.name.localeCompare(b.name,'es')||a.id.localeCompare(b.id));
}
export function executiveListCells(kind:ExecutiveListKind,rows:Array<ExecutiveProgramRow|ExecutiveGangRow>):string[][]{
 return rows.map(row=>kind==='programs'?((p:ExecutiveProgramRow)=>[p.institution,p.name,p.objective])(row as ExecutiveProgramRow):((g:ExecutiveGangRow)=>[g.name,g.leaders,g.influence,g.antagonists])(row as ExecutiveGangRow));
}
