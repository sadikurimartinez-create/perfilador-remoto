'use server';
import type { GoogleAddressInput } from './providers/googleProvider';
import {createInegiDossierAddressService} from '@/services/pandillasInegiAddressService';
import { cookies, headers } from 'next/headers';
import { type DossierLookupContext, type DossierLookupResult, type DossierStreetResult,type DossierPointAddressResult } from '@/services/pandillasDossierGeocodingService';

const lookup=createInegiDossierAddressService();
async function sameOrigin(){
  const request=await headers(),origin=request.get('origin'),host=request.get('host');
  if(!origin||!host)return false;
  try{const url=new URL(origin);return ['http:','https:'].includes(url.protocol)&&!url.username&&!url.password&&url.host===host;}catch{return false;}
}
/** DOM-002R authorizes lookup only. Missing context remains fail-closed. */
export async function convertDossierAddress(address: GoogleAddressInput, context?:DossierLookupContext): Promise<DossierLookupResult> {
  if(!context)return {status:'ERROR',code:'EXTERNAL_REQUEST_NOT_AUTHORIZED',candidates:[]};
  if(!await sameOrigin())return {status:'ERROR',code:'ACCESS_DENIED',candidates:[]};
  return lookup.convert((await cookies()).get('ceipol_session')?.value,address,context);
}
export async function suggestDossierStreets(query:string,context:DossierLookupContext):Promise<{status:'RESOLVED';items:{placeId:string;name:string;description:string;source:'INEGI'}[]}|{status:'ERROR';code:string;candidates:[]}>{
  if(!await sameOrigin())return {status:'ERROR',code:'ACCESS_DENIED',candidates:[]};
  return lookup.suggest((await cookies()).get('ceipol_session')?.value,query,context);
}
export async function reverseDossierPoint(point:{latitude:number;longitude:number},context:DossierLookupContext):Promise<DossierPointAddressResult>{
  if(!await sameOrigin())return {status:'ERROR',code:'ACCESS_DENIED',candidates:[]};
  return lookup.reverse((await cookies()).get('ceipol_session')?.value,point,context);
}
export async function loadDossierAddress(_scope: string): Promise<unknown> {
  throw new Error('DOSSIER_ADDRESS_STORAGE_NOT_ACTIVATED');
}
export async function saveDossierAddress(_scope: string, _snapshot: unknown): Promise<void> {
  throw new Error('DOSSIER_ADDRESS_STORAGE_NOT_ACTIVATED');
}
