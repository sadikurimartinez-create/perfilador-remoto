export interface ReportIdentity {id:string;folio:string;sequence:number;initials:string;createdAt:string}
import {documentFolio} from '@/utils/documentGovernance';
export function reportInitials(value:unknown):string {
 if(typeof value!=='string')throw Error('REPORT_INITIALS_REQUIRED');
 const initials=value.trim().normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase();
 if(!/^[A-Z]{2,8}$/.test(initials))throw Error('REPORT_INITIALS_REQUIRED');return initials;
}
export function reportFolio(initials:string,sequence:number,createdAt:string):string {
 const date=new Date(createdAt);if(!Number.isFinite(date.getTime())||!Number.isSafeInteger(sequence)||sequence<1)throw Error('REPORT_IDENTITY_INVALID');
 const parts=new Intl.DateTimeFormat('en-GB',{timeZone:'America/Mexico_City',day:'2-digit',month:'2-digit',year:'2-digit'}).formatToParts(date);
 const part=(name:string)=>parts.find(p=>p.type===name)!.value;
 return `${reportInitials(initials)}-IG-${part('day')}/${part('month')}/${part('year')}-${String(sequence).padStart(2,'0')}`;
}
export function parseReportIdentity(value:unknown):ReportIdentity {
 const r=value as ReportIdentity;
 if(!r||typeof r!=='object'||Object.keys(r).sort().join()!=='createdAt,folio,id,initials,sequence'||!/^[a-f0-9-]{36}$/.test(r.id)
  ||r.initials!==reportInitials(r.initials)||(r.folio!==reportFolio(r.initials,r.sequence,r.createdAt)&&r.folio!==documentFolio(r.initials,r.createdAt,r.sequence,'Pan')))throw Error('REPORT_IDENTITY_INVALID');
 return {...r};
}
