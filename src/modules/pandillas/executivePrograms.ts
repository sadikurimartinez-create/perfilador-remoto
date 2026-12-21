import type {DiagnosticProgram} from './diagnosticPrograms';
export interface ExecutiveProgramSuggestion {id:string;name:string;institution:string;reason:string}
export interface ExecutiveProgramSuggestions {programs:ExecutiveProgramSuggestion[];catalogFingerprint:string;model:string;generatedAt:string}
export const EXECUTIVE_PROGRAM_FAILURE_CODES=['EXECUTIVE_PROGRAMS_UNAVAILABLE','EXECUTIVE_PROGRAMS_INVALID','EXECUTIVE_PROGRAMS_BILLING_BLOCKED','EXECUTIVE_PROGRAMS_CONNECTION_DENIED','EXECUTIVE_PROGRAMS_AUTH_UNAVAILABLE','EXECUTIVE_PROGRAMS_AUTH_REQUIRED','EXECUTIVE_PROGRAMS_PROVIDER_REJECTED','EXECUTIVE_PROGRAMS_TIMEOUT','EXECUTIVE_PROGRAMS_TEMPORARY_UNAVAILABLE','EXECUTIVE_PROGRAMS_CATALOG_CAPACITY'] as const;
export function executiveProgramFailureMessage(code:string):string{
 const messages:Record<string,string>={
  EXECUTIVE_PROGRAMS_BILLING_BLOCKED:'Google bloqueó la conexión de IA por facturación o saldo. Revise la cuenta de facturación de esa conexión. El registro se conserva y la ficha sigue pendiente de sus cinco programas.',
  EXECUTIVE_PROGRAMS_CONNECTION_DENIED:'Google rechazó la autorización de la conexión de IA del proyecto. Debe revisarse esa conexión antes de preparar los cinco programas; no se modificó el registro.',
  EXECUTIVE_PROGRAMS_AUTH_UNAVAILABLE:'No se pudo autenticar la conexión de IA del proyecto. No se completó la preparación de los cinco programas; el registro se conserva.',
  EXECUTIVE_PROGRAMS_AUTH_REQUIRED:'La sesión de la plataforma caducó. Vuelva a iniciar sesión y reintente la ficha; el registro guardado se conserva.',
  EXECUTIVE_PROGRAMS_PROVIDER_REJECTED:'Google rechazó la solicitud de selección de programas. Se requiere revisar la configuración de esa operación; el registro no se modificó.',
  EXECUTIVE_PROGRAMS_TIMEOUT:'La selección de los cinco programas superó el tiempo de espera. Puede reintentar la preparación; el registro se conserva.',
  EXECUTIVE_PROGRAMS_TEMPORARY_UNAVAILABLE:'El proveedor de IA está temporalmente ocupado o limitado. Reintente la preparación; la ficha conserva el requisito de cinco programas válidos.',
  EXECUTIVE_PROGRAMS_CATALOG_CAPACITY:'El catálogo excede la capacidad admitida para esta selección. Revise el catálogo de Instituciones y programas antes de preparar la ficha.',
 };
 return messages[code]??'No se completó la selección de los cinco programas con IA. La ficha no se descargará sin sus programas; puede reintentar la preparación.';
}
export function bindExecutiveProgramSuggestions(output:unknown,programs:DiagnosticProgram[]):ExecutiveProgramSuggestion[]{
 const value=output as any;
 if(!value||!Array.isArray(value.programs)||value.programs.length!==5||new Set(value.programs.map((p:any)=>p.id)).size!==5)throw Error('EXECUTIVE_PROGRAMS_INVALID');
 return value.programs.map((row:any)=>{const program=programs.find(p=>p.id===row.id);if(!program||typeof row.reason!=='string'||!row.reason.trim()||row.reason.length>500)throw Error('EXECUTIVE_PROGRAMS_INVALID');return {id:program.id,name:program.name,institution:program.institution,reason:row.reason.trim()};});
}

export const EXECUTIVE_PROGRAMS_UNAVAILABLE_NOTICE = 'Sugerencias de programas no disponibles temporalmente.';
export function executiveProgramServiceUnavailable(catalogFingerprint = '', model = 'unavailable'): ExecutiveProgramSuggestions {
  return { programs: [], catalogFingerprint, model, generatedAt: new Date().toISOString() };
}
