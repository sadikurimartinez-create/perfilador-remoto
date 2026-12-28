/** Shared order for every Perfilador project. These steps reuse existing engines. */
export const PERFILADOR_FLOW_STEPS=[
 {id:'geography',label:'Imágenes de la geografía'},
 {id:'clock',label:'Reloj'},
 {id:'capture',label:'Captura de evidencias adicionales'},
 {id:'album',label:'Álbum fotográfico y contextualización'},
 {id:'objective',label:'Objetivo del análisis'},
 {id:'scince',label:'Barrido SCINCE — INEGI'},
 {id:'denue',label:'Revisión de establecimientos DENUE'},
 {id:'map',label:'Mapa del expediente'},
 {id:'multimodal',label:'Búsqueda multimodal'},
 {id:'incidence',label:'Incidencia delictiva'},
 {id:'gangs',label:'Cruce con Pandillas'},
 {id:'cifa',label:'CIFA — Fuentes abiertas'},
 {id:'report',label:'Informe institucional'},
 {id:'saved',label:'Dictámenes oficiales guardados'},
] as const;
export type PerfiladorFlowStep=typeof PERFILADOR_FLOW_STEPS[number]['id'];
export const PERFILADOR_FLOW_AREAS=[
 {id:'planning',label:'Planeación: geografía y objetivo',steps:['geography','objective']},
 {id:'evidence',label:'Recopilación y evidencias',steps:['clock','capture','album']},
 {id:'sources',label:'Fuentes y análisis',steps:['scince','denue','map','multimodal','incidence','gangs','cifa']},
 {id:'delivery',label:'Informe y difusión',steps:['report','saved']},
] as const;
/** Logical intelligence stages are distinct from the preserved source-order
 * identifiers used by historical snapshots and workflow receipts. */
export const PERFILADOR_INTELLIGENCE_STAGES=[
 {id:'PLANEACION',label:'Planeación',modules:['geography','objective']},
 {id:'RECOPILACION',label:'Recopilación',modules:['clock','capture','album','scince','denue','map','multimodal','incidence','gangs','cifa']},
 {id:'EXPLOTACION',label:'Explotación',automatic:true},
 {id:'ANALISIS',label:'Análisis',automatic:true},
 {id:'DISENO',label:'Diseño',automatic:true},
 {id:'DIFUSION',label:'Difusión',requiresAuthorizedRecipient:true},
] as const;
const titles:Record<string,PerfiladorFlowStep>={
 'Imágenes de la geografía y Reloj':'geography','Capturar y agregar fotografías':'capture',
 'Evidencia adicional':'capture','Hipótesis del expediente':'objective','Objetivo del Análisis':'objective','Contexto territorial INEGI':'scince',
 'Barrido StreetView':'report','Establecimientos INEGI DENUE':'denue','Mapa del expediente':'map','Fuentes abiertas CIFA':'cifa',
};
export const workflowStepForTitle=(title:string):PerfiladorFlowStep|undefined=>titles[title];
export function precedingPerfiladorSteps(step:PerfiladorFlowStep):PerfiladorFlowStep[]{
 const index=PERFILADOR_FLOW_STEPS.findIndex(item=>item.id===step);
 if(index<0)throw Error('PERFILADOR_FLOW_STEP_INVALID');
 return PERFILADOR_FLOW_STEPS.slice(0,index).map(item=>item.id);
}

export function registeredSweepProgress(rows:readonly {status?:unknown}[]){
 const registered=rows.length,resolved=rows.filter(row=>row?.status==="Integrado"||row?.status==="Rechazado").length;
 return {registered,resolved,percent:registered?Math.round(resolved/registered*100):0};
}
