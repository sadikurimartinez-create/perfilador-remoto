export interface DiagnosticProgram {id:string;institution:string;name:string;actions:string;population:string;startsOn:string;endsOn:string;active:boolean}
export interface DiagnosticProgramCatalog {version:'DIAGNOSTIC_PROGRAM_CATALOG_V1';revision:number;updatedAt:string;institutions?:string[];programs:DiagnosticProgram[]}
export interface DiagnosticProgramSelection {version:'DIAGNOSTIC_PROGRAM_SELECTION_V1';revision:number;catalogRevision:number;selectedAt:string;enabled:boolean;programs:DiagnosticProgram[]}
const day=(s:string)=>s===''||/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s+'T00:00:00Z'))&&new Date(s+'T00:00:00Z').toISOString().slice(0,10)===s;
export function validateDiagnosticPrograms(value:unknown):DiagnosticProgram[]{
 if(!Array.isArray(value)||value.length>100)throw Error('PROGRAMS_INVALID');
 const keys='actions,active,endsOn,id,institution,name,population,startsOn';
 const programs=value.map(p=>{
  if(!p||typeof p!=='object'||Object.keys(p).sort().join()!==keys||typeof p.id!=='string'||!/^[A-Za-z0-9_-]{1,100}$/.test(p.id)||typeof p.active!=='boolean')throw Error('PROGRAMS_INVALID');
  for(const [key,max,required] of [['institution',200,true],['name',200,true],['actions',2000,true],['population',500,false],['startsOn',10,false],['endsOn',10,false]] as const){if(typeof p[key]!=='string'||p[key].length>max||required&&!p[key].trim()||/[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(p[key]))throw Error('PROGRAMS_INVALID');}
  if(!day(p.startsOn)||!day(p.endsOn)||p.startsOn&&p.endsOn&&p.startsOn>p.endsOn)throw Error('PROGRAMS_INVALID');
  return {...p,institution:p.institution.trim(),name:p.name.trim(),actions:p.actions.trim(),population:p.population.trim()} as DiagnosticProgram;
 });
 if(new Set(programs.map(p=>p.id)).size!==programs.length)throw Error('PROGRAMS_INVALID');
 return programs;
}
export function programAvailable(p:DiagnosticProgram,on:string){return p.active&&(!p.startsOn||p.startsOn<=on)&&(!p.endsOn||p.endsOn>=on);}
export function programSelectionDay(at:string){return new Date(at).toLocaleDateString('en-CA',{timeZone:'America/Mexico_City'});}
export function validProgramSelection(value:unknown):value is DiagnosticProgramSelection{
 const v=value as DiagnosticProgramSelection;
 try{return !!v&&v.version==='DIAGNOSTIC_PROGRAM_SELECTION_V1'&&Number.isSafeInteger(v.revision)&&v.revision>0&&Number.isSafeInteger(v.catalogRevision)&&v.catalogRevision>=0&&typeof v.enabled==='boolean'&&typeof v.selectedAt==='string'&&Number.isFinite(Date.parse(v.selectedAt))&&validateDiagnosticPrograms(v.programs).length===v.programs.length&&(!v.enabled?v.programs.length===0:v.programs.length>0&&v.programs.every(p=>programAvailable(p,programSelectionDay(v.selectedAt))));}catch{return false;}
}
