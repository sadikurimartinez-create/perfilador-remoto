'use server';
import {readInstitutionalCollection} from './institutionalCollectionActions';
/** Existing session/READ filtering; choosing a destination never grants WRITE. */
export async function listPandillasReportProjects(){
 const projects=await readInstitutionalCollection('projects');
 return projects.filter(p=>p.estado!=='ARCHIVADO'&&p.status!=='ARCHIVADO').map(p=>({id:String(p.id),name:typeof p.nombre==='string'?p.nombre.slice(0,300):'Expediente sin nombre'}));
}
