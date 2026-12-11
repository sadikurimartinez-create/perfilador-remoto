import type {InstitutionalActor} from '@/types/institutionalProjectAccess';
/** Apply only after checking current project permissions. Never changes authorship. */
export function canAccessPolygonDiagnostic(actor:InstitutionalActor,owner:unknown):owner is string{
 return typeof owner==='string'&&owner.length>0&&(owner===actor.institutionalUserId||actor.role==='ADMIN'||actor.role==='SUPER_ADMIN');
}
