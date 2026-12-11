import type {DiagnosticProgram} from './diagnosticPrograms';
import {bindExecutiveProgramSuggestions} from './executivePrograms';
/** Short references are local to this request. Canonical program identities and
 * all registered names, institutions and objectives remain unchanged. */
export function executiveProgramAiCatalog(programs:DiagnosticProgram[]){
 if(programs.length<5||programs.length>1000||new Set(programs.map(p=>p.id)).size!==programs.length)throw Error('EXECUTIVE_PROGRAMS_INVALID');
 const rows=programs.map((program,index)=>({...program,id:'P'+index})),byAlias=new Map(rows.map((row,index)=>[row.id,programs[index]]));
 return {rows,bind(output:unknown){const value=output as any;if(!value||!Array.isArray(value.programs)||value.programs.length!==5)throw Error('EXECUTIVE_PROGRAMS_INVALID');return bindExecutiveProgramSuggestions({programs:value.programs.map((row:any)=>{const program=byAlias.get(row?.id);if(!program)throw Error('EXECUTIVE_PROGRAMS_INVALID');return {id:program.id,reason:row.reason};})},programs);}};
}
