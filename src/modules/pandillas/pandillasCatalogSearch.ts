import type {GangEntity} from './pandillas.mapper';
export function catalogSearchText(value:string):string {
 return value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('es').replace(/\s+/g,' ').trim();
}
export function searchPandillasCatalog(gangs:GangEntity[],query:string):GangEntity[] {
 const terms=catalogSearchText(query).split(' ').filter(Boolean);
 return gangs.filter(gang=>{
  const text=catalogSearchText([gang.nombre,gang.aliasConocidos,gang.zonaInfluencia,...(gang.coloniasAsociadas??[]),gang.id].filter(Boolean).join(' '));
  return terms.every(term=>text.includes(term));
 }).sort((a,b)=>a.nombre.localeCompare(b.nombre,'es',{sensitivity:'base',numeric:true}));
}
