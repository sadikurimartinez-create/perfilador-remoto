export type InformationReservation={unverified:true;notes:string};
export const INFORMATION_RESERVATION_NOTICE='Información no validada de la pandilla y sus integrantes. Puede proceder de fuentes abiertas sin corroboración o de registros antiguos sin validación vigente. Puede considerarse como contexto del informe con esta reserva, sus anotaciones y limitaciones; no acredita hechos, pertenencia, culpabilidad ni actualidad por sí sola.';
export function parseInformationReservation(value:unknown):InformationReservation|null{
 if(value===undefined||value===null)return null;
 if(typeof value!=='object'||Array.isArray(value)||Object.keys(value).sort().join()!=='notes,unverified'||(value as any).unverified!==true||typeof (value as any).notes!=='string'||(value as any).notes.length>1000||/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test((value as any).notes))throw Error('GANG_INFORMATION_RESERVATION_INVALID');
 return {unverified:true,notes:(value as any).notes.trim()};
}
export function informationReservationText(value:InformationReservation|null|undefined):string{
 const reservation=parseInformationReservation(value);
 return reservation?INFORMATION_RESERVATION_NOTICE+(reservation.notes?' Observaciones: '+reservation.notes:''):'';
}
