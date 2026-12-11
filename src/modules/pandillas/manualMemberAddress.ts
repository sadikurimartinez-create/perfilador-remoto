import type {GoogleAddressInput} from '@/lib/providers/googleProvider';
import type {MemberDomicile} from './pandillas.mapper';
import {INEGI_MUNICIPALITY_OPTIONS} from './pandillasInfluenceSelection';
const municipalityLabel=(name:string)=>name.normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().replace(/\s+/g,' ').toLocaleLowerCase('es-MX');
export const officialManualMunicipality=(name:string)=>INEGI_MUNICIPALITY_OPTIONS.find(option=>municipalityLabel(option.name)===municipalityLabel(name));

export function validManualAddressPoint(value:unknown):value is {lat:number;lng:number} {
 if(!value||typeof value!=='object')return false;
 const {lat,lng}=value as {lat:unknown;lng:unknown};
 return typeof lat==='number'&&Number.isFinite(lat)&&Math.abs(lat)<=90&&lat!==0
  &&typeof lng==='number'&&Number.isFinite(lng)&&Math.abs(lng)<=180&&lng!==0;
}
/** Operator input; never manufactures a provider reference or accreditation. */
export function createManualMemberDomicile(address:GoogleAddressInput,point:unknown):Partial<MemberDomicile> {
 const fields=['municipality','neighborhood','street','exteriorNumber'] as const;
 if(!address||fields.some(key=>typeof address[key]!=='string'||!address[key].trim()||address[key].trim().length>200||/[\u0000-\u001f\u007f]/.test(address[key]))||!officialManualMunicipality(address.municipality)||!validManualAddressPoint(point))throw Error('MEMBER_MANUAL_ADDRESS_INVALID');
 const capturedAddress=Object.fromEntries(fields.map(key=>[key,address[key].trim()])) as unknown as GoogleAddressInput;
 return {captureMode:'MANUAL',capturedAddress,inegiReference:undefined,
  domicilio:`${capturedAddress.street} ${capturedAddress.exteriorNumber}, ${capturedAddress.neighborhood}, ${capturedAddress.municipality}`,
  georreferencia:{lat:point.lat,lng:point.lng,confidence:0,status:'operator_map_pin'}};
}
