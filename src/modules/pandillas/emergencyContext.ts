import type {IncidenceCrossRequest,IncidenceCrossResult} from './incidenceCross';
export const EMERGENCY_GROUPS=['ALL','NARCOMENUDEO','VIOLENCIA_FAMILIAR_O_PAREJA','VIOLENCIA_CONTRA_LAS_MUJERES','OTROS_REPORTES_DEL_ARCHIVO'] as const;
export type EmergencyGroup=typeof EMERGENCY_GROUPS[number];
export const EMERGENCY_GROUP_LABELS:Record<EmergencyGroup,string>={ALL:'Todos los reportes de ambas fuentes',NARCOMENUDEO:'Narcomenudeo',VIOLENCIA_FAMILIAR_O_PAREJA:'Violencia familiar o de pareja',VIOLENCIA_CONTRA_LAS_MUJERES:'Violencia contra las mujeres',OTROS_REPORTES_DEL_ARCHIVO:'Otras categorías del archivo de violencia'};
export interface EmergencyContextInput {request:IncidenceCrossRequest;group:EmergencyGroup}
export interface EmergencyContextResult extends IncidenceCrossResult {emergencyContext:{version:'EMERGENCY_CONTEXT_V1';group:EmergencyGroup;channelWeight:'EQUAL';detail:'AGGREGATE_ONLY'}}
