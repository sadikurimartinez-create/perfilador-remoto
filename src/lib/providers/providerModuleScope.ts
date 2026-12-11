export type ProviderModuleScope = 'all' | 'perfil' | 'pandillas' | 'inundaciones';

export const FLOOD_ONLY_PROVIDER_IDS = ['cenapred','conagua','hydro_fusion','tomorrow_io','inegi_wms'] as const;

export function providerBelongsToModule(id:string,scope:ProviderModuleScope):boolean {
  return scope!=='perfil'||!(FLOOD_ONLY_PROVIDER_IDS as readonly string[]).includes(id);
}

export function parseProviderModuleScope(value:string|null):ProviderModuleScope|null {
  if(value===null)return 'all';
  if(value==='perfilador')return 'perfil';
  return ['all','perfil','pandillas','inundaciones'].includes(value)?value as ProviderModuleScope:null;
}
