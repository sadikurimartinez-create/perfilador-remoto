/** Temporary operational suspension. Historical reviewed evidence is retained. */
export const PERFILADOR_STREET_VIEW_SWEEP_ENABLED = false;
export const PERFILADOR_STREET_VIEW_SUSPENSION_MESSAGE = 'Barrido Vial suspendido temporalmente. No es necesario ejecutarlo para generar informes.';
export function isPerfiladorVialSweep(value:any):boolean {
 if(value?.perfiladorResult?.kind==='STREET_VIEW')return true;
 const engine=typeof value?.engine==='string'?value.engine.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase():'';
 return /barrido\s+vial/.test(engine);
}
