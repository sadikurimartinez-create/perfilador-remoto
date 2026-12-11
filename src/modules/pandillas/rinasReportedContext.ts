/** Source observations only, never a diagnosis or an attribution to a person. */
export const CARE_COUNTER_LABELS:Record<string,string>={triage_verde:'Triage verde',triage_amarillo:'Triage amarillo',triage_rojo:'Triage rojo',triage_blanco:'Triage blanco',triage_otro:'Otro triage',triage_no_informado:'Triage no informado',resultado_sin_traslado:'Sin traslado',resultado_traslado:'Traslado',resultado_rechazo_traslado:'Rechazo de traslado',resultado_otro_o_no_informado:'Otro resultado o no informado',rol_afectado_lesionado:'Marca de lesionado',rol_cadaver_reportado:'Marca de cadáver reportado'};
export const MENTION_LABELS:Record<string,string>={campal:'Campal',arma_fuego:'Arma de fuego',arma_blanca:'Arma blanca',alcohol:'Alcohol',drogas:'Drogas',escuela:'Escuela'};
export interface RinasReportedContext {
 byCircumstanceCare?:{circumstances:string[];events:number;careEvents:number;patientRows:number;transferEvents:number}[];
 byWeekdayHour?:{weekday:number|null;hour:number|null;events:number;patientRows:number}[];
 version:'RINAS_REPORTED_CONTEXT_V1';selectionMode:'ORIGINAL_OR_COMPLEMENT_DESCRIPTION';careEvents:number;patientRows:number;descriptionDifferences:number;campalReports:number;contextEvents:number;
 counters:Record<string,number>;mentions:Record<string,number>;
 descriptions:{original:string;complement:string;records:number}[];
 byTarget:{key:string;events:number;patientRows:number}[];
 byDate:{date:string;events:number;patientRows:number}[];
 sources:{version:string;sha256:string}[];rulesVersion:'LOCAL_LEXICAL_MENTIONS_V1';
}
export function validRinasReportedContext(value:RinasReportedContext,total:number):boolean{
 if(!value||value.version!=='RINAS_REPORTED_CONTEXT_V1'||value.rulesVersion!=='LOCAL_LEXICAL_MENTIONS_V1'||value.selectionMode!=='ORIGINAL_OR_COMPLEMENT_DESCRIPTION')return false;
 const integer=(n:unknown):n is number=>Number.isSafeInteger(n)&&Number(n)>=0;
 if(![value.careEvents,value.patientRows,value.descriptionDifferences,value.campalReports,value.contextEvents].every(integer)||value.careEvents>total||value.contextEvents>total||value.patientRows<value.careEvents||value.descriptionDifferences>value.careEvents||value.campalReports>value.careEvents)return false;
 for(const [map,labels,max] of [[value.counters,CARE_COUNTER_LABELS,value.patientRows],[value.mentions,MENTION_LABELS,value.contextEvents]] as const){if(!map||Object.keys(map).sort().join()!==Object.keys(labels).sort().join()||Object.values(map).some(n=>!integer(n)||n>max))return false;}
 for(const prefix of ['triage_','resultado_'])if(Object.entries(value.counters).filter(([k])=>k.startsWith(prefix)).reduce((n,[,v])=>n+v,0)!==value.patientRows)return false;
 if(value.byCircumstanceCare!==undefined&&(!Array.isArray(value.byCircumstanceCare)||value.byCircumstanceCare.length>66||value.byCircumstanceCare.some(r=>!Array.isArray(r.circumstances)||!r.circumstances.length||r.circumstances.length>6||new Set(r.circumstances).size!==r.circumstances.length||(r.circumstances.some(k=>k==='NO_CONTEXT'||k==='NO_MENTION')&&r.circumstances.length!==1)||r.circumstances.some(k=>!['NO_CONTEXT','NO_MENTION',...Object.keys(MENTION_LABELS)].includes(k))||![r.events,r.careEvents,r.patientRows,r.transferEvents].every(integer)||r.careEvents>r.events||r.patientRows<r.careEvents||r.transferEvents>r.careEvents)||new Set(value.byCircumstanceCare.map(r=>[...r.circumstances].sort().join())).size!==value.byCircumstanceCare.length||value.byCircumstanceCare.reduce((n,r)=>n+r.events,0)!==total||value.byCircumstanceCare.reduce((n,r)=>n+r.careEvents,0)!==value.careEvents||value.byCircumstanceCare.reduce((n,r)=>n+r.patientRows,0)!==value.patientRows))return false;
 if(value.byWeekdayHour!==undefined&&(!Array.isArray(value.byWeekdayHour)||value.byWeekdayHour.length>200||value.byWeekdayHour.some(r=>!integer(r.events)||!integer(r.patientRows)||r.weekday!==null&&(!integer(r.weekday)||r.weekday<1||r.weekday>7)||r.hour!==null&&(!integer(r.hour)||r.hour>23))||new Set(value.byWeekdayHour.map(r=>`${r.weekday}:${r.hour}`)).size!==value.byWeekdayHour.length||value.byWeekdayHour.reduce((n,r)=>n+r.events,0)!==value.careEvents||value.byWeekdayHour.reduce((n,r)=>n+r.patientRows,0)!==value.patientRows))return false;
 if(!Array.isArray(value.descriptions)||value.descriptions.length>300||value.descriptions.some(r=>typeof r.original!=='string'||r.original.length>120||typeof r.complement!=='string'||r.complement.length>120||!integer(r.records))||value.descriptions.reduce((n,r)=>n+r.records,0)!==value.careEvents)return false;
 if(!Array.isArray(value.byDate)||value.byDate.some(r=>!/^\d{4}-\d{2}-\d{2}$/.test(r.date)||!integer(r.events)||!integer(r.patientRows))||value.byDate.reduce((n,r)=>n+r.events,0)!==value.careEvents||value.byDate.reduce((n,r)=>n+r.patientRows,0)!==value.patientRows)return false;
 if(!Array.isArray(value.byTarget)||value.byTarget.some(r=>typeof r.key!=='string'||!integer(r.events)||r.events>value.careEvents||!integer(r.patientRows)||r.patientRows>value.patientRows))return false;
 return Array.isArray(value.sources)&&value.sources.length<=100&&value.sources.every(s=>typeof s.version==='string'&&s.version.length<=120&&/^[a-f0-9]{64}$/.test(s.sha256));
}
