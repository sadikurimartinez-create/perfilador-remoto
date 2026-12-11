import 'server-only';
import { resolveInstitutionalSessionIdentity } from './institutionalSessionIdentityService';
import { authorizeInstitutionalProjectAccess } from './institutionalProjectAccessService';
import {authorizePandillasGangAccess} from './pandillasCatalogReadAccess';
import { listPandillasDcahMunicipalities } from './pandillasDcahCatalogService';
import { resolveDossierAddressSettlement,listDossierAddressSettlements } from './pandillasDossierAddressCatalog';
import { GoogleProvider, type GoogleAddressInput, type GoogleAddressResult } from '@/lib/providers/googleProvider';

export type DossierLookupContext = { projectId: string; gangId?: string; municipalityCode: string; cvegeo: string; streetId?:string };
export type DossierLookupError = { status:'ERROR'; code:'SESSION_INVALID'|'ACCESS_DENIED'|'INVALID_ADDRESS'|'TERRITORY_INVALID'|'RATE_LIMITED'|'PROVIDER_UNAVAILABLE'|'NOT_CONFIGURED'; candidates:[] };
export type DossierLookupResult = GoogleAddressResult | DossierLookupError;
export type DossierStreetResult = {status:'RESOLVED';items:{placeId:string;name:string;description:string;source:'GOOGLE_PLACES'}[]} | DossierLookupError;
export type DossierPointAddressResult={status:'RESOLVED';address:GoogleAddressInput;formattedAddress:string;municipalityCode:string;cvegeo:string|null;numberConfirmed:boolean;inegiReference?:import('@/types/inegiAddressReference').InegiAddressReference}|DossierLookupError;
type Dependencies = {
  identity: typeof resolveInstitutionalSessionIdentity;
  authorize: typeof authorizeInstitutionalProjectAccess;
  resolve: typeof resolveDossierAddressSettlement;
  geocode: (address:GoogleAddressInput)=>Promise<GoogleAddressResult>;
  request: typeof fetch; key:()=>string|undefined; now:()=>number;
};
const text=(value:unknown,max=200):value is string=>typeof value==='string'&&!!value.trim()&&value.length<=max&&!/[\x00-\x1f\x7f]/.test(value);
const object=(value:unknown):value is Record<string,unknown>=>!!value&&typeof value==='object'&&!Array.isArray(value);
const exact=(value:Record<string,unknown>,keys:string[])=>Object.keys(value).length===keys.length&&Object.keys(value).every(key=>keys.includes(key));
const normalize=(value:string)=>value.normalize('NFC').trim().replace(/\s+/g,' ').toLocaleLowerCase('es-MX');
const fail=(code:DossierLookupError['code']):DossierLookupError=>({status:'ERROR',code,candidates:[]});

/** Read-only server adapter. No member data, storage, administrative SQL or client activation. */
export function createDossierGeocodingService(overrides:Partial<Dependencies>={}) {
  const deps:Dependencies={identity:resolveInstitutionalSessionIdentity,authorize:authorizeInstitutionalProjectAccess,
    resolve:resolveDossierAddressSettlement,
    geocode:address=>new GoogleProvider().geocodeAddress(address,{externalRequestAuthorized:true,territorialState:'Aguascalientes'}),
    request:fetch,key:()=>process.env.ENABLE_GOOGLE==='false'?undefined:process.env.GOOGLE_MAPS_API_KEY,now:Date.now,...overrides};
  // Per-process, per institutional actor. Expired buckets are purged; full capacity fails closed.
  const limits=new Map<string,{start:number;count:number}>();
  async function context(session:unknown,input:unknown) {
    let actor;try{actor=await deps.identity(session);}catch{return fail('SESSION_INVALID');}
    if(!object(input)||!exact(input,input.gangId===undefined?['projectId','municipalityCode','cvegeo']:['projectId','gangId','municipalityCode','cvegeo'])||input.gangId!==undefined&&(!text(input.gangId,1500)||!/^[A-Za-z0-9_-]+$/.test(input.gangId))||!text(input.projectId,1500)
      ||!text(input.municipalityCode)||!/^(00[1-9]|01[01])$/.test(input.municipalityCode)
      ||!text(input.cvegeo)||!/^01\d{11}$/.test(input.cvegeo)||input.cvegeo.slice(2,5)!==input.municipalityCode)return fail('TERRITORY_INVALID');
    const access=await (input.gangId&&!overrides.authorize?authorizePandillasGangAccess({sessionToken:session,projectId:input.projectId,gangId:input.gangId,action:'READ'}):deps.authorize({sessionToken:session,projectId:input.projectId,action:'READ'}));
    if(!access.allowed||access.actor.institutionalUserId!==actor.institutionalUserId)return fail('ACCESS_DENIED');
    const now=deps.now();for(const [key,value] of limits)if(now-value.start>=60000)limits.delete(key);
    let bucket=limits.get(actor.institutionalUserId);
    if(!bucket){if(limits.size>=1000)return fail('RATE_LIMITED');bucket={start:now,count:0};limits.set(actor.institutionalUserId,bucket);}
    if(++bucket.count>6)return fail('RATE_LIMITED');
    const resolved=await deps.resolve({cvegeo:input.cvegeo,municipalityCode:input.municipalityCode});
    if(resolved.status!=='RESOLVED')return fail('TERRITORY_INVALID');
    const municipality=listPandillasDcahMunicipalities().find(item=>item.code===input.municipalityCode);
    if(!municipality||resolved.value.cvegeo!==input.cvegeo||resolved.value.municipalityCode!==input.municipalityCode)return fail('TERRITORY_INVALID');
    return {municipality:municipality.name,neighborhood:resolved.value.name};
  }
  async function convert(session:unknown,address:unknown,input:unknown):Promise<DossierLookupResult> {
    try {
      const territory=await context(session,input);if('status' in territory)return territory;
      if(!object(address)||!exact(address,['municipality','neighborhood','street','exteriorNumber'])
        ||Object.values(address).some(value=>!text(value))||normalize(address.municipality as string)!==normalize(territory.municipality)
        ||normalize(address.neighborhood as string)!==normalize(territory.neighborhood))return fail('INVALID_ADDRESS');
      const result=await deps.geocode({...territory,street:(address.street as string).normalize('NFC').trim(),exteriorNumber:(address.exteriorNumber as string).normalize('NFC').trim()});
      if(result.status==='ERROR')return result;
      const candidates=result.candidates.filter(candidate=>{
        const components=candidate.addressComponents;
        return components.some(item=>item.types.includes('country')&&item.shortName==='MX')
          &&components.some(item=>item.types.includes('administrative_area_level_1')&&normalize(item.longName)==='aguascalientes')
          &&components.some(item=>item.types.some(type=>['locality','administrative_area_level_2'].includes(type))&&normalize(item.longName)===normalize(territory.municipality));
      });
      return {status:!candidates.length?'NOT_FOUND':candidates.length>1?'AMBIGUOUS':candidates[0].matchType,candidates,requiresHumanReview:true};
    }catch{return fail('PROVIDER_UNAVAILABLE');}
  }
  async function suggest(session:unknown,query:unknown,input:unknown):Promise<DossierStreetResult> {
    try {
      const territory=await context(session,input);if('status' in territory)return territory;
      if(!text(query,120)||query.trim().length<3)return fail('INVALID_ADDRESS');
      const key=deps.key();if(!key)return fail('NOT_CONFIGURED');
      const url=new URL('https://maps.googleapis.com/maps/api/place/autocomplete/json');
      url.searchParams.set('input',`${query.trim()}, ${territory.neighborhood}, ${territory.municipality}, Aguascalientes, México`);
      url.searchParams.set('components','country:mx');url.searchParams.set('types','geocode');url.searchParams.set('language','es');url.searchParams.set('key',key);
      const response=await deps.request(url.toString(),{cache:'no-store',redirect:'error',signal:AbortSignal.timeout(10000)});
      if(!response.ok)return fail('PROVIDER_UNAVAILABLE');const value=await response.json();
      if(value?.status==='ZERO_RESULTS')return {status:'RESOLVED',items:[]};
      if(value?.status!=='OK'||!Array.isArray(value.predictions))return fail('PROVIDER_UNAVAILABLE');
      const items:DossierStreetResult&{status:'RESOLVED'}={status:'RESOLVED',items:[]};
      for(const item of value.predictions.slice(0,5)){
        if(!Array.isArray(item?.types)||!item.types.includes('route'))continue;
        if(!text(item.place_id)||!text(item.structured_formatting?.main_text)||!text(item.description,500))return fail('PROVIDER_UNAVAILABLE');
        if(!items.items.some(previous=>previous.placeId===item.place_id))items.items.push({placeId:item.place_id,name:item.structured_formatting.main_text,description:item.description,source:'GOOGLE_PLACES'});
      }
      return items;
    }catch{return fail('PROVIDER_UNAVAILABLE');}
  }
  async function reverse(session:unknown,point:unknown,input:unknown):Promise<DossierPointAddressResult>{
    try{
      const territory=await context(session,input);if('status' in territory)return territory;
      if(!object(point)||!exact(point,['latitude','longitude'])||typeof point.latitude!=='number'||!Number.isFinite(point.latitude)||point.latitude<21||point.latitude>22.8||typeof point.longitude!=='number'||!Number.isFinite(point.longitude)||point.longitude< -103.2||point.longitude> -101.5)return fail('INVALID_ADDRESS');
      const key=deps.key();if(!key)return fail('NOT_CONFIGURED');const url=new URL('https://maps.googleapis.com/maps/api/geocode/json');
      url.searchParams.set('latlng',`${point.latitude},${point.longitude}`);url.searchParams.set('language','es');url.searchParams.set('key',key);
      const response=await deps.request(url.toString(),{cache:'no-store',redirect:'error',signal:AbortSignal.timeout(10000)});if(!response.ok)return fail('PROVIDER_UNAVAILABLE');const body=await response.json();if(body?.status!=='OK'||!Array.isArray(body.results))return fail('PROVIDER_UNAVAILABLE');
      for(const row of body.results.slice(0,10)){
        if(!Array.isArray(row?.address_components)||!text(row.formatted_address,1000))continue;
        const components=row.address_components.filter((c:any)=>Array.isArray(c?.types)&&text(c.long_name)&&typeof c.short_name==='string');
        const component=(types:string[])=>components.find((c:any)=>types.some(t=>c.types.includes(t)));
        if(component(['country'])?.short_name!=='MX'||normalize(component(['administrative_area_level_1'])?.long_name??'')!=='aguascalientes')continue;
        const municipalities=listPandillasDcahMunicipalities();const municipal=['administrative_area_level_2','locality'].map(type=>municipalities.find(m=>components.some((c:any)=>c.types.includes(type)&&normalize(c.long_name).replace(/^municipio de /,'')===normalize(m.name)))).find(Boolean);
        const street=component(['route'])?.long_name;if(!municipal||!text(street))continue;
        const neighborhood=component(['neighborhood','sublocality_level_1','sublocality'])?.long_name??'',exteriorNumber=component(['street_number'])?.long_name??'';
        const page=listDossierAddressSettlements({municipalityCode:municipal.code,limit:1000});const extra=page.nextAfterCvegeo?listDossierAddressSettlements({municipalityCode:municipal.code,limit:1000,afterCvegeo:page.nextAfterCvegeo}).items:[];
        const matches=[...page.items,...extra].filter(s=>normalize(s.name)===normalize(neighborhood));
        // Missing street numbers are left empty; never reuse the old number.
        return {status:'RESOLVED',address:{municipality:municipal.name,neighborhood:matches.length===1?matches[0].name:neighborhood,street,exteriorNumber},formattedAddress:row.formatted_address,municipalityCode:municipal.code,cvegeo:matches.length===1?matches[0].cvegeo:null,numberConfirmed:!!exteriorNumber};
      }
      return fail('PROVIDER_UNAVAILABLE');
    }catch{return fail('PROVIDER_UNAVAILABLE');}
  }
  return {convert,suggest,reverse};
}
