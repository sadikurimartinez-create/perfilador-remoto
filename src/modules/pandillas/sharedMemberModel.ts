import type {GangMember} from './pandillas.mapper';

export type GangMembership = {gangId:string; gangName:string; projectId:string; rol:string; estatusPandilla?:GangMember['estatusPandilla']};
export type RequestedGangMembership = {gangId:string; rol:string; expectedUpdatedAt:number|null};

/** Only these fields belong to a membership. All remaining captured fields are shared. */
export function sharedMemberContent(member:GangMember):Omit<GangMember,'rol'|'estatusPandilla'> {
 const {rol,estatusPandilla,previousMemberFingerprint,newMemberRecord,sharedProfileId,sharedProfileVersion,gangMemberships,requestedGangMemberships,requestedExistingMember,...content}=member;
 return content;
}
export function memberMembershipNote(member:Partial<GangMember>):string {
 if(!member.gangMemberships || member.gangMemberships.length<2)return '';
 return 'Se tienen registros de este integrante en: '+member.gangMemberships.map(row=>`${row.gangName} (rol: ${row.rol||'Sin registrar'})`).join('; ')+'. La ficha es compartida y sus ediciones se reflejan en todas estas pandillas.';
}

/** The fixed hierarchy choices and the analyst's custom role use the same value
 * during validation and persistence. Selecting a fixed role needs no hidden input. */
export function capturedGangRole(member:Partial<GangMember>,baseline?:GangMember):string {
 if(baseline&&member.estatusPandilla===baseline.estatusPandilla&&member.rol===baseline.rol)return baseline.rol||'';
 return member.estatusPandilla==='Otro' ? member.rol||'' : member.estatusPandilla||member.rol||'';
}
