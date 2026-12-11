import {normalizeExecutivePinRadii} from '@/modules/pandillas/executivePins';
import { excludePrivateDossierData } from '@/modules/pandillas/dossierPrivateAddress';
import 'server-only';
import { cookies } from 'next/headers';
import { resolvePandillasCustodyScope } from './pandillasCustodyResolver';
import { resolveGangPrimaryPhotoUrls } from './institutionalPandillasPhotoBoundary';
import { readInstitutionalCollection } from '@/lib/institutionalCollectionActions';
import type { GangEntity } from '@/modules/pandillas/pandillas.mapper';
import { resolveLegacyPandillasCustody, resolvePandillasMasterVersion } from '@/modules/pandillas/pandillasMasterContracts';
import type { PandillasMasterGang } from '@/modules/pandillas/pandillasMasterContracts';
import { resolveInstitutionalDossierIdentity, type DossierIdentityReadDependencies } from './pandillasDossierIdentityReadAdapter';
import type { DossierIdentityResult, DossierIdentitySnapshot } from './pandillasDossierIdentityResolver';
import { photoId, photoHash } from '@/modules/pandillas/photo-evidence/storagePaths';
import { verifyLegacyBinding } from '@/modules/pandillas/photo-evidence/identity';


/** Temporary CAT091E diagnostics. Never serialize arbitrary errors or their messages. */
export type R4DiagnosticStage = 'SESSION'|'PROJECT_READ'|'CUSTODY'|'FIRESTORE_R4_READ'|'R4_SELECTION'|'FINAL_REVALIDATION'|'FIREBASE_INIT'|'MASTER_READ'|'R4_QUERY'|'SNAPSHOT_VALIDATION';
const diagnosticStages = ['SESSION','PROJECT_READ','CUSTODY','FIRESTORE_R4_READ','R4_SELECTION','FINAL_REVALIDATION','FIREBASE_INIT','MASTER_READ','R4_QUERY','SNAPSHOT_VALIDATION'];
const diagnosticCodes = ['UNKNOWN','PROJECT_ACCESS_UNAUTHENTICATED','PROJECT_ACCESS_IDENTITY_NOT_FOUND',
  'PROJECT_ACCESS_UNAVAILABLE','PROJECT_ACCESS_ROLE_UNSUPPORTED','PROJECT_ACCESS_DENIED','PROJECT_ACCESS_REVOKED',
  'DEPENDENCIES_REQUIRED','INPUT_INVALID','MASTER_UNAVAILABLE','PROJECT_UNAVAILABLE','GANG_MISMATCH','CUSTODY_MISMATCH',
  'MASTER_VERSION_CONFLICT','IDENTITY_VERSION_CONFLICT','IDENTITY_RETIRED','IDENTITY_INCONSISTENT','SELECTION_STALE',
  'AUTHORIZATION_SCOPE_MISMATCH','LEGACY_MEMBER_AMBIGUOUS','LEGACY_MEMBER_ABSENT','IDENTITY_AMBIGUOUS','IDENTITY_ABSENT',
  'LEGACY_SNAPSHOT_CHANGED','SELECTION_RESOLUTION_UNAVAILABLE','SESSION_REJECTED','READ_DENIED','READ_REVOKED',
  'IDENTITY_READ_CAPACITY','IDENTITY_READ_INCONSISTENT','MASTER_DOCUMENT_INCONSISTENT',
  'FIREBASE_ADMIN_EXPLICIT_CREDENTIALS_REQUIRED','FIREBASE_ADMIN_EXPLICIT_CREDENTIALS_INCOMPLETE',
  'FIREBASE_ADMIN_PROJECT_MISMATCH','FIREBASE_ADMIN_CREDENTIAL_PROJECT_MISMATCH','FIREBASE_ADMIN_INITIALIZATION_FAILED',
  'SDK_CANCELLED','SDK_UNKNOWN','SDK_INVALID_ARGUMENT','SDK_DEADLINE_EXCEEDED','SDK_NOT_FOUND',
  'SDK_ALREADY_EXISTS','SDK_PERMISSION_DENIED','SDK_RESOURCE_EXHAUSTED','SDK_FAILED_PRECONDITION','SDK_ABORTED',
  'SDK_OUT_OF_RANGE','SDK_UNIMPLEMENTED','SDK_INTERNAL','SDK_UNAVAILABLE','SDK_DATA_LOSS','SDK_UNAUTHENTICATED',
  'ECONNREFUSED','ENOTFOUND','ETIMEDOUT','28P01','42501','permission-denied','unavailable','unauthenticated'];
export function diagnoseR4(stage:R4DiagnosticStage,result:'OK'|'REJECTED'|'ERROR',code:unknown='UNKNOWN',error?:unknown):void {
  if(process.env.PANDILLAS_R4_DIAGNOSTICS !== '1')return;
  try {
    const value=error as {code?:unknown;name?:unknown}|undefined;
    const candidate=code === 'UNKNOWN' ? value?.code : code;
    // Explicit gRPC status mapping: unknown numbers and arbitrary strings remain UNKNOWN.
    const sdkCodes:Record<number,string>={1:'SDK_CANCELLED',2:'SDK_UNKNOWN',3:'SDK_INVALID_ARGUMENT',4:'SDK_DEADLINE_EXCEEDED',
      5:'SDK_NOT_FOUND',6:'SDK_ALREADY_EXISTS',7:'SDK_PERMISSION_DENIED',8:'SDK_RESOURCE_EXHAUSTED',9:'SDK_FAILED_PRECONDITION',
      10:'SDK_ABORTED',11:'SDK_OUT_OF_RANGE',12:'SDK_UNIMPLEMENTED',13:'SDK_INTERNAL',14:'SDK_UNAVAILABLE',15:'SDK_DATA_LOSS',16:'SDK_UNAUTHENTICATED'};
    const normalized=typeof candidate==='number'&&Object.prototype.hasOwnProperty.call(sdkCodes,candidate)?sdkCodes[candidate]:candidate;
    const classes=['Error','TypeError','RangeError','SyntaxError','ProjectAccessError','FirebaseError'];
    const record={stage:diagnosticStages.includes(stage)?stage:'UNKNOWN',
      code:typeof normalized==='string'&&diagnosticCodes.includes(normalized)?normalized:'UNKNOWN',
      exceptionClass:typeof value?.name==='string'&&classes.includes(value.name)?value.name:'UNKNOWN',
      result:['OK','REJECTED','ERROR'].includes(result)?result:'UNKNOWN'};
    console.info('[R4_DIAGNOSTIC]',record);
  }catch{/* Diagnostics must never change institutional outcomes, including logger failures. */}
}

export interface DossierR4Selection {
  gangId:string; expectedCustodyProjectId:string; legacyMemberName:string; legacyMemberFingerprint:string;
  expectedMasterUpdatedAt:number|null; expectedIdentityVersion:number|null;
}
export interface DossierR4SelectionDependencies extends DossierIdentityReadDependencies {
  /** Consistent parent/MASTER/R4 snapshot only; no private collection or photo reads. */
  readSelectionSnapshot:(scope:{custodyProjectId:string;gangId:string})=>Promise<DossierIdentitySnapshot>;
  isCurrentSelection:()=>boolean;
}
export type DossierR4SelectionResult=DossierIdentityResult
  |{status:'SESSION_REJECTED';code:'SESSION_REJECTED'}
  |{status:'READ_DENIED';code:'READ_DENIED'|'READ_REVOKED'};

/** Structural compatibility only: existing session/project grants remain authoritative.
 * No cache, new persistence, autonomous writes, or R4 relocation. */
export class InstitutionalPandillasRepository {
  /** Inactive preparation: explicit server dependencies required, no default connection. */
  async resolveDossierR4Selection(session:unknown,input:DossierR4Selection,deps:DossierR4SelectionDependencies):Promise<DossierR4SelectionResult> {
    let stage:R4DiagnosticStage='R4_SELECTION';
    const blocked=(code:string):DossierR4SelectionResult=>{diagnoseR4(stage,'REJECTED',code);return {status:'BLOCKED',code};};
    const reconcile=(code:string):DossierR4SelectionResult=>{diagnoseR4(stage,'REJECTED',code);return {status:'RECONCILIATION_REQUIRED',code};};
    const sessionRejected=():DossierR4SelectionResult=>({status:'SESSION_REJECTED',code:'SESSION_REJECTED'});
    const sessionCodes=['PROJECT_ACCESS_UNAUTHENTICATED','PROJECT_ACCESS_IDENTITY_NOT_FOUND'];
    let lastDenial:string|null=null;
    try {
      if(!deps||['identity','authorize','custody','database','readSelectionSnapshot','isCurrentSelection'].some(k=>typeof (deps as unknown as Record<string,unknown>)[k]!=='function'))return blocked('DEPENDENCIES_REQUIRED');
      if(!input||Object.keys(input).some(k=>!['gangId','expectedCustodyProjectId','legacyMemberName','legacyMemberFingerprint','expectedMasterUpdatedAt','expectedIdentityVersion'].includes(k)))return blocked('INPUT_INVALID');
      photoId(input.gangId);photoId(input.expectedCustodyProjectId);photoHash(input.legacyMemberFingerprint);
      if(typeof input.legacyMemberName!=='string'||!input.legacyMemberName.trim()||input.legacyMemberName.length>300
        ||input.expectedMasterUpdatedAt!==null&&(!Number.isFinite(input.expectedMasterUpdatedAt)||input.expectedMasterUpdatedAt<0)
        ||input.expectedIdentityVersion!==null&&(!Number.isSafeInteger(input.expectedIdentityVersion)||input.expectedIdentityVersion<1))return blocked('INPUT_INVALID');
      if(typeof session!=='string'||!session)return sessionRejected();
      stage='SESSION';
      const actor=await deps.identity(session);diagnoseR4(stage,'OK');
      stage='CUSTODY';
      const custody=await deps.custody(input.gangId);
      if(!custody)return blocked('MASTER_UNAVAILABLE');
      if(custody.masterGangId!==input.gangId)return blocked('GANG_MISMATCH');
      if(custody.custodyProjectId!==input.expectedCustodyProjectId)return blocked('CUSTODY_MISMATCH');
      diagnoseR4(stage,'OK');
      const scope={custodyProjectId:custody.custodyProjectId,gangId:input.gangId};
      const authorize:typeof deps.authorize=async request=>{
        const access=await deps.authorize(request);
        if(!access.allowed)lastDenial=access.code;
        return access;
      };
      const checkAccess=async():Promise<DossierR4SelectionResult|null>=>{
        const access=await authorize({sessionToken:session,projectId:scope.custodyProjectId,action:'READ'});
        if(!access.allowed)return sessionCodes.includes(access.code)?sessionRejected():{status:'READ_DENIED',code:access.code==='PROJECT_ACCESS_REVOKED'?'READ_REVOKED':'READ_DENIED'};
        if(access.actor.institutionalUserId!==actor.institutionalUserId||access.projectId!==scope.custodyProjectId||access.action!=='READ')return blocked('AUTHORIZATION_SCOPE_MISMATCH');
        return deps.isCurrentSelection()?null:blocked('SELECTION_STALE');
      };
      stage='PROJECT_READ';
      const accessFailure=await checkAccess();if(accessFailure)return accessFailure;
      const select=async(snapshot:DossierIdentitySnapshot)=>{
        if(!snapshot.project||snapshot.project.deleted!==undefined&&snapshot.project.deleted!==false||snapshot.project.estado==='ARCHIVADO'||snapshot.project.status==='ARCHIVADO')return {failure:blocked('PROJECT_UNAVAILABLE')};
        const gang=snapshot.gang;
        if(!gang||gang.deleted!==undefined&&gang.deleted!==false)return {failure:blocked('MASTER_UNAVAILABLE')};
        if(gang.id!==input.gangId)return {failure:blocked('GANG_MISMATCH')};
        if(gang.projectId!==scope.custodyProjectId)return {failure:blocked('CUSTODY_MISMATCH')};
        if(resolvePandillasMasterVersion(gang).updatedAt!==input.expectedMasterUpdatedAt||input.expectedMasterUpdatedAt!==custody.masterVersion.updatedAt)return {failure:blocked('MASTER_VERSION_CONFLICT')};
        const members=(gang.integrantes||[]).filter(member=>member.nombre===input.legacyMemberName);
        if(members.length!==1)return {failure:reconcile(members.length?'LEGACY_MEMBER_AMBIGUOUS':'LEGACY_MEMBER_ABSENT')};
        // Name/fingerprint locate an existing reviewed identity; neither emits an ID.
        const matches=snapshot.identities.filter(row=>row.identity.legacyMemberName===input.legacyMemberName||row.identity.legacyMemberFingerprint===input.legacyMemberFingerprint);
        if(matches.length!==1)return {failure:reconcile(matches.length?'IDENTITY_AMBIGUOUS':'IDENTITY_ABSENT')};
        const row=matches[0],identity=row.identity;
        if(row.documentId!==identity.id)return {failure:blocked('IDENTITY_INCONSISTENT')};
        photoId(identity.id);
        if(identity.gangId!==input.gangId)return {failure:blocked('GANG_MISMATCH')};
        if(identity.projectId!==scope.custodyProjectId)return {failure:blocked('CUSTODY_MISMATCH')};
        if(identity.status==='RETIRED')return {failure:blocked('IDENTITY_RETIRED')};
        if(identity.status!=='ACTIVE'||!Number.isSafeInteger(identity.version)||identity.version<1)return {failure:blocked('IDENTITY_INCONSISTENT')};
        if(input.expectedIdentityVersion!==null&&input.expectedIdentityVersion!==identity.version)return {failure:blocked('IDENTITY_VERSION_CONFLICT')};
        if(identity.legacyMemberName!==input.legacyMemberName||identity.legacyMemberFingerprint!==input.legacyMemberFingerprint)return {failure:reconcile('LEGACY_SNAPSHOT_CHANGED')};
        try{await verifyLegacyBinding(gang,identity);}catch{return {failure:reconcile('LEGACY_SNAPSHOT_CHANGED')};}
        return {identity};
      };
      stage='FIRESTORE_R4_READ';
      const snapshot=await deps.readSelectionSnapshot(scope);diagnoseR4(stage,'OK');
      stage='R4_SELECTION';
      const selected=await select(snapshot);
      if(selected.failure)return selected.failure;
      const identity=selected.identity!;
      const result=await resolveInstitutionalDossierIdentity(session,{gangId:input.gangId,memberIdentityId:identity.id,
        expectedIdentityVersion:identity.version,expectedMasterUpdatedAt:input.expectedMasterUpdatedAt},deps.isCurrentSelection,{...deps,authorize});
      if(lastDenial&&sessionCodes.includes(lastDenial))return sessionRejected();
      diagnoseR4(stage,result.status==='VERIFIED'?'OK':'REJECTED',result.status==='VERIFIED'?'UNKNOWN':result.code);
      if(result.status!=='VERIFIED'){
        if(result.code==='SESSION_REJECTED')return sessionRejected();
        if(result.code==='READ_DENIED'||result.code==='READ_REVOKED')return {status:'READ_DENIED',code:result.code};
        return result;
      }
      // Reject changed selection evidence across discovery and CAT063's transaction.
      // This is version/content validation, not SQL/Firestore distributed atomicity.
      stage='FINAL_REVALIDATION';
      const fresh=await select(await deps.readSelectionSnapshot(scope));
      if(fresh.failure)return fresh.failure;
      if(fresh.identity!.id!==result.scope.memberIdentityId||fresh.identity!.version!==result.identityVersion)return blocked('IDENTITY_VERSION_CONFLICT');
      const finalFailure=await checkAccess();if(finalFailure)return finalFailure;
      diagnoseR4(stage,'OK');
      return {status:'VERIFIED',scope:{...result.scope},identityVersion:result.identityVersion,masterUpdatedAt:result.masterUpdatedAt,privateStorageEligibility:'BLOCKED'};
    }catch(error){
      diagnoseR4(stage,'ERROR','UNKNOWN',error);
      const code=(error as {code?:unknown})?.code;
      return typeof code==='string'&&sessionCodes.includes(code)?sessionRejected():blocked('SELECTION_RESOLUTION_UNAVAILABLE');
    }
  }
  async listMasterGangs(): Promise<PandillasMasterGang[]> {
    const gangs = await readInstitutionalCollection('pandillas') as GangEntity[];
    return gangs.map(gang => {
      const custody = resolveLegacyPandillasCustody(gang);
      const { projectId: legacyCustody, id, ...data } = excludePrivateDossierData(normalizeExecutivePinRadii(gang));
      return { ...data, id: custody.masterGangId,
        scope: Object.freeze({ kind: 'MASTER' as const, gangId: custody.masterGangId,
          version: resolvePandillasMasterVersion(gang) }), custody };
    });
  }
  async getMasterGang(gangId: string): Promise<PandillasMasterGang | null> {
    const matches = (await this.listMasterGangs()).filter(gang => gang.id === gangId);
    if (matches.length > 1) throw new Error('PANDILLAS_MASTER_AMBIGUOUS');
    return matches[0] ?? null;
  }
  async resolveCustodyScope(gangId: string) {
    return resolvePandillasCustodyScope(gangId);
  }
  async getMasterVersion(gangId: string) {
    return (await this.getMasterGang(gangId))?.scope.version ?? null;
  }
  /** Legacy literal selector, not an identity ID. Ambiguous names never resolve implicitly. */
  async getMasterMember(gangId: string, selector: { legacyMemberName: string }) {
    const gang = await this.getMasterGang(gangId);
    if (!gang) return null;
    const matches = gang.integrantes.filter(member => member.nombre === selector.legacyMemberName);
    if (matches.length > 1) throw new Error('PANDILLAS_MEMBER_RECONCILIATION_REQUIRED');
    return matches[0] ?? null;
  }
  /** Uses opaque R4 member identity, not a name/index/fingerprint as identity.
   * The existing boundary verifies identity binding, review, hashes and fresh READ grants. */
  async resolveMasterMemberEvidence(gangId: string, memberIdentityId: string) {
    if (!memberIdentityId || typeof memberIdentityId !== 'string') throw new Error('PANDILLAS_MEMBER_ID_REQUIRED');
    const resolved = await this.resolveMasterGangEvidence(gangId);
    if (!resolved) return null;
    const { custody, result } = resolved;
    if (result.projectId !== custody.custodyProjectId || result.gangId !== custody.masterGangId) {
      throw new Error('PANDILLAS_EVIDENCE_SCOPE_MISMATCH');
    }
    const matches = result.items.filter(item => item.memberId === memberIdentityId);
    if (matches.length > 1) throw new Error('PANDILLAS_MEMBER_RECONCILIATION_REQUIRED');
    if (!matches.length) return null;
    return { scope: { kind: 'MASTER' as const, gangId, memberId: memberIdentityId, version: custody.masterVersion },
      custody, expiresAt: result.expiresAt, evidence: matches[0] };
  }
  async resolveMasterMemberPrimaryPhoto(gangId: string, memberIdentityId: string) {
    const result = await this.resolveMasterMemberEvidence(gangId, memberIdentityId);
    return result ? { scope: result.scope, custody: result.custody, expiresAt: result.expiresAt,
      primaryPhoto: result.evidence.primaryPhoto } : null;
  }
  /** One authorized batch for UI cards; preserves existing R4 integrity and refresh policy. */
  async resolveMasterGangEvidence(gangId: string) {
    const custody = await this.resolveCustodyScope(gangId);
    if (!custody) return null;
    const result = await resolveGangPrimaryPhotoUrls((await cookies()).get('ceipol_session')?.value,
      { projectId: custody.custodyProjectId, gangId: custody.masterGangId });
    if (result.projectId !== custody.custodyProjectId || result.gangId !== custody.masterGangId) {
      throw new Error('PANDILLAS_EVIDENCE_SCOPE_MISMATCH');
    }
    return { custody, result };
  }
}
