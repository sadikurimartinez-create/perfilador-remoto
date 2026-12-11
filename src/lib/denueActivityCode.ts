/** Buscar exposes CLEE, not necessarily Codigo_act. INEGI CLEE begins with
 * state (2), municipality (3), SCIAN class (6). Accept only documented key shapes.
 * https://www.inegi.org.mx/servicios/api_denue.html
 */
export function denueActivityCode(raw:Record<string,unknown>):string|null {
 const fields=Object.fromEntries(Object.entries(raw).map(([key,value])=>[key.toLowerCase(),value]));
 const explicit=[fields.codigo_act,fields.codigo_actividad,fields.codigo_clase_actividad,fields.codigo_scian]
  .filter(value=>value!==undefined&&value!==null&&String(value).trim()!=='').map(value=>String(value).trim());
 if(explicit.some(value=>!/^\d{6}$/.test(value))||new Set(explicit).size>1)return null;
 const clee=typeof fields.clee==='string'?fields.clee.trim():'';
 const embedded=/^(?:0[1-9]|[12]\d|3[0-2])\d{15}(?:\d{9}[UMS]\d)?$/.test(clee)?clee.slice(5,11):null;
 if(explicit.length&&embedded&&explicit[0]!==embedded)return null;
 return explicit[0]??embedded;
}
