import type {DossierLookupContext} from '@/services/pandillasDossierGeocodingService';
export async function readDossierStreets(context:DossierLookupContext,signal?:AbortSignal){
 const query=new URLSearchParams({projectId:context.projectId,...(context.gangId?{gangId:context.gangId}:{}),municipalityCode:context.municipalityCode,cvegeo:context.cvegeo});
 const response=await fetch('/api/pandillas/dossier/streets?'+query,{credentials:'same-origin',cache:'no-store',signal});
 const value=await response.json();
 if(!response.ok){return {status:'ERROR' as const,code:response.status===401?'SESSION_INVALID':response.status===403?'ACCESS_DENIED':response.status===429?'RATE_LIMITED':'PROVIDER_UNAVAILABLE'};}
 if(value.status!=='RESOLVED'||!Array.isArray(value.items)||value.items.length>10000||value.items.some((item:any)=>typeof item.name!=='string'||!item.name.trim()||!/^\d{4}-\d{1,12}$/.test(item.placeId)||item.source!=='INEGI'))throw Error('INEGI_STREETS_INVALID');
 return {status:'RESOLVED' as const,items:value.items as Array<{placeId:string;name:string;description:string;source:'INEGI'}>};
}
