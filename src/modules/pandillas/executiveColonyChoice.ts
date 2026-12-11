import type {GangEntity} from './pandillas.mapper';
type Entry={cvegeo:string;municipalityCode:string;name:string};
const normalize=(value:string)=>value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().replace(/^(?:col\.?|colonia|fracc\.?|fraccionamiento)\s+/i,'').replace(/\s+/g,' ').toUpperCase();
/** Nominal cartographic context only. Ambiguous names require explicit selection;
 * this does not establish an influence polygon or territorial control. */
export function executiveColonyChoice(gang:GangEntity,entries:Entry[]):Entry|undefined{
 if(gang.inegiInfluenceSelection)return entries.find(entry=>entry.cvegeo===gang.inegiInfluenceSelection!.cvegeo&&entry.municipalityCode===gang.inegiInfluenceSelection!.municipalityCode);
 const labels=[gang.zonaInfluencia,...(gang.coloniasAsociadas??[])].filter(Boolean).map(normalize);
 const matches=entries.filter(entry=>labels.includes(normalize(entry.name)));
 return matches.length===1?matches[0]:undefined;
}
