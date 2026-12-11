import {createHash} from 'node:crypto';
import {assertPromptSafe,prose} from './intelligenceExploitationContract';
import type {Edition,Page,Product,Visual} from '../types/doctrinalProductPackage';
const unique=(items:string[])=>new Set(items).size===items.length;
const normalize=(s:string)=>s.normalize('NFKC').trim().toLocaleLowerCase().replace(/\s+/g,' ');
export function projectExecutive(e:Edition):Product|null{
 if(e.output.status==='INSUFFICIENT')return null;
 if(e.output.status!=='PROPOSED'||!['BAJO','MEDIO'].includes(e.output.nivel_confianza.level))throw Error('UNSUPPORTED_JUDGMENT');
 const evidence=new Set(e.output.premisas_e_inferencias.flatMap(p=>p.evidence_refs));
 if(e.actions.length>3||!unique(e.actions.map(a=>a.group+':'+a.index)))throw Error('ACTION_LIMIT');
 const actions=e.actions.map(({group,index})=>{
  const a=e.output.recomendaciones[group]?.[index];
  if(!a?.evidence_refs.length||a.evidence_refs.some(r=>!evidence.has(r)))throw Error('UNSUPPORTED_ACTION');
  const terms=[a.finalidad,a.lugar,a.horario,a.responsable_propuesto,a.proporcionalidad,a.metrica];terms.forEach(prose);return terms.join(' · ');
 });
 const confidence=e.output.nivel_confianza;
 [e.objective,e.output.dictamen_ejecutivo,confidence.reason,...Object.values(e.identity).filter((s):s is string=>typeof s==='string'),e.binding.analysis].forEach(s=>{prose(s);assertPromptSafe(s);});
 const pages:Page[]=[{title:'Informe ejecutivo operativo',lines:[e.objective,e.output.dictamen_ejecutivo,confidence.level+' · '+confidence.reason,...actions],visuals:[]}];
 const all:Visual[]=[], photos:string[]=[],nodes:string[]=[],seen:string[]=[];
 let metrics=0,denue=0;
 for(const s of e.sections){
  if(!evidence.has(s.ref))throw Error('UNKNOWN_EVIDENCE');
  const lines=[s.reading,...s.metrics.map(m=>[m.label,m.value,m.universe,m.date,m.limit].map(t=>{prose(t);return t;}).join(' · ')),...s.denue,s.source+' · '+s.date+' · '+s.ref];
  [s.title,s.source,s.date,s.ref,...lines].forEach(t=>{prose(t);assertPromptSafe(t);});seen.push(normalize(s.reading));metrics+=s.metrics.length;denue+=s.denue.length;
  for(const v of s.visuals){
   prose(v.caption);assertPromptSafe(v.caption);seen.push(normalize(v.caption));all.push(v);
   if(v.derivativeApproved!==true||!v.png.startsWith('iVBORw0KGgo')||v.png.length>8000000)throw Error('UNAPPROVED_VISUAL');
   if(v.kind==='RECTOR'&&(pages.length>2||!v.nodes?.length||v.nodes.length>5||!unique(v.nodes)||v.nodes.some((n,i)=>!new RegExp('^'+(i+1)+'(?:\\s|$)').test(n))))throw Error('RECTOR_MAP');
   if(v.kind==='CONTEXT'&&v.contextSeparated!==true)throw Error('CONTEXT_GEOMETRY');
   if(!['RECTOR','CONTEXT','PHOTO','STREET_VIEW','C5I','FIGURE'].includes(v.kind))throw Error('VISUAL_KIND');
   if(v.kind==='PHOTO'||v.kind==='STREET_VIEW'){
    if(v.nodes?.length!==1||v.kind==='STREET_VIEW'&&v.comparable!==true)throw Error('PHOTO_SCOPE');
    photos.push(createHash('sha256').update(Buffer.from(v.png,'base64')).digest('hex'));nodes.push(v.nodes[0]);
   }
  }
  pages.push({title:s.title,lines,visuals:s.visuals});
 }
 const count=(...k:Visual['kind'][])=>all.filter(v=>k.includes(v.kind)).length;
 if(!unique(seen)||!unique(photos)||!unique(nodes)||photos.length>6||metrics>6||denue>3||count('RECTOR','CONTEXT')>2||count('RECTOR')>1||count('C5I','FIGURE')>4||count('C5I')>1)throw Error('EDITORIAL_LIMIT');
 if(!sustainable(e)||count('RECTOR')===0)return null;
 const contrasts=e.output.hipotesis_evaluadas.map(h=>[h.text,h.assumption,h.change_indicator,...h.support,...h.refutation,...(h.missing_refutation_reason?[h.missing_refutation_reason]:[])].join(' · '));
 const assumptions=e.output.supuestos_clave.map(s=>[s.text,s.change_indicator,...s.evidence_refs].join(' · '));
 const gaps=e.output.brechas_verificacion.map(g=>[g.source,g.lugar,g.horario,g.evidencia_requerida].join(' · '));
 const limitations=[...new Set(e.output.premisas_e_inferencias.map(i=>i.limitation))];
 for(const [title,items] of [['Contrastes y supuestos',[...contrasts,...assumptions]],['Límites y verificación',[...limitations,...gaps]]] as const){
  const lines=items.filter(t=>!seen.includes(normalize(t)));
  lines.forEach(t=>{prose(t);assertPromptSafe(t);seen.push(normalize(t));});
  if(lines.length)pages.push({title,lines,visuals:[]});
 }
 return {kind:'A',binding:e.binding,identity:e.identity,pages};
}
function sustainable(e:Edition){return e.sections.length>0 && e.sections.every(s=>Boolean(s.reading.trim()&&s.source.trim()&&s.date.trim()));}
