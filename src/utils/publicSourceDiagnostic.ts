export interface PublicSourceResult {source:string;status:string;records:number;durationMs:number;code?:string;httpStatus?:number;feeds?:Array<{id:string;name?:string;status:string;records:number;code?:string}>}
export interface PublicSourceReport {checkedAt:string;scope:string;results:PublicSourceResult[]}
export function publicSourceStatusLabel(status:string,records?:number):string {
  if(records===0&&['ACQUIRED','SUCCESS'].includes(status))return 'Sin resultados';
  return ({ACQUIRED:'Datos obtenidos',SUCCESS:'Datos obtenidos',PARTIAL:'Cobertura parcial',NO_DATA:'Sin resultados',EMPTY:'Sin resultados',FAILED:'No disponible',NOT_CONFIGURED:'Sin configurar'} as Record<string,string>)[status]??'Sin verificar';
}
export function publicSourceFailureLabel(code?:string):string {
  if(!code)return '';
  if(/429|RATE_LIMITED/.test(code))return 'Límite temporal de consultas';
  if(/403|ACCESS_RESTRICTED/.test(code))return 'Acceso restringido por la fuente';
  if(/TIMEOUT|TIME_LIMIT/.test(code))return 'La fuente no respondió a tiempo';
  if(code==='RSS_PUBLISHER_DOMAIN_CHANGED')return 'El dominio del feed cambió de propietario o destino';
  if(code==='RSS_PUBLISHER_FEED_UNAVAILABLE')return 'El editor ya no ofrece este feed en la dirección registrada';
  if(code==='GDELT_GEO_ENDPOINT_UNAVAILABLE')return 'El servicio geográfico devolvió una dirección no disponible';
  return code;
}
