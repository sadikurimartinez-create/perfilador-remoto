import type {IncidenceBucket} from '@/modules/pandillas/incidenceCross';
export const INSTITUTIONAL_INCIDENCE_CHANNELS = ['INCIDENCE','NARCOMENUDEO','VIOLENCIA_FAMILIAR_O_PAREJA'] as const;
export type InstitutionalIncidenceChannel = typeof INSTITUTIONAL_INCIDENCE_CHANNELS[number];
export const INSTITUTIONAL_INCIDENCE_LABELS: Record<InstitutionalIncidenceChannel,string> = {
  INCIDENCE:'Incidencia — reportes de fuente', NARCOMENUDEO:'Narcomenudeo — reportes',
  VIOLENCIA_FAMILIAR_O_PAREJA:'Violencia familiar o de pareja — reportes',
};
export interface InstitutionalIncidenceSummary {
  selectedTemporal?:import('@/utils/selectedIncidenceTemporal').SelectedIncidenceTemporal;
  channel: InstitutionalIncidenceChannel; status:'SUCCESS'|'EMPTY'|'UNAVAILABLE'; total:number|null;
  byOffence:IncidenceBucket[]; byDate:IncidenceBucket[];
  datasets:{id:string;name:string;version:string;start:string;end:string;sourceOrganization?:string|null;coverageStatus?:string|null}[];
  sourceRevision:string|null;
}
export interface PerfiladorInstitutionalIncidenceResult {
  version:'SHARED_INSTITUTIONAL_INCIDENCE_V1'; projectId:string; geographyId:string; geographyFingerprint:string;
  from:string; to:string; radiusMeters:number; queriedAt:string; channels:InstitutionalIncidenceSummary[];
  analysisArea?:{policy:string;center:{lat:number;lng:number};radiusMeters:number;sourceGeographyId:string;sourceGeographyType:'INDIVIDUAL'|'CORRIDOR'|'POLYGON'};
  detail:'AGGREGATE_ONLY'; attribution:'NOT_PERFORMED';
  acquisitionPolicy?:'PERFILADOR_ALL_TIME_CRIMES_V1';
  temporalScope?:'ALL_AVAILABLE';
  selectedCategories?:import('@/utils/perfiladorCrimeSelection').PerfiladorCrimeCategory[];
  temporalDistribution?:'NOT_PROJECTED_ALL_TIME'|'SELECTED_TEMPORAL_AGGREGATES_V2';
}
