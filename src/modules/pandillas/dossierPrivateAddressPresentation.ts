import type { PrivateHydrationResult, PrivateHydrationContext } from './dossierPrivateAddressHydration';
import { validatePrivateScope,validatePrivateGeography,validatePrivateRevision,
  type PrivateScope, type PrivateLocationStatus } from './dossierPrivateValidation';
import type { GoogleAddressInput } from '@/lib/providers/googleProvider';
import type { GeoProofContent } from '@/services/pandillasDossierGeoProof';

/** Instance-local counters, not cookies, session secrets, grants or authentication proof. */
export interface PrivatePresentationContext extends PrivateHydrationContext {
  requestedSessionGeneration:number;
  currentSessionGeneration:number;
}
export type PrivateAddressPresentation =
  | {status:'HYDRATED';view:{readOnly:true;scope:PrivateScope;revision:number;address:GoogleAddressInput;
      locationStatus:PrivateLocationStatus;
      recoveredLocation:null|{latitude:number;longitude:number;precision:string;providerReference:string};
      territory:GeoProofContent['territory']|null;territoryStatus:'AVAILABLE'|'UNAVAILABLE';
      residenceAccredited:false;institutionalEligibility:'BLOCKED';writeEnabled:false}}
  | {status:'ABSENT'} | {status:'BLOCKED';code:string} | {status:'DISCARDED';code:'STALE_CONTEXT'};
const safeCodes=new Set(['SESSION_REJECTED','ACCESS_DENIED','IDENTITY_NOT_VERIFIED','IDENTITY_SCOPE_CONFLICT',
  'STALE_REVISION','REVISION_INVALID','RECORD_DISAPPEARED','RECORD_SCOPE_INVALID','GEOGRAPHY_INVALID',
  'TERRITORY_INVALID','TERRITORY_SCOPE_CONFLICT','PRIVATE_READ_REJECTED','HYDRATION_INVALID','TRANSACTION_UNAVAILABLE']);
const validGeneration=(n:number)=>Number.isSafeInteger(n)&&n>=0;

/** Pure private display DTO. It is neither AddressSnapshot nor a Google candidate. */
export function presentPrivateAddress(result:PrivateHydrationResult,context:PrivatePresentationContext):PrivateAddressPresentation {
  try {
    const {requested,current}=context;
    if(![requested.generation,current.generation,context.requestedSessionGeneration,context.currentSessionGeneration].every(validGeneration))
      return {status:'BLOCKED',code:'CONTEXT_INVALID'};
    if(requested.generation!==current.generation||context.requestedSessionGeneration!==context.currentSessionGeneration
      ||!validatePrivateScope(requested.scope,current.scope).structurallyValid
      ||requested.identity.gangId!==current.identity.gangId||requested.identity.memberIdentityId!==current.identity.memberIdentityId
      ||requested.identity.expectedIdentityVersion!==current.identity.expectedIdentityVersion
      ||requested.identity.expectedMasterUpdatedAt!==current.identity.expectedMasterUpdatedAt)
      return {status:'DISCARDED',code:'STALE_CONTEXT'};
    if(result.status==='DISCARDED')return {status:'DISCARDED',code:'STALE_CONTEXT'};
    if(result.status==='BLOCKED')return {status:'BLOCKED',code:safeCodes.has(result.code)?result.code:'PRIVATE_PRESENTATION_REJECTED'};
    const identity=context.resolvedIdentity;
    if(identity.status!=='VERIFIED')return {status:'BLOCKED',code:'IDENTITY_NOT_VERIFIED'};
    if(!validatePrivateScope(current.scope,identity.scope).structurallyValid
      ||current.identity.gangId!==current.scope.gangId||current.identity.memberIdentityId!==current.scope.memberIdentityId
      ||current.identity.expectedIdentityVersion!==identity.identityVersion||current.identity.expectedMasterUpdatedAt!==identity.masterUpdatedAt)
      return {status:'BLOCKED',code:'IDENTITY_SCOPE_CONFLICT'};
    for(const revision of [requested.minimumRevision,current.minimumRevision])if(revision!==null
      &&!validatePrivateRevision(revision,revision,revision+1).structurallyValid)return {status:'BLOCKED',code:'REVISION_INVALID'};
    if(result.status==='ABSENT')return current.minimumRevision===null&&requested.minimumRevision===null
      ?{status:'ABSENT'}:{status:'BLOCKED',code:'RECORD_DISAPPEARED'};
    if(result.status!=='HYDRATED')return {status:'BLOCKED',code:'PRIVATE_PRESENTATION_REJECTED'};
    const state=result.state,g=state.geography;
    if(!validatePrivateScope(state.scope,current.scope).structurallyValid)return {status:'DISCARDED',code:'STALE_CONTEXT'};
    if(!validatePrivateRevision(state.revision,state.revision,state.revision+1).structurallyValid)return {status:'BLOCKED',code:'REVISION_INVALID'};
    if(state.revision<Math.max(requested.minimumRevision??0,current.minimumRevision??0))return {status:'BLOCKED',code:'STALE_REVISION'};
    if(!validatePrivateGeography(g).structurallyValid||g.locationStatus==='PROPOSED'
      ||state.institutionalEligibility!=='BLOCKED'||state.residenceAccredited!==false)return {status:'BLOCKED',code:'GEOGRAPHY_INVALID'};
    if(!['AVAILABLE','UNAVAILABLE'].includes(state.territoryStatus))return {status:'BLOCKED',code:'TERRITORY_INVALID'};
    if(state.territoryStatus==='AVAILABLE'&&!state.territory)return {status:'BLOCKED',code:'TERRITORY_INVALID'};
    const territory=state.territoryStatus==='AVAILABLE'&&state.territory
      ?{municipalityCode:state.territory.municipalityCode,cvegeo:state.territory.cvegeo,provenance:state.territory.provenance}:null;
    return {status:'HYDRATED',view:{readOnly:true,scope:{...state.scope},revision:state.revision,
      address:{municipality:g.address.municipality,neighborhood:g.address.neighborhood,street:g.address.street,exteriorNumber:g.address.exteriorNumber},
      locationStatus:g.locationStatus,recoveredLocation:g.candidate?{latitude:g.candidate.latitude,longitude:g.candidate.longitude,
        precision:g.candidate.precision,providerReference:g.candidate.providerPlaceId}:null,
      territory,territoryStatus:territory?'AVAILABLE':'UNAVAILABLE',residenceAccredited:false,institutionalEligibility:'BLOCKED',writeEnabled:false}};
  }catch{return {status:'BLOCKED',code:'PRIVATE_PRESENTATION_REJECTED'};}
}
