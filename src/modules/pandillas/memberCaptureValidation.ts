import type {GangMember} from './pandillas.mapper';
import {normalizeMemberDomiciles} from './memberDomiciles';
export function validateMemberCapture<T extends Partial<GangMember>>(member:T,today=new Date().toLocaleDateString('en-CA',{timeZone:'America/Mexico_City'})):T {
 const birth=member.fechaNacimiento;
 if(birth!==undefined&&birth!=='') {
  if(typeof birth!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(birth)||!Number.isFinite(Date.parse(birth+'T00:00:00Z'))||new Date(birth+'T00:00:00Z').toISOString().slice(0,10)!==birth||birth>today)throw Error('MEMBER_BIRTHDATE_INVALID');
 }
 if(member.blancoPrioritario!==undefined&&typeof member.blancoPrioritario!=='boolean')throw Error('MEMBER_PRIORITY_INVALID');
 if(member.blancoPrioritario&&(typeof member.motivoBlancoPrioritario!=='string'||!member.motivoBlancoPrioritario.trim()||typeof member.otraClasificacionPrioritaria!=='string'||!member.otraClasificacionPrioritaria.trim()))throw Error('MEMBER_PRIORITY_REASON_REQUIRED');
 return normalizeMemberDomiciles(member);
}
