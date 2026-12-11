/** Symbols describe the role recorded in the dossier; they never infer a role. */
export const ROLE_MARKER_SYMBOLS={
  leader:{label:'Líder',path:'M 0,-8 L 2.4,-2.4 L 8,-2.4 L 3.4,1 L 5.2,6.4 L 0,3 L -5.2,6.4 L -3.4,1 L -8,-2.4 L -2.4,-2.4 Z',scale:1.8},
  deputy:{label:'Segundo al mando',path:'M -7,-5 L 0,-1 L 7,-5 L 7,-1 L 0,4 L -7,-1 Z',scale:1.8},
  enforcer:{label:'Sicario (rol registrado)',path:'M -6,0 L -2,0 M 2,0 L 6,0 M 0,-6 L 0,-2 M 0,2 L 0,6 M -4,0 A 4,4 0 1,0 4,0 A 4,4 0 1,0 -4,0',scale:2},
  scout:{label:'Halcón',path:'M -8,0 C -5,5 5,5 8,0 C 5,-5 -5,-5 -8,0 Z M -2,0 A 2,2 0 1,0 2,0 A 2,2 0 1,0 -2,0',scale:1.8},
  lookout:{label:'Vigilante',path:'M 0,-8 L 7,-5 L 6,3 L 0,8 L -6,3 L -7,-5 Z',scale:1.6},
  retail:{label:'Narcomenudista (rol registrado)',path:'M 0,-7 L 6,0 L 0,7 L -6,0 Z',scale:1.6},
  distribution:{label:'Distribuidor',path:'M -7,-7 L -1,-7 L -1,-1 L -7,-1 Z M 1,-7 L 7,-7 L 7,-1 L 1,-1 Z M -3,1 L 3,1 L 3,7 L -3,7 Z',scale:1.5},
  driver:{label:'Chofer',path:'M -8,2 L -6,-5 L 6,-5 L 8,2 L 8,6 L 4,6 L 4,4 L -4,4 L -4,6 L -8,6 Z M -4,-3 L 4,-3 L 5,0 L -5,0 Z',scale:1.5},
  recruiter:{label:'Reclutador',path:'M -4,-7 A 3,3 0 1,0 -4,-1 A 3,3 0 1,0 -4,-7 Z M -8,7 L -8,4 Q -4,-1 0,4 L 0,7 Z M 5,-2 L 5,6 M 1,2 L 9,2',scale:1.5},
  operator:{label:'Operador',path:'M 0,-8 L 7,-4 L 7,4 L 0,8 L -7,4 L -7,-4 Z M -3,0 A 3,3 0 1,0 3,0 A 3,3 0 1,0 -3,0 Z',scale:1.5},
  site:{label:'Encargado de punto',path:'M -7,7 L -7,-1 L 0,-7 L 7,-1 L 7,7 Z M -2,7 L -2,1 L 2,1 L 2,7 Z',scale:1.5},
  liaison:{label:'Enlace',path:'M -7,-1 L -1,-7 L 3,-3 L -3,3 Z M -3,3 L 3,-3 L 7,1 L 1,7 Z',scale:1.5},
  logistics:{label:'Logística',path:'M -7,-4 L 0,-8 L 7,-4 L 7,4 L 0,8 L -7,4 Z M -7,-4 L 0,0 L 7,-4 M 0,0 L 0,8',scale:1.5},
  member:{label:'Integrante',path:'M 0,0 A 4,4 0 1,0 0,-0.01 Z',scale:1.5},
  external:{label:'Colaborador externo',path:'M -7,-5 L 1,-5 L 1,-8 L 8,0 L 1,8 L 1,5 L -7,5 Z',scale:1.5},
  former:{label:'Exintegrante',path:'M -6,0 A 6,6 0 1,0 6,0 A 6,6 0 1,0 -6,0 Z M -6,6 L 6,-6',scale:1.5},
  undetermined:{label:'No determinado',path:'M -4,-4 Q -4,-8 1,-8 Q 7,-8 5,-3 L 0,1 L 0,3 M 0,6 L 0,8',scale:1.5},
  other:{label:'Otro rol registrado',path:'M -5,-5 L 5,-5 L 5,5 L -5,5 Z',scale:1.5},
} as const;
const ROLE_KEYS:Record<string,keyof typeof ROLE_MARKER_SYMBOLS>={
  lider:'leader',segundo:'deputy','segundo al mando':'deputy',sicario:'enforcer',halcon:'scout',vigilante:'lookout',
  narcomenudista:'retail',distribuidor:'distribution',chofer:'driver',reclutador:'recruiter',operador:'operator',
  'encargado de punto':'site',enlace:'liaison',logistica:'logistics',integrante:'member',
  'colaborador externo':'external',exintegrante:'former','no determinado':'undetermined',otro:'other',
};
export function documentedRoleSymbol(role?:string) {
  const normalized=(role??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().replace(/\s+/g,' ').toLowerCase();
  const key=Object.hasOwn(ROLE_KEYS,normalized)?ROLE_KEYS[normalized]:'undetermined';
  return ROLE_MARKER_SYMBOLS[key];
}
export function documentedRoleMarker(role:string|undefined,gangColor:string) {
  const symbol=documentedRoleSymbol(role);
  return {path:symbol.path,scale:symbol.scale,fillColor:gangColor,fillOpacity:1,strokeColor:'#ffffff',strokeWeight:1.5};
}
