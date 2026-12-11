import 'server-only';
import {getInstitutionalAdminDb} from '@/lib/firebaseAdmin';
import {authorizeInstitutionalProjectAccess} from './institutionalProjectAccessService';
import {createPolygonDiagnosticService} from './pandillasPolygonDiagnosticService';
import {diagnosticId} from '@/modules/pandillas/polygonDiagnostic';
import {validateDiagnosticPrograms,programAvailable,programSelectionDay,validProgramSelection,type DiagnosticProgramCatalog,type DiagnosticProgramSelection} from '@/modules/pandillas/diagnosticPrograms';
export function createDiagnosticProgramService(overrides:Partial<{database:typeof getInstitutionalAdminDb;authorize:typeof authorizeInstitutionalProjectAccess;base:ReturnType<typeof createPolygonDiagnosticService>;now:()=>string}>={}){
 const d={database:getInstitutionalAdminDb,authorize:authorizeInstitutionalProjectAccess,base:createPolygonDiagnosticService(),now:()=>new Date().toISOString(),...overrides};
 function storedPrograms(value:unknown){try{return validateDiagnosticPrograms(value??[]);}catch{throw Error('PROGRAMS_CATALOG_INVALID');}}
 async function scope(token:unknown,p:string,id:string,write:boolean){
  if(!diagnosticId(p)||!diagnosticId(id))throw Error('PROGRAMS_INVALID');
  const report=await d.base.read(token,p,id);let actor:any;
  for(const action of (write?['READ','WRITE','GENERATE_REPORT']:['READ']) as Array<'READ'|'WRITE'|'GENERATE_REPORT'>){const a=await d.authorize({sessionToken:token,projectId:p,action});if(!a.allowed||a.projectId!==p||actor&&JSON.stringify(a.actor)!==JSON.stringify(actor))throw Error('POLYGON_DIAGNOSTIC_DENIED');actor=a.actor;}
  return {report,actor,catalog:d.database().doc(`projects/${p}/pandillasProgramCatalog/current`),parent:d.database().doc(`projects/${p}/pandillasPolygonDiagnostics/${id}`)};
 }
 return {
  async read(token:unknown,p:string,id:string){const s=await scope(token,p,id,false),stored=(await s.catalog.get()).data(),catalog:DiagnosticProgramCatalog=stored?{version:'DIAGNOSTIC_PROGRAM_CATALOG_V1',revision:stored.revision,updatedAt:stored.updatedAt,institutions:Array.isArray(stored.institutions)?stored.institutions:[],programs:storedPrograms(stored.programs)}:{version:'DIAGNOSTIC_PROGRAM_CATALOG_V1',revision:0,updatedAt:'',programs:[]};await scope(token,p,id,false);return {catalog,selection:s.report.programSelection??null};},
  async execute(token:unknown,p:string,id:string,input:any){
   const s=await scope(token,p,id,true);if(!input||!Number.isSafeInteger(input.expectedRevision)||input.expectedRevision<0)throw Error('PROGRAMS_INVALID');
   if(input.operation==='CATALOG'){
    if(Object.keys(input).sort().join()!=='expectedRevision,operation,programs')throw Error('PROGRAMS_INVALID');const programs=validateDiagnosticPrograms(input.programs);await scope(token,p,id,true);
    await d.database().runTransaction(async tx=>{const current=(await tx.get(s.catalog)).data();if((current?.revision??0)!==input.expectedRevision)throw Error('PROGRAMS_CONFLICT');const value={version:'DIAGNOSTIC_PROGRAM_CATALOG_V1',revision:input.expectedRevision+1,updatedAt:d.now(),actorId:s.actor.institutionalUserId,...(Array.isArray(current?.institutions)?{institutions:current.institutions}:{}),programs};tx.set(s.catalog,value);tx.create(s.catalog.collection('history').doc(String(value.revision)),value);});
   }else if(input.operation==='SELECT'){
    if(Object.keys(input).sort().join()!=='catalogRevision,enabled,expectedRevision,operation,programIds'||typeof input.enabled!=='boolean'||!Number.isSafeInteger(input.catalogRevision)||!Array.isArray(input.programIds)||input.programIds.length>20||new Set(input.programIds).size!==input.programIds.length||input.programIds.some((x:unknown)=>typeof x!=='string')||!input.enabled&&input.programIds.length||input.enabled&&!input.programIds.length)throw Error('PROGRAMS_INVALID');
    await scope(token,p,id,true);
    await d.database().runTransaction(async tx=>{const catalog=(await tx.get(s.catalog)).data(),parent=(await tx.get(s.parent)).data();if(parent?.status!=='READY'||(parent.programSelection?.revision??0)!==input.expectedRevision||(catalog?.revision??0)!==input.catalogRevision)throw Error('PROGRAMS_CONFLICT');
     const programs=validateDiagnosticPrograms(catalog?.programs??[]).filter(x=>input.programIds.includes(x.id)),selectedAt=d.now();if(programs.length!==input.programIds.length||programs.some(x=>!programAvailable(x,programSelectionDay(selectedAt))))throw Error('PROGRAMS_UNAVAILABLE');
     const selection:DiagnosticProgramSelection={version:'DIAGNOSTIC_PROGRAM_SELECTION_V1',revision:input.expectedRevision+1,catalogRevision:input.catalogRevision,selectedAt,enabled:input.enabled,programs};if(!validProgramSelection(selection))throw Error('PROGRAMS_INVALID');
     tx.update(s.parent,{programSelection:selection});tx.create(s.parent.collection('programSelections').doc(String(selection.revision)),{...selection,actorId:s.actor.institutionalUserId});
    });
   }else throw Error('PROGRAMS_INVALID');
   return this.read(token,p,id);
  }
 };
}
