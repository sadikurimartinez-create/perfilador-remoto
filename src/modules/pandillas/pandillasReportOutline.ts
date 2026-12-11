import type {PandillasReportPlan,ReportSourceId,ReportMapId} from './pandillasReportPlan';
interface Chapter {id:string;title:string;sources:readonly ReportSourceId[];maps:readonly ReportMapId[];conditional?:boolean}
/** Planned chapter coverage only. Final content remains the existing Document
 * Engine's responsibility, with acquired evidence, citations and human review. */
const CHAPTERS:readonly Chapter[]=[
  {id:'ficha',title:'Ficha técnica y portada',sources:[],maps:[]},
  {id:'0',title:'Encargo, alcance e hipótesis inicial',sources:[],maps:['territory','coverage']},
  {id:'1',title:'Síntesis ejecutiva',sources:[],maps:[]},
  {id:'2',title:'Caracterización de las pandillas',sources:['dossier','documents'],maps:[]},
  {id:'3',title:'Territorio y contexto sociodemográfico',sources:['scince'],maps:['territory','context']},
  {id:'4',title:'Dinámica espacial y temporal de hechos documentados',sources:['incidence','rss','google','documents'],maps:['events']},
  {id:'5',title:'Entorno urbano y actividades económicas',sources:['denue','streetview','graffiti','places'],maps:['context','graffiti']},
  {id:'6',title:'Incidencia por delitos y periodo',sources:['incidence'],maps:['incidence']},
  {id:'7',title:'Integrantes y relaciones documentadas',sources:['dossier','documents'],maps:['members']},
  {id:'8',title:'Relaciones entre pandillas',sources:['dossier','documents'],maps:[],conditional:true},
  {id:'9',title:'Hallazgos de fuentes abiertas',sources:['google','rss','x','telegram','places'],maps:['osint'],conditional:true},
  {id:'10',title:'Integración de hallazgos, hipótesis y escenarios',sources:[],maps:[]},
  {id:'11',title:'Conclusiones y limitaciones',sources:[],maps:[]},
  {id:'anexos',title:'Fuentes, mapas seleccionados y control de calidad',sources:[],maps:['coverage']},
];
/** Server catalog scope, never a client-supplied title or model instruction.
 * Integration accepts all channels; other sections accept only catalog sources. */
export function analyticalReportChapter(id:unknown) {
  return typeof id==='string'&&/^(?:[2-9]|10)$/.test(id)?CHAPTERS.find(chapter=>chapter.id===id):undefined;
}
export function plannedReportOutline(plan:PandillasReportPlan) {
  return CHAPTERS.map(chapter=>({...chapter,
    plannedSources:chapter.sources.filter(source=>plan.selectedSources.includes(source)),
    plannedMaps:chapter.maps.filter(map=>plan.selectedMaps.includes(map)),
    status:'PLANNED_NOT_GENERATED' as const}));
}
