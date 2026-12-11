"use server";
import {projectPhotoInventory} from "@/utils/projectPhotoInventory";
import {isPandillasDedicatedCustody} from '@/modules/pandillas/pandillasDedicatedCustody';
import {hasPlatformOperatorRole} from '@/utils/platformOperatorPolicy';
import { projectInstitutionalProfile } from '@/services/institutionalProfileProjection';
import { cookies } from "next/headers";
import { getPool, getInstitutionalAccessPool } from "@/lib/db";
import { getInstitutionalAdminDb } from "@/lib/firebaseAdmin";
import { resolveInstitutionalSessionIdentity } from "@/services/institutionalSessionIdentityService";
import { AUTHORIZATION_POLICY, validateAuthorizationSnapshot } from "@/services/institutionalAuthorizationProjectionService";
import { authorizeInstitutionalProjectAccess } from "@/services/institutionalProjectAccessService";
import {observeDiagnostic} from '@/services/pandillasWriteDiagnosticTrace';
import {hasPandillasCatalogRead,readWholePandillasCatalog,authorizePandillasGangAccess,authorizePandillasCatalogCreation} from '@/services/pandillasCatalogReadAccess';

/** Minimal serializable projection; never return actor, project metadata or audit payload. */
export async function checkInstitutionalProjectWrite(projectId:string,diagnosticMasterId?:string):Promise<{allowed:boolean;code:string|null}> {
  const sessionToken=(await cookies()).get('ceipol_session')?.value;
  const result=await (diagnosticMasterId?authorizePandillasGangAccess({sessionToken,projectId,gangId:diagnosticMasterId,action:'WRITE'}):authorizePandillasCatalogCreation({sessionToken,projectId,action:'WRITE'}));
  // P27: observe the effective server audit only; the optional MASTER label grants nothing.
  if(result.audit.projectId&&result.audit.institutionalUserId)observeDiagnostic(sessionToken,diagnosticMasterId,'write',
    {projectId:result.audit.projectId,actorId:result.audit.institutionalUserId});
  const codes=['PROJECT_ACCESS_UNAUTHENTICATED','PROJECT_ACCESS_IDENTITY_NOT_FOUND','PROJECT_ACCESS_ROLE_UNSUPPORTED',
    'PROJECT_ACCESS_INVALID_PROJECT_ID','PROJECT_ACCESS_ACTION_UNSUPPORTED','PROJECT_ACCESS_RECONCILIATION_REQUIRED',
    'PROJECT_ACCESS_REVOKED','PROJECT_ACCESS_DENIED','PROJECT_ACCESS_PROJECT_NOT_FOUND','PROJECT_ACCESS_PROJECT_DELETED',
    'PROJECT_ACCESS_PROJECT_INACCESSIBLE','PROJECT_ACCESS_UNAVAILABLE'];
  return {allowed:result.allowed,code:result.allowed?null:codes.includes(result.code)?result.code:'WRITE_REASON_UNKNOWN'};
}

export async function canWriteInstitutionalProject(projectId: string): Promise<boolean> {
  const result = await authorizeInstitutionalProjectAccess({ sessionToken: (await cookies()).get("ceipol_session")?.value, projectId, action: "WRITE" });
  return result.allowed;
}

export async function prepareInstitutionalProjectRead(projectId: string): Promise<{allowed:boolean;code:string|null}> {
  const sessionToken = (await cookies()).get('ceipol_session')?.value;
  const access = await authorizeInstitutionalProjectAccess({sessionToken,projectId,action:'READ'});
  if (!access.allowed) return {allowed:false,code:access.code};
  const { refreshInstitutionalAuthorization } = await import('@/services/institutionalAuthorizationProjectionRepository');
  await refreshInstitutionalAuthorization(access.actor);
  return {allowed:true,code:null};
}

export async function readInstitutionalCollection(name: string): Promise<Record<string, any>[]> {
  if (!["projects", "analyses", "audit_logs", "trash", "users", "pandillas"].includes(name)) throw new Error("INSTITUTIONAL_COLLECTION_UNSUPPORTED");
  const actor = await resolveInstitutionalSessionIdentity((await cookies()).get("ceipol_session")?.value);
  if(name==='pandillas'&&hasPandillasCatalogRead(actor)) {
    return readWholePandillasCatalog(actor,(await cookies()).get('ceipol_session')?.value);
  }
  if (name === "users") {
    const administrator = ["ADMIN", "SUPER_ADMIN"].includes(actor.role);
    const result = await getPool().query(administrator
      ? "SELECT id, username, role, profile FROM users ORDER BY username"
      : "SELECT id, username, role, profile FROM users WHERE id::text = $1", administrator ? [] : [actor.institutionalUserId]);
    return result.rows.map(row => ({ ...projectInstitutionalProfile(row.profile), id: String(row.id), username: row.username,
      role: row.role === "SUPERADMIN" ? "SUPER_ADMIN" : row.role }));
  }
  const result = await getInstitutionalAccessPool().query(`SELECT project_id, institutional_user_id, relation, allowed_actions, revoked_at
    FROM public.institutional_project_access WHERE institutional_user_id = $1`, [actor.institutionalUserId]);
  const grants = validateAuthorizationSnapshot({ actor, source: "POSTGRESQL", policyVersion: AUTHORIZATION_POLICY,
    relations: result.rows.map(row => ({ projectId: row.project_id, institutionalUserId: row.institutional_user_id,
      relation: row.relation, allowedActions: row.allowed_actions, revokedAt: row.revoked_at })) }, Date.now());
  let readable = grants.filter(grant => !grant.revoked && grant.allowedActions.includes("READ"));
  if(hasPlatformOperatorRole(actor)) {
    const all=await getInstitutionalAdminDb().collection('projects').limit(1001).get();
    if(all.docs.length>1000)throw Error('INSTITUTIONAL_COLLECTION_CAPACITY_EXCEEDED');
    const revoked=new Set(grants.filter(grant=>grant.revoked).map(grant=>grant.projectId));
    readable=all.docs.filter(doc=>!revoked.has(doc.id)).map(doc=>({projectId:doc.id})) as typeof readable;
  }
  if (readable.length > 1000) throw new Error("INSTITUTIONAL_COLLECTION_CAPACITY_EXCEEDED");
  const diagnostic={sessionIsAdminAccount:actor.username==='admin',sessionMatchesCanonicalAdmin:actor.institutionalUserId==='1',relations:result.rows.length,readableProjects:readable.length,existingProjects:0,eligibleProjects:0,returnedGangs:0};
  const report=()=>{
    if(name==='pandillas'&&Reflect.get(process.env,'NODE_ENV')==='development'){
      try{console.info('[PANDILLAS_CATALOG_READ]',JSON.stringify(diagnostic));}catch{/* Logging cannot change READ outcomes. */}
    }
  };
  if (!readable.length) {report();return [];}
  const db = getInstitutionalAdminDb();
  const projectDocs=await db.getAll(...readable.map(grant => db.collection("projects").doc(grant.projectId)));
  diagnostic.existingProjects=projectDocs.filter(doc=>doc.exists).length;
  const projects = projectDocs
    .filter(doc => doc.exists).map(doc => ({ ...doc.data(), id: doc.id } as Record<string, any>))
    .filter(data => !(name==='projects'&&isPandillasDedicatedCustody(data)))
    .filter(data => name === 'trash' || ((data.deleted === undefined || data.deleted === false) && (name === 'projects' || (data.estado !== 'ARCHIVADO' && data.status !== 'ARCHIVADO'))));
  if (name === "projects") {
    // Read metadata only, after filtering to authorized, accessible projects.
    for (let offset=0; offset<projects.length; offset+=10) await Promise.all(projects.slice(offset,offset+10).map(async project=>{
      if(project.estado==='ARCHIVADO'||project.status==='ARCHIVADO')return;
      const photos=await db.collection('projects').doc(project.id).collection('photos').select('deleted','replacedByInitialPhotoId').get();
      const counts=projectPhotoInventory(photos.docs.map(photo=>photo.data()));
      project.photoCount=counts.stored;project.currentPhotoCount=counts.current;project.replacedPhotoCount=counts.replaced;
    }));
  }
  if (name === "projects") return JSON.parse(JSON.stringify(projects.map(project => project.estado === 'ARCHIVADO' || project.status === 'ARCHIVADO'
    ? { id: project.id, nombre: project.nombre || '', numeroExpediente: project.numeroExpediente || '', estado: 'ARCHIVADO', createdAt: project.createdAt || 0 } : project).sort((a, b) => Number(b.createdAt || 0) - Number(a.createdAt || 0))));
  diagnostic.eligibleProjects=projects.length;
  const ids = projects.map(project => project.id);
  const records: Record<string, any>[] = [];
  for (let offset = 0; offset < ids.length; offset += 30) {
    const snap = await db.collection(name).where("projectId", "in", ids.slice(offset, offset + 30)).get();
    records.push(...snap.docs.map(doc => ({ ...doc.data(), id: doc.id })));
  }
  diagnostic.returnedGangs=records.length;report();
  return JSON.parse(JSON.stringify(records));
}
