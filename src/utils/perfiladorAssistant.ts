import {cifaEditorialSummary} from './cifaSearchScope';
export const ASSISTANT_TASKS:Record<string,string>={analizar_imagen:'Analizar la imagen aportada y transcribir únicamente texto legible',analizar_audio:'Transcribir y resumir el audio aportado sin inferir identidad ni emociones',analisis_ubicacion:'Describir la ubicación y el contexto territorial documentado',detectar_entidades:'Extraer nombres, organizaciones, lugares y objetos explícitamente mencionados',buscar_inteligencia:'Relacionar información disponible en el expediente e identificar vacíos'};
export type AssistantResult={taskId:string;summary:string;entities:string[];limitations:string[]};
export function parseAssistantResults(value:unknown,tasks:string[]):AssistantResult[]{
 const rows=(value as any)?.results;
 if(!Array.isArray(rows)||rows.length!==tasks.length)throw Error('ASSISTANT_RESULT_INVALID');
 const seen=new Set<string>();
 return rows.map((r:any)=>{
  if(!r||!tasks.includes(r.taskId)||seen.has(r.taskId)||typeof r.summary!=='string'||!r.summary.trim()||r.summary.length>12000)throw Error('ASSISTANT_RESULT_INVALID');
  seen.add(r.taskId);
  const list=(v:unknown)=>{if(!Array.isArray(v)||v.length>80||v.some(x=>typeof x!=='string'||x.length>1000))throw Error('ASSISTANT_RESULT_INVALID');return v as string[];};
  return {taskId:r.taskId,summary:r.summary.trim(),entities:list(r.entities),limitations:list(r.limitations)};
 });
}
export function reviewedAssistantLines(rows:unknown,projectId:string):string[]{
 if(!Array.isArray(rows))return [];
 return rows.filter(r=>r?.version==='PERFILADOR_ASSISTANT_V1'&&r.projectId===projectId&&r.reviewed===true&&r.reviewedBy&&r.reviewedAt&&r.provider&&Array.isArray(r.results))
  .flatMap(r=>(cifaEditorialSummary(r)?[{taskId:'buscar_inteligencia',summary:cifaEditorialSummary(r)!,entities:[],limitations:[...new Set<string>(r.cifaResult?.limitations??r.results.flatMap((x:any)=>x.limitations??[]))]}]:r.results).flatMap((result:AssistantResult)=>[
   `Asistente de Inteligencia · ${ASSISTANT_TASKS[result.taskId] || 'Análisis'} · Referencia ${r.id}. Análisis generado con IA y revisado por ${r.reviewedBy} el ${r.reviewedAt}.`,
   result.summary,...result.limitations.map(x=>'Limitación: '+x),
   'Describe únicamente el insumo y las fuentes indicadas; no acredita hechos, identidad ni responsabilidad por sí solo.'
  ]));
}
