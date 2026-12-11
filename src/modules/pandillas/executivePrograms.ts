import type {DiagnosticProgram} from './diagnosticPrograms';
export interface ExecutiveProgramSuggestion {id:string;name:string;institution:string;reason:string}
export interface ExecutiveProgramSuggestions {programs:ExecutiveProgramSuggestion[];catalogFingerprint:string;model:string;generatedAt:string}
export function bindExecutiveProgramSuggestions(output:unknown,programs:DiagnosticProgram[]):ExecutiveProgramSuggestion[]{
 const value=output as any;
 if(!value||!Array.isArray(value.programs)||value.programs.length!==5||new Set(value.programs.map((p:any)=>p.id)).size!==5)throw Error('EXECUTIVE_PROGRAMS_INVALID');
 return value.programs.map((row:any)=>{const program=programs.find(p=>p.id===row.id);if(!program||typeof row.reason!=='string'||!row.reason.trim()||row.reason.length>500)throw Error('EXECUTIVE_PROGRAMS_INVALID');return {id:program.id,name:program.name,institution:program.institution,reason:row.reason.trim()};});
}

export const EXECUTIVE_PROGRAMS_UNAVAILABLE_NOTICE = 'Sugerencias de programas no disponibles temporalmente.';
export function executiveProgramServiceUnavailable(catalogFingerprint = '', model = 'unavailable'): ExecutiveProgramSuggestions {
  return { programs: [], catalogFingerprint, model, generatedAt: new Date().toISOString() };
}