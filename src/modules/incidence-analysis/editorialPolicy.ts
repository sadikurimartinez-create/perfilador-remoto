/** General editorial rules apply to new plans and the presentation of legacy plans. */
export const MINING_GENERAL_RULES_VERSION='MINING_EDITORIAL_GENERAL_V1';
export const MINING_GENERAL_RULES=[
 'REGLA GENERAL: Pandillas contiene información georreferenciada e individualizada, además de catálogos, geometrías y relaciones. Nunca afirmes que la plataforma carece de identidades, integrantes, domicilios o georreferencias porque una consulta o proyección no los incluya.',
 'Distingue expresamente la capacidad de la plataforma de los campos consultados, autorizados e incorporados a este expediente. Una limitación del adaptador, de permisos o de la consulta no equivale a inexistencia del dato en Pandillas. No prometas cruces individuales o geométricos que la ejecución no implementa.',
 'El resumen de actuación contiene únicamente la propuesta de informe, fuentes y anexos y los impedimentos concretos que cambian esa entrega. No añadas allí advertencias genéricas sobre que 911 son llamadas, presunciones o no son denuncias o delitos comprobados, ni las repitas en Antes de confirmar la entrega.',
 'La naturaleza presuntiva del 911 y las reglas de interpretación se explican una sola vez en la metodología del informe. Analiza recurrencia, convergencias, evolución y escenarios desde esos datos; expresa las inferencias en términos probabilísticos sustentados y distingue los hechos registrados de las hipótesis.',
 'Las probabilidades numéricas requieren un evento definido, una base de cálculo y validación apropiada. Si solo hay intervalos orientativos o escenarios exploratorios, identifícalos con precisión; nunca inventes porcentajes, certeza individual o márgenes uniformes.'
].join('\n');
const fold=(value:string)=>value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
export function isRoutine911Notice(value:string){
 const s=fold(value);
 return s.split(/[.!?;\n]+/).some(part=>/911/.test(part)&&/(llamad|reporte|registro|presunci)/.test(part)&&/(no (?:equival|constituy|represent)|(?:no son|no se consideran|no acreditan|no prueban).*(?:delitos|denuncias)|presunciones y no aseveraciones)/.test(part));
}
export function isFalsePandillasAbsence(value:string){
 const s=fold(value);
 return s.split(/[.!?;\n]+/).some(part=>/pandillas/.test(part)&&/(?:no (?:contiene|tiene|cuenta con|dispone de)|carece de|inexistencia de)/.test(part)&&/(identidad|identidades|padron|domicilio|datos? individual|informacion individual|informacion georreferenci|georreferencias)/.test(part));
}
export function scopeLegacyPandillasLimitation(value:string){
 const s=fold(value);
 return /no contiene identidades ni domicilios de integrantes/.test(s)
  ?value.replace(/No contiene identidades ni domicilios de integrantes\.?/i,'La consulta de este expediente selecciona datos grupales; esta selección no describe la totalidad de la información individualizada y georreferenciada existente en Pandillas.')
  :value;
}
export function presentActuationText(value:string){
 return value.split('\n').map(line=>line.split(/(?<=[.!?])\s+(?=[A-ZÁÉÍÓÚÜÑ•])/u).map(sentence=>{
  if(isFalsePandillasAbsence(sentence))return 'Pandillas dispone de información georreferenciada e individualizada; este análisis utiliza los campos autorizados incorporados al expediente.';
  return isRoutine911Notice(sentence)?'':sentence;
 }).filter(Boolean).join(' ')).filter(line=>line.trim()).join('\n').replace(/Antes de confirmar la entrega:\s*$/i,'').trim();
}
