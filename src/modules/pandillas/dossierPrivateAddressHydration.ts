import type { createSyntheticPrivateDossierCoordinator } from '@/services/pandillasPrivateDossierTransactionCoordinator';
import type { DossierIdentityResult, DossierIdentityRequest } from '@/services/pandillasDossierIdentityResolver';
import type { GeoProofContent } from '@/services/pandillasDossierGeoProof';
import { validatePrivateScope, validatePrivateRevision, validatePrivateGeography,
  type PrivateScope, type PrivateGeography } from './dossierPrivateValidation';

type PrivateRead = Awaited<ReturnType<ReturnType<typeof createSyntheticPrivateDossierCoordinator>['read']>>;
export interface PrivateHydrationSelection {
  scope: PrivateScope;
  identity: DossierIdentityRequest;
  generation: number;
  minimumRevision: number | null;
}
export interface PrivateHydrationContext {
  requested: PrivateHydrationSelection;
  current: PrivateHydrationSelection;
  resolvedIdentity: DossierIdentityResult;
  /** Optional trusted lookup result; the current private record does not store these IDs. */
  territorialReference: null | { scope: PrivateScope; revision: number; reference: GeoProofContent['territory'] };
}
export type PrivateHydrationResult =
  | { status:'HYDRATED'; state:{scope:PrivateScope;revision:number;geography:PrivateGeography;
      territory:GeoProofContent['territory']|null;territoryStatus:'AVAILABLE'|'UNAVAILABLE';
      institutionalEligibility:'BLOCKED';residenceAccredited:false} }
  | { status:'ABSENT' }
  | { status:'DISCARDED';code:'STALE_SELECTION' }
  | { status:'BLOCKED';code:string };

const equalScope=(a:PrivateScope,b:PrivateScope)=>a.custodyProjectId===b.custodyProjectId
  && a.gangId===b.gangId && a.memberIdentityId===b.memberIdentityId;
const equalIdentity=(a:DossierIdentityRequest,b:DossierIdentityRequest)=>a.gangId===b.gangId
  && a.memberIdentityId===b.memberIdentityId && a.expectedIdentityVersion===b.expectedIdentityVersion
  && a.expectedMasterUpdatedAt===b.expectedMasterUpdatedAt;
const safeFailure=new Set(['SESSION_REJECTED','ACCESS_DENIED','IDENTITY_REJECTED','SCOPE_MISMATCH','HISTORY_POLICY_REQUIRED','SYNTHETIC_ONLY','TRANSACTION_UNAVAILABLE']);

/** Pure projection, not authentication, authorization or verification of coordinate origin. */
export function hydratePrivateAddress(read:PrivateRead,context:PrivateHydrationContext):PrivateHydrationResult {
  try {
    const {requested,current,resolvedIdentity:identity}=context;
    if (!Number.isSafeInteger(current.generation)||current.generation<0
      ||!Number.isSafeInteger(requested.generation)||requested.generation<0) return {status:'BLOCKED',code:'SELECTION_INVALID'};
    if (requested.generation!==current.generation||!equalScope(requested.scope,current.scope)
      ||!equalIdentity(requested.identity,current.identity)) return {status:'DISCARDED',code:'STALE_SELECTION'};
    if (identity.status!=='VERIFIED') return {status:'BLOCKED',code:'IDENTITY_NOT_VERIFIED'};
    if (!validatePrivateScope(current.scope,identity.scope).structurallyValid
      ||current.identity.gangId!==current.scope.gangId||current.identity.memberIdentityId!==current.scope.memberIdentityId
      ||current.identity.expectedIdentityVersion!==identity.identityVersion
      ||current.identity.expectedMasterUpdatedAt!==identity.masterUpdatedAt) return {status:'BLOCKED',code:'IDENTITY_SCOPE_CONFLICT'};
    for(const revision of [requested.minimumRevision,current.minimumRevision]) {
      if(revision!==null&&!validatePrivateRevision(revision,revision,Number(revision)+1).structurallyValid)
        return {status:'BLOCKED',code:'REVISION_INVALID'};
    }
    if (read.status==='BLOCKED') return {status:'BLOCKED',code:safeFailure.has(read.code)?read.code:'PRIVATE_READ_REJECTED'};
    if (read.status!=='SIMULATED_READ') return {status:'BLOCKED',code:'READ_INVALID'};
    if (read.record===null) return current.minimumRevision===null&&requested.minimumRevision===null
      ?{status:'ABSENT'}:{status:'BLOCKED',code:'RECORD_DISAPPEARED'};
    const record=read.record;
    if(record.schemaVersion!==1||record.institutionalEligibility!=='BLOCKED'
      ||!validatePrivateScope(record.scope,current.scope).structurallyValid||record.identityVersion!==identity.identityVersion)
      return {status:'BLOCKED',code:'RECORD_SCOPE_INVALID'};
    if(!validatePrivateRevision(record.revision,record.revision,record.revision+1).structurallyValid)
      return {status:'BLOCKED',code:'REVISION_INVALID'};
    if(record.revision<Math.max(requested.minimumRevision??0,current.minimumRevision??0)) return {status:'BLOCKED',code:'STALE_REVISION'};
    if(!validatePrivateGeography(record.geography).structurallyValid||record.geography.locationStatus==='PROPOSED')
      return {status:'BLOCKED',code:'GEOGRAPHY_INVALID'};
    let territory:GeoProofContent['territory']|null=null;
    if(context.territorialReference){
      const ref=context.territorialReference;
      if(!validatePrivateScope(ref.scope,current.scope).structurallyValid||ref.revision!==record.revision)
        return {status:'BLOCKED',code:'TERRITORY_SCOPE_CONFLICT'};
      // Missing identifiers stay unavailable. Never recover identifiers from names.
      if(ref.reference?.municipalityCode&&ref.reference?.cvegeo){
        if(ref.reference.provenance!=='UNACCREDITED'||!/^(00[1-9]|01[01])$/.test(ref.reference.municipalityCode)
          ||!/^01\d{11}$/.test(ref.reference.cvegeo)||ref.reference.cvegeo.slice(2,5)!==ref.reference.municipalityCode)
          return {status:'BLOCKED',code:'TERRITORY_INVALID'};
        territory={municipalityCode:ref.reference.municipalityCode,cvegeo:ref.reference.cvegeo,provenance:ref.reference.provenance};
      }
    }
    // Explicit projection omits actors, dates, proof and historical private content.
    const g=record.geography;
    const geography:PrivateGeography={address:{municipality:g.address.municipality,neighborhood:g.address.neighborhood,
      street:g.address.street,exteriorNumber:g.address.exteriorNumber},locationStatus:g.locationStatus,
      candidate:g.candidate?{latitude:g.candidate.latitude,longitude:g.candidate.longitude,precision:g.candidate.precision,
        providerPlaceId:g.candidate.providerPlaceId,address:{...g.candidate.address}}:null,
      visualReview:g.visualReview?{candidateId:g.visualReview.candidateId,acknowledged:true}:null,
      invalidation:g.invalidation?{antecedentRef:g.invalidation.antecedentRef,cause:g.invalidation.cause}:null};
    return {status:'HYDRATED',state:{scope:{...current.scope},revision:record.revision,geography,territory,
      territoryStatus:territory?'AVAILABLE':'UNAVAILABLE',institutionalEligibility:'BLOCKED',residenceAccredited:false}};
  }catch{return {status:'BLOCKED',code:'HYDRATION_INVALID'};}
}

/** Caller owns instance-local generation; no mutable global cache or private data retained. */
export function invalidatePrivateAddressSelection(selection:PrivateHydrationSelection):PrivateHydrationSelection {
  if(!Number.isSafeInteger(selection.generation)||selection.generation<0||selection.generation>=Number.MAX_SAFE_INTEGER)
    throw new Error('SELECTION_INVALID');
  return {scope:{...selection.scope},identity:{...selection.identity},generation:selection.generation+1,minimumRevision:null};
}
