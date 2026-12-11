import 'server-only';
import {getInstitutionalAdminDb} from '@/lib/firebaseAdmin';
import {authorizeInstitutionalProjectAccess} from './institutionalProjectAccessService';
import {reportContextId} from '@/modules/pandillas/pandillasReportDraftContract';
import {parseReportIdentity} from '@/modules/pandillas/pandillasReportIdentity';
export function createPandillasReportLibraryService(overrides:Partial<{database:typeof getInstitutionalAdminDb;authorize:typeof authorizeInstitutionalProjectAccess}>={}){
 const deps={database:getInstitutionalAdminDb,authorize:authorizeInstitutionalProjectAccess,...overrides};
 return {async list(token:unknown,projectIds:string[]){
  if(!Array.isArray(projectIds)||projectIds.length>200||new Set(projectIds).size!==projectIds.length||projectIds.some(id=>!reportContextId(id)))throw Error('REPORT_LIBRARY_INVALID');
  const reports:Array<{projectId:string;id:string;folio:string;createdAt:string;sequence:number}>=[];let actor:string|undefined;
  for(const projectId of projectIds){
   const grant=await deps.authorize({sessionToken:token,projectId,action:'READ'});
   if(!grant.allowed||grant.projectId!==projectId||actor&&grant.actor.institutionalUserId!==actor)throw Error('REPORT_LIBRARY_DENIED');actor=grant.actor.institutionalUserId;
   const rows=await deps.database().collection(`projects/${projectId}/pandillasReportRegistrations`).where('ownerUserId','==',actor).limit(201).get();
   if(rows.docs.length>200||reports.length+rows.docs.length>1000)throw Error('REPORT_LIBRARY_CAPACITY');
   for(const row of rows.docs){const r=row.data();if(r.ownerUserId!==actor||r.projectId!==projectId||r.id!==row.id)throw Error('REPORT_LIBRARY_DENIED');
    const identity=parseReportIdentity({id:r.id,folio:r.folio,createdAt:r.createdAt,initials:r.initials,sequence:r.sequence});
    reports.push({projectId,id:identity.id,folio:identity.folio,createdAt:identity.createdAt,sequence:identity.sequence});}
   const fresh=await deps.authorize({sessionToken:token,projectId,action:'READ'});if(!fresh.allowed||fresh.actor.institutionalUserId!==actor)throw Error('REPORT_LIBRARY_DENIED');
  }
  return reports.sort((a,b)=>b.sequence-a.sequence);
 }};
}
