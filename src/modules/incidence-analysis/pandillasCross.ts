import type {SourceSnapshot} from './executionTypes';
import type {PandillasReference} from './pandillasTypes';
import {normalizeLabel} from './eventAttributes';
export const nominalPandillasLimitation='Coincidencia nominal entre el área capturada en reportes y colonias declaradas en el catálogo actual. No acredita la ubicación exacta del hecho, vigencia histórica, control territorial ni participación de una pandilla. No se imputan registros a personas.';
export function nominalPandillasCross(reference:PandillasReference|undefined,sources:SourceSnapshot[]){
 if(!reference)return [];
 const areas=new Map<string,{groups:Set<string>;municipalities:Set<string>}>();
 for(const g of reference.groups)for(const area of g.areas){const key=normalizeLabel(area);if(!key)continue;const item=areas.get(key)||{groups:new Set<string>(),municipalities:new Set<string>()};item.groups.add(g.key);g.municipalities.forEach(m=>item.municipalities.add(normalizeLabel(m)));areas.set(key,item);}
 return sources.filter(s=>s.role==='EVENTS'&&s.origin!=='PLATFORM'&&!s.duplicateOf).flatMap(s=>{
  const count=new Map<string,number>();for(const row of s.rows){const area=normalizeLabel(row.area),item=areas.get(area);if(!item)continue;if(row.municipality&&item.municipalities.size&&!item.municipalities.has(normalizeLabel(row.municipality)))continue;count.set(area,(count.get(area)||0)+1);}
  return [...count].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0])).map(([area,events])=>({sourceId:s.id,area,events,groups:areas.get(area)!.groups.size,municipalityCheck:'Coincidencia de municipio cuando ambos catálogos lo declaran; revisar ambigüedad en los demás casos.'}));
 });
}
