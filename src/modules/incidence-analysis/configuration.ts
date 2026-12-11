export const MINING_MODULE_NAME='Minería y Análisis de la Información';
export const MINING_PREPARATION_VERSION='MINING_INFORMATION_V2' as const;
export const MINING_REPORT_SECTIONS=['Carátula','Control documental','Índice','Resumen ejecutivo','Objetivo y preguntas de análisis','Alcance y fuentes','Metodología','Resultados y hallazgos','Proyecciones o escenarios','Conclusiones','Referencias y fuentes','Anexos'] as const;
export const MINING_CELL_SIZES=[250,500,1000,2000] as const;
export type MiningSettings={cellMeters:250|500|1000|2000;forecast:boolean;horizonMonths:number};
export type InstitutionalSettings={institution:string;area:string;author:string;reviewer:string;classification:string;title:string};
export const defaultMiningSettings=():MiningSettings=>({cellMeters:1000,forecast:true,horizonMonths:3});
export const defaultInstitutionalSettings=():InstitutionalSettings=>({institution:'Centro de Estudios en Seguridad Pública y Política Criminal',area:'',author:'',reviewer:'',classification:'Por determinar por el área responsable',title:'Informe de minería y análisis de la información'});
