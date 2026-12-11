import 'server-only';
import index from '@/data/dcah/settlement-index-2025-01.json';

export type DossierSettlement={cvegeo:string;municipalityCode:string;name:string;settlementType?:string};
const municipality=(v:unknown):v is string=>typeof v==='string'&&/^(00[1-9]|01[01])$/.test(v);
const reference=(v:unknown,code:string):v is string=>typeof v==='string'&&/^01\d{11}$/.test(v)&&v.slice(2,5)===code;
const project=(entry:DossierSettlement):DossierSettlement=>({cvegeo:entry.cvegeo,municipalityCode:entry.municipalityCode,name:entry.name,...(entry.settlementType?{settlementType:entry.settlementType}:{})});
/** Names/codes only, from the same packaged INEGI index as the influence selector.
 * No SQL, geometries, execution scope, grants or residency verification. Callers enforce session/access. */
export function listDossierAddressSettlements(input:{municipalityCode:string;limit:number;afterCvegeo?:string}){
  if(!municipality(input.municipalityCode)||!Number.isSafeInteger(input.limit)||input.limit<1||input.limit>1000
    ||input.afterCvegeo!==undefined&&!reference(input.afterCvegeo,input.municipalityCode))throw Error('ADDRESS_CATALOG_INVALID');
  const rows=index.items.filter(entry=>entry.municipalityCode===input.municipalityCode&&(!input.afterCvegeo||entry.cvegeo>input.afterCvegeo))
    .sort((a,b)=>a.cvegeo.localeCompare(b.cvegeo));
  const items=rows.slice(0,input.limit).map(project);
  return {items,nextAfterCvegeo:rows.length>items.length?items[items.length-1].cvegeo:null,datasetVersionId:index.datasetVersionId,total:index.items.filter(entry=>entry.municipalityCode===input.municipalityCode).length};
}
export async function resolveDossierAddressSettlement(input:{cvegeo:string;municipalityCode:string}):Promise<
  {status:'RESOLVED';value:DossierSettlement}|{status:'INVALID_REFERENCE'|'NOT_FOUND'}>{
  if(!municipality(input.municipalityCode)||!reference(input.cvegeo,input.municipalityCode))return {status:'INVALID_REFERENCE'};
  const rows=index.items.filter(entry=>entry.cvegeo===input.cvegeo&&entry.municipalityCode===input.municipalityCode);
  return rows.length===1?{status:'RESOLVED',value:project(rows[0])}:{status:'NOT_FOUND'};
}
