import 'server-only';
import {listPandillasReportProjects} from '@/lib/pandillasReportProjectActions';
import {authorizeInstitutionalProjectAccess} from './institutionalProjectAccessService';
import {createPolygonDiagnosticService} from './pandillasPolygonDiagnosticService';
import type {InstitutionalActor,ProjectAccessAction} from '@/types/institutionalProjectAccess';
/** Read-only destination resolution; it never creates projects or grants permissions. */
export function createPolygonReportLibraryService(overrides:Partial<{projects:typeof listPandillasReportProjects;authorize:typeof authorizeInstitutionalProjectAccess;base:ReturnType<typeof createPolygonDiagnosticService>}>={}){
 const d={projects:listPandillasReportProjects,authorize:authorizeInstitutionalProjectAccess,base:createPolygonDiagnosticService(),...overrides};
 async function grant(token:unknown,id:string,actions:ProjectAccessAction[],expected?:InstitutionalActor){
  let actor=expected;
  for(const action of actions){const value=await d.authorize({sessionToken:token,projectId:id,action});
   if(!value.allowed||value.projectId!==id)return null;
   if(actor&&(actor.institutionalUserId!==value.actor.institutionalUserId||actor.username!==value.actor.username||actor.role!==value.actor.role))throw Error('POLYGON_DIAGNOSTIC_DENIED');
   actor=value.actor;
  }return actor!;
 }
 return {async destination(token:unknown){
  const projects=await d.projects(),preferred=process.env.PANDILLAS_DIAGNOSTIC_PROJECT_ID;
  const ordered=preferred?[...projects.filter(p=>p.id===preferred),...projects.filter(p=>p.id!==preferred)]:projects;
  for(const project of ordered){const actor=await grant(token,project.id,['READ','WRITE','GENERATE_REPORT','ANALYZE_SCINCE']);
   if(actor&&await grant(token,project.id,['READ','WRITE','GENERATE_REPORT','ANALYZE_SCINCE'],actor))return {projectId:project.id};
  }throw Error('POLYGON_DIAGNOSTIC_DENIED');
 },async history(token:unknown){
  const result:Array<{projectId:string;id:string;name:string;createdAt:string;status:string}>=[],used:string[]=[];
  let actor:InstitutionalActor|undefined;
  for(const project of await d.projects()){
   const granted=await grant(token,project.id,['READ'],actor);if(!granted)continue;actor=granted;
   const items=await d.base.list(token,project.id);result.push(...items.map(item=>({...item,projectId:project.id})));used.push(project.id);
  }
  for(const id of used)if(!await grant(token,id,['READ'],actor))throw Error('POLYGON_DIAGNOSTIC_DENIED');
  return result.sort((a,b)=>b.createdAt.localeCompare(a.createdAt)||a.id.localeCompare(b.id));
 }};
}
