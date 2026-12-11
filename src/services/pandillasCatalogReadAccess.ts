import {hasPlatformOperatorRole} from '@/utils/platformOperatorPolicy';
import 'server-only';
import {getInstitutionalAdminDb} from '@/lib/firebaseAdmin';
import {resolveInstitutionalSessionIdentity} from './institutionalSessionIdentityService';
import type {InstitutionalActor} from '@/types/institutionalProjectAccess';
import type {GangEntity} from '@/modules/pandillas/pandillas.mapper';
import {excludePrivateDossierData} from '@/modules/pandillas/dossierPrivateAddress';
import {authorizeInstitutionalProjectAccess} from './institutionalProjectAccessService';
import type {ProjectAccessResult} from '@/types/institutionalProjectAccess';

/** Explicit catalogue-only recipients configured by the project administrator.
 * Project-wide access and acquisition remain governed by project grants.
 * Usernames are matched against the current SQL identity, never browser claims.
 */
function matchesCatalogRecipients(actor:InstitutionalActor,raw?:string):boolean {
  if(!raw)return false;
  let names:unknown;
  try{names=JSON.parse(raw);}catch{throw Error('PANDILLAS_CATALOG_READ_CONFIGURATION_INVALID');}
  if(!Array.isArray(names)||names.length>100||names.some(name=>typeof name!=='string'||!name.trim()||name!==name.trim()||name.length>200||/[\x00-\x1f\x7f]/.test(name))||new Set(names).size!==names.length)throw Error('PANDILLAS_CATALOG_READ_CONFIGURATION_INVALID');
  return !!actor.institutionalUserId && ['USER','ADMIN','SUPER_ADMIN'].includes(actor.role) && names.includes(actor.username);
}

/** Explicit role policy applies only to the Pandillas catalogue, never general project access. */
function hasPandillasCatalogOperatorRole(actor:InstitutionalActor):boolean {
 // Institution requested catalogue editing for all three authenticated roles.
 // This does not grant project-wide access or administrative deletion.
 return !!actor.institutionalUserId&&['USER','ADMIN','SUPER_ADMIN'].includes(actor.role);
}

function hasConfiguredCatalogCreationRole(actor:InstitutionalActor):boolean {
 const raw=process.env.PANDILLAS_CATALOG_OPERATOR_ROLES;
 if(!raw)return hasPlatformOperatorRole(actor);
 const roles:unknown=JSON.parse(raw);
 if(!Array.isArray(roles)||roles.some(role=>!['USER','ADMIN','SUPER_ADMIN'].includes(role))||new Set(roles).size!==roles.length)throw Error('PANDILLAS_CATALOG_ROLE_CONFIGURATION_INVALID');
 return !!actor.institutionalUserId&&(roles.includes(actor.role)||hasPlatformOperatorRole(actor));
}

export function hasPandillasCatalogRead(actor:InstitutionalActor,raw?:string):boolean {
 return matchesCatalogRecipients(actor,raw===undefined?process.env.PANDILLAS_CATALOG_READ_USERNAMES:raw)
   || raw===undefined&&hasPandillasCatalogOperatorRole(actor);
}
export function hasPandillasCatalogWrite(actor:InstitutionalActor):boolean {
  return hasPandillasCatalogRead(actor)&&(matchesCatalogRecipients(actor,process.env.PANDILLAS_CATALOG_WRITE_USERNAMES)||hasPandillasCatalogOperatorRole(actor));
}

/** Scoped to an existing MASTER and its current custody. Never used as a
 * project-wide permission or by SCINCE, DENUE, report acquisition or user admin.
 */
export async function authorizePandillasGangAccess(input:Parameters<typeof authorizeInstitutionalProjectAccess>[0]&{gangId?:unknown},
  deps={database:getInstitutionalAdminDb,identity:resolveInstitutionalSessionIdentity,authorize:authorizeInstitutionalProjectAccess}):Promise<ProjectAccessResult> {
  const existing=await deps.authorize(input);
  if(existing.allowed||!['PROJECT_ACCESS_RECONCILIATION_REQUIRED','PROJECT_ACCESS_DENIED'].includes(existing.code))return existing;
  if(!['READ','WRITE'].includes(String(input.action))||typeof input.gangId!=='string'||!/^[A-Za-z0-9_-]+$/.test(input.gangId)||input.gangId.startsWith('static-gang-')||typeof input.projectId!=='string'||!/^[A-Za-z0-9_-]+$/.test(input.projectId))return existing;
  try{
    const actor=await deps.identity(input.sessionToken);
    if(!(input.action==='WRITE'?hasPandillasCatalogWrite(actor):hasPandillasCatalogRead(actor)))return existing;
    const db=deps.database(),gang=(await db.doc('pandillas/'+input.gangId).get()).data();
    if(!gang||gang.projectId!==input.projectId||gang.deleted!==undefined&&gang.deleted!==false)return existing;
    const project=(await db.doc('projects/'+input.projectId).get()).data();
    if(!project||project.deleted!==undefined&&project.deleted!==false||project.estado==='ARCHIVADO'||project.status==='ARCHIVADO')return existing;
    const fresh=await deps.identity(input.sessionToken);
    if(fresh.institutionalUserId!==actor.institutionalUserId||fresh.username!==actor.username||fresh.role!==actor.role||!(input.action==='WRITE'?hasPandillasCatalogWrite(fresh):hasPandillasCatalogRead(fresh)))return existing;
    const basis='EXPLICIT_PANDILLAS_CATALOG_GRANT' as const,policyVersion='PANDILLAS_CATALOG_ACTION_GRANT_V1';
    return {allowed:true,actor,projectId:input.projectId,action:input.action as 'READ'|'WRITE',authorizationBasis:basis,policyVersion,
      project:{deleted:project.deleted,estado:project.estado,status:project.status},
      audit:{...existing.audit,institutionalUserId:actor.institutionalUserId,username:actor.username,role:actor.role,projectId:input.projectId,action:input.action as 'READ'|'WRITE',outcome:'ALLOW',authorizationBasis:basis,policyVersion}};
  }catch{return existing;}
}

export async function readWholePandillasCatalog(actor:InstitutionalActor,sessionToken:unknown,
  deps={database:getInstitutionalAdminDb,identity:resolveInstitutionalSessionIdentity}):Promise<Record<string,unknown>[]> {
  if(!hasPandillasCatalogRead(actor))throw Error('PANDILLAS_CATALOG_READ_DENIED');
  const db=deps.database();
  const snapshot=await db.collection('pandillas').limit(1001).get();
  if(snapshot.docs.length>1000)throw Error('INSTITUTIONAL_COLLECTION_CAPACITY_EXCEEDED');
  const rows=snapshot.docs.map(doc=>({...doc.data(),id:doc.id} as GangEntity & {deleted?:unknown}));
  const validId=(value:unknown):value is string=>typeof value==='string'&&/^[A-Za-z0-9_-]+$/.test(value);
  const active=rows.filter(row=>(row.deleted===undefined||row.deleted===false)&&validId(row.id)&&validId(row.projectId));
  const custodies=[...new Set(active.map(row=>row.projectId!))];
  if(custodies.length>200)throw Error('INSTITUTIONAL_COLLECTION_CAPACITY_EXCEEDED');
  const parents=custodies.length?await db.getAll(...custodies.map(id=>db.doc('projects/'+id))):[];
  const readable=new Set(parents.filter(parent=>{
    const data=parent.data();return parent.exists&&data&&(data.deleted===undefined||data.deleted===false)&&data.estado!=='ARCHIVADO'&&data.status!=='ARCHIVADO';
  }).map(parent=>parent.id));
  const records=active.filter(row=>readable.has(row.projectId!)).map(row=>excludePrivateDossierData(row));
  // Deleted accounts, changed roles/usernames and removed catalogue recipients
  // cannot complete a read that began under their previous authority.
  const fresh=await deps.identity(sessionToken);
  if(fresh.institutionalUserId!==actor.institutionalUserId||fresh.username!==actor.username||fresh.role!==actor.role||!hasPandillasCatalogRead(fresh))throw Error('PANDILLAS_CATALOG_READ_DENIED');
  return JSON.parse(JSON.stringify(records));
}

/** Separate, explicit permission to create catalogue entries, limited to existing active custody. */
export function hasPandillasCatalogCreate(actor:InstitutionalActor):boolean {
  return hasPandillasCatalogWrite(actor) && (matchesCatalogRecipients(actor,process.env.PANDILLAS_CATALOG_CREATE_USERNAMES)||hasConfiguredCatalogCreationRole(actor));
}
export async function listPandillasCatalogCreateTargets(actor:InstitutionalActor,
 database=getInstitutionalAdminDb):Promise<string[]> {
 if(!hasPandillasCatalogCreate(actor))return [];
 const rows=await database().collection('pandillas').select('projectId').limit(1001).get();
 if(rows.docs.length>1000)throw Error('INSTITUTIONAL_COLLECTION_CAPACITY_EXCEEDED');
 return [...new Set(rows.docs.flatMap(row=>{const id=row.data().projectId;return typeof id==='string'&&/^[A-Za-z0-9_-]+$/.test(id)?[id]:[];}))];
}
export async function authorizePandillasCatalogCreation(input:Parameters<typeof authorizeInstitutionalProjectAccess>[0],
 deps={database:getInstitutionalAdminDb,identity:resolveInstitutionalSessionIdentity,authorize:authorizeInstitutionalProjectAccess}):Promise<ProjectAccessResult> {
 const existing=await deps.authorize(input);
 if(existing.allowed||!['PROJECT_ACCESS_RECONCILIATION_REQUIRED','PROJECT_ACCESS_DENIED'].includes(existing.code))return existing;
 if(!['READ','WRITE'].includes(String(input.action))||typeof input.projectId!=='string'||!/^[A-Za-z0-9_-]+$/.test(input.projectId))return existing;
 try {
  const actor=await deps.identity(input.sessionToken);if(!hasPandillasCatalogCreate(actor))return existing;
  const db=deps.database();const catalog=await db.collection('pandillas').where('projectId','==',input.projectId).limit(1).get();
  if(!catalog.docs.length)return existing;
  const project=(await db.doc('projects/'+input.projectId).get()).data();
  if(!project||project.deleted!==undefined&&project.deleted!==false||project.lifecycleDeletionPending||project.estado==='ARCHIVADO'||project.status==='ARCHIVADO')return existing;
  const fresh=await deps.identity(input.sessionToken);
  if(fresh.institutionalUserId!==actor.institutionalUserId||fresh.username!==actor.username||fresh.role!==actor.role||!hasPandillasCatalogCreate(fresh))return existing;
  const basis='EXPLICIT_PANDILLAS_CATALOG_GRANT' as const,policyVersion='PANDILLAS_CATALOG_CREATE_GRANT_V1';
  return {allowed:true,actor,projectId:input.projectId,action:input.action as 'READ'|'WRITE',authorizationBasis:basis,policyVersion,
   project:{deleted:project.deleted,estado:project.estado,status:project.status},
   audit:{...existing.audit,institutionalUserId:actor.institutionalUserId,username:actor.username,role:actor.role,projectId:input.projectId,action:input.action as 'READ'|'WRITE',outcome:'ALLOW',authorizationBasis:basis,policyVersion}};
 }catch{return existing;}
}
