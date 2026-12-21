import {TASKING_AUDIENCES,TASKING_SOURCES,type TaskingPayload} from '@/types/intelligenceTasking';
import {criticalTaskingSegments,validTaskingDate,validateTaskingPayload} from './intelligenceTasking';
export type FieldErrors=Record<string,string>;
/** Proposals can complete planning prose, never the analyst's dates or scope. */
export function taskingPlanningCandidate(draft:TaskingPayload):TaskingPayload{
 const value=structuredClone(draft);
 if(Array.isArray(value.collection_plan))value.collection_plan=value.collection_plan.map(row=>({...row,...Object.fromEntries(['question','expected_evidence','limitations'].filter(key=>(row as any)?.[key]==='').map(key=>[key,'Pendiente de propuesta y verificación humana']))}));
 if(Array.isArray(value.initial_hypotheses))value.initial_hypotheses=value.initial_hypotheses.map(row=>({...row,...(row?.text===''?{text:row.kind==='MAIN'?'Hipótesis principal pendiente de formulación':'Hipótesis alternativa pendiente de formulación'}:{})}));
 return value;
}
/** Explanatory projection; validateTaskingPayload remains the authoritative gate. */
export function taskingFieldErrors(input:TaskingPayload,now=new Date(),planning=false):FieldErrors{
 if(!input||typeof input!=='object'||!input.observation_period||!input.audience_destination||!input.critical_window||!Array.isArray(input.collection_plan)||!Array.isArray(input.initial_hypotheses)||input.collection_plan.some(r=>!r||typeof r!=='object')||input.initial_hypotheses.some(r=>!r||typeof r!=='object')||input.critical_window.state==='APPLIES'&&(!Array.isArray(input.critical_window.intervals)||input.critical_window.intervals.some(r=>!r||typeof r!=='object')))return {planning:'La estructura de la planeación no es válida. Actualiza la consulta conservando tu borrador.'};
 const errors:FieldErrors={},v=planning?taskingPlanningCandidate(input):input;
 const add=(path:string,message:string)=>{errors[path]??=message;};
 const prose=(path:string,value:unknown,label:string,min=10,max=2000)=>{if(typeof value!=='string'||value.trim().length<min)add(path,`${label}: escribe al menos ${min} caracteres.`);else if(value.length>max)add(path,`${label}: admite hasta ${max} caracteres.`);else if(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(value))add(path,`${label}: elimina los caracteres de control.`);};
 prose('question',v.question,'Pregunta central');prose('decision_to_support',v.decision_to_support,'Decisión que apoyará');
 for(const [path,date] of [['observation_period.date_from',v.observation_period?.date_from],['observation_period.date_to',v.observation_period?.date_to],['cutoff_date',v.cutoff_date]] as const)if(!validTaskingDate(date))add(path,'Selecciona una fecha válida.');
 if(validTaskingDate(v.observation_period?.date_from)&&validTaskingDate(v.observation_period?.date_to)&&v.observation_period.date_from>v.observation_period.date_to)add('observation_period.date_to','La fecha final es anterior al inicio del periodo.');
 if(validTaskingDate(v.observation_period?.date_to)&&validTaskingDate(v.cutoff_date)&&v.observation_period.date_to>v.cutoff_date)add('cutoff_date','El corte debe ser igual o posterior al fin del periodo.');
 try{prose('timezone',v.timezone,'Zona horaria',2,100);const parts=new Intl.DateTimeFormat('en-US',{timeZone:v.timezone,year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(now),part=(key:string)=>parts.find(p=>p.type===key)?.value;const today=`${part('year')}-${part('month')}-${part('day')}`;if(v.cutoff_date>today)add('cutoff_date','La fecha de corte no puede estar en el futuro en la zona elegida.');}catch{add('timezone','Selecciona una zona horaria válida, por ejemplo America/Mexico_City.');}
 if(v.timezone!=='America/Mexico_City'||v.timezone_reason!==null)prose('timezone_reason',v.timezone_reason,'Razón de otra zona horaria',10,1000);
 if(v.critical_window?.state==='NOT_APPLICABLE')prose('critical_window.reason',v.critical_window.reason,'Razón de no aplicación',10,1000);
 else if(v.critical_window?.state==='APPLIES'){
  const w=v.critical_window;
  if(!Array.isArray(w.days)||!w.days.length||new Set(w.days).size!==w.days.length||w.days.some(d=>!Number.isInteger(d)||d<1||d>7))add('critical_window.days','Selecciona al menos un día válido.');
  if(!Array.isArray(w.intervals)||!w.intervals.length||w.intervals.length>8)add('critical_window.intervals','Agrega entre una y ocho franjas horarias.');
  const segments:Array<{row:number;iso_day:number;start_minute:number;end_minute:number}>=[];
  w.intervals?.forEach((range,i)=>{const path=`critical_window.intervals.${i}`;if(!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(range.start))add(path+'.start','Indica la hora inicial con formato HH:mm.');if(!/^(?:(?:[01]\d|2[0-3]):[0-5]\d|24:00)$/.test(range.end))add(path+'.end','Indica la hora final con formato HH:mm; se permite 24:00.');if(range.start&&range.start===range.end)add(path+'.end','El inicio y el fin deben ser distintos.');if(!errors[path+'.start']&&!errors[path+'.end']&&!errors['critical_window.days']){try{segments.push(...criticalTaskingSegments({...w,intervals:[range]}).map(s=>({...s,row:i})));}catch{add(path+'.end','Revisa los límites de esta franja.');}}});
  segments.sort((a,b)=>a.iso_day-b.iso_day||a.start_minute-b.start_minute);for(let i=1;i<segments.length;i++)if(segments[i].iso_day===segments[i-1].iso_day&&segments[i].start_minute<segments[i-1].end_minute){add(`critical_window.intervals.${segments[i].row}.start`,'Esta franja se solapa con otra para los días seleccionados.');add(`critical_window.intervals.${segments[i-1].row}.end`,'Esta franja se solapa con otra para los días seleccionados.');}
 }else add('critical_window','Selecciona días y horarios o explica por qué no aplican.');
 const a=v.audience_destination;
 if(!Array.isArray(a?.profiles)||!a.profiles.length||new Set(a.profiles).size!==a.profiles.length||a.profiles.some(p=>!TASKING_AUDIENCES.includes(p)))add('audience_destination.profiles','Selecciona al menos un perfil destinatario válido.');
 prose('audience_destination.unit',a?.unit,'Unidad destinataria',2);prose('audience_destination.purpose',a?.purpose,'Propósito para esa audiencia');
 if(!['TACTICAL_OPERATIONAL','STRATEGIC_TERRITORIAL'].includes(v.product_level))add('product_level','Elige el nivel del producto.');
 const terms=(path:string,values:unknown,min:number,max:number)=>{if(!Array.isArray(values)||values.length<min||values.length>20){add(path,min?'Agrega entre una y veinte etiquetas de ámbito.':'Admite hasta veinte palabras de interés.');return;}for(const term of values)if(typeof term!=='string'||!term.trim()||term.length>max||/[\x00-\x1f\x7f]/.test(term)||/\b[a-f0-9]{64}\b|[A-Za-z]:[\\/]|(?:^|\s)(?:\/opt\/|\/var\/|src\/|scripts\/)/i.test(term)||!term.normalize('NFKD').replace(/\p{M}/gu,'').replace(/[^\p{L}\p{N}]+/gu,' ').trim())add(path,`Cada término debe contener texto válido de hasta ${max} caracteres; elimina términos vacíos o rutas técnicas.`);};
 terms('scope_tags',v.scope_tags,1,40);terms('event_keywords',v.event_keywords,0,120);
 if(!v.event_keywords?.length||v.theme_not_applicable_reason!==null)prose('theme_not_applicable_reason',v.theme_not_applicable_reason,'Razón para no aplicar filtro temático',10,1000);
 if(!['ANALYST_DECLARED','UNKNOWN'].includes(v.territorial_filter_origin))add('territorial_filter_origin','Confirma el origen de las referencias territoriales.');
 for(const key of ['municipio_key','colonia'] as const)if(v[key]!==null){terms(key,[v[key]],0,120);if(v.territorial_filter_origin==='UNKNOWN')add(key,'Declara el origen de esta referencia textual antes de utilizarla.');}
 if(!Array.isArray(v.collection_plan)||!v.collection_plan.length||v.collection_plan.length>8)add('collection_plan','Incluye entre una y ocho fuentes en el plan.');
 v.collection_plan?.forEach((row,i)=>{const path=`collection_plan.${i}`;if(!TASKING_SOURCES.includes(row.source))add(path+'.source','Selecciona una fuente válida.');if(!Number.isInteger(row.priority)||row.priority<1||row.priority>3)add(path+'.priority','Selecciona una prioridad de 1 a 3.');for(const [key,label] of [['question','Pregunta que atiende'],['expected_evidence','Evidencia a buscar'],['limitations','Limitaciones a comprobar']] as const)prose(path+'.'+key,row[key],`Fuente ${i+1} · ${label}`);if(row.uses_confirmed_tasking_filters!==true)add(path+'.source','Esta fuente debe utilizar los filtros del encargo confirmado.');});
 if(!Array.isArray(v.initial_hypotheses)||v.initial_hypotheses.length<2||v.initial_hypotheses.length>3)add('initial_hypotheses','Incluye una hipótesis principal y una alternativa o nula; se admiten dos o tres.');
 v.initial_hypotheses?.forEach((row,i)=>{const path=`initial_hypotheses.${i}.text`;prose(path,row.text,`Hipótesis ${i+1}`);if(!['MAIN','ALTERNATIVE','NULL'].includes(row.kind)||row.review_status!=='PENDING_HUMAN_REVIEW')add(path,'Conserva el tipo de hipótesis y su estado pendiente de revisión.');if(v.initial_hypotheses.some((other,j)=>j!==i&&typeof row.text==='string'&&typeof other.text==='string'&&other.text.trim().toLowerCase()===row.text.trim().toLowerCase()))add(path,'Escribe una explicación distinta de las otras hipótesis.');});
 if(!v.initial_hypotheses?.some(h=>h.kind==='MAIN')||!v.initial_hypotheses?.some(h=>h.kind!=='MAIN'))add('initial_hypotheses','Se requieren una hipótesis principal y una alternativa o nula.');
 if(!Object.keys(errors).length){try{validateTaskingPayload(v,now);}catch{add('planning','La estructura de la planeación no coincide con el contrato vigente. Actualiza la versión guardada conservando tu borrador.');}}
 return errors;
}
export function validateTaskingWithFields(value:unknown,now=new Date()):TaskingPayload{
 try{return validateTaskingPayload(value,now);}catch{throw Object.assign(Error('TASKING_INPUT_INVALID'),{fieldErrors:taskingFieldErrors(value as TaskingPayload,now)});}
}
export function safeTaskingFieldErrors(value:unknown):FieldErrors{
 if(!value||typeof value!=='object'||Array.isArray(value))return {};
 const roots=new Set(['question','decision_to_support','observation_period','cutoff_date','timezone','timezone_reason','critical_window','audience_destination','product_level','scope_tags','event_keywords','theme_not_applicable_reason','territorial_filter_origin','municipio_key','colonia','collection_plan','initial_hypotheses','planning']);
 return Object.fromEntries(Object.entries(value).filter(([path,message])=>roots.has(path.split('.')[0])&&/^[a-z_]+(?:\.(?:[a-z_]+|\d+))*$/.test(path)&&path.length<=100&&typeof message==='string'&&message.length<=350).slice(0,100));
}
