import type {GangEntity,GangMember} from './pandillas.mapper';

export const EXECUTIVE_SHEET_LAYOUT={width:279.4,height:215.9,margin:10,gap:8,column:125.7,top:42,topHeight:88,bottom:146,bottomHeight:48} as const;
export interface ExecutiveText {text:string;bold?:boolean}
export interface ExecutiveMember {member:GangMember;sourceIndex:number;number:number;leader:boolean;priority:boolean}
const text=(v:unknown)=>typeof v==='string'?v.trim():'';
export function executiveMembers(gang:GangEntity):ExecutiveMember[]{
 return gang.integrantes.map((member,sourceIndex)=>({member,sourceIndex,number:sourceIndex+1,
  leader:/^(líder|lider|jefe|jefa|cabecilla)$/i.test(text(member.estatusPandilla)||text(member.rol)),priority:member.blancoPrioritario===true,
 })).sort((a,b)=>Number(b.leader||b.priority)-Number(a.leader||a.priority)||Number(b.leader)-Number(a.leader)||a.sourceIndex-b.sourceIndex);
}
export const EXECUTIVE_PHOTO_GAP=2;
export type ExecutivePhotoPage = {entry:ExecutiveMember;row:number;column:number;span:1;rowSpan:1}[] & {columns:number;rows:number};
/** One uniform grid for the entire roster; portraits never grow with rank. */
export function executivePhotoPages(members:ExecutiveMember[]):ExecutivePhotoPage[]{
 const count=Math.max(1,members.length),gap=EXECUTIVE_PHOTO_GAP,candidates:{columns:number;rows:number;score:number}[]=[];
 for(let columns=1;columns<=Math.min(count,14);columns++){
  const rows=Math.ceil(count/columns),width=(EXECUTIVE_SHEET_LAYOUT.column-gap*(columns-1))/columns,height=(EXECUTIVE_SHEET_LAYOUT.topHeight-gap*(rows-1))/rows;
  const portraitHeight=Math.min(38,height-14,(width-2)*4/3);
  if(width>=9&&portraitHeight>=4)candidates.push({columns,rows,score:portraitHeight-(columns*rows-count)*.02});
 }
 if(!candidates.length)throw Error('EXECUTIVE_SHEET_CAPACITY');
 const {columns,rows}=candidates.sort((a,b)=>b.score-a.score)[0];
 return [Object.assign(members.map((entry,index)=>({entry,row:Math.floor(index/columns),column:index%columns,span:1 as const,rowSpan:1 as const})),{columns,rows})];
}
export function executiveIndicativeText(value:unknown,maximum=180){
 const full=text(value).replace(/\s+/g,' ');if(full.length<=maximum)return full;
 const cut=full.slice(0,maximum-3),space=cut.lastIndexOf(' ');return cut.slice(0,space>maximum*.6?space:cut.length).trimEnd()+'...';
}
export function executiveMemberCaption(entry:ExecutiveMember){
 const m=entry.member,age=m.edad!==undefined&&m.edad!==''?'Edad: '+m.edad:'';
 return [m.nombre||'Nombre no registrado',[m.alias?'Alias: '+m.alias:'',age].filter(Boolean).join(' · '),[entry.priority?'Blanco prioritario':'',text(m.estatusPandilla)||text(m.rol)||'Rol no registrado'].filter(Boolean).join(' · ')];
}
/** Only supplementary relevance belongs here; the roster and roles are under the photos. */
export function executiveMemberText(gang:GangEntity,complete=false):ExecutiveText[]{
 const describe=(value:unknown,maximum=180)=>complete?text(value).replace(/\s+/g,' '):executiveIndicativeText(value,maximum);
 const rows:ExecutiveText[]=[];
 for(const {member:m,number,priority} of executiveMembers(gang)){
  const facts:string[]=[];
  if(priority)facts.push('Prioridad: '+(describe(m.motivoBlancoPrioritario,140)||'motivo no registrado')+(m.otraClasificacionPrioritaria?' · '+describe(m.otraClasificacionPrioritaria,60):''));
  for(const [label,value] of [['Antecedentes',m.antecedentes],['Detenciones registradas',m.detencionesPrevias],['Internamientos registrados',m.ingresosCentrosInternamiento]] as const)if(text(value))facts.push(label+': '+describe(value,140));
  if(facts.length)rows.push({text:String(number).padStart(2,'0')+'. '+(m.alias||m.nombre||'Integrante')+': '+facts.join('; ')});
 }
 if(!rows.length)rows.push({text:gang.integrantes.length?'Sin información relevante adicional registrada.':'Sin integrantes registrados.'});return rows;
}
export function executiveGangText(gang:GangEntity,complete=false):ExecutiveText[]{
 const describe=(value:unknown,maximum=180)=>complete?text(value).replace(/\s+/g,' '):executiveIndicativeText(value,maximum);
 const rivals=[...new Set([...(gang.antagonicas??[]),...(gang.relaciones??[]).filter(r=>r.tipo==='rival').map(r=>r.pandillaNombre)].filter(Boolean))];
 const rows:ExecutiveText[]=[
  {text:'Colonia de influencia: '+(describe(gang.zonaInfluencia,100)||'Sin registrar')+'. Estado: '+(gang.estatus||'Sin registrar')+'.'+(gang.peligrosidad?' Peligrosidad registrada: '+gang.peligrosidad+'.':'')},
  {text:'Antagónicas registradas: '+(describe(rivals.join('; '),150)||'Sin información registrada.')},
  {text:'Ilícitos o faltas registrados: '+(describe([...(gang.ilicitos??[]),gang.especificarOtroIlicito].filter(Boolean).join('; '),150)||'Sin información registrada.')},
 ];
 const events=[...(gang.cronologiaEventos??[])].filter(e=>e.categoria==='enfrentamiento'||/riñ|rina|enfrentamiento/i.test(e.titulo+' '+e.descripcion)).sort((a,b)=>(b.fecha??'').localeCompare(a.fecha??''));
 if(!events.length)rows.push({text:'Riñas o enfrentamientos: sin información registrada. Esto no acredita ausencia de hechos.'});
 for(const e of events.slice(0,2))rows.push({text:'Último registro: '+(e.fecha||'Sin fecha')+' · '+describe([e.titulo,e.lugar,e.descripcion].filter(Boolean).join('. '),180)});
 if(events.length>2)rows.push({text:'Síntesis de los dos registros más recientes de '+events.length+' disponibles.'});
 if(gang.modusOperandi)rows.push({text:'Modus operandi registrado: '+describe(gang.modusOperandi,180)});
 if(gang.resumenInteligencia)rows.push({text:'Resumen registrado: '+describe(gang.resumenInteligencia,160)});
 if(gang.informationReservation?.unverified)rows.unshift({text:'Información no validada · usar con reservas. '+describe(gang.informationReservation.notes,140),bold:true});
 return rows;
}
export function executiveSheetFilename(name:string){return 'ficha-ejecutiva-'+(name.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,90)||'pandilla')+'.pdf';}
