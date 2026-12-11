import type {GangMember,MemberDomicile} from './pandillas.mapper';
import {createManualMemberDomicile} from './manualMemberAddress';
export function memberDomiciles(member:Partial<GangMember>):MemberDomicile[] {
 if(Array.isArray(member.domicilios))return member.domicilios;
 if(member.domicilioConocido?.trim()||member.georreferencia)return [{id:'legacy-primary',domicilio:member.domicilioConocido||'',principal:true,...(member.georreferencia?{georreferencia:member.georreferencia}:{})}];
 return [];
}
export function primaryMemberDomicile(member:Partial<GangMember>):MemberDomicile|undefined {
 const rows=memberDomiciles(member),primary=rows.filter(row=>row.principal===true);
 return primary.length===1?primary[0]:undefined;
}
export function normalizeMemberDomiciles<T extends Partial<GangMember>>(member:T):T {
 if(member.domicilios===undefined)return member;
 const rows=member.domicilios;
 if(!Array.isArray(rows)||rows.length>100||new Set(rows.map(row=>row?.id)).size!==rows.length
  ||rows.some(row=>!row||typeof row.id!=='string'||!/^[A-Za-z0-9_-]{1,128}$/.test(row.id)||typeof row.domicilio!=='string'||!row.domicilio.trim()||row.domicilio.length>2000||typeof row.principal!=='boolean')
  ||rows.length>0&&rows.filter(row=>row.principal).length!==1)throw Error('MEMBER_DOMICILES_INVALID');
 for(const row of rows){const captured=row.capturedAddress;if(captured&&(typeof captured!=='object'||Array.isArray(captured)||Object.keys(captured).some(key=>!['municipality','neighborhood','street','exteriorNumber'].includes(key))||['municipality','neighborhood','street','exteriorNumber'].some(key=>typeof captured[key as keyof typeof captured]!=='string'||!captured[key as keyof typeof captured].trim()||captured[key as keyof typeof captured].length>200)))throw Error('MEMBER_DOMICILES_INVALID');const ref=row.inegiReference;if(ref&&(ref.source!=='INEGI'||!/^00[1-9]$|^01[01]$/.test(ref.municipalityCode)||!/^01\d{11}$/.test(ref.colonyCode)||ref.colonyCode.slice(2,5)!==ref.municipalityCode||!/^\d{4}$/.test(ref.localityCode)||!/^\d{1,12}$/.test(ref.streetCode)))throw Error('MEMBER_DOMICILES_INEGI_INVALID');const geo=row.georreferencia;if(geo&&(typeof geo.lat!=='number'||!Number.isFinite(geo.lat)||Math.abs(geo.lat)>90||typeof geo.lng!=='number'||!Number.isFinite(geo.lng)||Math.abs(geo.lng)>180||geo.lat===0||geo.lng===0))throw Error('MEMBER_DOMICILES_COORDINATES_INVALID');}
 for(const row of rows){
  if(row.captureMode!==undefined&&!['INEGI','MANUAL'].includes(row.captureMode))throw Error('MEMBER_DOMICILES_MODE_INVALID');
  if(row.captureMode==='MANUAL'){
   if(row.inegiReference||!row.capturedAddress)throw Error('MEMBER_MANUAL_ADDRESS_INVALID');
   const expected=createManualMemberDomicile(row.capturedAddress,row.georreferencia);
   if(row.domicilio!==expected.domicilio||row.georreferencia?.status!=='operator_map_pin'||row.georreferencia?.confidence!==0)throw Error('MEMBER_MANUAL_ADDRESS_INVALID');
  }
 }
 const primary=primaryMemberDomicile(member);
 return {...member,domicilioConocido:primary?.domicilio||'',georreferencia:primary?.georreferencia};
}
/** Map/model projection deliberately contains only the principal residence. */
export function memberForPrimaryMap<T extends Partial<GangMember>>(member:T):T {
 if(member.domicilios===undefined)return member;
 const primary=primaryMemberDomicile(member);
 const {domicilios:ignored,...rest}=member;
 return {...rest,domicilioConocido:primary?.domicilio||'',georreferencia:primary?.georreferencia,
  location:undefined,direccion:primary?.capturedAddress?{calle:primary.capturedAddress.street,numero:primary.capturedAddress.exteriorNumber,colonia:primary.capturedAddress.neighborhood,municipio:primary.capturedAddress.municipality}:undefined} as unknown as T;
}
export function memberDomicilesText(member:Partial<GangMember>):string {
 return memberDomiciles(member).map(row=>`${row.principal?'Principal':'Adicional'}: ${row.domicilio}${row.georreferencia?` (${row.georreferencia.lat}, ${row.georreferencia.lng})`:''}`).join('\n');
}
