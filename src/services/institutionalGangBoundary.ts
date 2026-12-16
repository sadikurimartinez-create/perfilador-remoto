import {normalizeExecutivePinRadii} from '@/modules/pandillas/executivePins';
import {parseInformationReservation} from '@/modules/pandillas/informationReservation';
import {prepareSharedMemberSave} from './pandillasSharedMemberService';
import {legacyMemberFingerprint} from '@/modules/pandillas/photo-evidence/identity';
import {preserveMemberCaptureIdentities} from './pandillasMemberIdentityContinuity';
import {validateMemberCapture} from '@/modules/pandillas/memberCaptureValidation';
import type { MemberPhotoIdentity } from '@/modules/pandillas/photo-evidence/contracts';
import { planMemberPhotoContinuity } from './pandillasMemberPhotoContinuity';
import { assertPrivateDossierWriteBlocked } from '@/modules/pandillas/dossierPrivateAddress';
import 'server-only';
import { canDeleteInstitutionalRecords, assertGangRecordRemovalAllowed, gangRecordReductions } from '@/utils/institutionalDeletionPolicy';
import { createHash, randomUUID } from 'crypto';
import { Timestamp } from 'firebase-admin/firestore';
import { resolveInstitutionalSessionIdentity } from './institutionalSessionIdentityService';
import { createPandillasDcahCatalogService } from './pandillasDcahCatalogService';
import { authorizeInstitutionalProjectAccess } from './institutionalProjectAccessService';
import {authorizePandillasGangAccess,authorizePandillasCatalogCreation} from './pandillasCatalogReadAccess';
import { validAuthorizationId } from './institutionalAuthorizationProjectionService';
import { getInstitutionalAdminDb } from '@/lib/firebaseAdmin';
import { assertPendingNominalAssociations, assertNominalAssociationRevision, NOMINAL_ASSOCIATIONS_SCHEMA_VERSION,
 type PendingNominalAssociations, type NominalAssociationRevisionRecord } from '@/types/pandillasInfluenceZones';
const nominalField = 'asociacionesTerritorialesNominalesPendientes';
/** Optional form properties are absent data, not Firestore values.
 * Preserve array positions and SDK values (Timestamp, references, etc.).
 * Undefined array entries remain invalid rather than silently shifting data.
 */
function omitAbsentGangProperties(value: any): any {
 if (Array.isArray(value)) return value.map(omitAbsentGangProperties);
 if (value !== null && typeof value === 'object'
  && (Object.getPrototypeOf(value) === null
   || Object.getPrototypeOf(value)?.constructor?.name === 'Object'
    && Object.getPrototypeOf(Object.getPrototypeOf(value)) === null)) {
  return Object.fromEntries(Object.entries(value).filter(([, item]) => item !== undefined)
   .map(([key, item]) => [key, omitAbsentGangProperties(item)]));
 }
 return value;
}
/** Server-only dependency composition; constructing it performs no I/O.
 * Authorization precedes MASTER/catalog acquisition in the preparation below.
 * Database access remains lazy and never defaults inside the private executor.
 */
function resolveNominalTerritoryServerDependencies(
 overrides: NonNullable<Parameters<typeof prepareAuthorizedNominalTerritory>[2]> = {},
) {
 let catalog: ReturnType<typeof createPandillasDcahCatalogService> | undefined;
 return {
  identity: overrides.identity ?? resolveInstitutionalSessionIdentity,
  authorize: overrides.authorize ?? authorizeInstitutionalProjectAccess,
  now: overrides.now ?? Date.now,
  database: getInstitutionalAdminDb,
  readGang: overrides.readGang ?? (async (id: string) => {
   const snapshot = await getInstitutionalAdminDb().doc(`pandillas/${id}`).get();
   return snapshot.exists ? snapshot.data()! : null;
  }),
  catalog: overrides.catalog ?? {resolveSettlement: (reference: Parameters<ReturnType<typeof createPandillasDcahCatalogService>['resolveSettlement']>[0]) => {
   catalog ??= createPandillasDcahCatalogService();
   return catalog.resolveSettlement(reference);
  }},
 };
}
/** Server snapshot comparison only. Object key order is immaterial; array order,
 * own-field presence and value types are material. Never coerce dates or trust a
 * client object merely because it resembles Timestamp's implementation fields.
 */
function canonicalSnapshot(value: unknown): string {
 const visiting=new WeakSet<object>();
 function encode(input: unknown): unknown {
  if(input===null) return ['null'];
  if(input===undefined) return ['undefined'];
  if(typeof input==='string' || typeof input==='boolean') return [typeof input,input];
  if(typeof input==='number') return ['number',Object.is(input,-0)?'-0':String(input)];
  if(input instanceof Timestamp) return ['firestore-timestamp',input.seconds,input.nanoseconds];
  if(input instanceof Date) {
   if(!Number.isFinite(input.getTime())) throw new Error('NOMINAL_SNAPSHOT_TYPE_UNSUPPORTED');
   return ['date',input.getTime()];
  }
  if(typeof input!=='object' || visiting.has(input)) throw new Error('NOMINAL_SNAPSHOT_TYPE_UNSUPPORTED');
  visiting.add(input);
  try {
   if(Array.isArray(input)) return ['array',Array.from({length:input.length},(_,index)=>
    Object.hasOwn(input,index)?encode(input[index]):['array-hole'])];
   const prototype=Object.getPrototypeOf(input);
   if(prototype!==null && !(prototype?.constructor?.name==='Object' && Object.getPrototypeOf(prototype)===null)
    || Object.getOwnPropertySymbols(input).length) throw new Error('NOMINAL_SNAPSHOT_TYPE_UNSUPPORTED');
   return ['object',Object.keys(input).sort().map(key=>[key,encode((input as Record<string,unknown>)[key])])];
  } finally {visiting.delete(input);}
 }
 return JSON.stringify(encode(value));
}
export type NominalTerritoryRequest = {
 expectedUpdatedAt: number | null; expectedContentRevision: number; changes: NominalChange[];
};
export type NominalTerritoryPreparationResult = {
 status:'PREPARED'; activation:'BLOCKED'; writesPerformed:0; masterGangId:string;
 document:Record<string,unknown>; differences:ReturnType<typeof prepareNominalTerritoryRevision>['differences'];
 history:NominalAssociationRevisionRecord[];
};
function assertSerializable(value: unknown): void {
 if(value===null || value===undefined || typeof value==='string' || typeof value==='boolean') return;
 if(typeof value==='number' && Number.isFinite(value)) return;
 if(Array.isArray(value)){value.forEach(assertSerializable);return;}
 if(typeof value==='object') {
  const prototype=Object.getPrototypeOf(value);
  // structuredClone/Jest can return ordinary objects from another JS realm.
  if(prototype?.constructor?.name==='Object' && Object.getPrototypeOf(prototype)===null){Object.values(value).forEach(assertSerializable);return;}
 }
 throw new Error('NOMINAL_REQUEST_NOT_SERIALIZABLE');
}
function assertNominalRequest(value: unknown): asserts value is NominalTerritoryRequest {
 assertSerializable(value);
 if(!value || typeof value!=='object' || Array.isArray(value)) throw new Error('NOMINAL_REQUEST_INVALID');
 const request=value as NominalTerritoryRequest;
 if(Object.keys(request).some(key=>!['expectedUpdatedAt','expectedContentRevision','changes'].includes(key))
  || !Object.hasOwn(request,'expectedUpdatedAt') || request.expectedUpdatedAt!==null && (!Number.isFinite(request.expectedUpdatedAt) || typeof request.expectedUpdatedAt!=='number' || request.expectedUpdatedAt<0)
  || !Number.isSafeInteger(request.expectedContentRevision) || request.expectedContentRevision<0 || !Array.isArray(request.changes))
  throw new Error('NOMINAL_REQUEST_INVALID');
}
/** Isolated CREATE plan. The caller cannot supply a MASTER identity or metadata.
 * Only injected server tests can reach it through mutateInstitutionalGang.
 * It never runs a transaction.
 */
export async function prepareNominalTerritoryCreation(
 session: unknown,
 input: {custodyProjectId:string;data:Record<string,unknown>;reason:string;changes:NominalChange[]},
 overrides: Omit<NonNullable<Parameters<typeof prepareAuthorizedNominalTerritory>[2]>, 'readGang'> = {},
) {
 if(Object.keys(input).some(key=>!['custodyProjectId','data','reason','changes'].includes(key))
  || !input.data || typeof input.data!=='object' || Array.isArray(input.data)
  || Object.keys(input.data).some(key=>['id','projectId',nominalField,'createdBy','createdAt','updatedBy','updatedAt'].includes(key))
  || !Array.isArray(input.changes) || input.changes.some(change=>change.action!=='ADD')) throw new Error('NOMINAL_CREATE_INPUT_INVALID');
 const data=structuredClone(input.data),projectId=input.custodyProjectId,reason=input.reason;
 const gangId=randomUUID(),operationId=randomUUID(),timestamp=(overrides.now ?? Date.now)();
 let actorId='',username='';
 const identity=overrides.identity ?? resolveInstitutionalSessionIdentity;
 const result=await prepareAuthorizedNominalTerritory(session,{
  custodyProjectId:projectId,masterGangId:gangId,expectedUpdatedAt:null,expectedContentRevision:0,reason,
  changes:structuredClone(input.changes),
 },{...overrides,now:()=>timestamp,identity:async token=>{
  const actor=await identity(token);actorId=actor.institutionalUserId;username=actor.username;return actor;
 },
 // A new MASTER has no prior territory. Absence is checked atomically below;
 // this internal seed is never accepted as an existing institutional record.
 readGang:async()=>({projectId}),
 });
 if(result.status!=='VALIDATED') return result;
 const preparation=structuredClone(result.preparation);
 const document={...data,projectId,[nominalField]:preparation.collection,createdAt:timestamp,updatedAt:timestamp,createdBy:username,updatedBy:username};
 const audit={projectId,entityId:gangId,action:'GANG_SAVE',actorInstitutionalUserId:actorId,user:username,
  timestamp,source:'SERVER',reason,differences:preparation.differences,history:preparation.history,
  previousRevision:null,nextRevision:preparation.collection.contentRevision};
 return {status:'PREPARED' as const,activation:'BLOCKED' as const,writesPerformed:0 as const,masterGangId:gangId,
  preview:{status:'PREPARED',activation:'BLOCKED',writesPerformed:0,masterGangId:gangId,document:structuredClone(document),
   differences:structuredClone(preparation.differences),history:structuredClone(preparation.history)} satisfies NominalTerritoryPreparationResult,
  referencePaths:{project:`projects/${projectId}`,gang:`pandillas/${gangId}`,audit:`audit_logs/${operationId}`},
  async apply(tx:Pick<import('firebase-admin/firestore').Transaction,'get'|'create'>,
   refs:{project:import('firebase-admin/firestore').DocumentReference;gang:import('firebase-admin/firestore').DocumentReference;audit:import('firebase-admin/firestore').DocumentReference}) {
   if(refs.project.path!==`projects/${projectId}` || refs.gang.path!==`pandillas/${gangId}` || refs.audit.path!==`audit_logs/${operationId}`)
    throw new Error('NOMINAL_TRANSACTION_REFERENCE_INVALID');
   const project=await tx.get(refs.project),gang=await tx.get(refs.gang),parent=project.data();
   if(!project.exists || parent?.deleted===true || parent?.estado==='ARCHIVADO' || parent?.status==='ARCHIVADO') throw new Error('GANG_PROJECT_UNAVAILABLE');
   if(gang.exists) throw new Error('GANG_IDENTITY_COLLISION');
   tx.create(refs.gang,structuredClone(document));
   tx.create(refs.audit,structuredClone(audit));
   return {writesPrepared:2 as const};
  },
 };
}
/** Prepares a transaction callback, but NEVER executes a transaction.
 * Only isolated tests currently consume this plan. Productive SAVE stays blocked.
 * Authorization and DCAH execute once, before any retryable callback.
 */
export async function prepareNominalTerritoryTransaction(
 session: unknown,
 input: Parameters<typeof prepareAuthorizedNominalTerritory>[1],
 overrides: Parameters<typeof prepareAuthorizedNominalTerritory>[2] = {},
 generalData: Record<string,unknown> = {},
) {
 assertSerializable(generalData);
 if(Object.keys(generalData).some(key=>['id','projectId',nominalField,'createdAt','createdBy','updatedAt','updatedBy'].includes(key)))
  throw new Error('NOMINAL_CLIENT_METADATA_FORBIDDEN');
 const general=structuredClone(generalData);
 let actorId='';
 const identity=overrides.identity ?? resolveInstitutionalSessionIdentity;
 let snapshot: Record<string, unknown> | null = null;
 let expectedSnapshot='',expectedTerritory='';
 const previousFields=new Map<string,string>();
 const {readGang} = resolveNominalTerritoryServerDependencies(overrides);
 const result = await prepareAuthorizedNominalTerritory(session,input,{
  ...overrides,identity:async token=>{const actor=await identity(token);actorId=actor.institutionalUserId;return actor;},readGang:async id => {
   const current = await readGang(id);
   if(current) {
    // Capture native Firestore values before structuredClone removes prototypes.
    expectedSnapshot=canonicalSnapshot(current);
    expectedTerritory=canonicalSnapshot(current[nominalField]);
    Object.keys(current).forEach(key=>previousFields.set(key,canonicalSnapshot(current[key])));
   }
   snapshot = current ? structuredClone(current) : null;
   return current;
  },
 });
 if(result.status!=='VALIDATED') return result;
 const before = snapshot!;
 const preparation = structuredClone(result.preparation);
 const projectId = input.custodyProjectId, gangId = input.masterGangId;
 const expectedUpdatedAt = input.expectedUpdatedAt, expectedRevision = input.expectedContentRevision;
 const operationId = randomUUID();
 const timestamp = (overrides.now ?? Date.now)();
 const generalFields=Object.keys(general).filter(key=>!previousFields.has(key) || previousFields.get(key)!==canonicalSnapshot(general[key]));
 const generalPatch=Object.fromEntries(generalFields.map(key=>[key,general[key]]));
 const hasTerritorialChanges=preparation.differences.length>0;
 const hasChanges=hasTerritorialChanges || generalFields.length>0;
 const audit = {
  projectId,entityId:gangId,action:hasTerritorialChanges?'GANG_NOMINAL_TERRITORY_REVISION':'GANG_SAVE',source:'SERVER',timestamp,
  generalFields,
  differences:preparation.differences,history:preparation.history,
  previousRevision:expectedRevision,nextRevision:preparation.collection.contentRevision,
  reason:input.reason,
  actorInstitutionalUserId:actorId,
 };
 // No database handle, network call, ID generation or clock reads inside apply.
 // A future authorized writer must consume this callback in its existing transaction.
 return {status:'PREPARED' as const,activation:'BLOCKED' as const,writesPerformed:0 as const,
  preview:{status:'PREPARED',activation:'BLOCKED',writesPerformed:0,masterGangId:gangId,
   document:{...structuredClone(before),...structuredClone(generalPatch),
    ...(hasTerritorialChanges?{[nominalField]:structuredClone(preparation.collection)}:{}),
    ...(hasChanges?{updatedAt:timestamp,updatedBy:actorId}:{})},
   differences:structuredClone(preparation.differences),history:structuredClone(preparation.history)} satisfies NominalTerritoryPreparationResult,
  apply(tx: Pick<import('firebase-admin/firestore').Transaction,'get'|'set'|'create'>,
   refs: {project: import('firebase-admin/firestore').DocumentReference;
    gang: import('firebase-admin/firestore').DocumentReference;
    audit: import('firebase-admin/firestore').DocumentReference}) {
   return (async()=>{
    if(refs.project.path!==`projects/${projectId}` || refs.gang.path!==`pandillas/${gangId}`
     || refs.audit.path!==`audit_logs/${operationId}`) throw new Error('NOMINAL_TRANSACTION_REFERENCE_INVALID');
    const project=await tx.get(refs.project), gang=await tx.get(refs.gang);
    const parent=project.data();
    if(!project.exists || parent?.deleted===true || parent?.estado==='ARCHIVADO' || parent?.status==='ARCHIVADO') throw new Error('GANG_PROJECT_UNAVAILABLE');
    if(!gang.exists) throw new Error('GANG_NOT_FOUND');
    const current=gang.data()!;
    if(current.projectId!==projectId || current.id!==undefined && current.id!==gangId) throw new Error('GANG_CROSS_PROJECT');
    const actual=Object.hasOwn(current,'updatedAt')?current.updatedAt:null;
    if(actual!==expectedUpdatedAt || (current[nominalField]?.contentRevision ?? 0)!==expectedRevision
     || canonicalSnapshot(current[nominalField])!==expectedTerritory
     || canonicalSnapshot(current)!==expectedSnapshot) throw new Error('NOMINAL_TERRITORY_VERSION_CONFLICT');
    if(!hasChanges) return {writesPrepared:0 as const};
    tx.set(refs.gang,{...structuredClone(generalPatch),
     ...(hasTerritorialChanges?{[nominalField]:structuredClone(preparation.collection)}:{}),
     updatedAt:timestamp,updatedBy:actorId},{merge:true});
    tx.create(refs.audit,structuredClone(audit));
    return {writesPrepared:2 as const};
   })();
  },referencePaths:{project:`projects/${projectId}`,gang:`pandillas/${gangId}`,audit:`audit_logs/${operationId}`},
 };
}
type NominalItem = NonNullable<PendingNominalAssociations>['items'][number];
type NominalChange = {
 action: 'ADD' | 'MODIFY' | 'RETIRE'; associationId?: string;
 cvegeo?: string; municipalityCode?: string; categoryCode?: NominalItem['categoryCode'];
 operatorDocumentaryBasis?: string; documentaryReference?: NominalItem['documentaryReference'];
};
/** Internal preparation only. No route or productive mutation invokes this function.
 * A future writer must recheck this snapshot within its transaction before committing.
 */
export async function prepareAuthorizedNominalTerritory(session: unknown, input: {
 custodyProjectId: string; masterGangId: string; expectedUpdatedAt: number | null;
 expectedContentRevision: number; reason: string; changes: NominalChange[];
}, overrides: {
 identity?: typeof resolveInstitutionalSessionIdentity;
 authorize?: typeof authorizeInstitutionalProjectAccess;
 readGang?: (id: string) => Promise<Record<string, unknown> | null>;
 catalog?: Pick<ReturnType<typeof createPandillasDcahCatalogService>, 'resolveSettlement'>;
 now?: () => number;
} = {}) {
 const dependencies = resolveNominalTerritoryServerDependencies(overrides);
 const actor = await dependencies.identity(session);
 const access = await dependencies.authorize({sessionToken:session,projectId:input.custodyProjectId,action:'WRITE'});
 if (!access.allowed || access.actor.institutionalUserId !== actor.institutionalUserId) throw new Error('GANG_ACCESS_DENIED');
 if (!validAuthorizationId(input.masterGangId) || input.masterGangId.startsWith('static-gang-')) throw new Error('GANG_INPUT_INVALID');
 const current = await dependencies.readGang(input.masterGangId);
 if (!current) throw new Error('GANG_NOT_FOUND');
 if (current.projectId !== input.custodyProjectId) throw new Error('GANG_CROSS_PROJECT');
 const previous = current[nominalField] as PendingNominalAssociations | undefined;
 assertPendingNominalAssociations(previous,input.masterGangId);
 const actualUpdatedAt = Object.hasOwn(current,'updatedAt') ? current.updatedAt : null;
 if (!Object.hasOwn(input,'expectedUpdatedAt') || input.expectedUpdatedAt !== actualUpdatedAt
  || !Number.isSafeInteger(input.expectedContentRevision) || input.expectedContentRevision !== (previous?.contentRevision ?? 0))
  throw new Error('NOMINAL_TERRITORY_VERSION_CONFLICT');
 const allowed = ['custodyProjectId','masterGangId','expectedUpdatedAt','expectedContentRevision','reason','changes'];
 if (Object.keys(input).some(key=>!allowed.includes(key)) || !input.reason?.trim() || !Array.isArray(input.changes)) throw new Error('NOMINAL_REQUEST_INVALID');
 const now = dependencies.now();
 const proposed: PendingNominalAssociations = previous ? structuredClone(previous) : {schemaVersion:NOMINAL_ASSOCIATIONS_SCHEMA_VERSION,contentRevision:0,items:[]};
 const seen = new Set<string>();
 const reader = dependencies.catalog;
 // Cache the canonical lookup for the subsequent adapter; never resolve metadata from the client.
 const cache = new Map<string, Awaited<ReturnType<typeof reader.resolveSettlement>>>();
 const catalog = {resolveSettlement: async (reference: Parameters<typeof reader.resolveSettlement>[0]) => {
  const key=JSON.stringify(reference);
  if (!cache.has(key)) {
   try { cache.set(key,await reader.resolveSettlement(reference)); }
   catch { throw new Error('NOMINAL_DCAH_VALIDATION_FAILED'); }
  }
  return cache.get(key)!;
 }};
 for (const change of input.changes) {
  if (!change || Object.keys(change).some(key=>!['action','associationId','cvegeo','municipalityCode','categoryCode','operatorDocumentaryBasis','documentaryReference'].includes(key))
   || !['ADD','MODIFY','RETIRE'].includes(change.action)) throw new Error('NOMINAL_REQUEST_INVALID');
  const old = proposed.items.find(item=>item.associationId===change.associationId);
  if (change.action==='ADD' ? change.associationId!==undefined : !old || old.lifecycleStatus!=='ACTIVE') throw new Error('NOMINAL_REQUEST_INVALID');
  if (old && seen.has(old.associationId)) throw new Error('NOMINAL_REQUEST_DUPLICATE');
  if (old) seen.add(old.associationId);
  if (change.action==='RETIRE') {
   if (Object.keys(change).some(key=>!['action','associationId'].includes(key))) throw new Error('NOMINAL_REQUEST_INVALID');
   Object.assign(old!,{lifecycleStatus:'RETIRED',contentRevision:old!.contentRevision+1,updatedAt:now,updatedBy:actor.institutionalUserId,
    retirement:{retiredAt:now,retiredBy:actor.institutionalUserId,reason:input.reason}});
   continue;
  }
  const reference={cvegeo:change.cvegeo,municipalityCode:change.municipalityCode};
  const result=await catalog.resolveSettlement(reference);
  if (result.status!=='RESOLVED') throw new Error('NOMINAL_DCAH_VALIDATION_FAILED');
  if (result.value.cvegeo!==change.cvegeo || result.value.municipalityCode!==change.municipalityCode) throw new Error('NOMINAL_DCAH_VALIDATION_FAILED');
  const candidate: NominalItem = {...(old ?? {}),associationId:old?.associationId ?? randomUUID(),masterGangId:input.masterGangId,
   cvegeo:result.value.cvegeo,municipalityCode:result.value.municipalityCode,settlementName:result.value.name,originalSettlementType:result.value.originalSettlementType,
   categoryCode:change.categoryCode!,operatorDocumentaryBasis:change.operatorDocumentaryBasis!,
   ...(change.documentaryReference ? {documentaryReference:structuredClone(change.documentaryReference)} : {}),
   reviewStatus:'PENDING',lifecycleStatus:'ACTIVE',declaredSource:{product:'DCAH',relation:'public.dcah_asentamientos_2025_ags'},
   createdAt:old?.createdAt ?? now,createdBy:old?.createdBy ?? actor.institutionalUserId,updatedAt:now,updatedBy:actor.institutionalUserId,contentRevision:old ? old.contentRevision+1 : 0,
   provenance:{datasetAccreditationStatus:'UNACCREDITED',transformationProvenanceStatus:'UNKNOWN',nominalEvidence:'Server canonical resolution',limitations:'Unaccredited operational dataset'},
   visualizationEligibility:'BLOCKED',analysisEligibility:'BLOCKED',reportEligibility:'BLOCKED'};
  if (!change.documentaryReference) delete candidate.documentaryReference;
  if (old) proposed.items[proposed.items.indexOf(old)]=candidate; else proposed.items.push(candidate);
 }
 const {validateCanonicalNominalTerritory}=await import('./pandillasDcahNominalValidationService');
 return validateCanonicalNominalTerritory({masterGangId:input.masterGangId,previous,proposed,actualUpdatedAt:actualUpdatedAt as number|null,
  expectedUpdatedAt:input.expectedUpdatedAt,expectedContentRevision:input.expectedContentRevision,actorInstitutionalUserId:actor.institutionalUserId,
  now,reason:input.reason,auditCorrelationId:randomUUID()},catalog);
}
/** Isolated preparation only: NEVER called by mutateInstitutionalGang.
 * Future adapter must supply canonical catalog data and an authorized server actor.
 * This function neither authorizes nor persists, and cannot activate territorial writes.
 */
export function prepareNominalTerritoryRevision(input: {
 masterGangId: string; previous?: PendingNominalAssociations; proposed: PendingNominalAssociations;
 actualUpdatedAt: number | null; expectedUpdatedAt: number | null; expectedContentRevision: number;
 actorInstitutionalUserId: string; now: number; reason: string; auditCorrelationId: string;
}) {
 if(!validAuthorizationId(input.masterGangId) || input.masterGangId.startsWith('static-gang-')
  || !validAuthorizationId(input.actorInstitutionalUserId) || !Number.isSafeInteger(input.now) || input.now<0
  || !input.reason?.trim() || !input.auditCorrelationId?.trim()) throw new Error('NOMINAL_PREPARATION_CONTEXT_INVALID');
 if(input.actualUpdatedAt!==null && (!Number.isFinite(input.actualUpdatedAt) || input.actualUpdatedAt<0)
  || input.expectedUpdatedAt!==input.actualUpdatedAt || input.expectedContentRevision!==(input.previous?.contentRevision ?? 0))
  throw new Error('NOMINAL_TERRITORY_VERSION_CONFLICT');
 assertPendingNominalAssociations(input.previous,input.masterGangId);
 assertPendingNominalAssociations(input.proposed,input.masterGangId);
 const previous=input.previous?.items ?? [];
 if(previous.some(old=>!input.proposed.items.some(item=>item.associationId===old.associationId)))
  throw new Error('NOMINAL_TERRITORY_HISTORY_REMOVAL_FORBIDDEN');
 const history: NominalAssociationRevisionRecord[]=[];
 const differences: {associationId:string;action:'ADD'|'MODIFY'|'RETIRE';previousRevision:number|null;nextRevision:number}[]=[];
 const items=input.proposed.items.map(candidate=>{
  const old=previous.find(item=>item.associationId===candidate.associationId);
  if(old && canonicalSnapshot(old)===canonicalSnapshot(candidate)) return structuredClone(old);
  if(old && candidate.contentRevision!==old.contentRevision+1) throw new Error('NOMINAL_TERRITORY_VERSION_CONFLICT');
  if(!old && (candidate.lifecycleStatus!=='ACTIVE' || candidate.contentRevision!==0)) throw new Error('NOMINAL_TERRITORY_NEW_STATE_INVALID');
  if(old && input.now<old.updatedAt) throw new Error('NOMINAL_TERRITORY_TIME_CONFLICT');
  const item={...structuredClone(candidate),
   associationId:old?.associationId ?? randomUUID(), createdAt:old?.createdAt ?? input.now,
   createdBy:old?.createdBy ?? input.actorInstitutionalUserId,updatedAt:input.now,updatedBy:input.actorInstitutionalUserId,
   ...(candidate.lifecycleStatus==='RETIRED' ? {retirement:{retiredAt:input.now,retiredBy:input.actorInstitutionalUserId,reason:input.reason}} : {}),
  };
  if(old) {
   const record={previous:structuredClone(old),actorInstitutionalUserId:input.actorInstitutionalUserId,recordedAt:input.now,reason:input.reason,auditCorrelationId:input.auditCorrelationId};
   assertNominalAssociationRevision(old,item,record,input.masterGangId); history.push(record);
  }
  differences.push({associationId:item.associationId,action:!old?'ADD':old.lifecycleStatus==='ACTIVE' && item.lifecycleStatus==='RETIRED'?'RETIRE':'MODIFY',previousRevision:old?.contentRevision ?? null,nextRevision:item.contentRevision});
  return item;
 });
 const collection={schemaVersion:NOMINAL_ASSOCIATIONS_SCHEMA_VERSION,contentRevision:(input.previous?.contentRevision ?? 0)+(differences.length?1:0),items};
 assertPendingNominalAssociations(collection,input.masterGangId);
 return {collection,history,differences,writesPerformed:0 as const,activation:'BLOCKED' as const};
}
export interface InstitutionalGangMutationOptions {
 influenceSelection?: import('@/modules/pandillas/pandillasInfluenceSelection').InfluenceChoice;
 requireExisting?: boolean;
 checkVersion?: boolean;
 expectedUpdatedAt?: number | null;
 /** Explicit CREATE, stable operation UUID; never an authorization switch. */
 requireAbsent?: boolean;
 operationId?: string;
}
type NominalTransactionSimulation = Pick<import('firebase-admin/firestore').Firestore,'doc'|'runTransaction'>;
/** Private executor: only the explicit server-test injection below supplies a runner.
 * There is deliberately no Firebase default and no serializable execution switch.
 * Canonical acquisition and plan creation finish before the retryable transaction.
 */
async function executeNominalTerritoryTransaction(
 plan: Extract<Awaited<ReturnType<typeof prepareNominalTerritoryCreation>>,{status:'PREPARED'}>
  | Extract<Awaited<ReturnType<typeof prepareNominalTerritoryTransaction>>,{status:'PREPARED'}>,
 runner: NominalTransactionSimulation,
) {
 const refs={project:runner.doc(plan.referencePaths.project),gang:runner.doc(plan.referencePaths.gang),audit:runner.doc(plan.referencePaths.audit)};
 await runner.runTransaction(async tx=>{
  await plan.apply(tx,refs);
 });
}
export async function mutateInstitutionalGang(session:unknown,input:{operation:'SAVE'|'DELETE';projectId:string;id?:string;data?:Record<string,any>;options?:InstitutionalGangMutationOptions;territoryRequest?:NominalTerritoryRequest},overrides:{authorize?:typeof authorizeInstitutionalProjectAccess;database?:typeof getInstitutionalAdminDb;
 // Server test injection only. No action, request field or env variable supplies this dependency.
 nominalSimulation?:NonNullable<Parameters<typeof prepareAuthorizedNominalTerritory>[2]>;
 nominalTransactionSimulation?:NominalTransactionSimulation;
 /** Trusted server composition only; HTTP/Server Action inputs cannot supply this callback. */
 whatsappReview?: (tx:import('firebase-admin/firestore').Transaction,context:{gangId:string;projectId:string;actorId:string})=>Promise<(document?:Record<string,any>)=>void>}={}) {
 if(overrides.whatsappReview&&input.operation!=='SAVE')throw Error('GANG_WHATSAPP_EVIDENCE_FORBIDDEN');
 if(input.operation==='SAVE') assertPrivateDossierWriteBlocked(input.data);
 if(!validAuthorizationId(input.projectId) || input.id!==undefined && !validAuthorizationId(input.id) || !['SAVE','DELETE'].includes(input.operation) || input.id?.startsWith('static-gang-'))throw new Error('GANG_INPUT_INVALID');
 if(input.operation==='SAVE' && (!input.data || input.data.projectId!==input.projectId || JSON.stringify(input.data).length>1000000))throw new Error('GANG_SOURCE_PROJECT_REQUIRED');
 // No request flag/options can activate pending territorial persistence.
 if(input.operation==='SAVE' && Object.hasOwn(input.data!,nominalField))throw new Error('NOMINAL_TERRITORY_WRITE_NOT_ACTIVATED');
 if(Object.hasOwn(input,'territoryRequest')) {
  // H.19 activation seam (NOT activated): after independent operational approval,
  // replace the test-only dependency gate/completeness check with the private
  // server composition above; pass its database() to the same executor after
  // authorization, canonical acquisition and plan creation. Return the confirmed
  // MASTER ID only after the transaction resolves; never report PREPARED as saved.
  // Preserve rejection of direct stored collections, all controls and legacy SAVE.
  // No request option, environment switch or second writer may select that path.
  if(!overrides.nominalSimulation) throw new Error('NOMINAL_TERRITORY_WRITE_NOT_ACTIVATED');
  if(input.operation!=='SAVE') throw new Error('NOMINAL_REQUEST_INVALID');
  const simulation=overrides.nominalSimulation;
  if(!simulation.identity || !simulation.authorize || !simulation.catalog || !simulation.now || input.id && !simulation.readGang)
   throw new Error('NOMINAL_SIMULATION_DEPENDENCIES_REQUIRED');
  assertNominalRequest(input.territoryRequest);
  const request=input.territoryRequest;
  const {id:ignored,projectId:ignoredProject,createdAt:ignoredTime,createdBy:ignoredCreator,updatedAt:ignoredUpdate,updatedBy:ignoredUpdater,...general}=input.data!;
  if(['createdAt','createdBy','updatedAt','updatedBy'].some(key=>Object.hasOwn(input.data!,key))) throw new Error('NOMINAL_CLIENT_METADATA_FORBIDDEN');
  if(input.data!.id!==undefined && input.data!.id!==input.id) throw new Error('GANG_INPUT_INVALID');
  const reason='Preparación aislada de solicitud territorial nominal';
  if(!input.id && (request.expectedUpdatedAt!==null || request.expectedContentRevision!==0)) throw new Error('NOMINAL_TERRITORY_VERSION_CONFLICT');
  const plan=input.id
   ? await prepareNominalTerritoryTransaction(session,{custodyProjectId:input.projectId,masterGangId:input.id,...request,reason},overrides.nominalSimulation,general)
   : await prepareNominalTerritoryCreation(session,{custodyProjectId:input.projectId,data:general,changes:request.changes,reason},overrides.nominalSimulation);
  if(plan.status!=='PREPARED') throw new Error('NOMINAL_PREPARATION_FAILED');
  const result:NominalTerritoryPreparationResult={...plan.preview,document:{...plan.preview.document,...general}};
  // Whitelist projection only: apply(), refs, clients and database handles never leave the server.
  assertSerializable(result);
  if(overrides.nominalTransactionSimulation) await executeNominalTerritoryTransaction(plan,overrides.nominalTransactionSimulation);
  return JSON.parse(JSON.stringify(result)) as NominalTerritoryPreparationResult;
 }
 if(input.operation==='SAVE'&&Array.isArray(input.data?.integrantes))input={...input,data:{...input.data,integrantes:input.data.integrantes.map(member=>validateMemberCapture(member))}};
 if(input.operation==='SAVE'&&input.data)input={...input,data:normalizeExecutivePinRadii(input.data)};
 const options=input.options;
 if(options && (options.requireExisting!==undefined && typeof options.requireExisting!=='boolean'
  || options.checkVersion!==undefined && typeof options.checkVersion!=='boolean'
  || options.requireAbsent!==undefined && typeof options.requireAbsent!=='boolean'))throw new Error('PANDILLAS_OPTIONS_INVALID');
 if(options?.operationId!==undefined && (!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(options.operationId)
  || input.operation!=='SAVE'))throw new Error('PANDILLAS_OPERATION_INVALID');
 if(options?.requireAbsent && (!options.operationId || input.id!==options.operationId || options.requireExisting || options.checkVersion
  || !Array.isArray(input.data?.integrantes) || input.data.integrantes.length))throw new Error('PANDILLAS_CREATE_MASTER_FIRST');
 if(input.operation==='SAVE' && (options?.requireExisting===true || options?.checkVersion===true) && !input.id)throw new Error('PANDILLAS_TARGET_ID_REQUIRED');
 if(options?.checkVersion===true && (!Object.prototype.hasOwnProperty.call(options,'expectedUpdatedAt')
  || options.expectedUpdatedAt!==null && (typeof options.expectedUpdatedAt!=='number' || !Number.isFinite(options.expectedUpdatedAt))))throw new Error('PANDILLAS_EXPECTED_VERSION_REQUIRED');
 const authorize=overrides.authorize||((request:Parameters<typeof authorizeInstitutionalProjectAccess>[0])=>options?.requireAbsent?authorizePandillasCatalogCreation(request):authorizePandillasGangAccess({...request,gangId:input.id}));
 const access=await authorize({sessionToken:session,projectId:input.projectId,action:'WRITE'});
 if(!access.allowed)throw new Error(['PROJECT_ACCESS_UNAUTHENTICATED','PROJECT_ACCESS_IDENTITY_NOT_FOUND','PROJECT_ACCESS_ROLE_UNSUPPORTED','PROJECT_ACCESS_REVOKED','PROJECT_ACCESS_UNAVAILABLE'].includes(access.code)?access.code:'GANG_ACCESS_DENIED');
 if(input.operation==='DELETE' && !canDeleteInstitutionalRecords(access.actor.role))throw new Error('GANG_DELETE_ADMIN_REQUIRED');
 let influence:Awaited<ReturnType<typeof import('./pandillasInfluenceSelectionService').prepareInfluenceSelection>>|undefined;
 if(options?.influenceSelection!==undefined){if(input.operation!=='SAVE'||!input.id||(!options.requireAbsent&&(!options.requireExisting||!options.checkVersion)))throw Error('INFLUENCE_SELECTION_INVALID');const {prepareInfluenceSelection}=await import('./pandillasInfluenceSelectionService');influence=await prepareInfluenceSelection(options.influenceSelection,input.id,input.projectId,access.actor);}
 const db=(overrides.database||getInstitutionalAdminDb)();const id=input.id||options?.operationId||randomUUID();const operationId=options?.operationId||randomUUID();
 const operationDigest=options?.operationId?createHash('sha256').update(canonicalSnapshot(omitAbsentGangProperties(input.data))).digest('hex'):null;
 const sourceInput=input;
 await db.runTransaction(async tx=>{
  let input=sourceInput;
  const parent=db.doc(`projects/${input.projectId}`),ref=db.doc(`pandillas/${id}`);const project=await tx.get(parent);const old=await tx.get(ref);
  if(!project.exists || project.data()?.deleted===true || project.data()?.estado==='ARCHIVADO' || project.data()?.status==='ARCHIVADO')throw new Error('GANG_PROJECT_UNAVAILABLE');
  if(old.exists && old.data()?.projectId!==input.projectId)throw new Error('GANG_CROSS_PROJECT');
  if(input.operation==='DELETE' && !old.exists)throw new Error('GANG_NOT_FOUND');
  if(input.operation==='DELETE' && old.data()?.integrantes?.some((member:any)=>member.sharedProfileId))throw Error('MEMBER_LINK_REMOVAL_BLOCKED');
  const finalizeWhatsappReview=overrides.whatsappReview?await overrides.whatsappReview(tx,{gangId:id,projectId:input.projectId,actorId:access.actor.institutionalUserId}):null;
  if(options?.requireAbsent) {
   for(const action of ['READ','WRITE'] as const) {
    const current=await authorize({sessionToken:session,projectId:input.projectId,action});
    if(!current.allowed || current.actor.institutionalUserId!==access.actor.institutionalUserId
     || current.projectId!==input.projectId || current.action!==action)throw new Error('PANDILLAS_AUTHORITY_CHANGED');
   }
  }
  const receiptRef=db.doc(`audit_logs/${operationId}`);
  if(operationDigest) {
   const receipt=await tx.get(receiptRef),previous=receipt.data();
   if(receipt.exists) {
    if(previous?.operationDigest!==operationDigest || previous.projectId!==input.projectId || previous.entityId!==id
     || previous.actorInstitutionalUserId!==access.actor.institutionalUserId || previous.action!=='GANG_SAVE' || previous.source!=='SERVER'
     || !old.exists)throw new Error('PANDILLAS_OPERATION_DIVERGENT');
    return; // Existing atomic receipt, not a second SAVE/audit.
   }
  }
  const oldData=old.exists?old.data()!:{};
  if(input.operation==='SAVE'&&oldData.integrantes?.some((member:any)=>member.sharedProfileId)&&!Array.isArray(input.data?.integrantes))throw Error('MEMBER_LINK_REMOVAL_BLOCKED');
  if(input.operation==='SAVE')assertGangRecordRemovalAllowed(access.actor.role,oldData,input.data!);
  // Until private storage is authorized, never erase a hidden block through a legacy replacement.
  if(input.operation==='SAVE') assertPrivateDossierWriteBlocked(oldData);
  if(input.operation==='SAVE') {
   if(options?.requireAbsent && old.exists)throw new Error('PANDILLAS_IDENTITY_COLLISION');
   if(options?.requireExisting===true && !old.exists)throw new Error('PANDILLAS_TARGET_NOT_FOUND');
   if(options?.checkVersion===true) {
    const actualUpdatedAt=Object.prototype.hasOwnProperty.call(oldData,'updatedAt')?oldData.updatedAt:null;
    if(actualUpdatedAt!==options.expectedUpdatedAt)throw new Error('PANDILLAS_VERSION_CONFLICT');
   }
  }
  if(!overrides.whatsappReview&&Object.hasOwn(input.data??{},'whatsappEvidence')&&canonicalSnapshot(input.data!.whatsappEvidence)!==canonicalSnapshot(oldData.whatsappEvidence))throw Error('GANG_WHATSAPP_EVIDENCE_FORBIDDEN');
  if(input.operation==='SAVE'&&Object.hasOwn(input.data!,'inegiInfluenceSelection')&&canonicalSnapshot(input.data!.inegiInfluenceSelection)!==canonicalSnapshot(oldData.inegiInfluenceSelection))throw Error('INFLUENCE_METADATA_FORBIDDEN');
  if(influence){for(const action of ['READ','WRITE'] as const){const fresh=await authorize({sessionToken:session,projectId:input.projectId,action});if(!fresh.allowed||fresh.actor.institutionalUserId!==access.actor.institutionalUserId)throw Error('GANG_ACCESS_DENIED');}}
  if(['EXPLICIT_PANDILLAS_CATALOG_GRANT','PLATFORM_OPERATOR_ROLE_GRANT'].includes(access.authorizationBasis)){
   const fresh=await authorize({sessionToken:session,projectId:input.projectId,action:'WRITE'});
   if(!fresh.allowed||fresh.actor.institutionalUserId!==access.actor.institutionalUserId||fresh.actor.username!==access.actor.username||fresh.actor.role!==access.actor.role)throw Error('GANG_ACCESS_DENIED');
  }
  // Read reviewed identities before any writes; update the snapshot in the same CAS transaction.
  const identityChanges: Awaited<ReturnType<typeof planMemberPhotoContinuity>> = [];
  const captureIdentities=input.operation==='SAVE'&&Array.isArray(input.data?.integrantes)?await preserveMemberCaptureIdentities(oldData.integrantes||[],input.data.integrantes):null;
  const sharedNow=Math.max(Date.now(),typeof oldData.updatedAt==='number'?oldData.updatedAt+1:0);
  let sharedWrites=new Map<string,Record<string,any>>();
  if(captureIdentities){
   const plan=await prepareSharedMemberSave({db,tx,gangId:id,before:oldData,after:{...input.data,integrantes:captureIdentities.members},now:sharedNow,actor:access.actor.username,
    authorize:async(gangId,projectId)=>{for(const action of ['READ','WRITE'] as const){const grant=await (overrides.authorize?overrides.authorize({sessionToken:session,projectId,action}):authorizePandillasGangAccess({sessionToken:session,projectId,gangId,action}));if(!grant.allowed||grant.projectId!==projectId||grant.actor.institutionalUserId!==access.actor.institutionalUserId)throw Error('MEMBER_LINK_DENIED');}}});
   sharedWrites=plan.writes;
   for(const continuity of captureIdentities.continuities){
    const hashes=await Promise.all(captureIdentities.members.map(legacyMemberFingerprint)),index=hashes.indexOf(continuity.nextFingerprint);
    if(index>=0)continuity.nextFingerprint=await legacyMemberFingerprint(plan.members[index]);
   }
   input={...input,data:{...input.data,integrantes:plan.members}};
  }
  if (input.operation === 'SAVE' && Array.isArray(oldData.integrantes) && oldData.integrantes.length
      && Array.isArray(input.data?.integrantes) && canonicalSnapshot(oldData.integrantes) !== canonicalSnapshot(input.data.integrantes)) {
    const snapshot = await tx.get(db.collection(`projects/${input.projectId}/pandillasMemberIdentities`).where('gangId', '==', id).limit(201));
    if (snapshot.docs.length > 200) throw new Error('R4_DOSSIER_CAPACITY');
    const identities = snapshot.docs.map(row => ({...row.data(), documentId: row.id})) as Array<MemberPhotoIdentity & {documentId: string}>;
    identityChanges.push(...await planMemberPhotoContinuity(oldData.integrantes, input.data.integrantes,
      identities.filter(row => row.id === row.documentId && row.projectId === input.projectId && row.gangId === id),captureIdentities?.continuities));
  }
  const now=Math.max(Date.now(),typeof oldData.updatedAt==='number'&&Number.isFinite(oldData.updatedAt)?oldData.updatedAt+1:0);
  if(input.operation==='SAVE') {
   if(Object.hasOwn(input.data!,'pandillasCustody') && canonicalSnapshot(input.data!.pandillasCustody)!==canonicalSnapshot(oldData.pandillasCustody))throw new Error('PANDILLAS_CUSTODY_REBIND_FORBIDDEN');
   const {id:ignored,createdBy:clientCreator,createdAt:clientTime,updatedBy:clientUpdater,pandillasCustody:ignoredCustody,...data}=input.data!;
   const document={...omitAbsentGangProperties(data),
    ...(Object.hasOwn(data,'informationReservation')?{informationReservation:parseInformationReservation(data.informationReservation)}:Object.hasOwn(oldData,'informationReservation')?{informationReservation:parseInformationReservation(oldData.informationReservation)}:{}),
    ...(Object.hasOwn(oldData,nominalField)?{[nominalField]:oldData[nominalField]}:{}),
    ...(oldData.pandillasCustody?{pandillasCustody:oldData.pandillasCustody}:{}),
    ...(oldData.whatsappEvidence&&!overrides.whatsappReview?{whatsappEvidence:oldData.whatsappEvidence}:{}),
    ...(options?.requireAbsent?{pandillasCustody:{schema:'PANDILLAS_CUSTODY_V1',masterGangId:id,custodyProjectId:input.projectId},fechaRegistro:now}:{}),
    ...(influence?{zonaInfluencia:influence.name,coloniasAsociadas:[influence.name,...(Array.isArray(data.coloniasAsociadas)?data.coloniasAsociadas.filter((n:unknown)=>typeof n==='string'&&n!==influence!.name):[])],inegiInfluenceSelection:influence.selection}:oldData.inegiInfluenceSelection?{inegiInfluenceSelection:oldData.inegiInfluenceSelection,zonaInfluencia:oldData.inegiInfluenceSelection.colonyName,coloniasAsociadas:[oldData.inegiInfluenceSelection.colonyName,...(Array.isArray(data.coloniasAsociadas)?data.coloniasAsociadas.filter((n:unknown)=>n!==oldData.inegiInfluenceSelection.colonyName):[])]}:{}),
    projectId:input.projectId,
    createdBy:Object.prototype.hasOwnProperty.call(oldData,'createdBy')?oldData.createdBy:access.actor.username,
    createdAt:Object.prototype.hasOwnProperty.call(oldData,'createdAt')?oldData.createdAt:now,
    updatedBy:access.actor.username,updatedAt:now};
        if(Array.isArray(document.geometrias)&&document.geometrias.some((shape:any)=>['executive-meeting-pin','executive-influence-pin'].includes(shape?.id))){
      const selected=document.inegiInfluenceSelection;if(!selected)throw Error('GANG_EXECUTIVE_COLONY_REQUIRED');
      const {readExecutiveColonyGeometry}=await import('./executiveColonyMapService');const {validateExecutivePins}=await import('@/modules/pandillas/executivePins');
      const colony=await readExecutiveColonyGeometry({cvegeo:selected.cvegeo,municipalityCode:selected.municipalityCode},false);validateExecutivePins(document.geometrias,colony.geometry);
     }
finalizeWhatsappReview?.(document);
for(const [path,data] of sharedWrites)tx.set(db.doc(path),omitAbsentGangProperties(data));
if(options?.requireAbsent)tx.create(ref,document);else tx.set(ref,document);
   for (const change of identityChanges) tx.update(db.doc(`projects/${input.projectId}/pandillasMemberIdentities/${change.identity.id}`), {
    legacyMemberFingerprint: change.fingerprint,...(change.name?{legacyMemberName:change.name}:{}), version: change.identity.version + 1, updatedAt: now,
   });

  }else tx.delete(ref);
  if(influence)tx.set(db.doc(`projects/${input.projectId}/pandillasBaseMapLinks/${id}`),influence.link);
  tx.create(receiptRef,{...(sharedWrites.size?{sharedMemberProfileIds:[...sharedWrites.keys()].filter(path=>path.startsWith('pandillasSharedMembers/')).map(path=>path.split('/')[1]),synchronizedGangIds:[...sharedWrites.keys()].filter(path=>path.startsWith('pandillas/')).map(path=>path.split('/')[1])}:{}),...(identityChanges.length ? {continuedPhotoIdentityIds:identityChanges.map(change=>change.identity.id)} : {}),...(access.authorizationBasis==='EXPLICIT_PANDILLAS_CATALOG_GRANT'?{authorizationBasis:access.authorizationBasis,authorizationPolicyVersion:access.policyVersion}:{}),...(influence?{influenceSelection:influence.selection}:{}),projectId:input.projectId,entityId:id,action:`GANG_${input.operation}`,actorInstitutionalUserId:access.actor.institutionalUserId,user:access.actor.username,timestamp:now,source:'SERVER',...(input.operation==='SAVE' && Object.keys(gangRecordReductions(oldData,input.data!)).length ? {removedRecordCounts:gangRecordReductions(oldData,input.data!),actorRole:access.actor.role} : {}),...(operationDigest?{operationId,operationDigest}:{})});
 });return id;
}
