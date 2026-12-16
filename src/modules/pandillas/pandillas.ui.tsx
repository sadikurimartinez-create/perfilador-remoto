"use client";
import {PandillasWhatsappEvidencePanel} from './components/PandillasWhatsappEvidencePanel';
import {MemberNameMatchPicker} from './components/MemberNameMatchPicker';
import {selectedExistingMemberDraft} from './pandillasMemberNameMatch';
import {MemberGangLinksEditor} from './components/MemberGangLinksEditor';
import {memberMembershipNote,capturedGangRole,type GangMembership} from './sharedMemberModel';
import {MemberSheetDialog} from './components/MemberSheetDialog';
import {PandillasExecutivePanel} from './components/PandillasExecutivePanel';
import {MapInfoWindow as InfoWindow} from "@/components/maps/MapInfoWindow";

import "./pandillas-visual.css";
import {PandillasPending} from "./components/PandillasPending";
import {MemberTransferControl} from './components/MemberTransferControl';
import {PandillasMemberSearch} from './components/PandillasMemberSearch';
import {parseInformationReservation,informationReservationText,INFORMATION_RESERVATION_NOTICE,type InformationReservation} from './informationReservation';
import {PandillasCatalogList} from './components/PandillasCatalogList';
import {ExecutivePinEditor} from './components/ExecutivePinEditor';
import {PandillasExecutivePinLayer} from './components/PandillasExecutivePinLayer';
import {PandillasExecutiveSheet} from './components/PandillasExecutiveSheet';
import {MemberDraftUploads,type MemberDraftFiles} from './components/MemberDraftUploads';
import {MemberPhotoInput} from './components/MemberPhotoInput';
import {validateMemberFileDetails} from './memberFileDetails';
import {memberGalleryKey} from './memberGallery';
import {PandillasInfluenceColonySelector} from './components/PandillasInfluenceColonySelector';
import type {InfluenceChoice} from './pandillasInfluenceSelection';
import {MemberAddressesEditor} from './components/MemberAddressesEditor';
import {memberSaveReadbackMatches} from './memberSaveVerification';
import {validateMemberCapture} from './memberCaptureValidation';
import {memberDomicilesText} from './memberDomiciles';
import {PandillasGangImageGallery} from './components/PandillasGangImageGallery';
import {DeleteGangMemberButton} from './components/DeleteGangMemberButton';
import {PandillasExecutiveEditor} from './components/PandillasExecutiveEditor';
import {executiveEditsVerified} from './pandillasExecutiveEditor';
import {gangEditorCapture,memberEditorCapture} from './pandillasEditorCapture';
import {GooglePlacesSourcePanel} from './components/GooglePlacesSourcePanel';
import {RssNewsSourcePanel} from './components/RssNewsSourcePanel';
import {XSourcePanel} from './components/XSourcePanel';
import {GoogleWebSourcePanel} from './components/GoogleWebSourcePanel';
import {PandillasReportSetup} from './components/PandillasReportSetup';
import {PandillasPolygonDiagnostic} from './components/PandillasPolygonDiagnostic';
import {PandillasReportEntry} from './components/PandillasReportEntry';
import {PandillasSocioeconomicContext} from './components/PandillasSocioeconomicContext';
import {PandillasReportAttachments} from './components/PandillasReportAttachments';
import {PandillasReportPrintControls} from './components/PandillasReportPrintControls';
import {PandillasReportSourceRun} from './components/PandillasReportSourceRun';
import {requestReportDraft} from './pandillasReportDraftClient';
import {reportDraftFieldsKey,type ReportDraftView} from './pandillasReportDraftContract';
import {reportGangIdsFromNames,reportGangNamesFromIds} from './pandillasReportGangSelection';
import {PandillasReportDraftControls} from './components/PandillasReportDraftControls';
import {PandillasReportTerritorySelector} from './components/PandillasReportTerritorySelector';
import {reportAlbumSelection} from './pandillasReportAlbumSelection';
import {usePandillasSelectedBaseMap,PandillasSelectedBaseMapLayer,PandillasSelectedBaseMapNotice} from './components/PandillasSelectedBaseMap';
import {selectableReportGangs} from './pandillasReportGangSelection';
import {PandillasReportOutlinePreview} from './components/PandillasReportOutlinePreview';
import {PandillasReportNavigation} from './components/PandillasReportNavigation';
import {PandillasStreetViewCoverageLayer,PandillasStreetViewCoverageLegend} from './components/PandillasStreetViewCoverage';
import {buildStreetViewCoverage} from './pandillasStreetViewCoverage';
import {useScopedPandillasAnalysis} from './useScopedPandillasAnalysis';
import {documentedRoleMarker,ROLE_MARKER_SYMBOLS} from './pandillasMapSymbols';
import {emptyPandillasReportPlan,buildReportGangPalette} from './pandillasReportPlan';
import {TelegramSourcePanel} from './components/TelegramSourcePanel';
import { canDeleteInstitutionalRecords } from '@/utils/institutionalDeletionPolicy';
import {createMemberGranularHttpClient,type MemberMutationState} from './pandillasMemberGranularHttpClient';
import {prepareOrganizationDocument,type OrganizationDocumentaryProvider} from './organizationDocumentaryEvidence';
import {downloadDirectOrganizationPdf} from './organizationDirectPdf';
import {waitForOrganizationSelection} from './organizationLayoutSelectionWait';
import { TacticalOrganizationPdf, resolveTacticalLayoutPositions, type TacticalOrganizationSnapshot, type OrganizationRecoveryInput } from './components/TacticalOrganizationPdf';
import {validateOrganizationLoadResult, validateOrganizationEnvelope, validateOrganizationSaveResult, sanitizedOrganizationError, type OrganizationPersistenceContext} from './organizationLayoutPersistenceContract';
import type {SimulatedSaveRequest,SimulatedSelection} from './organizationLayoutSimulationService';
import type {OrganizationLayoutPosition} from './organizationLayoutContract';
import type {createOrganizationLayoutSimulation} from './organizationLayoutSimulationService';
import {createDisconnectedOrganizationSaveCycle} from './organizationLayoutDisconnectedComposition';
import type {OrganizationInitialContext} from './organizationLayoutInitialContext';
import {createOrganizationLayoutTransport,type OrganizationTransportHandler} from './organizationLayoutTransport';

/** Injected host must independently resolve session, READ and current MASTER/R4.
 * Opening hints are structural correlation, never authority. No default host exists. */
export type OrganizationLoadProvider = (opening: Readonly<{gangId: string; custodyProjectId: string; masterRevision: number;
  selectionGeneration: number; memberIdentityIds: readonly string[]}>, options: {signal: AbortSignal}) => Promise<{
    outcome: Awaited<ReturnType<ReturnType<typeof createOrganizationLayoutSimulation>['load']>>;
    validationContext?: OrganizationPersistenceContext;
    initialContext?: OrganizationInitialContext;
  }>;
/** Disconnected UI port. Opening is correlation only: a future server host must
 * independently resolve session, selection, custody, R4 and explicit WRITE. */
export type OrganizationSaveProvider = (opening: Parameters<OrganizationLoadProvider>[0], proposal: Omit<SimulatedSaveRequest, 'selection'>,
  options: {signal: AbortSignal}) => Promise<Awaited<ReturnType<ReturnType<typeof createOrganizationLayoutSimulation>['save']>>>;
type OrganizationSaveStatus = {state: 'VALIDATED' | 'PENDING' | 'CONFIRMED' | 'REJECTED' | 'CANCELLED'; code?: string; confirmedPositions?: OrganizationLayoutPosition[]};

function createOrganizationSaveCycle(input: {provider: OrganizationSaveProvider; opening: Parameters<OrganizationLoadProvider>[0];
  baseline: Extract<Awaited<ReturnType<ReturnType<typeof createOrganizationLayoutSimulation>['load']>>, {ok: true}>['result'];
  context: OrganizationPersistenceContext; isCurrent: () => boolean; operationId: () => string; status: (value: OrganizationSaveStatus) => void}) {
  if (input.baseline.status !== 'FOUND') return undefined;
  const envelope = input.baseline.envelope;
  let revision = envelope.revision, digest = envelope.canonicalDigest, closed = false, pending = false, confirmed = '';
  let attempt: {key: string; proposal: Omit<SimulatedSaveRequest, 'selection'>} | undefined;
  let controller: AbortController | undefined;
  const current = () => !closed && input.isCurrent();
  return {
    cancel() {const notify = current() && pending; closed = true; controller?.abort(); if (notify) input.status({state: 'CANCELLED'});},
    async submit(positions: OrganizationLayoutPosition[]) {
      if (!current() || pending) return;
      const values = positions.map(p => ({...p}));
      const validation = validateOrganizationEnvelope({...envelope, revision, canonicalDigest: digest, positions: values}, {...input.context, currentRevision: revision});
      if (!validation.valid) {input.status({state: 'REJECTED', code: validation.code}); return;}
      const key = JSON.stringify(values);
      if (key === confirmed) return;
      input.status({state: 'VALIDATED'});
      if (!attempt || attempt.key !== key) attempt = {key, proposal: {expectedRevision: revision, expectedDesignReference: envelope.designId,
        operationId: input.operationId(), expectedMasterRevision: envelope.masterRevision, expectedMembers: envelope.members.map(m => ({...m})),
        positions: values, reasonCode: 'MANUAL_LAYOUT_UPDATE'}};
      const ticket = attempt; controller = new AbortController(); const signal = controller.signal;
      pending = true; input.status({state: 'PENDING'});
      try {
        const result = await input.provider(input.opening, {...ticket.proposal, positions: ticket.proposal.positions.map(p => ({...p})),
          expectedMembers: ticket.proposal.expectedMembers.map(m => ({...m}))}, {signal});
        if (!current() || signal.aborted) return;
        if (result?.ok !== true) {input.status({state: 'REJECTED', code: sanitizedOrganizationError(result && 'code' in result ? result.code : undefined).code}); return;}
        if (!validateOrganizationSaveResult(result.result).valid || result.result.designReference !== envelope.designId
          || result.result.revision !== ticket.proposal.expectedRevision + 1 || result.result.selectionGeneration !== input.opening.selectionGeneration) {
          input.status({state: 'REJECTED', code: 'INVALID_REQUEST'}); return;
        }
        revision = result.result.revision; digest = result.result.canonicalDigest; confirmed = ticket.key; attempt = undefined;
        input.status({state: 'CONFIRMED', confirmedPositions: values});
      } catch {if (current() && !signal.aborted) input.status({state: 'REJECTED', code: 'DEPENDENCY_UNAVAILABLE'});}
      finally {pending = false;}
    },
  };
}

import React, { useState, useEffect, useRef, useMemo, useCallback } from "react";
import {PandillasIncidenceCrossPanel,PandillasIncidenceCrossLayer,type IncidenceMapOptions} from "./components/PandillasIncidenceCrossPanel";
import {defaultIncidenceCrossFilters,type IncidenceCrossResult} from "./incidenceCross";
import type { InfluenceCategoryCode, PendingNominalAssociation } from '@/types/pandillasInfluenceZones';
import type { NominalTerritoryRequest } from '@/services/institutionalGangBoundary';
import { PandillasGisViewport } from "./components/PandillasGisViewport";
import { useAuth } from "@/context/AuthContext";
import { useProject } from "@/context/ProjectContext";
import {
  GangEntity,
  GangMember,
  GangRelationship,
  GeointeligenciaShape,
  TimelineEvent,
  GraffitiImage,
  calculateMemberDanger,
  calculateSimilarity,
  mapGangNominalTerritory
} from "./pandillas.mapper";
import { PandillasService } from "./pandillas.service";
import { canWriteInstitutionalProject, checkInstitutionalProjectWrite } from "@/lib/institutionalCollectionActions";
import { listPandillasWriteCustodies } from '@/lib/pandillasCustodyActions';
import { CEIPOLButton } from "@/components/ui/CEIPOLButton";
import { GANG_ROLE_OPTIONS, createGangOrganizationSnapshot } from "./components/GangOrganizationPrintView";
import { DossierPrimaryPhoto } from './components/DossierPrimaryPhoto';
import { useMasterDossierPhotos, loadMasterOrganizationEvidence } from './components/useMasterDossierPhotos';
import { readInstitutionalMasterMember, readInstitutionalMasterVersion } from '@/lib/institutionalPandillasReadActions';
import { resolvePandillasUiScope, resolvePandillasWriteProject, selectPandillasMasterGang, PANDILLAS_LEGACY_EDIT_MESSAGE, PANDILLAS_CASE_MESSAGE } from './pandillasUiScope';
import { legacyMemberFingerprint } from './photo-evidence/identity';
import { MemberDossierPanel, memberWriteDiagnostic } from './components/MemberDossierConsultation';
import { MemberImageGallery } from './components/MemberImageGallery';
import {INEGI_MUNICIPALITY_OPTIONS} from './pandillasInfluenceSelection';
import { usePandillasMasterSelection } from './usePandillasMasterSelection';
import {assistanceFragment} from './pandillasWriteAssistance';
import { reviseSyntheticPrivateAddress } from './dossierPrivateAddress';
import { DossierAddressEditor } from './components/DossierAddressEditor';
import { presentPrivateAddress, type PrivatePresentationContext } from './dossierPrivateAddressPresentation';
import { invalidatePrivateAddressSelection, type PrivateHydrationResult } from './dossierPrivateAddressHydration';
import { buildMemberDossierView, initialDossierConsultation, dossierConsultationTransition, isDossierExportCurrent, resolveDossierWordTarget, prepareAuthorizedDossierWordView, logDossierWordStage, DossierWordError, type DossierConsultationState } from './memberDossierView';
import { parseAndValidateDossierImportPayload, reviewDossierImport, canApplyDossierImport,
  buildDossierImportResult, verifyDossierImportWrite, type DossierImportPayload, type DossierImportReview, parseAndValidateR3Payload, reviewR3Update, canApplyR3Update, buildR3UpdateResult, type R3DossierPayload, type R3Review } from "./pandillasDossierImport";
import { PandillasEngine } from "./pandillas.engine";
import { PandillasSweepError, type PandillasSweepStatus } from "./pandillas.sweepStatus";
import { adaptPandillasCanonicalInput } from "@/services/geoint/pandillasCanonicalInputAdapter";
import { GoogleMap, Polygon, Polyline, Marker, Circle, useJsApiLoader } from "@react-google-maps/api";
import { GangGISAnalysisLayer, GISRelationshipLine } from "@/lib/providers/gangGISAnalysisLayer";
import { GISMemberNode, InfluenceZone } from "@/lib/providers/gangInfluenceEngine";
import { getDb } from "@/lib/firebase";
import { collection, getDocs } from "firebase/firestore";
import { GangIntelligenceProfile } from "./components/GangIntelligenceProfile";
import { GangProfile, GangMemberCandidate, ILEMemory, Evidence } from "./types";

const MAP_LIBRARIES: ("places" | "visualization" | "drawing")[] = ["places", "visualization", "drawing"];
/** Projection of the existing authorized batch binding, not an identity issuer or grant. */
function organizationViewerEditingContext(snapshot: TacticalOrganizationSnapshot, members: GangMember[],
  bindings: ReadonlyMap<GangMember, string> | undefined,
  scope: {gangId: string; custodyProjectId: string; masterRevision: number | null; generation: number}) {
  const opaque = (id: unknown): id is string => typeof id === 'string' && /^[-A-Za-z0-9_]{1,128}$/.test(id);
  if (!opaque(scope.gangId) || scope.gangId.startsWith('static-gang-') || !opaque(scope.custodyProjectId)
    || !Number.isSafeInteger(scope.masterRevision) || scope.masterRevision === null || scope.masterRevision < 0
    || !Number.isSafeInteger(scope.generation) || scope.generation < 0 || !bindings
    || !members.length || members.length > 200 || new Set(members).size !== members.length
    || bindings.size !== members.length || snapshot.members.length !== members.length) return undefined;
  const ids = members.map(member => bindings.get(member));
  if (!ids.every(opaque) || new Set(ids).size !== members.length
    || snapshot.members.some(member => !opaque(member.id) || !ids.includes(member.id))
    || new Set(snapshot.members.map(member => member.id)).size !== members.length) return undefined;
  return {gangId: scope.gangId, custodyProjectId: scope.custodyProjectId, dossierVersion: String(scope.masterRevision),
    selectionGeneration: scope.generation,
    currentMembers: snapshot.members.map(member => ({memberIdentityId: member.id!, identityState: 'VERIFIED_R4' as const}))};
}
function organizationViewerRecovery(snapshot: TacticalOrganizationSnapshot, editing: Omit<OrganizationRecoveryInput, 'layout'>,
  delivery: Awaited<ReturnType<OrganizationLoadProvider>>): OrganizationRecoveryInput | undefined {
  if (!delivery?.outcome?.ok || delivery.outcome.result.status !== 'FOUND') return undefined;
  const result = delivery.outcome.result, context = delivery.validationContext;
  if (!context || result.selectionGeneration !== editing.selectionGeneration || context.gangId !== editing.gangId
    || context.custodyProjectId !== editing.custodyProjectId || String(context.masterRevision) !== editing.dossierVersion
    || !Array.isArray(context.identities) || context.identities.length !== editing.currentMembers.length
    || context.identities.some(i => !editing.currentMembers.some(m => m.memberIdentityId === i.memberIdentityId))
    || !validateOrganizationLoadResult(result, context).valid) return undefined;
  const e = result.envelope;
  const recovery: OrganizationRecoveryInput = {...editing, currentMembers: context.identities.map(i => ({memberIdentityId: i.memberIdentityId, identityState: i.identityState})),
    layout: {schemaVersion: 1, gangId: e.gangId, dossierVersion: String(e.masterRevision), pageWidth: e.pageWidth, pageHeight: e.pageHeight,
      positions: e.positions.map(p => ({...p}))}};
  return resolveTacticalLayoutPositions(snapshot, recovery) ? recovery : undefined;
}

type ProvisionalR4Selection={gangId:string;expectedCustodyProjectId:string;legacyMemberName:string;
  legacyMemberFingerprint:string;expectedMasterUpdatedAt:number;expectedIdentityVersion:number|null};
type R4TransportOptions={selectionGeneration:number;signal:AbortSignal};
type R4TransportResult=PrivatePresentationContext['resolvedIdentity']|{status:'SESSION_REJECTED'|'READ_DENIED';code:string};

/** Only identity resolution. Browser-managed same-origin cookies; no private address transport. */
export async function requestR4IdentityEndpoint(selection:ProvisionalR4Selection|PrivatePresentationContext['current'],options?:R4TransportOptions):Promise<R4TransportResult>{
  const blocked=(code:string):R4TransportResult=>({status:'BLOCKED',code});
  if(!options||!('legacyMemberFingerprint' in selection))return blocked('SELECTION_INCOMPLETE');
  try{
    const response=await fetch('/api/pandillas/dossier/identity',{method:'POST',credentials:'same-origin',cache:'no-store',
      signal:options.signal,headers:{'Content-Type':'application/json'},body:JSON.stringify({gangId:selection.gangId,
        expectedCustodyProjectId:selection.expectedCustodyProjectId,legacyMemberName:selection.legacyMemberName,
        legacyMemberFingerprint:selection.legacyMemberFingerprint,expectedMasterUpdatedAt:selection.expectedMasterUpdatedAt,
        expectedIdentityVersion:selection.expectedIdentityVersion,selectionGeneration:options.selectionGeneration})});
    if(response.status===401)return {status:'SESSION_REJECTED',code:'SESSION_REJECTED'};
    if(response.status===403)return {status:'READ_DENIED',code:'READ_DENIED'};
    if(response.status===503)return blocked('DEPENDENCY_UNAVAILABLE');
    if(response.status===400)return blocked('INPUT_INVALID');
    let value:any;
    try{value=await response.json();}catch{return blocked('RESPONSE_INVALID');}
    if(!value||value.selectionGeneration!==options.selectionGeneration)return blocked('STALE_RESPONSE');
    if(response.status===409){
      if(value.status==='RECONCILIATION_REQUIRED')return {status:'RECONCILIATION_REQUIRED',code:'RECONCILIATION_REQUIRED'};
      const codes=['CUSTODY_MISMATCH','GANG_MISMATCH','MASTER_VERSION_CONFLICT','IDENTITY_VERSION_CONFLICT','IDENTITY_RETIRED','SELECTION_STALE'];
      return blocked(value.status==='BLOCKED'&&codes.includes(value.code)?value.code:'RESPONSE_INVALID');
    }
    if(response.status!==200||value.status!=='VERIFIED'||value.privateStorageEligibility!=='BLOCKED'
      ||value.scope?.gangId!==selection.gangId||value.scope?.custodyProjectId!==selection.expectedCustodyProjectId
      ||typeof value.scope?.memberIdentityId!=='string'||!/^[-A-Za-z0-9_]{1,128}$/.test(value.scope.memberIdentityId)
      ||!Number.isSafeInteger(value.identityVersion)||value.identityVersion<1
      ||selection.expectedIdentityVersion!==null&&value.identityVersion!==selection.expectedIdentityVersion
      ||value.masterUpdatedAt!==selection.expectedMasterUpdatedAt)return blocked('RESPONSE_INVALID');
    return {status:'VERIFIED',scope:{gangId:value.scope.gangId,custodyProjectId:value.scope.custodyProjectId,
      memberIdentityId:value.scope.memberIdentityId},identityVersion:value.identityVersion,masterUpdatedAt:value.masterUpdatedAt,
      privateStorageEligibility:'BLOCKED'};
  }catch{return blocked(options.signal.aborted?'REQUEST_CANCELLED':'NETWORK_UNAVAILABLE');}
}
/** CAT083: isolated lifecycle, no reader, writer or client-side identity resolution. */
export function usePrivatePresentationLifecycle(input:{session:object|null;gangId:string;projectId:string|null;
  declaredCustody:string|null;memberSelection:object|null;formOpen:boolean;verifiedContext?:PrivatePresentationContext|null;
  /** Locators only, never evidence of an R4 identity or custody. */
  provisionalSelection?:ProvisionalR4Selection|null;
  selectionProjectId?:string|null;expectedMasterRevision?:number|null;deduplicateRequests?:boolean;
  /** Optional trusted transport supplied by a future server integration; absent in the real UI.
   * This representation cannot authorize private READ or WRITE. */
  identitySource?:(selection:ProvisionalR4Selection|PrivatePresentationContext['current'],options?:R4TransportOptions)=>Promise<
    PrivatePresentationContext['resolvedIdentity']|{status:'SESSION_REJECTED'|'READ_DENIED';code:string}>}) {
  const epoch=useRef(0),alive=useRef(true),instance=useRef({});
  const receivedIdentity=useRef<PrivatePresentationContext['resolvedIdentity']|null>(null);
  const receivedContext=useRef<PrivatePresentationContext|null>(null);
  const transport=useRef<{request:number;epoch:number;controller:AbortController}|null>(null);
  const invalidationReason=useRef<'SELECTION_INCOMPLETE'|null>(null);
  const [identityCode,setIdentityCode]=useState('IDLE');
  const [identityStatus,setIdentityStatus]=useState<'IDLE'|'PENDING'|'VERIFIED'|'SESSION_REJECTED'|'READ_DENIED'|'RECONCILIATION_REQUIRED'|'BLOCKED'>('IDLE');
  const identityRejected=useRef(false),identityRequest=useRef(0);
  const boundary=useRef(input);
  const verified=input.verifiedContext;
  const verifiedKey=JSON.stringify([verified?.current.scope,verified?.current.identity,verified?.current.generation,
    verified?.current.minimumRevision,verified?.currentSessionGeneration,verified?.resolvedIdentity,input.provisionalSelection,
    input.selectionProjectId,input.expectedMasterRevision]);
  const lastVerifiedKey=useRef(verifiedKey);
  const selection=useRef(input.verifiedContext?.current??null);
  const [response,setResponse]=useState<{epoch:number;result:PrivateHydrationResult;context:PrivatePresentationContext}|null>(null);
  const advance=()=>{
    invalidationReason.current=null;
    transport.current?.controller.abort();transport.current=null;
    epoch.current++;
    identityRequest.current++;receivedIdentity.current=null;receivedContext.current=null;identityRejected.current=false;
    // There are no placeholder identities: CAT080 is used only for a real supplied selection.
    if(selection.current)selection.current=invalidatePrivateAddressSelection(selection.current);
  };
  const previous=boundary.current;
  const changed=previous.session!==input.session||previous.gangId!==input.gangId||previous.projectId!==input.projectId
    ||previous.declaredCustody!==input.declaredCustody||previous.memberSelection!==input.memberSelection
    ||previous.formOpen!==input.formOpen||previous.verifiedContext!==input.verifiedContext||lastVerifiedKey.current!==verifiedKey
    ||previous.identitySource!==input.identitySource;
  if(changed){advance();boundary.current=input;lastVerifiedKey.current=verifiedKey;selection.current=input.verifiedContext?.current??null;}
  const currentEpoch=epoch.current;
  useEffect(()=>{setResponse(null);setIdentityStatus(invalidationReason.current?'BLOCKED':'IDLE');setIdentityCode(invalidationReason.current??'IDLE');invalidationReason.current=null;},[currentEpoch]);
  useEffect(()=>{alive.current=true;return()=>{alive.current=false;advance();};},[]);
  const invalidate=(reason?:'SELECTION_INCOMPLETE')=>{advance();invalidationReason.current=reason??null;setResponse(null);setIdentityStatus(reason?'BLOCKED':'IDLE');setIdentityCode(reason??'IDLE');};
  const capture=()=>{
    const supplied=receivedContext.current??boundary.current.verifiedContext;
    const context=supplied?{...supplied,resolvedIdentity:receivedIdentity.current??supplied.resolvedIdentity}:null;
    const b=boundary.current;
    if(!alive.current||identityRejected.current||!b.session||!b.memberSelection||!b.formOpen||!context||context.resolvedIdentity.status!=='VERIFIED'
      ||context.requested.generation!==context.current.generation||context.requestedSessionGeneration!==context.currentSessionGeneration
      ||context.current.scope.gangId!==b.gangId||context.current.scope.custodyProjectId!==b.declaredCustody
      ||context.current.scope.custodyProjectId!==(b.selectionProjectId??b.projectId)
      ||!/^[-A-Za-z0-9_]{1,128}$/.test(context.current.scope.memberIdentityId)
      ||!Number.isSafeInteger(context.current.identity.expectedIdentityVersion)||context.current.identity.expectedIdentityVersion<1
      ||!Number.isSafeInteger(context.current.identity.expectedMasterUpdatedAt)||Number(context.current.identity.expectedMasterUpdatedAt)<0
      ||presentPrivateAddress({status:'ABSENT'},context).status!=='ABSENT')return null;
    const selected={...context.current,generation:epoch.current};
    return {instance:instance.current,epoch:epoch.current,context:{...context,requested:selected,current:selected,
      requestedSessionGeneration:epoch.current,currentSessionGeneration:epoch.current}};
  };
  // Only the injected source can supply a new verdict. No browser-declared actor, role or VERIFIED flag is accepted.
  const requestVerifiedIdentity=async(provisionalOverride?:ProvisionalR4Selection,expectedGeneration?:number)=>{
    if(expectedGeneration!==undefined&&expectedGeneration!==epoch.current)return false;
    const b=boundary.current,source=b.identitySource,prior=capture();
    if(b.deduplicateRequests&&transport.current?.epoch===epoch.current)return false;
    const provisional=provisionalOverride??b.provisionalSelection;
    const ticket={epoch:epoch.current,selection:b.memberSelection,session:b.session};
    const expected=provisional?{gangId:provisional.gangId,custody:provisional.expectedCustodyProjectId,
      master:provisional.expectedMasterUpdatedAt,version:provisional.expectedIdentityVersion,member:null as string|null}
      :prior?{gangId:prior.context.current.scope.gangId,custody:prior.context.current.scope.custodyProjectId,
        master:prior.context.current.identity.expectedMasterUpdatedAt,version:prior.context.current.identity.expectedIdentityVersion,
        member:prior.context.current.scope.memberIdentityId}:null;
    if(!source||!alive.current||!b.session||!b.formOpen||!b.memberSelection||!expected
      ||expected.gangId!==b.gangId||expected.custody!==(b.selectionProjectId??b.projectId)||expected.custody!==b.declaredCustody
      ||b.expectedMasterRevision!==undefined&&b.expectedMasterRevision!==null&&expected.master!==b.expectedMasterRevision
      ||!Number.isSafeInteger(expected.master)||Number(expected.master)<0
      ||expected.version!==null&&(!Number.isSafeInteger(expected.version)||expected.version<1)
      ||provisional&&(typeof provisional.legacyMemberName!=='string'||!provisional.legacyMemberName.trim()
        ||!/^[a-f0-9]{64}$/i.test(provisional.legacyMemberFingerprint))){
      if(alive.current){transport.current?.controller.abort();transport.current=null;identityRequest.current++;identityRejected.current=true;receivedIdentity.current=null;receivedContext.current=null;
        setResponse(null);setIdentityStatus(b.session?'BLOCKED':'SESSION_REJECTED');setIdentityCode(!b.session?'SESSION_REJECTED':!source?'SOURCE_UNAVAILABLE':'SELECTION_INCOMPLETE');}
      return false;
    }
    const request=++identityRequest.current;
    transport.current?.controller.abort();const controller=new AbortController();transport.current={request,epoch:ticket.epoch,controller};
    identityRejected.current=true;receivedIdentity.current=null;receivedContext.current=null;setResponse(null);setIdentityStatus('PENDING');
    const isCurrent=()=>alive.current&&ticket.epoch===epoch.current&&request===identityRequest.current
      &&ticket.selection===boundary.current.memberSelection&&ticket.session===boundary.current.session&&boundary.current.formOpen;
    const reject=(status:typeof identityStatus,code:string=status)=>{identityRejected.current=true;receivedIdentity.current=null;
      receivedContext.current=null;setResponse(null);setIdentityStatus(status);setIdentityCode(code);return false;};
    try {
      const locator=provisional?{gangId:provisional.gangId,expectedCustodyProjectId:provisional.expectedCustodyProjectId,
        legacyMemberName:provisional.legacyMemberName,legacyMemberFingerprint:provisional.legacyMemberFingerprint,
        expectedMasterUpdatedAt:provisional.expectedMasterUpdatedAt,expectedIdentityVersion:provisional.expectedIdentityVersion}
        :prior!.context.current;
      const result=await source(structuredClone(locator),{selectionGeneration:ticket.epoch,signal:controller.signal});
      if(!isCurrent())return false;
      if(result.status!=='VERIFIED'){
        const codes=['SESSION_REJECTED','READ_DENIED','READ_REVOKED','RECONCILIATION_REQUIRED','MASTER_VERSION_CONFLICT',
          'IDENTITY_VERSION_CONFLICT','IDENTITY_RETIRED','CUSTODY_MISMATCH','GANG_MISMATCH','DEPENDENCY_UNAVAILABLE',
          'NETWORK_UNAVAILABLE','STALE_RESPONSE','REQUEST_CANCELLED','SELECTION_INCOMPLETE','RESPONSE_INVALID','INPUT_INVALID'];
        return reject(['SESSION_REJECTED','READ_DENIED','RECONCILIATION_REQUIRED'].includes(result.status)
          ?result.status as typeof identityStatus:'BLOCKED',codes.includes(result.code)?result.code:'BLOCKED');
      }
      if(result.status!=='VERIFIED'||result.privateStorageEligibility!=='BLOCKED'
        ||!/^[-A-Za-z0-9_]{1,128}$/.test(result.scope.memberIdentityId)
        ||expected.member!==null&&result.scope.memberIdentityId!==expected.member
        ||result.scope.gangId!==expected.gangId||result.scope.custodyProjectId!==expected.custody
        ||!Number.isSafeInteger(result.identityVersion)||result.identityVersion<1
        ||expected.version!==null&&result.identityVersion!==expected.version
        ||result.masterUpdatedAt!==expected.master)return reject('BLOCKED');
      const verifiedResult={status:'VERIFIED' as const,scope:{gangId:result.scope.gangId,
        custodyProjectId:result.scope.custodyProjectId,memberIdentityId:result.scope.memberIdentityId},
        identityVersion:result.identityVersion,masterUpdatedAt:result.masterUpdatedAt,privateStorageEligibility:'BLOCKED' as const};
      const selected={scope:verifiedResult.scope,identity:{gangId:result.scope.gangId,memberIdentityId:result.scope.memberIdentityId,
        expectedIdentityVersion:result.identityVersion,expectedMasterUpdatedAt:result.masterUpdatedAt},generation:ticket.epoch,minimumRevision:null};
      receivedContext.current=structuredClone({requested:selected,current:selected,resolvedIdentity:verifiedResult,
        requestedSessionGeneration:ticket.epoch,currentSessionGeneration:ticket.epoch,territorialReference:null});
      receivedIdentity.current=structuredClone(verifiedResult);identityRejected.current=false;setIdentityStatus('VERIFIED');setIdentityCode('VERIFIED');setResponse(null);return true;
    } catch {
      if(isCurrent())return reject('BLOCKED');
      return false;
    }finally{if(transport.current?.request===request)transport.current=null;}
  };
  const receive=(result:PrivateHydrationResult,ticket:ReturnType<typeof capture>)=>{
    const current=capture();
    if(!ticket||!current||ticket.instance!==current.instance||ticket.epoch!==current.epoch)return false;
    const context={...ticket.context,current:current.context.current,resolvedIdentity:current.context.resolvedIdentity,
      currentSessionGeneration:current.context.currentSessionGeneration};
    const value=presentPrivateAddress(result,context);
    if(value.status==='DISCARDED')return false;
    setResponse({epoch:current.epoch,result,context});return true;
  };
  const current=capture();
  const privatePresentation=response&&current&&response.epoch===current.epoch
    ?{value:presentPrivateAddress(response.result,{...response.context,current:current.context.current,
        resolvedIdentity:current.context.resolvedIdentity,currentSessionGeneration:current.context.currentSessionGeneration}),
      context:{...response.context,current:current.context.current,currentSessionGeneration:current.context.currentSessionGeneration}}:undefined;
  return {privatePresentation,capture,receive,invalidate,requestVerifiedIdentity,identityStatus,identityCode,selectionGeneration:currentEpoch};
}

type DcahNominalChoice = { cvegeo: string; municipalityCode: string; name: string; originalSettlementType: string | null };
type DcahProvisionalChoice = DcahNominalChoice & { category: InfluenceCategoryCode; basis: string;
  saved?: PendingNominalAssociation; state: 'SAVED' | 'NEW' | 'MODIFIED' };
/** Client intent only. Never sends stored snapshots, actors, dates or source claims. */
export function buildNominalTerritoryRequest(drafts: DcahProvisionalChoice[], retiring: DcahProvisionalChoice[],
  expectedUpdatedAt: number | null, expectedContentRevision: number): NominalTerritoryRequest | null {
  const changes: NominalTerritoryRequest['changes'] = drafts.filter(item=>item.state!=='SAVED').map(item=>({
    action:item.saved?'MODIFY':'ADD',...(item.saved?{associationId:item.saved.associationId}:{}),
    cvegeo:item.cvegeo,municipalityCode:item.municipalityCode,categoryCode:item.category,operatorDocumentaryBasis:item.basis,
    ...(item.saved?.documentaryReference?{documentaryReference:{...item.saved.documentaryReference}}:{}),
  }));
  changes.push(...retiring.filter(item=>item.saved).map(item=>({action:'RETIRE' as const,associationId:item.saved!.associationId})));
  return changes.length ? {expectedUpdatedAt,expectedContentRevision,changes} : null;
}
/** Structural hydration only. No catalog lookup, write or institutional promotion. */
export function hydrateNominalTerritoryEditor(gang: GangEntity | null) {
  try {
    const collection = gang ? mapGangNominalTerritory(gang).asociacionesTerritorialesNominalesPendientes : undefined;
    return { active: (collection?.items.filter(item => item.lifecycleStatus === 'ACTIVE') ?? []).map(item => ({
      cvegeo:item.cvegeo,municipalityCode:item.municipalityCode,name:item.settlementName,originalSettlementType:item.originalSettlementType,
      category:item.categoryCode,basis:item.operatorDocumentaryBasis,saved:structuredClone(item),state:'SAVED' as const,
    })), retired: structuredClone(collection?.items.filter(item => item.lifecycleStatus === 'RETIRED') ?? []),
    contentRevision:collection?.contentRevision ?? null,error:'' };
  } catch {
    return {active:[] as DcahProvisionalChoice[],retired:[] as PendingNominalAssociation[],contentRevision:null,
      error:'Error de recuperación de asociaciones nominales. No se modificaron los datos guardados.'};
  }
}
const dcahCategories: { code: InfluenceCategoryCode; label: string }[] = [
  { code: 'ORIGEN', label: 'Origen' }, { code: 'RINA_CONFLICTO_DOCUMENTADO', label: 'Riña/conflicto documentado' },
  { code: 'DIVERSION_CONVIVENCIA', label: 'Diversión/convivencia' }, { code: 'REUNION', label: 'Reunión' },
  { code: 'OTRA_APROBADA', label: 'Otra categoría aprobada (requiere referencia de aprobación)' },
];
const dcahObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
function dcahHttpError(status: number) {
  return status === 401 ? 'Sesión expirada o no válida. Inicie sesión nuevamente.'
    : status === 403 ? 'Acceso denegado al catálogo nominal.'
    : status === 404 ? 'Sin cobertura nominal disponible para este municipio.'
    : status === 409 ? 'Conflicto de identidad territorial. Intente nuevamente más tarde.'
    : 'Catálogo temporalmente no disponible. Intente nuevamente.';
}
/** Isolated in-memory draft. Never passed to save, analysis or report handlers. */
export function DcahProvisionalSelector({ gang = null, onRequestChange }: { gang?: GangEntity | null; onRequestChange?: (request:NominalTerritoryRequest|null)=>void }) {
  const [hydrated] = useState(() => hydrateNominalTerritoryEditor(gang));
  const [municipalities, setMunicipalities] = useState<{ code: string; name: string }[]>([]);
  const [municipality, setMunicipality] = useState('');
  const [rows, setRows] = useState<DcahNominalChoice[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [checked, setChecked] = useState<string[]>([]);
  const [category, setCategory] = useState<InfluenceCategoryCode>('ORIGEN');
  const [basis, setBasis] = useState('');
  const [drafts, setDrafts] = useState<DcahProvisionalChoice[]>(hydrated.active);
  const [retiring, setRetiring] = useState<DcahProvisionalChoice[]>([]);
  useEffect(()=>{
    onRequestChange?.(hydrated.error ? null : buildNominalTerritoryRequest(drafts,retiring,gang?.updatedAt ?? null,hydrated.contentRevision ?? 0));
  },[drafts,retiring,gang,hydrated,onRequestChange]);
  useEffect(()=>()=>onRequestChange?.(null),[onRequestChange]);
  const [editing, setEditing] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [municipalBusy, setMunicipalBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [retry, setRetry] = useState(0);
  const requestRef = useRef<AbortController | null>(null);
  const generation = useRef(0);
  const selectedMunicipality = useRef('');
  const fieldClass = 'w-full rounded-lg border border-slate-700 bg-slate-950 p-2 text-sm text-slate-100';
  useEffect(() => {
    const controller = new AbortController();
    setMunicipalBusy(true); setError('');
    void (async () => {
      try {
        const response = await fetch('/api/pandillas/territorio/municipios', { credentials: 'include', cache: 'no-store', signal: controller.signal });
        if (!response.ok) throw new Error(dcahHttpError(response.status));
        const body: unknown = await response.json();
        if (!dcahObject(body) || !Array.isArray(body.items) || body.items.length !== 11) throw new Error('Respuesta municipal no válida.');
        const items = body.items.map((item: unknown) => {
          if (!dcahObject(item) || typeof item.code !== 'string' || !/^(00[1-9]|01[01])$/.test(item.code)
            || typeof item.name !== 'string' || !item.name.trim()) throw new Error('Respuesta municipal no válida.');
          return { code: item.code, name: item.name };
        });
        if (new Set(items.map(item => item.code)).size !== 11) throw new Error('Respuesta municipal ambigua.');
        if (!controller.signal.aborted) setMunicipalities(items);
      } catch (e) { if (!controller.signal.aborted) setError(e instanceof Error ? e.message : 'Error temporal del catálogo.'); }
      finally { if (!controller.signal.aborted) setMunicipalBusy(false); }
    })();
    return () => { controller.abort(); requestRef.current?.abort(); generation.current++; };
  }, [retry]);
  async function loadPage(code: string, after: string | null) {
    requestRef.current?.abort();
    const controller = new AbortController(); requestRef.current = controller;
    const ticket = ++generation.current;
    setBusy(true); setError(''); setNotice('');
    try {
      const params = new URLSearchParams({ municipalityCode: code, limit: '50' });
      if (after) params.set('afterCvegeo', after);
      const response = await fetch('/api/pandillas/territorio/asentamientos?' + params, { credentials: 'include', cache: 'no-store', signal: controller.signal });
      if (!response.ok) throw new Error(dcahHttpError(response.status));
      const body: unknown = await response.json();
      if (!dcahObject(body) || !Array.isArray(body.items) || body.items.length > 50) throw new Error('Respuesta territorial no válida.');
      let previous = after ?? '';
      const items = body.items.map((item: unknown) => {
        if (!dcahObject(item) || typeof item.cvegeo !== 'string' || !/^01[0-9]{11}$/.test(item.cvegeo)
          || item.cvegeo.slice(2,5) !== code || item.municipalityCode !== code || item.cvegeo <= previous
          || typeof item.name !== 'string' || !item.name.trim()
          || !(item.originalSettlementType === null || typeof item.originalSettlementType === 'string')
          || !dcahObject(item.provenance) || item.provenance.status !== 'UNACCREDITED'
          || item.analysisEligibility !== 'BLOCKED' || item.visualizationEligibility !== 'BLOCKED') throw new Error('Respuesta territorial no válida.');
        previous = item.cvegeo;
        return { cvegeo: item.cvegeo, municipalityCode: code, name: item.name, originalSettlementType: item.originalSettlementType };
      });
      const next = body.nextAfterCvegeo;
      if (next !== null && (typeof next !== 'string' || !items.length || next !== items[items.length-1].cvegeo)) throw new Error('Cursor territorial no válido.');
      if (ticket !== generation.current || controller.signal.aborted || selectedMunicipality.current !== code) return;
      setRows(old => after ? [...old, ...items] : items); setCursor(next as string | null);
    } catch (e) {
      if (ticket === generation.current && !controller.signal.aborted) setError(e instanceof Error ? e.message : 'Error temporal del catálogo.');
    } finally { if (ticket === generation.current && !controller.signal.aborted) setBusy(false); }
  }
  function changeMunicipality(code: string) {
    selectedMunicipality.current = code; requestRef.current?.abort(); generation.current++;
    setMunicipality(code); setRows([]); setCursor(null); setSearch(''); setChecked([]); setEditing(null); setError(''); setNotice(''); setBusy(false);
    if (code) void loadPage(code, null);
  }
  function addSelections() {
    const foundation = editing === null ? basis.trim() : basis;
    if (hydrated.error) return;
    if (!foundation.trim() || (editing === null && !checked.length)) { setNotice('Seleccione asentamientos y añada un fundamento documental.'); return; }
    const selected: DcahProvisionalChoice[] = editing === null ? rows.filter(row => checked.includes(row.cvegeo)).map(row=>({...row,category,basis:foundation,state:'NEW' as const})) : [drafts[editing]];
    const additions: DcahProvisionalChoice[] = selected.map(row => ({ ...row, category, basis: foundation,
      state:row.saved ? (row.saved.categoryCode === category && row.saved.operatorDocumentaryBasis === foundation ? 'SAVED' : 'MODIFIED') : 'NEW' }));
    if (additions.some(item => drafts.some((d,i) => i !== editing && d.cvegeo === item.cvegeo && d.category === item.category && d.basis === item.basis))) {
      setNotice('Ya existe una selección con la misma identidad, categoría y fundamento.'); return;
    }
    setDrafts(old => editing === null ? [...old,...additions] : old.map((item,index)=>index===editing ? additions[0] : item)); setEditing(null); setChecked([]); setBasis(''); setNotice('Cambios provisionales sólo en memoria; todavía no guardados.');
  }
  function editSelection(index: number) {
    const item = drafts[index];
    setCategory(item.category); setBasis(item.basis);
    changeMunicipality(item.municipalityCode);
    setEditing(index);
    setChecked([item.cvegeo]);
    setNotice('Edite categoría o fundamento. La identidad guardada se conserva sin exigir recaptura del catálogo.');
  }
  const needle = search.trim().toLocaleLowerCase('es');
  const visible = rows.filter(row => row.name.toLocaleLowerCase('es').includes(needle) || row.cvegeo.includes(needle));
  return <section aria-labelledby="dcah-title" className="mb-6 rounded-2xl border border-sky-900 bg-slate-900/50 p-6 space-y-4">
    <h3 id="dcah-title" className="font-bold text-slate-100">ZONA DE INFLUENCIA — ASENTAMIENTOS</h3>
    <p className="font-semibold text-amber-300">REFERENCIAS NOMINALES PENDING — SIN ACREDITACIÓN CARTOGRÁFICA</p>
    <p className="text-sm text-slate-400">Las asociaciones guardadas se recuperan del MASTER. Los cambios provisionales todavía no se guardan y se descartan al salir o cambiar de pandilla. No validan influencia ni control territorial ni se incorporan a informes.</p>
    <p className="text-xs text-slate-400">Revisión territorial guardada: {hydrated.contentRevision ?? 'sin colección guardada'}</p>
    {hydrated.error && <p role="alert" className="text-rose-300">{hydrated.error}</p>}
    <label className="block text-sm text-slate-200">Municipio
      <select className={fieldClass} value={municipality} disabled={municipalBusy || !municipalities.length} onChange={e => changeMunicipality(e.target.value)}>
        <option value="">Seleccione municipio</option>{municipalities.map(m => <option key={m.code} value={m.code}>{m.code} — {m.name}</option>)}
      </select>
    </label>
    <label className="block text-sm text-slate-200">Buscar por nombre o clave en resultados cargados
      <input className={fieldClass} value={search} onChange={e => setSearch(e.target.value)} />
    </label>
    <p className="text-xs text-slate-400">La búsqueda filtra sólo las páginas cargadas. Use “Cargar más” para ampliar los resultados; no se descarga todo el catálogo automáticamente.</p>
    {(busy || municipalBusy) && <p role="status">Cargando catálogo nominal…</p>}
    {error && <div role="alert" className="text-amber-300">{error} <button type="button" onClick={() => municipalities.length && municipality ? void loadPage(municipality, cursor) : setRetry(v => v+1)}>Reintentar</button></div>}
    {municipality && !busy && !error && !visible.length && <p role="status">Sin resultados en las páginas cargadas.</p>}
    <div className="max-h-64 overflow-y-auto space-y-2" aria-label="Asentamientos disponibles">
      {visible.map(row => <label key={row.cvegeo} className="flex gap-3 rounded-lg border border-slate-800 p-3 text-sm text-slate-200">
        <input type="checkbox" checked={checked.includes(row.cvegeo)} onChange={e => setChecked(old => e.target.checked ? [...old, row.cvegeo] : old.filter(id => id !== row.cvegeo))} />
        <span>{row.name} — {row.originalSettlementType ?? 'Tipo no disponible'}<br /><span className="text-xs text-slate-400">{row.cvegeo} · Municipio {row.municipalityCode}</span></span>
      </label>)}
    </div>
    {cursor && <button aria-busy={!!(busy)} type="button" disabled={busy} onClick={() => void loadPage(municipality,cursor)} className="text-sky-300">Cargar más asentamientos</button>}
    <label className="block text-sm text-slate-200">Categoría documental
      <select className={fieldClass} value={category} onChange={e => setCategory(e.target.value as InfluenceCategoryCode)}>{dcahCategories.map(c => <option key={c.code} value={c.code}>{c.label}</option>)}</select>
    </label>
    <label className="block text-sm text-slate-200">Referencia y fundamento documental (incluya aprobación si corresponde)
      <textarea className={fieldClass} value={basis} onChange={e => setBasis(e.target.value)} rows={2} />
    </label>
    <button aria-busy={!!(busy)} type="button" disabled={!!hydrated.error || !basis.trim() || (editing === null && (busy || !checked.length || !checked.every(id => rows.some(row => row.cvegeo === id))))} onClick={addSelections} className="rounded-lg bg-sky-900 px-4 py-2 text-sm text-white disabled:opacity-40">{editing === null ? 'Añadir selecciones provisionales' : 'Aplicar modificación provisional'}</button>
    {notice && <p role="status" className="text-sm text-amber-200">{notice}</p>}
    <h4 className="font-semibold text-slate-200">Asociaciones activas y selecciones provisionales ({drafts.length}) — varios municipios permitidos</h4>
    <ul className="space-y-2">{drafts.map((d,i) => <li key={JSON.stringify([d.cvegeo,d.category,d.basis])} className="rounded-lg border border-slate-700 p-3 text-sm text-slate-200">
      <p>{d.name} — {d.originalSettlementType ?? 'Tipo no disponible'} · {d.cvegeo} · Municipio {d.municipalityCode}</p>
      <p>{dcahCategories.find(c => c.code === d.category)?.label}: {d.basis}</p>
      <p className="text-amber-200">{d.state === 'SAVED' ? 'Guardada — pendiente de validación' : d.state === 'MODIFIED' ? 'Modificación provisional — no guardada' : 'Selección nueva — no guardada'}</p>
      <button type="button" onClick={() => editSelection(i)} className="mr-4 text-sky-300">Editar selección {i+1}</button>
      <button type="button" onClick={() => { setEditing(null); if(d.saved) setRetiring(old=>[...old,d]); setDrafts(old => old.filter((_,index) => index !== i)); }} className="text-rose-300">Retirar selección {i+1}</button>
    </li>)}</ul>
    {retiring.length > 0 && <div aria-label="Retiradas provisionales">{retiring.map(d=><p key={d.saved!.associationId} className="text-amber-200">{d.name} · {d.cvegeo} — Retirada provisional, no guardada</p>)}</div>}
    {hydrated.retired.length > 0 && <details><summary>Historial de asociaciones retiradas ({hydrated.retired.length})</summary>{hydrated.retired.map(item=><p key={item.associationId}>{item.settlementName} · {item.cvegeo} · Municipio {item.municipalityCode} — RETIRED · {item.retirement?.reason}</p>)}</details>}
  </section>;
}

const CRIME_TYPES_MAP = [
  { id: "Homicidios_2025.csv", label: "💀 Homicidios", color: "#f43f5e" },
  { id: "Feminicidios_2025.csv", label: "🌸 Feminicidios", color: "#ec4899" },
  { id: "Robo negocio 2025.csv", label: "🏢 Robo a Negocio", color: "#f97316" },
  { id: "Robo casa 2025.csv", label: "🏠 Robo a Casa", color: "#eab308" },
  { id: "Robo vehicular 2025.csv", label: "🚗 Robo Vehicular", color: "#3b82f6" },
  { id: "Robo motocicleta 2025.csv", label: "🏍️ Robo Motocicleta", color: "#06b6d4" },
  { id: "Extorsion & Fraude 2025.csv", label: "📞 Extorsión y Fraude", color: "#8b5cf6" },
  { id: "PERSONA 2025.csv", label: "👥 Delitos contra Personas", color: "#10b981" },
  { id: "Autopartes & Cristalazo 2025.csv", label: "💎 Autopartes y Cristalazo", color: "#6b7280" }
];

const WMS_LAYERS_CATALOG = [
  { id: "corrientes_agua_lineal", name: "corrientes_agua_lineal", title: "💧 Corrientes de Agua", category: "hidrologia", providerUrl: "https://geoportal.inegi.org.mx/geoserver/hidrografia/wms" },
  { id: "cuerpos_agua_poligonal", name: "cuerpos_agua_poligonal", title: "🌊 Cuerpos de Agua", category: "hidrologia", providerUrl: "https://geoportal.inegi.org.mx/geoserver/hidrografia/wms" },
  { id: "cuencas_hidrograficas", name: "cuencas_hidrograficas", title: "⛰️ Cuencas Hidrográficas", category: "hidrologia", providerUrl: "https://geoportal.inegi.org.mx/geoserver/hidrografia/wms" },
  { id: "curvas_nivel_30m", name: "curvas_nivel_30m", title: "📐 Curvas de Nivel (30m)", category: "topografia", providerUrl: "https://geoportal.inegi.org.mx/geoserver/cem/wms" },
  { id: "continente_elevacion_cem_30m", name: "continente_elevacion_cem_30m", title: "🏔️ Elevación CEM", category: "topografia", providerUrl: "https://geoportal.inegi.org.mx/geoserver/cem/wms" },
  { id: "uso_suelo_serie_vii", name: "uso_suelo_serie_vii", title: "🌾 Uso de Suelo Serie VII", category: "uso_suelo", providerUrl: "https://geoportal.inegi.org.mx/geoserver/uso_suelo_vegetacion/wms" },
  { id: "m_ageb_m_g", name: "m_ageb_m_g", title: "🗺️ AGEB Urbanas", category: "organizacion_territorial", providerUrl: "https://geoportal.inegi.org.mx/geoserver/m_ageb_m_g/wms" },
  { id: "m_localidad_p_g", name: "m_localidad_p_g", title: "📍 Localidades", category: "organizacion_territorial", providerUrl: "https://geoportal.inegi.org.mx/geoserver/m_ageb_m_g/wms" },
  { id: "m_municipio_g", name: "m_municipio_g", title: "🏢 Límites Municipales", category: "organizacion_territorial", providerUrl: "https://geoportal.inegi.org.mx/geoserver/m_ageb_m_g/wms" }
];

const PANDILLAS_SWEEP_MESSAGES: Record<PandillasSweepStatus, string> = {
  SUCCESS: "Barrido de pandillas completado.",
  EMPTY: "SIN COINCIDENCIAS EN INVENTARIO DE PANDILLAS",
  NOT_CONFIGURED: "NOT_CONFIGURED: proveedor IA de Pandillas no configurado.",
  TIMEOUT: "TIMEOUT: el barrido de Pandillas excedió el tiempo máximo controlado.",
  PROVIDER_ERROR: "PROVIDER_ERROR: el proveedor de Pandillas no completó el análisis.",
  VALIDATION_ERROR: "VALIDATION_ERROR: faltan datos obligatorios para ejecutar el barrido.",
};

const darkMapStyles = [
  { elementType: "geometry", stylers: [{ color: "#0f172a" }] },
  { elementType: "labels.text.stroke", stylers: [{ color: "#0f172a" }] },
  { elementType: "labels.text.fill", stylers: [{ color: "#94a3b8" }] },
  {
    featureType: "administrative.locality",
    elementType: "labels.text.fill",
    stylers: [{ color: "#cbd5e1" }],
  },
  {
    featureType: "poi",
    elementType: "labels.text.fill",
    stylers: [{ color: "#38bdf8" }],
  },
  {
    featureType: "poi.park",
    elementType: "geometry",
    stylers: [{ color: "#1e293b" }],
  },
  {
    featureType: "poi.park",
    elementType: "labels.text.fill",
    stylers: [{ color: "#64748b" }],
  },
  {
    featureType: "road",
    elementType: "geometry",
    stylers: [{ color: "#1e293b" }],
  },
  {
    featureType: "road",
    elementType: "geometry.stroke",
    stylers: [{ color: "#334155" }],
  },
  {
    featureType: "road",
    elementType: "labels.text.fill",
    stylers: [{ color: "#94a3b8" }],
  },
  {
    featureType: "road.highway",
    elementType: "geometry",
    stylers: [{ color: "#0f172a" }],
  },
  {
    featureType: "road.highway",
    elementType: "geometry.stroke",
    stylers: [{ color: "#1e293b" }],
  },
  {
    featureType: "water",
    elementType: "geometry",
    stylers: [{ color: "#020617" }],
  },
  {
    featureType: "water",
    elementType: "labels.text.fill",
    stylers: [{ color: "#3b82f6" }],
  },
  {
    featureType: "water",
    elementType: "labels.text.stroke",
    stylers: [{ color: "#020617" }],
  },
];

const isWithinAguascalientes = (lat: number, lng: number) => {
  return lat >= 21.5 && lat <= 22.5 && lng >= -103.0 && lng <= -101.5;
};

const calculateCentroid = (points: { lat: number; lng: number }[]) => {
  if (!points || points.length === 0) return { lat: 21.8853, lng: -102.2916 };
  let latSum = 0;
  let lngSum = 0;
  points.forEach(p => {
    latSum += p.lat;
    lngSum += p.lng;
  });
  return { lat: latSum / points.length, lng: lngSum / points.length };
};

const ICON_PATHS = {dot:ROLE_MARKER_SYMBOLS.member.path};

const getFallbackGangColor = (gangName: string): string => {
  const colors = ["#06b6d4", "#f59e0b", "#a855f7", "#ec4899", "#10b981", "#ef4444", "#3b82f6", "#f43f5e", "#14b8a6", "#84cc16"];
  let hash = 0;
  for (let i = 0; i < gangName.length; i++) {
    hash = gangName.charCodeAt(i) + ((hash << 5) - hash);
  }
  const index = Math.abs(hash) % colors.length;
  return colors[index];
};

const getMarkerIcon = documentedRoleMarker;

const parseCoordinates = (str: string | undefined): { lat: number; lng: number } | null => {
  if (!str) return null;
  const match = str.match(/(-?\d+\.\d+),\s*(-?\d+\.\d+)/);
  if (match) {
    const lat = parseFloat(match[1]);
    const lng = parseFloat(match[2]);
    if (!isNaN(lat) && !isNaN(lng)) {
      return { lat, lng };
    }
  }
  return null;
};

export type IsolatedMemberWriteQuery = Readonly<{
  audience: 'E259_ISOLATED_ONLY';
  identity: NonNullable<ReturnType<typeof useAuth>['user']>;
  projectId: string; gangId: string; scopeKey: string;
  selection: Readonly<SimulatedSelection>;
}>;
export interface OrganizationIsolatedUiPorts {
  /** Synthetic presentation authorization only; never grants institutional persistence. */
  authorizeMemberWrite?: (input: IsolatedMemberWriteQuery) => Promise<IsolatedMemberWriteQuery & {allowed: boolean; code: string}>;
  /** Presentation only; server verifies its own signed cookie, never this object. */
  user: NonNullable<ReturnType<typeof useAuth>['user']>;
  projectContext: ReturnType<typeof useProject>;
  catalog: Pick<typeof PandillasService, 'getAllGangs' | 'getGangByProjectId'>;
  selection: import('./usePandillasMasterSelection').SelectionTransport;
  masterVersion: typeof readInstitutionalMasterVersion;
  masterMember: typeof readInstitutionalMasterMember;
  evidence: typeof loadMasterOrganizationEvidence;
  relationships: (gangId:string,expected:{custodyProjectId:string;masterUpdatedAt:number})=>Promise<NonNullable<TacticalOrganizationSnapshot['relationships']>>;
}
interface PandillasUIProps {
  organizationDocumentaryProvider?: OrganizationDocumentaryProvider;
  organizationSelectionTransport?: import('./usePandillasMasterSelection').SelectionTransport;
  organizationOrdinaryMode?: boolean;
  organizationIsolatedPorts?: OrganizationIsolatedUiPorts;
  projectId?: string;
  onSaveAnalysisToCloud?: (content: string) => Promise<void>;
  project?: any;
  organizationLoadProvider?: OrganizationLoadProvider;
  organizationSaveProvider?: OrganizationSaveProvider;
  organizationTransport?: OrganizationTransportHandler;
}

export function PandillasUI(props: PandillasUIProps = {}) {
  return props.organizationIsolatedPorts ? <PandillasUiCore {...props} environment={{user:props.organizationIsolatedPorts.user,projectContext:props.organizationIsolatedPorts.projectContext}} /> : <PandillasInstitutionalUi {...props} />;
}
function PandillasInstitutionalUi(props:PandillasUIProps){
  const {user}=useAuth(); const projectContext=useProject();
  return <PandillasUiCore {...props} environment={{user,projectContext}} />;
}
function PandillasUiCore({projectId,onSaveAnalysisToCloud,project,organizationLoadProvider,organizationSaveProvider,organizationTransport,organizationIsolatedPorts,organizationSelectionTransport,organizationOrdinaryMode,organizationDocumentaryProvider,environment}:PandillasUIProps & {environment:{user:ReturnType<typeof useAuth>['user'];projectContext:ReturnType<typeof useProject>}}){
  const { user } = environment;
  const gangService = organizationIsolatedPorts ? new Proxy({} as typeof PandillasService,{get(_target,key){
    if(key==='getAllGangs'||key==='getGangByProjectId')return organizationIsolatedPorts.catalog[key].bind(organizationIsolatedPorts.catalog);
    return async()=>{throw new Error('ISOLATED_NON_ORGANIZATION_OPERATION_REJECTED');};
  }}) : PandillasService;
  const {
    project: activeProject,
    album,
    inSituOrchestrationItems,
    registerSweep
  } = environment.projectContext;

  const [caseRequested, setCaseRequested] = useState(!!projectId);
  const uiScope = resolvePandillasUiScope(caseRequested, projectId || activeProject?.id);
  const caseEnabled = uiScope.caseEnabled;
  const canonicalProjectCenter = useMemo(() => {
    if (!caseEnabled) return null;
    const geography = activeProject?.canonicalGeography;
    if (!geography || geography.validationStatus !== "VALID") {
      return null;
    }

    const centroid = geography.derived?.centroid;
    if (
      !centroid ||
      typeof centroid.lat !== "number" ||
      typeof centroid.lng !== "number"
    ) {
      return null;
    }

    return {
      lat: centroid.lat,
      lng: centroid.lng,
    };
  }, [activeProject?.canonicalGeography, caseEnabled]);
  const username = typeof user?.username === "string" ? user.username.trim() : "";

  // --- REGISTRY LIST STATES ---
  const [storedGangs, setStoredGangs] = useState<GangEntity[]>([]);
  const [gangCatalogStatus, setGangCatalogStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [selectedGangId, setSelectedGangId] = useState<string>("");
  const [executiveEditingGang,setExecutiveEditingGang]=useState<GangEntity|null>(null);
  const [executiveEditNotice,setExecutiveEditNotice]=useState('');
  useEffect(()=>{setExecutiveEditingGang(null);setExecutiveEditNotice('');},[username,projectId,activeProject?.id]);
  const [selectedGangVersion, setSelectedGangVersion] = useState<number | null>(null);
  const gangReloadSequence = useRef(0);
  const gangSaveSequence = useRef(0);
  // Changes synchronously on every selection/reset, including selecting the same MASTER again.
  const gangDraftEpoch = useRef(0);
  const catalogRefreshSequence=useRef(0);
  const catalogRefreshBusy=useRef<number|null>(null);
  const [catalogRefreshPending,setCatalogRefreshPending]=useState(false);
  const [catalogRefreshNotice,setCatalogRefreshNotice]=useState('');
  const gangSaveContext = useRef('');
  const gangCatalogContext = useRef('');
  // Catalogue reads belong to the authenticated session and page scope. Draft
  // selection and asynchronous WRITE discovery must not invalidate a READ.
  gangCatalogContext.current = JSON.stringify([username,user?.id,user?.role,projectId,caseEnabled]);
  const [territoryGang, setTerritoryGang] = useState<GangEntity | null>(null);
  const [territoryGeneration, setTerritoryGeneration] = useState(0);
  const [territoryRequest,setTerritoryRequest] = useState<NominalTerritoryRequest|null>(null);
  const [dossierPayload, setDossierPayload] = useState<DossierImportPayload | null>(null);
  const [dossierReview, setDossierReview] = useState<DossierImportReview | null>(null);
  const [r3Payload, setR3Payload] = useState<R3DossierPayload | null>(null);
  const [r3Review, setR3Review] = useState<R3Review | null>(null);
  const [dossierFile, setDossierFile] = useState<{ name: string; size: number } | null>(null);
  const [dossierStatus, setDossierStatus] = useState('');
  const [dossierError, setDossierError] = useState('');
  const [dossierBusy, setDossierBusy] = useState(false);
  const dossierLock = useRef(false);
  const dossierReadSequence = useRef(0);
  const dossierFileInput = useRef<HTMLInputElement>(null);
  const dossierContextKey = `${selectedGangId}\u0000${projectId || activeProject?.id || ''}\u0000${username}`;
  const dossierContext = useRef(dossierContextKey);
  dossierContext.current = dossierContextKey;
  useEffect(() => {
    dossierReadSequence.current++;
    setR3Payload(null); setR3Review(null); setDossierPayload(null); setDossierReview(null); setDossierFile(null); setDossierStatus(''); setDossierError('');
    if (dossierFileInput.current) dossierFileInput.current.value = '';
  }, [dossierContextKey]);
  const dossierTarget = useMemo(() => {
    const selected = storedGangs.filter(gang => gang.id === selectedGangId);
    if (!user || !selectedGangId || selectedGangId.startsWith('static-gang-')
      || selected.length !== 1 || !selected[0].projectId) return null;
    return selected[0];
  }, [storedGangs, selectedGangId, user]);
  const selectedMasterGang = selectPandillasMasterGang(storedGangs, selectedGangId);
  const masterSelection = usePandillasMasterSelection(
    selectedMasterGang && !selectedGangId.startsWith('static-gang-') ? selectedGangId : null,
    `${username}\u0000${selectedGangId}\u0000${selectedMasterGang?.projectId || ''}\u0000${activeProject?.id || ''}\u0000${selectedMasterGang?.updatedAt ?? ''}`,
    user,
    organizationIsolatedPorts?.selection ?? organizationSelectionTransport,
  );
  const previewScope = `${username}\u0000${selectedGangId}\u0000${selectedMasterGang?.projectId || ''}`;
  const [previewReadScope, setPreviewReadScope] = useState<string | null>(null);
  const [previewOpenScope, setPreviewOpenScope] = useState<string | null>(null);
  const [previewGeneration, setPreviewGeneration] = useState(0);
  useEffect(() => {
    let cancelled = false;
    setPreviewReadScope(null); setPreviewOpenScope(null);
    if (user && username && selectedMasterGang?.projectId && !selectedGangId.startsWith('static-gang-')) {
      // Existing server action resolves session, active custody and explicit READ.
      void (organizationIsolatedPorts ? organizationIsolatedPorts.masterVersion : readInstitutionalMasterVersion)(selectedGangId).then(version => {
        if (!cancelled && version !== null) setPreviewReadScope(previewScope);
      }).catch(() => { if (!cancelled) setPreviewReadScope(null); });
    }
    return () => { cancelled = true; };
  }, [previewScope, user, selectedMasterGang?.projectId]);
  const domicilePreviewEnabled = !!user && !!selectedMasterGang?.projectId
    && !selectedGangId.startsWith('static-gang-') && previewReadScope === previewScope;
  const [registryInfluence,setRegistryInfluence]=useState<InfluenceChoice|null>(null);
  const [newGangCustody, setNewGangCustody] = useState('');
  const [writeCustodies, setWriteCustodies] = useState<{custodyProjectId:string;label:string}[]>([]);
  const [custodyLoading, setCustodyLoading] = useState(false);
  const [custodyUnavailable, setCustodyUnavailable] = useState(false);
  const newGangOperation = useRef<{scope:string;id:string}|null>(null);
  useEffect(() => {
    let cancelled = false;
    setNewGangCustody(''); setWriteCustodies([]); setCustodyLoading(false); setCustodyUnavailable(false);
    if (user && !organizationIsolatedPorts) {
      setCustodyLoading(true);
      void listPandillasWriteCustodies().then(result => {
        if (!cancelled && result?.status === 'AVAILABLE') { setWriteCustodies(result.custodies); if(result.custodies.length===1)setNewGangCustody(result.custodies[0].custodyProjectId); }
        if (!cancelled && result?.status === 'UNAVAILABLE') setCustodyUnavailable(true);
      }).catch(() => { if (!cancelled) { setWriteCustodies([]); setCustodyUnavailable(true); } })
        .finally(() => { if (!cancelled) setCustodyLoading(false); });
    }
    return () => { cancelled = true; };
  }, [user, organizationIsolatedPorts]);
  const chosenWriteCustody = writeCustodies.some(c => c.custodyProjectId === newGangCustody) ? newGangCustody : undefined;
  const writeProjectId = resolvePandillasWriteProject(uiScope, selectedGangId, selectedMasterGang, chosenWriteCustody);
  gangSaveContext.current = `${selectedGangId}\u0000${projectId || activeProject?.id || ''}\u0000${username}\u0000${territoryGeneration}\u0000${JSON.stringify(territoryRequest)}\u0000${writeProjectId || ''}`;
  const isolatedWriteSelection = organizationIsolatedPorts ? masterSelection.reference?.() : undefined;
  const ordinaryWriteScopeKey = `${username}\u0000${selectedGangId}\u0000${writeProjectId || ''}`;
  const writeScopeKey = organizationIsolatedPorts
    ? ordinaryWriteScopeKey + '\u0000' + JSON.stringify(isolatedWriteSelection ?? null) + '\u0000' + String(selectedGangVersion)
    : ordinaryWriteScopeKey;
  const isolatedWriteGuard = useRef({key: writeScopeKey, identity: user, ports: organizationIsolatedPorts});
  isolatedWriteGuard.current = {key: writeScopeKey, identity: user, ports: organizationIsolatedPorts};
  const [writeAuthorization, setWriteAuthorization] = useState<{ key: string; allowed: boolean; code?: string | null; checkFailed?: boolean } | null>(null);
  useEffect(() => {
    let cancelled = false;
    setWriteAuthorization(null);
    if (organizationIsolatedPorts) {
      const authorize = organizationIsolatedPorts.authorizeMemberWrite;
      const current = () => !cancelled && isolatedWriteGuard.current.key === writeScopeKey
        && isolatedWriteGuard.current.identity === user && isolatedWriteGuard.current.ports === organizationIsolatedPorts;
      if (!user || !username || !writeProjectId || !isolatedWriteSelection || !authorize
        || selectedMasterGang?.id !== selectedGangId || selectedMasterGang.projectId !== writeProjectId) {
        setWriteAuthorization({key: writeScopeKey, allowed: false, code: 'ISOLATED_WRITE_UNAVAILABLE'});
        return () => { cancelled = true; };
      }
      const query: IsolatedMemberWriteQuery = Object.freeze({audience: 'E259_ISOLATED_ONLY', identity: user,
        projectId: writeProjectId, gangId: selectedGangId, scopeKey: writeScopeKey, selection: isolatedWriteSelection});
      void Promise.resolve().then(() => authorize(query)).then(result => {
        if (!current()) return;
        const matches = result?.audience === query.audience && result.identity === query.identity
          && result.projectId === query.projectId && result.gangId === query.gangId && result.scopeKey === query.scopeKey
          && result.selection?.contextId === query.selection.contextId && result.selection.tabId === query.selection.tabId
          && result.selection.selectionRevision === query.selection.selectionRevision && result.selection.generation === query.selection.generation
          && typeof result.allowed === 'boolean' && typeof result.code === 'string';
        setWriteAuthorization({key: writeScopeKey, allowed: matches && result.allowed === true,
          code: matches ? result.code : 'ISOLATED_WRITE_SCOPE_REJECTED'});
      }).catch(() => { if (current()) setWriteAuthorization({key: writeScopeKey, allowed: false, code: 'ISOLATED_WRITE_UNAVAILABLE', checkFailed: true}); });
      return () => { cancelled = true; };
    }
    if (!organizationIsolatedPorts && username && writeProjectId) {
      void checkInstitutionalProjectWrite(writeProjectId, selectedGangId).then(result => {
        if (!cancelled) setWriteAuthorization({ key: writeScopeKey, allowed: result.allowed, code: result.code });
      }).catch(() => { if (!cancelled) setWriteAuthorization({ key: writeScopeKey, allowed: false, checkFailed: true }); });
    }
    return () => { cancelled = true; };
  }, [username, writeProjectId, writeScopeKey, user, organizationIsolatedPorts]);
  // P27 TEMPORARY: sanitized read-only diagnosis, never used by WRITE availability.
  const [p27Result, setP27Result] = useState<string>('');
  const [p27Pending, setP27Pending] = useState(false);
  const p27Lease = useRef(0);
  useEffect(() => { p27Lease.current++; setP27Result(''); setP27Pending(false); return () => { p27Lease.current++; }; }, [writeScopeKey, user, organizationIsolatedPorts]);
  const runP27Diagnostic = async (downloadReceipt = false) => {
    if (p27Pending || organizationIsolatedPorts || process.env.NODE_ENV !== 'development' || !writeProjectId
      || !selectedMasterGang || !['http://localhost:3000','http://127.0.0.1:3000'].includes(window.location.origin)) return;
    const ticket = ++p27Lease.current;
    let selectionScope:string|undefined;
    setP27Pending(true); setP27Result('');
    try {
      const selection=masterSelection.reference?.();
      if(!selection)throw new Error('DIAGNOSTIC_UNAVAILABLE');
      selectionScope=JSON.stringify(selection);
      const current=()=>ticket===p27Lease.current&&JSON.stringify(masterSelection.reference?.()??null)===JSON.stringify(selection);
      const endpoint = downloadReceipt ? '/api/pandillas/dossier/canonical-scope' : '/api/pandillas/dossier/write-diagnostic';
      const csrfReply = await fetch(endpoint + '/csrf', {credentials:'same-origin',cache:'no-store'});
      if (!csrfReply.ok) throw new Error('DIAGNOSTIC_UNAVAILABLE');
      const csrf = await csrfReply.json();
      if (typeof csrf.csrf !== 'string') throw new Error('DIAGNOSTIC_UNAVAILABLE');
      if(!current())return;
      const reply = await fetch(endpoint, {method:'POST',credentials:'same-origin',cache:'no-store',
        headers:{'Content-Type':'application/json','x-organization-csrf':csrf.csrf},body:JSON.stringify({gangId:selectedGangId,writeProjectId,selection})});
      const result = await reply.json();
      if(!current())return;
      if(downloadReceipt){
        if(!reply.ok || result.purpose!=='CAT148_EXACT_SELF_SCOPE' || result.WRITE_GRANTED!==false || typeof result.sha256!=='string') throw new Error('DIAGNOSTIC_UNAVAILABLE');
        const url=URL.createObjectURL(new Blob([JSON.stringify(result,null,2)],{type:'application/json'}));
        const link=document.createElement('a');link.href=url;link.download='CAT148-ambito-canonico.json';link.click();
        setTimeout(()=>URL.revokeObjectURL(url),1000);
        setP27Result('RECIBO DESCARGADO. Conservar en custodia administrativa. No concede WRITE.');
        return;
      }
      const fields = ['MASTER_CUSTODY_MATCH','WRITE_PROJECT_MATCH','INSTITUTIONAL_IDENTITY_MATCH','RELATION_EXISTS','RELATION_ASSIGNED','RELATION_REVOKED','WRITE_ALLOWED'];
      if (!reply.ok || Object.keys(result).length !== fields.length || !fields.every(k => ['YES','NO','UNVERIFIED'].includes(result[k]))) throw new Error('DIAGNOSTIC_UNAVAILABLE');
      if (current()) setP27Result(fields.map(k => k + '=' + result[k]).join('\n'));
    } catch { if (ticket === p27Lease.current && (selectionScope===undefined||JSON.stringify(masterSelection.reference?.()??null)===selectionScope)) setP27Result('DIAGNOSTIC_UNAVAILABLE'); }
    finally { if (ticket === p27Lease.current) setP27Pending(false); }
  };
  // UI availability only: the institutional writer always revalidates session and WRITE.
  const legacyWriteEnabled = !!username && !!writeProjectId
    && writeAuthorization?.key === writeScopeKey && writeAuthorization.allowed;
  // Member capture requires an existing, unique MASTER target; CASE is not its custody.
  const memberWriteEnabled = legacyWriteEnabled && !!selectedMasterGang
    && selectedMasterGang.id === selectedGangId && !!selectedMasterGang.projectId
    && !selectedGangId.startsWith('static-gang-');
  const administrativeDeletionEnabled = legacyWriteEnabled && canDeleteInstitutionalRecords(user?.role);
  const adminMemberDeleteEnabled = administrativeDeletionEnabled && memberWriteEnabled;
  const memberWriteDiagnosticCode = memberWriteDiagnostic({
    hasSession:!!username,hasWriteProject:!!writeProjectId,hasMaster:!!selectedMasterGang,
    masterMatches:!!selectedMasterGang && selectedMasterGang.id===selectedGangId && !!selectedMasterGang.projectId && !selectedGangId.startsWith('static-gang-'),
    authorizationPresent:writeAuthorization!==null,scopeCurrent:writeAuthorization?.key===writeScopeKey,
    allowed:writeAuthorization?.allowed===true,checkFailed:writeAuthorization?.checkFailed===true,
  });
  const dossierCanApply = !!dossierTarget && (r3Payload
    ? !!r3Review?.preview.summary.UPDATE_FIELDS && canApplyR3Update(dossierTarget, r3Payload, r3Review)
    : !!dossierPayload && canApplyDossierImport(dossierTarget, dossierPayload, dossierReview));

  // --- GENERAL GANG DATA STATES ---
  const [nombre, setNombre] = useState("");
  const [aliasConocidos, setAliasConocidos] = useState("");
  const [estatus, setEstatus] = useState<GangEntity["estatus"]>(undefined);
  const [zonaInfluencia, setZonaInfluencia] = useState("");
  const [coloniasAsociadas, setColoniasAsociadas] = useState<string>("");
  const [municipiosAsociados, setMunicipiosAsociados] = useState<string>("");
  const [ilicitos, setIlicitos] = useState<GangEntity["ilicitos"]>([]);
  const [especificarOtroIlicito, setEspecificarOtroIlicito] = useState("");
  const [drogasConsumidas, setDrogasConsumidas] = useState<string[]>([]);
  const [modusOperandi, setModusOperandi] = useState("");
  const [simbolosIdentificacion, setSimbolosIdentificacion] = useState("");
  const [peligrosidad, setPeligrosidad] = useState<GangEntity["peligrosidad"]>(undefined);
  const [geoReportId, setGeoReportId] = useState("");

  // --- REENGINEERED LISTS ---
  const [integrantes, setIntegrantes] = useState<GangMember[]>([]);
  const [relaciones, setRelaciones] = useState<GangRelationship[]>([]);
  const [geometrias, setGeometrias] = useState<GeointeligenciaShape[]>([]);
  const [cronologiaEventos, setCronologiaEventos] = useState<TimelineEvent[]>([]);
  const [pendingGroupImages,setPendingGroupImages]=useState<File[]>([]);
  const [groupImagesNotice,setGroupImagesNotice]=useState('');
  const [groupImagesBusy,setGroupImagesBusy]=useState(false);
  useEffect(()=>{setPendingGroupImages([]);setGroupImagesNotice('');},[username,projectId,activeProject?.id]);
  const [imagenesGrafiti, setImagenesGrafiti] = useState<GraffitiImage[]>([]);

  // --- INEGI WMS STATE ---
  const [selectedWmsLayers, setSelectedWmsLayers] = useState<string[]>([]);
  const [mapInstance, setMapInstance] = useState<any>(null);
  const wmsOverlaysRef = useRef<Record<string, any>>({});
  const [baseLayer, setBaseLayer] = useState<"standard" | "satellite">("standard");

  const handleZoomIn = () => {
    if (mapInstance) {
      const zoom = mapInstance.getZoom();
      if (zoom !== undefined) mapInstance.setZoom(zoom + 1);
    }
  };

  const handleZoomOut = () => {
    if (mapInstance) {
      const zoom = mapInstance.getZoom();
      if (zoom !== undefined) mapInstance.setZoom(zoom - 1);
    }
  };

  const handleResetView = () => {
    if (mapInstance) {
      mapInstance.setCenter(mapCenter);
      mapInstance.setZoom(13);
    }
  };

  const [miniMapInstance, setMiniMapInstance] = useState<any>(null);

  const handleMiniZoomIn = () => {
    if (miniMapInstance) {
      const zoom = miniMapInstance.getZoom();
      if (zoom !== undefined) miniMapInstance.setZoom(zoom + 1);
    }
  };

  const handleMiniZoomOut = () => {
    if (miniMapInstance) {
      const zoom = miniMapInstance.getZoom();
      if (zoom !== undefined) miniMapInstance.setZoom(zoom - 1);
    }
  };

  const handleMiniResetView = (center?: { lat: number; lng: number }) => {
    if (miniMapInstance) {
      miniMapInstance.setCenter(center || { lat: 21.8853, lng: -102.2916 });
      miniMapInstance.setZoom(13);
    }
  };

  useEffect(() => {
    if (!mapInstance) return;

    // Remove existing WMS overlays
    Object.entries(wmsOverlaysRef.current).forEach(([layerId, overlay]) => {
      try {
        const index = mapInstance.overlayMapTypes.indexOf(overlay);
        if (index !== -1) {
          mapInstance.overlayMapTypes.removeAt(index);
        }
      } catch (e) {
        console.warn("Error removing WMS overlay:", e);
      }
    });
    wmsOverlaysRef.current = {};

    // Helper to get Web Mercator tile bounds (EPSG:3857)
    const getEPSG3857BBox = (x: number, y: number, zoom: number) => {
      const max = 20037508.34;
      const size = (max * 2) / Math.pow(2, zoom);
      const minX = -max + x * size;
      const maxX = -max + (x + 1) * size;
      const minY = max - (y + 1) * size;
      const maxY = max - y * size;
      return `${minX},${minY},${maxX},${maxY}`;
    };

    // Add selected WMS overlays
    selectedWmsLayers.forEach(layerId => {
      const matched = WMS_LAYERS_CATALOG.find(l => l.id === layerId);
      if (!matched) return;

      const overlay = new window.google.maps.ImageMapType({
        getTileUrl: (coord: any, zoom: number) => {
          const bbox = getEPSG3857BBox(coord.x, coord.y, zoom);
          return `${matched.providerUrl}?SERVICE=WMS&VERSION=1.1.1&REQUEST=GetMap&LAYERS=${matched.name}&FORMAT=image/png&TRANSPARENT=TRUE&SRS=EPSG:3857&BBOX=${bbox}&WIDTH=256&HEIGHT=256`;
        },
        tileSize: new window.google.maps.Size(256, 256),
        opacity: 0.65,
        name: matched.title
      });

      wmsOverlaysRef.current[layerId] = overlay;
      mapInstance.overlayMapTypes.push(overlay);
    });
  }, [selectedWmsLayers, mapInstance]);
  const [archivos, setArchivos] = useState<{ nombre: string; size: number; tipo: string; contexto?: string }[]>([]);

  // --- INTERACTION & EDITING SUB-STATES ---
  const [activeTab, setActiveTab] = useState<"dashboard" | "registro" | "locations" | "integrantes" | "relaciones" | "geointeligencia" | "barridos" | "gip">("dashboard");
  // READ scope belongs to the consulted gang, independently of the write/import target.
  const consultationTarget = useMemo(() => resolveDossierWordTarget(storedGangs, selectedGangId), [storedGangs, selectedGangId]);
  const consultationScope = `${selectedGangId}\u0000${username}`;
  const dossierPhotos = useMasterDossierPhotos(selectedGangId, integrantes,
    !organizationIsolatedPorts && activeTab === 'integrantes' && !!consultationTarget && !!user, username);

  const [organizationLoading, setOrganizationLoading] = useState(false);
  const transportProviders = useMemo(() => organizationTransport ? createOrganizationLayoutTransport({handler:organizationTransport,
    selection:() => masterSelection.reference?.()}) : undefined,[organizationTransport,masterSelection.reference]);
  const selectionReferenceKey = organizationTransport ? JSON.stringify(masterSelection.reference?.() ?? null) : undefined;
  const injectedOrganizationLoad = organizationTransport ? transportProviders?.load : typeof organizationLoadProvider === 'function' ? organizationLoadProvider : undefined;
  const injectedOrganizationSave = organizationTransport ? transportProviders?.save : typeof organizationSaveProvider === 'function' ? organizationSaveProvider : undefined;
  const organizationSelectionInvalid = ['INACTIVE', 'SELECTION_STALE', 'SELECTION_CONFLICT', 'MASTER_SCOPE_STALE', 'MASTER_SCOPE_MISMATCH',
    'SESSION_SCOPE_MISMATCH', 'SESSION_REJECTED', 'READ_DENIED', 'RELATION_REVOKED', 'CUSTODY_UNAVAILABLE'].includes(masterSelection.diagnostic);
  const organizationScope = useMemo(() => ({consultationScope, dossierContextKey, activeProject, selectedGangVersion,
    custodyProjectId: consultationTarget?.projectId || '', integrantes, user, activeTab, invalid: organizationSelectionInvalid, loadProvider: injectedOrganizationLoad, saveProvider: injectedOrganizationSave,
    transport:organizationTransport,selectionReferenceKey}),
    [consultationScope, dossierContextKey, activeProject, selectedGangVersion, consultationTarget?.projectId, integrantes, user, activeTab, organizationSelectionInvalid, injectedOrganizationLoad, injectedOrganizationSave,organizationTransport,selectionReferenceKey]);
  const organizationGuard = useRef(organizationScope);
  organizationGuard.current = organizationScope;
  const [organization, setOrganization] = useState<{ scope: string; context: typeof organizationScope;
    snapshot: TacticalOrganizationSnapshot; source: GangMember[]; editingContext?: Omit<OrganizationRecoveryInput, 'layout'>; recovery?: OrganizationRecoveryInput;
    loadState?: 'UNAVAILABLE'; saveStatus?: OrganizationSaveStatus } | null>(null);
  const organizationSaveCycle = useRef<ReturnType<typeof createOrganizationSaveCycle> | ReturnType<typeof createDisconnectedOrganizationSaveCycle>>(undefined);
  const organizationViewerSaveCycle = organizationSaveCycle.current;
  const organizationRequest = useRef(0);
  const organizationOpenIntent = useRef(0), organizationSelectionWaiting = useRef(false);
  useEffect(()=>()=>{organizationOpenIntent.current++;organizationSelectionWaiting.current=false;},
    [consultationScope,dossierContextKey,activeProject,selectedGangVersion,consultationTarget?.projectId,integrantes,user,activeTab]);
  const organizationLoadAbort = useRef<AbortController | null>(null);
  useEffect(() => { organizationRequest.current++; setOrganizationLoading(false); setOrganization(null);
    organizationSaveCycle.current?.cancel(); organizationSaveCycle.current = undefined;
    organizationLoadAbort.current?.abort();
    return () => { organizationRequest.current++; organizationLoadAbort.current?.abort(); organizationSaveCycle.current?.cancel(); }; }, [organizationScope]);
  // --- NEW GOVERNANCE GIP STATES ---
  const [candidates, setCandidates] = useState<GangMemberCandidate[]>([]);
  const [ileMemories, setIleMemories] = useState<ILEMemory[]>([]);
  const [evidences, setEvidences] = useState<Evidence[]>([]);

  useEffect(() => {
    // ADR-020.34: changing the selected gang must never inject demo
    // candidates, ILE memories or evidentiary objects into live state.
    // Governed producers are the only valid source for these records.
    setCandidates([]);
    setIleMemories([]);
    setEvidences([]);
  }, [selectedGangId, nombre]);

  const handleCertifyCandidate = (candId: string) => {
    const candidate = candidates.find(c => c.id === candId);
    if (!candidate) return;

    alert(
      "No es posible certificar este candidato todavía. La certificación institucional requiere una relación analítica persistida, evidencia asociada y validación mediante el flujo gobernado."
    );
  };

  const handleRejectCandidate = (candId: string) => {
    setCandidates(prev =>
      prev.map(c => (c.id === candId ? { ...c, estado: "descartado" as const } : c))
    );
  };

  const onMapLoad = useCallback((mapInstance: any) => {
    setMapInstance(mapInstance);
    if (typeof window !== "undefined") {
      if ((window as any).map && (window as any).map !== mapInstance) {
        try {
          (window as any).map.remove();
        } catch (e) {
          console.warn("Error removing previous map instance:", e);
        }
      }
      (window as any).map = mapInstance;
      if (!(window as any).map.invalidateSize) {
        (window as any).map.invalidateSize = () => {
          if (typeof window !== "undefined" && (window as any).google?.maps) {
            (window as any).google.maps.event.trigger(mapInstance, "resize");
          }
        };
      }
      if (!(window as any).map.remove) {
        (window as any).map.remove = () => {
          if ((window as any).map === mapInstance) {
            (window as any).map = null;
          }
        };
      }
    }
  }, []);

  const [consultationState, setConsultationState] = useState<DossierConsultationState & { scope: string }>({ ...initialDossierConsultation, scope: consultationScope });
  const consultation = consultationState.scope === consultationScope ? consultationState : initialDossierConsultation;
  useEffect(() => { setConsultationState({ ...initialDossierConsultation, scope: consultationScope }); }, [consultationScope]);
  const consultationGuard = useRef({ scope: consultationScope, selected: consultation.selected, members: integrantes, enabled: activeTab === 'integrantes' });
  consultationGuard.current = { scope: consultationScope, selected: consultation.selected, members: integrantes, enabled: activeTab === 'integrantes' };
  const changeConsultation = (action: Parameters<typeof dossierConsultationTransition>[1]) => {
    if (action === 'CLOSE' || action === 'CLEAR') masterSelection.close();
    invalidatePrivatePresentation();
    setConsultationState({ ...dossierConsultationTransition(consultation, action), scope: consultationScope });
  };
  const memberReadSequence = useRef(0);
  const consultMasterMember = async (member: GangMember) => {
    masterSelection.resume();
    const sequence = ++memberReadSequence.current;
    const scope = consultationScope;
    try {
      const fresh = await (organizationIsolatedPorts ? organizationIsolatedPorts.masterMember : readInstitutionalMasterMember)(selectedGangId, member.nombre);
      if (!fresh || await legacyMemberFingerprint(fresh) !== await legacyMemberFingerprint(member)) {
        throw new Error('PANDILLAS_MEMBER_CHANGED');
      }
      if (sequence === memberReadSequence.current && consultationGuard.current.scope === scope) changeConsultation(member);
    } catch { if (sequence === memberReadSequence.current) alert('No fue posible consultar la ficha vigente. Actualice el catálogo.'); }
  };
  const consultedIndex = consultation.selected ? integrantes.indexOf(consultation.selected) : -1;
  const consultedView = consultedIndex >= 0 ? buildMemberDossierView(integrantes[consultedIndex], consultationTarget?.nombre || nombre, dossierPhotos[consultedIndex],selectedMasterGang?.informationReservation) : null;
  const [memberSheet,setMemberSheet]=useState<{gangId:string;memberKey:string}|null>(null);
  useEffect(()=>{setMemberSheet(null);},[consultation.selected,selectedGangId,user]);
  const exportConsultedMember = async () => {
    if(!user)throw new DossierWordError('SESSION_EXPIRED','AUTHORIZATION');
    if(!consultedView||!consultationTarget||consultedIndex<0)throw new DossierWordError('CONTEXT_CHANGED','AUTHORIZATION');
    const expected=consultationGuard.current;
    const {memberGalleryKey}=await import('./memberGallery');
    const memberKey=await memberGalleryKey(integrantes[consultedIndex]);
    if(!isDossierExportCurrent(consultationGuard.current,expected))throw new DossierWordError('CONTEXT_CHANGED','AUTHORIZATION');
    setMemberSheet({gangId:selectedGangId,memberKey});
  };
  const [dashboardMember,setDashboardMember]=useState<{gangId:string;fingerprint:string}|null>(null);
  useEffect(()=>{if(!dashboardMember||activeTab!=='integrantes'||selectedGangId!==dashboardMember.gangId)return;let live=true;void Promise.all(integrantes.map(legacyMemberFingerprint)).then(keys=>{if(!live)return;const index=keys.indexOf(dashboardMember.fingerprint);if(index>=0&&keys.lastIndexOf(dashboardMember.fingerprint)===index){changeConsultation(integrantes[index]);setDashboardMember(null);}});return()=>{live=false;};},[dashboardMember,selectedGangId,integrantes,activeTab]);
  const [editingMemberIndex, setEditingMemberIndex] = useState<number | null>(null);
  const [tempMember, setTempMember] = useState<Partial<GangMember>>({
    nombre: "", alias: "", edad: "", fechaNacimiento: "", curp: "", domicilioConocido: "",
    telefono: "", detencionesPrevias: "", ingresosCentrosInternamiento: "", consumoDrogas: "",
    cicatrices: "", marcasDistintivas: "", lugarTrabajo: "", actividadEconomica: "", escuela: "",
    tatuajes: "", complexion: "", estatura: "", vestimentaUsual: "", telefonoRedes: "", vehiculosAsociados: ""
  });
  // Merge into the latest draft; queued field edits must not replace one another.
  const [memberLinkPending,setMemberLinkPending]=useState(false);
  const [memberNameReviewPending,setMemberNameReviewPending]=useState(false);
  const [selectedExistingMemberships,setSelectedExistingMemberships]=useState<{key:string;rows:GangMembership[]}|null>(null);
  const patchMemberDraft=(patch:Partial<GangMember>)=>setTempMember(previous=>({...previous,...patch}));
  // Declared custody is a locator only; the endpoint reconstructs and authorizes it.
  // No private reader or hydration source is connected here.
  let r4Lifecycle:ReturnType<typeof usePrivatePresentationLifecycle>;
  const {privatePresentation,invalidate:invalidatePrivatePresentation}=r4Lifecycle=usePrivatePresentationLifecycle({
    session:user,gangId:selectedGangId,projectId:activeProject?.id??null,
    declaredCustody:selectedMasterGang?.projectId??null,memberSelection:consultation.selected,
    selectionProjectId:selectedMasterGang?.projectId??null,expectedMasterRevision:selectedGangVersion,
    identitySource:requestR4IdentityEndpoint,deduplicateRequests:true,
    formOpen:activeTab==='integrantes'&&(!!consultation.selected||consultation.formOpen&&memberWriteEnabled),
  });
  const {requestVerifiedIdentity,identityStatus,identityCode}=r4Lifecycle;
  const r4Preparation=useRef(false);
  const r4ResolutionEnabled=!!user&&!!consultation.selected&&!!selectedMasterGang?.projectId
    &&selectedMasterGang.id===selectedGangId&&!selectedGangId.startsWith('static-gang-')
    &&Number.isSafeInteger(selectedGangVersion)&&Number(selectedGangVersion)>=0;
  const resolveSelectedR4Identity=async()=>{
    if(!r4ResolutionEnabled||r4Preparation.current||identityStatus==='PENDING')return;
    r4Preparation.current=true;
    const member=consultation.selected!,target=selectedMasterGang!,guard=consultationGuard.current;
    const knownIdentityVersion=r4Lifecycle.capture()?.context.current.identity.expectedIdentityVersion??null;
    try{
      const fingerprint=await legacyMemberFingerprint(member);
      const current=consultationGuard.current;
      if(current.scope!==guard.scope||current.selected!==member||current.members!==guard.members||!current.enabled)return;
      await requestVerifiedIdentity({gangId:selectedGangId,expectedCustodyProjectId:target.projectId!,legacyMemberName:member.nombre,
        legacyMemberFingerprint:fingerprint,expectedMasterUpdatedAt:selectedGangVersion!,expectedIdentityVersion:knownIdentityVersion},r4Lifecycle.selectionGeneration);
    }catch{invalidatePrivatePresentation('SELECTION_INCOMPLETE');}finally{r4Preparation.current=false;}
  };
  const r4ResolutionMessage=identityStatus==='VERIFIED'?'Identidad R4 verificada por el servidor. Acceso domiciliario bloqueado.'
    :identityStatus==='PENDING'?'Verificando identidad R4…'
    :identityStatus==='SESSION_REJECTED'?'Sesión inválida o expirada. Inicie sesión nuevamente.'
    :identityStatus==='READ_DENIED'?'No dispone de READ vigente para el proyecto custodio.'
    :identityStatus==='RECONCILIATION_REQUIRED'?'La identidad requiere reconciliación institucional.'
    :identityCode==='NETWORK_UNAVAILABLE'?'No fue posible conectar con el servidor.'
    :identityCode==='DEPENDENCY_UNAVAILABLE'?'El servicio institucional no está disponible.'
    :identityCode==='MASTER_VERSION_CONFLICT'||identityCode==='IDENTITY_VERSION_CONFLICT'?'La versión cambió. Actualice el catálogo.'
    :identityStatus==='BLOCKED'?'La resolución R4 fue rechazada. Actualice la selección.'
    :r4ResolutionEnabled?'Resolución R4 disponible únicamente bajo solicitud explícita.'
    :'Faltan una selección vigente, sesión o revisión MASTER para resolver la identidad R4.';

  // ADR-020.34 C9A:
  // Manual coordinates remain draft values until a complete valid pair exists.
  // Never synthesize a missing latitude or longitude.
  const [tempGeoLat, setTempGeoLat] = useState("");
  const [tempGeoLng, setTempGeoLng] = useState("");

  const [tempRel, setTempRel] = useState<Partial<GangRelationship>>({ pandillaNombre: "", tipoVinculo: "", fechaInicio: "" });

  const [tempEvent, setTempEvent] = useState<Partial<TimelineEvent>>({ fecha: "", titulo: "", descripcion: "", lugar: "" });

  // --- GRAFFITI GALLERY STATE & HANDLER ---
  const [newGraffitiDesc, setNewGraffitiDesc] = useState("");
  const [newGraffitiType, setNewGraffitiType] = useState<GraffitiImage["tipo"]>(undefined);

  const handleUploadGraffitiImage = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onloadend = () => {
      const newImg: GraffitiImage = {
        id: `graf-${Date.now()}`,
        url: reader.result as string,
        descripcion: newGraffitiDesc || "Sin descripción",
        ...(newGraffitiType ? { tipo: newGraffitiType } : {}),
        fechaRegistro: new Date().toLocaleDateString("es-MX")
      };
      setImagenesGrafiti(prev => [...prev, newImg]);
      setNewGraffitiDesc(""); // reset
    };
    reader.readAsDataURL(file);
  };

  // --- DRAWING TOOLBOX STATES ---
  const [drawingMode, setDrawingMode] = useState<"poligono" | "corredor" | "buffer" | "zona_riesgo" | null>(null);
  const [tempShapeName, setTempShapeName] = useState("");
  const [tempShapeControl] = useState<GeointeligenciaShape["nivelControlTerritorial"]>(undefined);
  const [tempShapePoints, setTempShapePoints] = useState<{ lat: number; lng: number }[]>([]);
  const [tempShapeRadius] = useState<number | undefined>(undefined);

  // --- GANG GIS ANALYSIS LAYER STATES ---
  const [geointSubTab, setGeointSubTab] = useState<"mapa" | "album">("mapa");
  const [reportPlan,setReportPlan]=useState(emptyPandillasReportPlan);
  const [reportActiveDraft,setReportActiveDraft]=useState<ReportDraftView|null>(null);
  const reportSaveLock=useRef(false);
  const reportDraftScopeKey=JSON.stringify([uiScope.caseProjectId,user?.id]);
  const reportDraftScopeGuard=useRef(reportDraftScopeKey);reportDraftScopeGuard.current=reportDraftScopeKey;
  useEffect(()=>{setReportPlan(emptyPandillasReportPlan());setReportActiveDraft(null);},[uiScope.caseProjectId,user?.id]);
  const reportGangPalette=useMemo(()=>buildReportGangPalette(storedGangs),[storedGangs]);
  const getGangColor = (name:string):string => {
    const gang=storedGangs.find(item=>item.nombre===name);
    return (gang?.id && reportGangPalette[gang.id]) || getFallbackGangColor(name);
  };
  const [albumGangId, setAlbumGangId] = useState<string>("");
  const [gisSidebarTab, setGisSidebarTab] = useState<"drawing" | "analysis">("analysis");
  const [activeGisLayers, setActiveGisLayers] = useState<Record<string, boolean>>({
    domiciles: true,
    influence: true,
    corridors: true,
    graffiti: true,
    history: true,
  });
  const showGisNodes = activeGisLayers.domiciles;
  const showGisZones = activeGisLayers.influence;
  const [selectedGangsForGis, setSelectedGangsForGis] = useState<string[]>([]);
  const [incidenceFilters,setIncidenceFilters]=useState(defaultIncidenceCrossFilters);
  const [incidenceMapOptions,setIncidenceMapOptions]=useState<IncidenceMapOptions>({density:true,points:false,zones:true,domiciles:true});
  const incidenceGangIds=useMemo(()=>storedGangs.filter(g=>g.id&&selectedGangsForGis.includes(g.nombre)).map(g=>g.id!).sort(),[storedGangs,selectedGangsForGis]);
  const incidenceCrossScope=JSON.stringify([user?.id,username,user?.role,incidenceGangIds.map(id=>[id,storedGangs.find(g=>g.id===id)?.updatedAt]),incidenceFilters]);
  const incidenceScopeGuard=useRef(incidenceCrossScope);incidenceScopeGuard.current=incidenceCrossScope;
  const [incidenceCrossState,setIncidenceCrossState]=useState<{scope:string;result:IncidenceCrossResult|null}|null>(null);
  const onIncidenceCrossResult=useCallback((result:IncidenceCrossResult|null)=>setIncidenceCrossState({scope:incidenceCrossScope,result}),[incidenceCrossScope]);
  const visibleIncidenceCross=incidenceCrossState?.scope===incidenceCrossScope?incidenceCrossState.result:null;

  async function saveReportFields(draft:ReportDraftView|null):Promise<ReportDraftView>{
    if(!draft||reportSaveLock.current)throw Error('Espere a que termine el guardado del informe.');
    const ids=reportGangIdsFromNames(selectedGangsForGis,storedGangs);
    if(reportDraftFieldsKey(draft.plan,draft.selectedGangIds)===reportDraftFieldsKey(reportPlan,ids))return draft;
    reportSaveLock.current=true;const abort=new AbortController(),timer=setTimeout(()=>abort.abort(),25000);
    try{const saved=await requestReportDraft(draft.projectId,abort.signal,{expectedVersion:draft.version,plan:reportPlan,selectedGangIds:ids});
      if(!saved||reportDraftScopeGuard.current!==reportDraftScopeKey)throw Error('El contexto del informe cambió.');setReportActiveDraft(saved);return saved;
    }finally{clearTimeout(timer);reportSaveLock.current=false;}
  }
  const albumSelection=useMemo(()=>reportAlbumSelection(storedGangs,selectedGangsForGis,albumGangId),[storedGangs,selectedGangsForGis,albumGangId]);
  const activeReportAlbumGang=storedGangs.find(g=>g.id===albumSelection.gangId);
  const albumMembers=useMemo(()=>activeReportAlbumGang?.integrantes??[],[activeReportAlbumGang?.integrantes]);
  const albumDossierPhotos=useMasterDossierPhotos(albumSelection.gangId,albumMembers,activeTab==='geointeligencia'&&geointSubTab==='album'&&!!user,username);
  const selectedBaseMapIds=useMemo(()=>selectableReportGangs(storedGangs).filter(g=>selectedGangsForGis.includes(g.nombre)).map(g=>g.id!),[storedGangs,selectedGangsForGis]);
  const selectedBaseMap=usePandillasSelectedBaseMap(selectedBaseMapIds,activeTab==='geointeligencia'&&geointSubTab==='mapa'&&showGisZones,`${user?.id??''}:${username}:${user?.role??''}:${uiScope.caseProjectId??''}:${storedGangs.filter(g=>selectedBaseMapIds.includes(g.id!)).map(g=>g.updatedAt??'').join(',')}`);
  const [radiusPreview,setRadiusPreview]=useState<{view:typeof selectedBaseMap.view;enabled:boolean}|null>(null);
  const previewSelectedRadii=selectedBaseMap.status==='READY'&&!!selectedBaseMap.view&&radiusPreview?.view===selectedBaseMap.view&&radiusPreview.enabled;
  useEffect(()=>{setSelectedGangsForGis([]);},[uiScope.caseProjectId,user?.id]);
  const [editingGeometryId, setEditingGeometryId] = useState<string | null>(null);
  const [gisStructuredOutput, setGisStructuredOutput] = useState<any | null>(null);
  const [activeModalTab, setActiveModalTab] = useState<"report" | "json">("report");

  const [selectedGisNode, setSelectedGisNode] = useState<GISMemberNode | null>(null);
  const [selectedGisZone, setSelectedGisZone] = useState<InfluenceZone | null>(null);
  const [multiSelectedNodes, setMultiSelectedNodes] = useState<GISMemberNode[]>([]);
  const [multiSelectedZones, setMultiSelectedZones] = useState<InfluenceZone[]>([]);
  const [isGisAnalyzing, setIsGisAnalyzing] = useState(false);
  const [gisAnalysisReport, setGisAnalysisReport] = useState<string | null>(null);
  const gisContextGuard = useRef({ caseProjectId: uiScope.caseProjectId, propProjectId: projectId, activeProjectId: activeProject?.id });
  gisContextGuard.current = { caseProjectId: uiScope.caseProjectId, propProjectId: projectId, activeProjectId: activeProject?.id };
  const sweepContextGuard = useRef({ caseProjectId: uiScope.caseProjectId, propProjectId: projectId, activeProjectId: activeProject?.id });
  sweepContextGuard.current = { caseProjectId: uiScope.caseProjectId, propProjectId: projectId, activeProjectId: activeProject?.id };

  const [hoveredGisElement, setHoveredGisElement] = useState<any | null>(null);
  const [hoveredMiniPin, setHoveredMiniPin] = useState<any | null>(null);
  const [executiveSheetGangId,setExecutiveSheetGangId]=useState<string|null>(null);
  const [selectedGisElement, setSelectedGisElement] = useState<any | null>(null);
  const [projectPhotos, setProjectPhotos] = useState<any[]>([]);

  // Load project photos
  useEffect(() => {
    if (!organizationIsolatedPorts && caseEnabled && projectId) {
      const fetchProjectPhotos = async () => {
        try {
          const firestore = getDb();
          const photosColRef = collection(firestore, "projects", projectId, "photos");
          const photosSnap = await getDocs(photosColRef);
          const photos = photosSnap.docs
            .map(d => ({ id: d.id, ...d.data() }))
            .filter((p: any) => !p.deleted && p.lat != null && p.lng != null);
          setProjectPhotos(photos);
        } catch (e) {
          console.error("Error loading project photos for GIS:", e);
        }
      };
      void fetchProjectPhotos();
    } else setProjectPhotos([]);
  }, [projectId, caseEnabled]);

  // Album identity is derived synchronously from the report selection above.

  // Process and memoize GIS Layer structures
  const gisAnalysisResult = useMemo(() => {
    return GangGISAnalysisLayer.processGISData(storedGangs);
  }, [storedGangs]);

  const filteredGisData = useMemo(() => {
    if (!gisAnalysisResult) return { nodes: [], zones: [], relationships: [] };
    if (selectedGangsForGis.length === 0) {
      return { nodes: [], zones: [], relationships: [] };
    }
    return {
      nodes: gisAnalysisResult.nodes.filter(n => selectedGangsForGis.includes(n.gang)),
      zones: gisAnalysisResult.zones.filter(z => selectedGangsForGis.includes(z.gang)),
      relationships: []
    };
  }, [gisAnalysisResult, selectedGangsForGis]);

  const selectedGangsCentroid = useMemo(() => {
    const activeGangs = storedGangs.filter(g => selectedGangsForGis.includes(g.nombre));
    if (activeGangs.length === 0) return canonicalProjectCenter || { lat: 21.8853, lng: -102.2916 };
    let latSum = 0;
    let lngSum = 0;
    let count = 0;
    activeGangs.forEach(g => {
      if (g.coordenadas?.lat && g.coordenadas?.lng) {
        latSum += g.coordenadas.lat;
        lngSum += g.coordenadas.lng;
        count++;
      } else if (
        g.geometrias &&
        g.geometrias.length > 0 &&
        g.geometrias[0].puntos.length > 0
      ) {
        const c = calculateCentroid(g.geometrias[0].puntos);
        latSum += c.lat;
        lngSum += c.lng;
        count++;
      }
    });
    if (count === 0) return canonicalProjectCenter || { lat: 21.8853, lng: -102.2916 };
    return { lat: latSum / count, lng: lngSum / count };
  }, [storedGangs, selectedGangsForGis, canonicalProjectCenter]);

  // 1. Mobility Corridors (from database shape.tipo === "corredor")
  const realCorridors = useMemo(() => {
    const list: any[] = [];
    const activeGangs = storedGangs.filter(g => selectedGangsForGis.includes(g.nombre));
    activeGangs.forEach(gang => {
      const gangColor = getGangColor(gang.nombre);
      (gang.geometrias || []).forEach(shape => {
        if (shape.tipo === "corredor") {
          list.push({
            id: shape.id,
            gang: gang.nombre,
            path: shape.puntos,
            color: gangColor,
            nombre: shape.nombre,
            nivel: shape.nivelControlTerritorial
          });
        }
      });
    });
    return list;
  }, [storedGangs, selectedGangsForGis]);

  // 2. Graffiti (from timeline categoria === "grafiti" and georeferenced project photos)
  const realGraffiti = useMemo(() => {
    const list: any[] = [];
    const activeGangs = storedGangs.filter(g => selectedGangsForGis.includes(g.nombre));
    activeGangs.forEach(gang => {
      const gangColor = getGangColor(gang.nombre);
      (gang.cronologiaEventos || []).forEach(evt => {
        const isGrafiti = evt.categoria === "grafiti" || evt.titulo.toLowerCase().includes("grafiti") || evt.descripcion.toLowerCase().includes("grafiti");
        if (isGrafiti) {
          const coords = parseCoordinates(evt.lugar);
          if (coords) {
            list.push({
              id: evt.id,
              gang: gang.nombre,
              color: gangColor,
              location: coords,
              text: evt.titulo,
              description: evt.descripcion,
              date: evt.fecha,
              source: "Historial de Eventos"
            });
          }
        }
      });
    });

    projectPhotos.forEach(p => {
      list.push({
        id: p.id,
        gang: "Proyecto / Evidencia",
        color: "#f97316",
        location: { lat: p.lat, lng: p.lng },
        text: p.tipo || "Foto de Campo",
        description: p.comentario || "Foto de evidencia georreferenciada.",
        date: p.createdAt ? new Date(p.createdAt).toLocaleDateString("es-MX") : "",
        imageUrl: p.previewUrl || p.url,
        source: "Fotos de Proyecto"
      });
    });

    return list;
  }, [storedGangs, selectedGangsForGis, projectPhotos]);

  // 3. Historical Events (from timeline parsed events)
  const realHistory = useMemo(() => {
    const list: any[] = [];
    const activeGangs = storedGangs.filter(g => selectedGangsForGis.includes(g.nombre));
    activeGangs.forEach(gang => {
      const gangColor = getGangColor(gang.nombre);
      (gang.cronologiaEventos || []).forEach(evt => {
        const isGrafiti = evt.categoria === "grafiti" || evt.titulo.toLowerCase().includes("grafiti") || evt.descripcion.toLowerCase().includes("grafiti");
        if (!isGrafiti) {
          const coords = parseCoordinates(evt.lugar);
          if (coords) {
            list.push({
              id: evt.id,
              gang: gang.nombre,
              color: gangColor,
              location: coords,
              text: evt.titulo,
              description: evt.descripcion,
              date: evt.fecha,
              categoria: evt.categoria,
              gravedad: evt.gravedad
            });
          }
        }
      });
    });
    return list;
  }, [storedGangs, selectedGangsForGis]);

  const handleVertexDrag = (geoId: string, idx: number, lat: number, lng: number) => {
    if (!isWithinAguascalientes(lat, lng)) {
      alert("⛔ ERROR DE GEORREFERENCIACIÓN:\nEl punto se encuentra fuera de los límites del Estado de Aguascalientes.");
      return;
    }
    setGeometrias(prev => prev.map(geo => {
      if (geo.id === geoId) {
        const nextPoints = [...geo.puntos];
        nextPoints[idx] = { lat, lng };
        return {
          ...geo,
          puntos: nextPoints,
          fechaActualizacion: new Date().toISOString().split("T")[0]
        };
      }
      return geo;
    }));
  };

  const handleVertexDelete = (geoId: string, idx: number) => {
    setGeometrias(prev => prev.map(geo => {
      if (geo.id === geoId) {
        if (geo.tipo === "poligono" && geo.puntos.length <= 3) {
          alert("⚠️ Un polígono requiere al menos 3 vértices.");
          return geo;
        }
        if (geo.tipo === "corredor" && geo.puntos.length <= 2) {
          alert("⚠️ Un corredor requiere al menos 2 vértices.");
          return geo;
        }
        if (geo.tipo === "buffer" || geo.tipo === "zona_riesgo") {
          alert("⚠️ No se puede eliminar el nodo de una geometría de punto único.");
          return geo;
        }
        const nextPoints = geo.puntos.filter((_, i) => i !== idx);
        return {
          ...geo,
          puntos: nextPoints,
          fechaActualizacion: new Date().toISOString().split("T")[0]
        };
      }
      return geo;
    }));
  };

  const handleGenerateMap = async (format: "pdf" | "png") => {
    const mapEl = document.getElementById("gis-tactical-map");
    if (!mapEl) {
      alert("No se encontró el contenedor del mapa para exportar.");
      return;
    }
    setIsGisAnalyzing(true);
    try {
      alert("La emisión directa de PDF/PNG está bloqueada. El producto debe pasar por REPORT_READY, certificación y publicación gobernada.");
      return;
    } catch (err: any) {
      console.error("Error generating printable report:", err);
      alert("Error al generar el reporte: " + err.message);
    } finally {
      setIsGisAnalyzing(false);
    }
  };

  const crossInfluenceIntersection = useMemo(() => {
    const zonesToAnalyze = multiSelectedZones.length > 0 ? multiSelectedZones : filteredGisData.zones;
    return GangGISAnalysisLayer.analyzeCrossInfluence(zonesToAnalyze);
  }, [multiSelectedZones, filteredGisData.zones]);

  // --- BARRIDO & AI ENGINE STATES ---
  const [barridoTarget, setBarridoTarget] = useState<"all" | "member" | "zone" | "shape">("all");
  const [selectedTargetId, setSelectedTargetId] = useState<string>("");
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analyzeStep, setAnalyzeStep] = useState("");
  const analysisScope=JSON.stringify([
    uiScope.caseProjectId,projectId,activeProject?.id,user?.id,username,user?.role,selectedGangId,
    selectedMasterGang?.updatedAt,selectedMasterGang?.denueSweepArea?.colonyName,
    selectedMasterGang?.denueSweepArea?.center.lat,selectedMasterGang?.denueSweepArea?.center.lng,
    selectedMasterGang?.denueSweepArea?.radiusMeters,incidenceFilters
  ]);
  const [analysisResult,setAnalysisResult,analysisStillCurrent]=useScopedPandillasAnalysis<any>(analysisScope);
  useEffect(()=>{setIsAnalyzing(false);setAnalyzeStep('');},[analysisScope]);
  const [showStreetViewCoverage,setShowStreetViewCoverage]=useState(false);
  useEffect(()=>{setShowStreetViewCoverage(false);},[analysisResult,selectedGangsForGis]);
  const streetViewCoverage=useMemo(()=>buildStreetViewCoverage(
    selectedMasterGang&&selectedGangsForGis.includes(selectedMasterGang.nombre)?analysisResult?.streetViewInfo:null
  ),[analysisResult,selectedMasterGang,selectedGangsForGis]);
  const [activeReport, setActiveReport] = useState<"estructura" | "riesgo" | "completo">("estructura");

  // --- AUTOMATIC ALERTS SYSTEM ---
  const [alerts, setAlerts] = useState<{ id: string; tipo: string; severidad: string; mensaje: string; fecha: string }[]>([]);

  const apiKey = typeof process !== "undefined" ? (process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY ?? "") : "";
  const { isLoaded } = useJsApiLoader({
    id: "google-map-script",
    googleMapsApiKey: apiKey,
    libraries: MAP_LIBRARIES,
  });

  // Load registered gangs on mount
  useEffect(() => {
    setStoredGangs([]);
    setGangCatalogStatus('loading');
    if (!username) return;
    void loadSavedGangs();
    return () => { gangReloadSequence.current++; gangSaveSequence.current++; };
  }, [projectId, caseEnabled, username, user?.id, user?.role]);

  const loadSavedGangs = async () => {
    const draftEpoch = gangDraftEpoch.current;
    const sequence = ++gangReloadSequence.current;
    const context = gangCatalogContext.current;
    try {
      const list = await gangService.getAllGangs();
      if(sequence !== gangReloadSequence.current || context !== gangCatalogContext.current) return;
      
      const getHaversineDistance = (
        pt1: { lat: number; lng: number },
        pt2: { lat: number; lng: number }
      ): number => {
        const R = 6371000;
        const phi1 = (pt1.lat * Math.PI) / 180;
        const phi2 = (pt2.lat * Math.PI) / 180;
        const deltaPhi = ((pt2.lat - pt1.lat) * Math.PI) / 180;
        const deltaLambda = ((pt2.lng - pt1.lng) * Math.PI) / 180;
        const a =
          Math.sin(deltaPhi / 2) * Math.sin(deltaPhi / 2) +
          Math.cos(phi1) * Math.cos(phi2) * Math.sin(deltaLambda / 2) * Math.sin(deltaLambda / 2);
        const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
        return R * c;
      };

      const getGangFirstPoint = (g: GangEntity): { lat: number; lng: number } | null => {
        if (g.geometrias && g.geometrias[0] && g.geometrias[0].puntos && g.geometrias[0].puntos[0]) {
          return g.geometrias[0].puntos[0];
        }
        const memberWithGeo = g.integrantes?.find((m: any) => m.georreferencia && typeof m.georreferencia.lat === "number");
        if (memberWithGeo && memberWithGeo.georreferencia) {
          return memberWithGeo.georreferencia;
        }
        return null;
      };

      // Si tenemos las coordenadas del proyecto, filtramos y ordenamos por proximidad
      let processedList = [...list];
      const projectLat = canonicalProjectCenter?.lat;
      const projectLng = canonicalProjectCenter?.lng;
      
      if (projectLat != null && projectLng != null) {
        processedList = list
          .map(gang => {
            const pt = getGangFirstPoint(gang);
            const distance = pt ? getHaversineDistance({ lat: projectLat, lng: projectLng }, pt) : Infinity;
            return { gang, distance };
          })
          .sort((a, b) => a.distance - b.distance)
          .map(item => item.gang);
      }
      
      setStoredGangs(processedList);
      setGangCatalogStatus('ready');
      if (!caseEnabled || draftEpoch !== gangDraftEpoch.current) return;

      // Resolve the contextual selection from this same authorized catalog snapshot.
      // A second initial request would invalidate this request's sequence.
      const contextualGangs = processedList.filter(gang => gang.projectId === projectId);
      if (contextualGangs.length === 1 && contextualGangs[0].id) {
        loadGangIntoState(contextualGangs[0]);
        return;
      }
      
      // Si hay pandillas y el proyecto ya tiene un reporte, lo cargará loadGangForProject.
      // De lo contrario, si hay pandillas y la más cercana está a <= 1 km, autoseleccionamos.
      // Si no hay ninguna cercana, limpiamos o no autoseleccionamos para evitar duplicados repetitivos
      if (processedList.length > 0) {
        const firstGang = processedList[0];
        const firstPt = getGangFirstPoint(firstGang);
        const dist = (firstPt && projectLat != null && projectLng != null)
          ? getHaversineDistance({ lat: projectLat, lng: projectLng }, firstPt) 
          : Infinity;
          
        if (
          projectLat != null &&
          projectLng != null &&
          firstPt &&
          dist <= 1000
        ) {
          loadGangIntoState(firstGang);
        } else {
          // Limpiar o no preseleccionar para no mostrar duplicados estáticos ajenos a la zona
          setSelectedGangId("");
          setTerritoryGang(null); setTerritoryGeneration(value => value + 1);
          setTerritoryRequest(null);
          setNombre("");
          setAliasConocidos("");
          setZonaInfluencia("");
          setIntegrantes([]);
          setRelaciones([]);
          setGeometrias([]);
        }
      }
    } catch (e) {
      if(sequence !== gangReloadSequence.current || context !== gangCatalogContext.current) return;
      setGangCatalogStatus('error');
      console.error("[Gangs UI] Error al cargar pandillas:", e);
    }
  };

  const loadGangForProject = async () => {
    if (!caseEnabled || !projectId) return;
    const draftEpoch = gangDraftEpoch.current;
    const sequence = ++gangReloadSequence.current;
    const context = gangSaveContext.current;
    try {
      const existing = await gangService.getGangByProjectId(projectId);
      if(draftEpoch !== gangDraftEpoch.current || sequence !== gangReloadSequence.current || context !== gangSaveContext.current) return;
      if (existing) {
        loadGangIntoState(existing);
      }
    } catch (e) {
      console.error("[Gangs UI] Error al cargar pandilla del proyecto:", e);
    }
  };

  const loadGangIntoState = (gang: GangEntity,provisional=false) => {
    setPendingGroupImages([]);setGroupImagesNotice('');
    setInformationReservation(gang.informationReservation??null);
    setModuleSaveFeedback('');setGeneralGangDraft(null);
    gangDraftEpoch.current++;
    memberReadSequence.current++;
    setRegistryInfluence(null);
    setEditingMemberIndex(null);setTempMember({});setTempGeoLat('');setTempGeoLng('');setMemberAddressesValid(true);setPendingMemberFiles({});setPendingUploadTarget(null);changeConsultation('RESET');
    setTerritoryRequest(null);
    setTerritoryGang(gang);
    setTerritoryGeneration(value => value + 1);
    if(!provisional)setStoredGangs(previous => [...previous.filter(item => item.id !== gang.id), gang]);
    setSelectedGangId(gang.id || "");
    setSelectedGangVersion(gang.updatedAt ?? null);
    setNombre(gang.nombre || "");
    setAliasConocidos(gang.aliasConocidos || "");
    setEstatus(gang.estatus);
    setZonaInfluencia(gang.zonaInfluencia || "");
    setColoniasAsociadas(gang.coloniasAsociadas?.join(", ") || "");
    setMunicipiosAsociados(gang.municipiosAsociados?.join(", ") || "");
    setIlicitos(gang.ilicitos || []);
    setEspecificarOtroIlicito(gang.especificarOtroIlicito || "");
    setDrogasConsumidas(gang.drogasConsumidas || []);
    setModusOperandi(gang.modusOperandi || "");
    setSimbolosIdentificacion(gang.simbolosIdentificacion || "");
    setPeligrosidad(gang.peligrosidad);
    setGeoReportId(gang.geoReportId || "");

    setIntegrantes(gang.integrantes || []);
    setRelaciones(gang.relaciones || []);
    setGeometrias(gang.geometrias || []);
    setCronologiaEventos(gang.cronologiaEventos || []);
    setImagenesGrafiti(gang.imagenesGrafiti || []);
    setArchivos(gang.archivosAnexos || []);
    setAnalysisResult(null); // Clear previous visual report to let user sweep again
    setSelectedGangsForGis([gang.nombre || ""]);
  };

  const selectDossierFile = async (file?: File) => {
    const sequence = ++dossierReadSequence.current;
    const context = dossierContext.current;
    setR3Payload(null); setR3Review(null); setDossierPayload(null); setDossierReview(null); setDossierError(''); setDossierFile(null); setDossierStatus('');
    if (!file) return;
    setDossierFile({ name: file.name, size: file.size }); setDossierStatus('ARCHIVO CARGADO');
    try {
      if (!/\.json$/i.test(file.name)) throw new Error('JSON_FILE_REQUIRED');
      if (file.size > 900000) throw new Error('IMPORT_FILE_TOO_LARGE');
      const text = await file.text();
      if (sequence !== dossierReadSequence.current || context !== dossierContext.current) return;
      let schemaVersion: unknown;
      try { schemaVersion = JSON.parse(text)?.schemaVersion; } catch { throw new Error('INVALID_JSON'); }
      if (schemaVersion === '3.0') setR3Payload(parseAndValidateR3Payload(text));
      else setDossierPayload(parseAndValidateDossierImportPayload(text));
      setDossierStatus('VALIDADO');
    } catch (error) {
      if (sequence !== dossierReadSequence.current || context !== dossierContext.current) return;
      setDossierError(error instanceof Error ? error.message : 'INVALID_PAYLOAD'); setDossierStatus('ERROR');
      if (dossierFileInput.current) dossierFileInput.current.value = '';
    }
  };
  const previewInstitutionalDossier = () => {
    setR3Review(null); setDossierReview(null); setDossierError('');
    try {
      if (dossierTarget && r3Payload) {
        const review = reviewR3Update(dossierTarget, r3Payload);
        setR3Review(review); setDossierStatus(review.preview.conflicts.length ? 'CONFLICTO' : 'PREVIEW R3 LISTO');
        return;
      }
      if (!dossierTarget || !dossierPayload) throw new Error('PANDILLAS_TARGET_REQUIRED');
      const review = reviewDossierImport(dossierTarget, dossierPayload);
      setDossierReview(review); setDossierStatus(review.preview.conflicts.length ? 'CONFLICTO' : 'PREVIEW LISTO');
    } catch (error) { setDossierError(error instanceof Error ? error.message : 'INVALID_PAYLOAD'); setDossierStatus('ERROR'); }
  };
  const applyInstitutionalR3 = async () => {
    if (dossierLock.current || !dossierCanApply || !dossierTarget || !r3Payload || !r3Review) return;
    const summary = r3Review.preview.summary;
    if (summary.CONFLICTS > 0) return;
    if (!window.confirm(`Se actualizará el enriquecimiento R3 de:\n\n${dossierTarget.nombre}\n\nCampos a actualizar: ${summary.UPDATE_FIELDS}\nCampos sin cambios: ${summary.NO_CHANGE_FIELDS}\nConflictos: ${summary.CONFLICTS}\nIntegrantes afectados: ${summary.MEMBERS_TOUCHED}\nCampos de pandilla afectados: ${summary.GANG_FIELDS_TOUCHED}\n\nLa operación utilizará la sesión institucional activa, versionado y auditoría institucional.\n\n¿Desea continuar?`)) return;
    const context = dossierContext.current;
    dossierLock.current = true; setDossierBusy(true); setDossierError('');
    let writeSucceeded = false;
    try {
      if (!canApplyR3Update(dossierTarget, r3Payload, r3Review)) throw new Error('IMPORT_PREVIEW_INVALIDATED');
      const result = buildR3UpdateResult(dossierTarget, r3Payload);
      const savedId = await gangService.saveExistingGangWithVersion(result, r3Review.expectedUpdatedAt);
      writeSucceeded = true;
      if (savedId !== r3Review.gangId) throw new Error('IMPORT_WRITE_UNVERIFIED');
      const records = await gangService.getAllGangs();
      const matches = records.filter(item => item.id === r3Review.gangId);
      if (matches.length !== 1 || !verifyDossierImportWrite(result, matches[0], r3Review.expectedUpdatedAt)
        || context !== dossierContext.current) throw new Error('IMPORT_WRITE_UNVERIFIED');
      loadGangIntoState(matches[0]); dossierReadSequence.current++;
      setR3Payload(null); setR3Review(null); setDossierFile(null);
      if (dossierFileInput.current) dossierFileInput.current.value = '';
      setDossierStatus(`R3 VERIFICADO — Campos actualizados: ${summary.UPDATE_FIELDS}; integrantes: ${summary.MEMBERS_TOUCHED}`);
    } catch (error) {
      const code = writeSucceeded ? 'IMPORT_WRITE_UNVERIFIED' : error instanceof Error ? error.message : 'IMPORT_FAILED';
      setR3Review(null); setDossierStatus('ERROR');
      setDossierError(code === 'PANDILLAS_VERSION_CONFLICT'
        ? 'El registro cambió. Vuelva a cargar la pandilla y genere una nueva previsualización.'
        : code === 'PANDILLAS_TARGET_NOT_FOUND' ? 'La pandilla ya no existe. Operación cancelada.' : code);
    } finally { dossierLock.current = false; setDossierBusy(false); }
  };
  const applyInstitutionalDossier = async () => {
    if (dossierLock.current || !dossierCanApply || !dossierTarget || !dossierPayload || !dossierReview) return;
    const summary = dossierReview.preview.summary;
    if (!window.confirm(`Se actualizará el Dossier de Integrantes de:\n\n${dossierTarget.nombre}\n\nAltas: ${summary.ADD}\nActualizaciones: ${summary.UPDATE}\nSin cambios: ${summary.NO_CHANGE}\n\nLa operación utilizará la sesión institucional activa y quedará registrada en la auditoría institucional.\n\n¿Desea continuar?`)) return;
    const context = dossierContext.current;
    dossierLock.current = true; setDossierBusy(true); setDossierError('');
    let writeSucceeded = false;
    try {
      // Re-preview preserves the operator's original expected version.
      if (!canApplyDossierImport(dossierTarget, dossierPayload, dossierReview)) throw new Error('IMPORT_PREVIEW_INVALIDATED');
      const freshReview = reviewDossierImport(dossierTarget, dossierPayload);
      if (freshReview.preview.conflicts.length) throw new Error('IMPORT_PREVIEW_CONFLICT');
      const result = buildDossierImportResult(dossierTarget, dossierPayload.members);
      const savedId = await gangService.saveExistingGangWithVersion(result, dossierReview.expectedUpdatedAt);
      writeSucceeded = true;
      if (savedId !== dossierReview.gangId) throw new Error('IMPORT_WRITE_UNVERIFIED');
      const records = await gangService.getAllGangs();
      const matches = records.filter(item => item.id === dossierReview.gangId);
      if (matches.length !== 1 || !verifyDossierImportWrite(result, matches[0], dossierReview.expectedUpdatedAt)
        || context !== dossierContext.current) throw new Error('IMPORT_WRITE_UNVERIFIED');
      loadGangIntoState(matches[0]);
      dossierReadSequence.current++;
      setR3Payload(null); setR3Review(null); setDossierPayload(null); setDossierReview(null); setDossierFile(null);
      if (dossierFileInput.current) dossierFileInput.current.value = '';
      setDossierStatus(`IMPORTACIÓN VERIFICADA — Integrantes agregados: ${summary.ADD}; actualizados: ${summary.UPDATE}; sin cambios: ${summary.NO_CHANGE}`);
    } catch (error) {
      const code = writeSucceeded ? 'IMPORT_WRITE_UNVERIFIED' : error instanceof Error ? error.message : 'IMPORT_FAILED';
      setDossierReview(null); setDossierStatus('ERROR');
      setDossierError(code === 'PANDILLAS_VERSION_CONFLICT'
        ? 'El registro cambió después de la previsualización. La importación no fue aplicada. Vuelva a cargar la pandilla y genere una nueva previsualización.'
        : code === 'PANDILLAS_TARGET_NOT_FOUND' ? 'El registro de pandilla ya no existe. La importación fue cancelada.' : code);
    } finally { dossierLock.current = false; setDossierBusy(false); }
  };



  const mapCenter = useMemo(() => {
    if (tempShapePoints.length > 0) {
      return tempShapePoints[tempShapePoints.length - 1];
    }
    if (geometrias.length > 0 && geometrias[0].puntos.length > 0) {
      return calculateCentroid(geometrias[0].puntos);
    }
    return canonicalProjectCenter || { lat: 21.8853, lng: -102.2916 }; // Visual-only fallback
  }, [tempShapePoints, geometrias, canonicalProjectCenter]);

  // --- SAVE TO FIRESTORE ---
  const [savingGang,setSavingGang]=useState(false);
  const moduleSaveLock=useRef(false);
  const [savingModule,setSavingModule]=useState(false);
  const [moduleSaveFeedback,setModuleSaveFeedback]=useState('');
  const [informationReservation,setInformationReservation]=useState<InformationReservation|null>(null);
  const [generalGangDraft,setGeneralGangDraft]=useState<GangEntity|null>(null);
  const informationReservationDirty=JSON.stringify(informationReservation)!==JSON.stringify(selectedMasterGang?.informationReservation??null);
  const gangPersistenceLock = useRef(false);
  const handleSaveGangToCloud = async (membersToSave: GangMember[] = integrantes,memberSave=false) => {
    if (gangPersistenceLock.current||groupImagesBusy) { alert('Hay un guardado o una carga de imágenes en curso. Espere su confirmación antes de guardar otra pandilla.'); return; }
    if (!selectedGangId && membersToSave.length) {
      alert('La nueva pandilla debe guardarse sin integrantes. Inicie una captura nueva; después agregue sus integrantes desde su propio dossier.');
      return;
    }
    if (membersToSave.some(member => member.domicilioPrivado)) {
      alert("PRIVATE_DOSSIER_ADDRESS_STORAGE_NOT_ACTIVATED: el domicilio privado requiere autorización independiente.");
      return;
    }
    if (!legacyWriteEnabled) { alert(PANDILLAS_LEGACY_EDIT_MESSAGE); return; }
    if (selectedGangId.startsWith("static-gang-")) {
      alert("No se permite promover un registro estático al catálogo productivo de pandillas.");
      return;
    }

    if (!nombre.trim() || !/[\p{L}\p{N}]/u.test(nombre)) {
      alert("⚠️ El nombre oficial de la pandilla es obligatorio para guardar el registro.");
      return;
    }

    // ADR-020.34 C15B:
    // Institutional persistence requires the authenticated analyst identity.
    // Never substitute a missing user with a synthetic audit identity.
    if (!username) {
      alert("No es posible guardar el registro sin una identidad de analista autenticada.");
      return;
    }

    const draftEpoch = gangDraftEpoch.current;
    const saveSequence = ++gangSaveSequence.current;
    const reloadSequence = ++gangReloadSequence.current;
    const saveContext = gangSaveContext.current;
    const isCurrentSave = () => draftEpoch === gangDraftEpoch.current && saveSequence === gangSaveSequence.current
      && reloadSequence === gangReloadSequence.current && saveContext === gangSaveContext.current;
    let committedId: string | null = null;
    gangPersistenceLock.current = true;setSavingGang(true);
    try {
      const colArray = coloniasAsociadas.split(",").map(c => c.trim()).filter(Boolean);
      const munArray = municipiosAsociados.split(",").map(m => m.trim()).filter(Boolean);
      const centroid = geometrias.length > 0 && geometrias[0].puntos.length > 0
        ? calculateCentroid(geometrias[0].puntos)
        : null;
      const legacyGeoReportId =
        typeof geoReportId === "string" && geoReportId.trim().length > 0
          ? geoReportId.trim()
          : null;

      const data: GangEntity = gangEditorCapture(selectedMasterGang?.id===selectedGangId?selectedMasterGang:null,{
        ...(generalGangDraft?.id===selectedGangId?generalGangDraft:{}),
        id: selectedGangId || undefined,
        projectId: writeProjectId,
        nombre,
        informationReservation:parseInformationReservation(informationReservation),
        aliasConocidos,
        estatus,
        ...(selectedGangId
          ? ((storedGangs.find(g => g.id === selectedGangId)?.fechaRegistro != null)
            ? { fechaRegistro: storedGangs.find(g => g.id === selectedGangId)?.fechaRegistro }
            : {})
          : { fechaRegistro: Date.now() }),
        zonaInfluencia,
        coloniasAsociadas: colArray,
        municipiosAsociados: munArray,
        ilicitos,
        especificarOtroIlicito,
        drogasConsumidas,
        modusOperandi,
        simbolosIdentificacion,
        peligrosidad,
        integrantes: membersToSave,
        relaciones,
        geometrias,
        cronologiaEventos,
        imagenesGrafiti,
        ...(centroid != null ? { coordenadas: centroid } : {}),
        archivosAnexos: archivos,
        ...(legacyGeoReportId
          ? { geoReportId: legacyGeoReportId }
          : {}),

        resumenInteligencia: `${nombre}${peligrosidad ? ` presenta un nivel de peligrosidad registrado como ${peligrosidad}` : " no cuenta con una clasificacion de peligrosidad registrada"}. Cuenta con ${membersToSave.length} integrantes documentados en el Dossier de Inteligencia Criminal${zonaInfluencia ? `, con colonia de influencia registrada en ${zonaInfluencia}` : ""}.`
      },generalGangDraft?.id===selectedGangId?generalGangDraft:null);

      if (!selectedGangId && (!newGangOperation.current || newGangOperation.current.scope !== writeScopeKey)) {
        newGangOperation.current = {scope: writeScopeKey, id: globalThis.crypto.randomUUID()};
      }
      const createNewGang = async () => {
        const operation = newGangOperation.current;
        if (!writeProjectId || !operation) throw Error('PANDILLAS_CREATE_CONTEXT_REQUIRED');
        return gangService.saveNewGangInCustody(data, writeProjectId, operation.id,registryInfluence??undefined);
      };
      const savedId = territoryRequest ? await gangService.saveGang(data,username,territoryRequest)
        : selectedGangId ? await gangService.saveExistingGangWithVersion(data, selectedGangVersion,registryInfluence??undefined)
        : await createNewGang();
      if(!isCurrentSave()) return;
      if(typeof savedId!=='string') {
        alert('Solicitud territorial preparada sin guardar. La escritura institucional continúa bloqueada.');
        return;
      }
      if(!savedId || selectedGangId && savedId !== selectedGangId) {
        alert('La respuesta de guardado no corresponde a la identidad MASTER esperada. Se conserva la selección y los cambios provisionales.');
        return;
      }
      committedId = savedId;
      if (!selectedGangId) newGangOperation.current = null;
      const list = await gangService.getAllGangs();
      if(!isCurrentSave()) return;
      const matches = list.filter(gang => gang.id === savedId);
      if(matches.length !== 1) {
        setSelectedGangId(savedId);
        alert(`Sincronización pendiente. No se pudo confirmar que el registro aparezca en el catálogo. ID: ${savedId}. Conserve la captura y consulte este ID antes de intentar otra alta.`);
        return;
      }
      if (matches[0].integrantes.length !== membersToSave.length) {
        alert('Guardado recibido, pero la lista recuperada no confirma el cambio de integrantes. Recargue y verifique antes de reintentar.');
        return;
      }
      if(JSON.stringify(matches[0].informationReservation??null)!==JSON.stringify(data.informationReservation??null)){alert('No se confirmó la reserva de información en la nube. Conserve la captura y reintente.');return;}
      if(matches[0].nombre!==data.nombre){
        alert(`No se confirmó el nombre enviado en el registro recuperado. ID: ${savedId}. Conserve la captura y revise el catálogo antes de salir.`);return;
      }
      if(memberSave&&!memberSaveReadbackMatches(membersToSave,matches[0].integrantes)){
        alert('No se pudo confirmar la edición del integrante: los datos recuperados no coinciden con los enviados. Conserve la ficha y reintente antes de salir.');return;
      }
      if(generalGangDraft&&selectedMasterGang){
        const influence=matches[0].inegiInfluenceSelection;
        const expected=influence?{...data,integrantes:matches[0].integrantes,zonaInfluencia:influence.colonyName,coloniasAsociadas:[influence.colonyName,...(data.coloniasAsociadas??[]).filter(name=>name!==influence.colonyName)]}:{...data,integrantes:matches[0].integrantes};
        if(!executiveEditsVerified(selectedMasterGang,expected,matches[0])||registryInfluence&&influence?.cvegeo!==registryInfluence.cvegeo){alert('No se pudo confirmar el contenido de los cambios generales. Conserve la captura y revise el registro antes de salir.');return;}
      }
      const remainingGroupImages=[...pendingGroupImages];
      let groupUploadFailed=false;
      for(const file of pendingGroupImages){
        try{
          const response=await fetch('/api/pandillas/gang-gallery',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/octet-stream','x-gang-image':encodeURIComponent(JSON.stringify({gangId:savedId,kind:'GROUP',name:file.name}))},body:file});
          const result=await response.json().catch(()=>null);
          if(!isCurrentSave())return;
          if(!response.ok||!result?.image?.id)throw Error('GROUP_UPLOAD_UNCONFIRMED');
          remainingGroupImages.shift();
          setPendingGroupImages([...remainingGroupImages]);
        }catch{if(!isCurrentSave())return;groupUploadFailed=true;break;}
      }
      setStoredGangs(list);
      loadGangIntoState(matches[0]);
      if(generalGangDraft)setExecutiveEditNotice('Cambios de la pandilla guardados y verificados en la nube.');
      setPendingGroupImages(remainingGroupImages);
      setGroupImagesNotice(groupUploadFailed?'La pandilla está guardada, pero hay fotografías pendientes. Pulse Guardar cambios en la nube para reintentar.':pendingGroupImages.length?'Fotografías grupales guardadas.':'');
      setEditingMemberIndex(null);setTempMember({});changeConsultation('RESET');
      if (legacyGeoReportId) {
        setGeoReportId(legacyGeoReportId);
      }

      if(!memberSave)alert(`${groupUploadFailed?'Hay fotografías grupales pendientes de carga. Sus archivos se conservan para reintentar.\n':''}Pandilla «${matches[0].nombre}» guardada y localizada en el catálogo.\nID t\u00e9cnico del registro: ${savedId}${legacyGeoReportId ? `\nAlias GEOINT heredado: ${legacyGeoReportId}` : ""}`);
      return matches[0];
    } catch (e: any) {
      if(!isCurrentSave()) return;
      if(committedId) {
        setSelectedGangId(committedId);
        alert(`Sincronización pendiente. No se pudo comprobar el registro actualizado en la nube. ID: ${committedId}. Conserve la captura y consulte este ID antes de reintentar.`);
        return;
      }
      if(e?.message==='NOMINAL_TERRITORY_WRITE_NOT_ACTIVATED') {
        alert('El guardado territorial institucional todavía no está activado. No se guardó ningún cambio de esta solicitud.');
        return;
      }
      const code = typeof e?.message === 'string' ? e.message : '';
      const message = /PANDILLAS_CREATE_MASTER_FIRST/.test(code)?'La nueva pandilla debe guardarse sin integrantes; agregue las fichas después de confirmar su alta.' : /PANDILLAS_CUSTODY_ACCESS_DENIED|PANDILLAS_CUSTODY_INVALID/.test(code)?'No se confirmó una custodia autorizada para el alta. Seleccione una custodia vigente y reintente.' : /PANDILLAS_CUSTODY_UNAVAILABLE/.test(code)?'No se pudo verificar la custodia. Sus datos siguen en el formulario; reintente cuando el servicio esté disponible.' : /PANDILLAS_OPERATION_CONFLICT|PANDILLAS_OPERATION_DIVERGENT/.test(code)?'Este intento de alta ya tiene otros datos registrados. Consulte el catálogo antes de iniciar otra captura.' : /INFLUENCE_GEOMETRY_UNAVAILABLE/.test(code)?'No se pudieron verificar los límites de la colonia seleccionada. No se confirmó el alta; conserve la captura y reintente.' : /MEMBER_BIRTHDATE_INVALID/.test(code)?'Capture una fecha de nacimiento real y no futura.' : /MEMBER_DOMICILES|MEMBER_MANUAL_ADDRESS/.test(code)?'Revise los domicilios: seleccione un municipio oficial, complete los datos y coordenadas e indique uno como principal.' : /MEMBER_PRIORITY/.test(code)?'Indique el motivo y la otra clasificación de Blanco Prioritario.' : /VERSION_CONFLICT/.test(code) ? 'Conflicto de concurrencia. Recargue el registro antes de reintentar; se conservan sus cambios provisionales.'
        : /MEMBER_LINK_DENIED/.test(code) ? 'Se requiere permiso de lectura y edición en todas las pandillas vinculadas. No se guardó ningún cambio.'
        : /MEMBER_LINK_COLLISION/.test(code) ? 'La pandilla seleccionada ya contiene una ficha coincidente. Revise los registros antes de vincular; no se fusionaron ni borraron datos.'
        : /MEMBER_LINK_REMOVAL_BLOCKED/.test(code) ? 'Esta ficha está compartida. No se puede borrar ni trasladar mientras conserve vínculos con otras pandillas.'
        : /MEMBER_LINK_/.test(code) ? 'No se pudo validar la vinculación. Revise los roles y la disponibilidad de las pandillas. Sus cambios siguen en el formulario.'
        : /GANG_DELETE_ADMIN_REQUIRED/.test(code) ? 'Solo un administrador puede eliminar registros del dossier. Se conservan sus cambios provisionales.'
        : /PANDILLAS_WRITE_UNCONFIRMED/.test(code) ? 'No se pudo confirmar el resultado del guardado. Se conservan los cambios; consulte el registro antes de reintentar.'
        : /PANDILLAS_CREATION_AUTHORITY_UNCERTAIN|PANDILLAS_CREATION_UNCONFIRMED/.test(code) ? 'Resultado de alta incierto. El registro puede haberse guardado; conserve los cambios y verifique antes de iniciar otra alta.'
        : /ACCESS_DENIED/.test(code) ? 'No tiene autorización WRITE para guardar esta pandilla.'
        : /SESSION|AUTHENTICAT|IDENTITY/.test(code) ? 'La sesión institucional no es válida. Inicie sesión antes de reintentar.'
        : /DCAH|NOMINAL_/.test(code) ? 'No se pudo validar la solicitud territorial. Revise las referencias y conserve sus cambios para reintentar.'
        : 'No se pudo guardar la pandilla. Se conservan sus cambios provisionales.';
      alert(message);
    } finally { gangPersistenceLock.current = false;setSavingGang(false); }
  };

  // Refresh catalogue totals independently of the selected/unsaved gang draft.
  const refreshCatalogOnly=async()=>{
    if(!username||gangPersistenceLock.current||catalogRefreshBusy.current!==null)return;
    const ticket=++catalogRefreshSequence.current,context=gangCatalogContext.current,saveSequence=gangSaveSequence.current;
    catalogRefreshBusy.current=ticket;setCatalogRefreshPending(true);setCatalogRefreshNotice('');
    try{
      const list=await gangService.getAllGangs();
      if(ticket!==catalogRefreshSequence.current||context!==gangCatalogContext.current||saveSequence!==gangSaveSequence.current||gangPersistenceLock.current)return;
      setStoredGangs(list);setGangCatalogStatus('ready');
    }catch{
      if(ticket===catalogRefreshSequence.current&&context===gangCatalogContext.current)setCatalogRefreshNotice('No se pudo actualizar el catálogo. Se muestran los últimos datos confirmados; reintente.');
    }finally{
      if(catalogRefreshBusy.current===ticket){catalogRefreshBusy.current=null;setCatalogRefreshPending(false);}
    }
  };
  useEffect(()=>{
    if(!username||organizationIsolatedPorts)return;
    const refresh=()=>{if(document.visibilityState==='visible')void refreshCatalogOnly();};
    window.addEventListener('focus',refresh);document.addEventListener('visibilitychange',refresh);
    const timer=window.setInterval(refresh,60000);
    if(activeTab==='dashboard'&&gangCatalogStatus==='ready')refresh();
    return()=>{window.removeEventListener('focus',refresh);document.removeEventListener('visibilitychange',refresh);window.clearInterval(timer);catalogRefreshSequence.current++;catalogRefreshBusy.current=null;};
  },[username,user?.id,user?.role,projectId,caseEnabled,activeTab,organizationIsolatedPorts]);

  // --- AUTOMATIC ALERTS CALCULATOR ---
  useEffect(() => {
    const list: typeof alerts = [];
    const today = new Date().toLocaleDateString("es-MX");

    // Danger alerts
    if (peligrosidad === "Crítico") {
      list.push({
        id: "alert-risk",
        tipo: "territorio",
        severidad: "Crítica",
        mensaje: `Nivel de peligrosidad global configurado en "Crítico". Se requiere desplegar patrullajes coordinados preventivos.`,
        fecha: today
      });
    }

    // Member quantity alerts
    if (integrantes.length >= 5) {
      list.push({
        id: "alert-members",
        tipo: "actor",
        severidad: "Alta",
        mensaje: `Estructura de clica expandida: ${integrantes.length} integrantes activos con roles jerárquicos documentados.`,
        fecha: today
      });
    }

    // High danger members check
    const highViolentMembers = integrantes.filter(m => m.nivelViolencia === "Alto");
    if (highViolentMembers.length > 0) {
      list.push({
        id: "alert-violence",
        tipo: "actor",
        severidad: "Alta",
        mensaje: `Se detectaron ${highViolentMembers.length} integrantes con nivel de violencia "Alto" en la base.`,
        fecha: today
      });
    }

    // Territorial conflict alerts
    const activeConflicts = relaciones.filter(r => r.tipo === "rival" && r.nivelSeveridad === "Crítico");
    if (activeConflicts.length > 0) {
      list.push({
        id: "alert-conflicto",
        tipo: "conflicto",
        severidad: "Crítica",
        mensaje: `Disputa territorial activa de alta fricción contra "${activeConflicts.map(c => c.pandillaNombre).join(", ")}".`,
        fecha: today
      });
    }

    // Geographic overlap alerts
    if (geometrias.length > 1) {
      list.push({
        id: "alert-shapes",
        tipo: "territorio",
        severidad: "Baja",
        mensaje: `Múltiples geometrías operativas registradas (${geometrias.length} corredores/polígonos de influencia).`,
        fecha: today
      });
    }

    // Cross reference / shared members alert
    storedGangs.forEach(g => {
      if (g.id !== selectedGangId) {
        g.integrantes.forEach(otherM => {
          integrantes.forEach(m => {
            if (m.nombre && otherM.nombre && m.nombre.toLowerCase().trim() === otherM.nombre.toLowerCase().trim()) {
              list.push({
                id: `shared-member-${m.nombre}`,
                tipo: "actor",
                severidad: "Alta",
                mensaje: `COINCIDENCIA AUTOMÁTICA: El integrante "${m.alias || m.nombre}" también se encuentra registrado en la pandilla "${g.nombre}".`,
                fecha: today
              });
            }
          });
        });
      }
    });

    setAlerts(list);
  }, [peligrosidad, integrantes, relaciones, geometrias, storedGangs, selectedGangId]);

  // --- MAP CLICK HANDLER FOR GEOSPATIAL DRAWING ---
  const handleMapClick = (e: google.maps.MapMouseEvent) => {
    if (!e.latLng) return;

    const lat = e.latLng.lat();
    const lng = e.latLng.lng();

    // STRICT GEOGRAPHICAL VALIDATION
    if (!isWithinAguascalientes(lat, lng)) {
      alert("⛔ ERROR DE GEORREFERENCIACIÓN:\nEl punto seleccionado se encuentra fuera de los límites del Estado de Aguascalientes. Todo elemento cartográfico debe quedar estrictamente contenido dentro de la geografía del estado.");
      return;
    }

    if (editingGeometryId) {
      const geo = geometrias.find(g => g.id === editingGeometryId);
      if (geo && (geo.tipo === "poligono" || geo.tipo === "corredor")) {
        setGeometrias(prev => prev.map(g => {
          if (g.id === editingGeometryId) {
            return {
              ...g,
              puntos: [...g.puntos, { lat, lng }],
              fechaActualizacion: new Date().toISOString().split("T")[0]
            };
          }
          return g;
        }));
      }
      return;
    }

    if (!drawingMode) return;

    if (drawingMode === "zona_riesgo" || drawingMode === "buffer") {
      // Single point geometries
      setTempShapePoints([{ lat, lng }]);
    } else {
      // Line/polygon path geometries
      setTempShapePoints(prev => [...prev, { lat, lng }]);
    }
  };

  const handleSaveGeometry = () => {
    if (!tempShapeName) {
      alert("⚠️ Ingrese un nombre descriptivo para esta geometría táctica.");
      return;
    }
    if (tempShapePoints.length === 0) {
      alert("⚠️ Debe hacer clic en el mapa para posicionar la geometría antes de guardar.");
      return;
    }
    if ((drawingMode === "poligono" && tempShapePoints.length < 3)) {
      alert("⚠️ Un polígono de influencia territorial requiere de al menos 3 vértices delimitadores.");
      return;
    }

    const nextRisk = tempShapeControl == null
      ? undefined
      : tempShapeControl === "Nulo" || tempShapeControl === "Bajo"
        ? "low"
        : tempShapeControl === "Medio"
          ? "medium"
          : "high";

    const newShape: GeointeligenciaShape & { riskLevel?: "low" | "medium" | "high" } = {
      id: "shape-" + Date.now(),
      nombre: tempShapeName,
      tipo: drawingMode!,
      puntos: [...tempShapePoints],
      ...(drawingMode === "buffer" && tempShapeRadius != null ? { radio: tempShapeRadius } : {}),
      ...(tempShapeControl != null ? { nivelControlTerritorial: tempShapeControl } : {}),
      ...(nextRisk != null ? { riskLevel: nextRisk } : {}),
      fechaActualizacion: new Date().toISOString().split("T")[0]
    };

    setGeometrias(prev => [...prev, newShape]);

    // Reset toolbox
    setTempShapePoints([]);
    setTempShapeName("");
    setDrawingMode(null);
  };

  // --- GANG MEMBERS (INTEGRANTES) METHODS ---
  const [memberMutationState,setMemberMutationState]=useState<MemberMutationState>({state:'LOCAL'});
  const memberMutationKey=JSON.stringify([writeScopeKey,selectedGangId,selectedGangVersion,editingMemberIndex,activeTab,consultation.formOpen,masterSelection.reference?.()??null]);
  const memberMutationGuard=useRef({key:memberMutationKey,user});
  memberMutationGuard.current={key:memberMutationKey,user};
  const memberMutationClient=useMemo(()=>createMemberGranularHttpClient({
    isCurrent:()=>memberMutationGuard.current.key===memberMutationKey&&memberMutationGuard.current.user===user,
    status:setMemberMutationState,
  }),[memberMutationKey,user]);
  useEffect(()=>{setMemberMutationState({state:'LOCAL'});return()=>memberMutationClient.cancel();},[memberMutationClient]);
  const handleRequestMemberGranular = async () => {
    if(!memberWriteEnabled){setMemberMutationState({state:'REJECTED',code:'WRITE_DENIED'});return;}
    const selection=masterSelection.reference?.();
    if(!selection||!selectedMasterGang||selectedMasterGang.id!==selectedGangId||selectedMasterGang.projectId!==writeProjectId){setMemberMutationState({state:'REJECTED',code:'SELECTION_STALE'});return;}
    const label=(v:unknown)=>typeof v==='string'&&v.replace(/\s+/g,' ').trim().length>0;
    if(!label(tempMember.nombre)&&!label(tempMember.alias)){setMemberMutationState({state:'REJECTED',code:'MEMBER_LABEL_REQUIRED'});return;}
    const prior=editingMemberIndex===null?undefined:integrantes[editingMemberIndex];
    if(editingMemberIndex!==null&&!prior){setMemberMutationState({state:'REJECTED',code:'CANONICAL_TARGET_REQUIRED'});return;}
    if(tempGeoLat.trim()!==(prior?.georreferencia?.lat===undefined?'':String(prior.georreferencia.lat))
      ||tempGeoLng.trim()!==(prior?.georreferencia?.lng===undefined?'':String(prior.georreferencia.lng))){setMemberMutationState({state:'REJECTED',code:'PROTECTED_FIELDS_REQUIRE_SEPARATE_FLOW'});return;}
    const scope=memberMutationKey,draft={...tempMember};
    try{const memberReference=prior?await legacyMemberFingerprint(prior):null;
      if(memberMutationGuard.current.key!==scope||memberMutationGuard.current.user!==user)return;
      await memberMutationClient.submit({intent:prior?'UPDATE':'CREATE',gangId:selectedGangId,custodyProjectId:writeProjectId,
        ...selection,expectedUpdatedAt:selectedGangVersion,memberReference,draft:draft as Record<string,unknown>,
        prior:prior?{...prior} as Record<string,unknown>:undefined});
    }catch{if(memberMutationGuard.current.key===scope&&memberMutationGuard.current.user===user)setMemberMutationState({state:'REJECTED',code:'DEPENDENCY_UNAVAILABLE'});}
    // This action never resets the draft or presents a synthetic receipt as LIVE persistence.
  };

  const [pendingMemberFiles,setPendingMemberFiles]=useState<MemberDraftFiles>({});
  const [pendingUploadTarget,setPendingUploadTarget]=useState<{gangId:string;member:GangMember}|null>(null);
  const [memberAddressesValid,setMemberAddressesValid]=useState(true);
  const [savingMember, setSavingMember] = useState(false);
  const flushMemberFiles=async(gangId:string,member:GangMember,queue:MemberDraftFiles)=>{
    const draftEpoch=gangDraftEpoch.current;
    const memberKey=await memberGalleryKey(member);if(draftEpoch!==gangDraftEpoch.current)return;let remaining={...queue};
    for(const [kind,files] of Object.entries(queue))for(const item of files||[]){
      const {file,fileDetails}=item;
      const response=await fetch('/api/pandillas/gang-gallery',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/octet-stream','x-gang-image':encodeURIComponent(JSON.stringify({gangId,kind,name:file.name,memberKey,...(kind==='MEMBER_FILE'?{fileDetails:validateMemberFileDetails(fileDetails)}:{})}))},body:file}).catch(()=>null);
      if(draftEpoch!==gangDraftEpoch.current)return;
      if(!response?.ok){setPendingMemberFiles(remaining);setPendingUploadTarget({gangId,member});throw Error('La ficha está guardada; quedaron archivos pendientes. Use Reintentar archivos pendientes.');}
      remaining={...remaining,[kind]:(remaining[kind as keyof MemberDraftFiles]||[]).filter(value=>value!==item)};setPendingMemberFiles(remaining);
    }
    setPendingUploadTarget(null);setPendingMemberFiles({});window.dispatchEvent(new Event('pandillas-gallery-updated'));
  };
  const handleAddMember = async () => {
    const draftEpoch = gangDraftEpoch.current;
    if (savingMember) return;
    if(memberNameReviewPending){alert('Revise los posibles homónimos: seleccione una ficha existente o indique que es un integrante distinto.');return;}
    if(tempMember.requestedExistingMember&&!capturedGangRole(tempMember).trim()){alert('Indique el rol del integrante en esta pandilla antes de guardar su vínculo.');return;}
    if(memberLinkPending||tempMember.requestedGangMemberships?.some(row=>!row.rol.trim())){alert('Complete la pandilla y el rol, y pulse Agregar vínculo, o seleccione No antes de guardar.');return;}
    try{for(const item of pendingMemberFiles.MEMBER_FILE??[])validateMemberFileDetails(item.fileDetails);}catch{alert('Indique el tipo de contenido y el motivo de incorporación de cada archivo en Archivos varios.');return;}
    if (!memberAddressesValid) {alert('Revise o descarte la captura de domicilio pendiente antes de guardar. Los cambios del integrante siguen en el formulario.');return;}
    if (!memberWriteEnabled || (organizationIsolatedPorts && !masterSelection.reference?.())) { alert(PANDILLAS_LEGACY_EDIT_MESSAGE); return; }
    // Validate non-empty normalized whitespace only; retain source spelling and R4 bindings.
    const hasMemberLabel = (value: unknown) => typeof value === 'string' && value.replace(/\s+/g, ' ').trim().length > 0;
    if (!hasMemberLabel(tempMember.nombre) && !hasMemberLabel(tempMember.alias)) {
      alert("⚠️ El integrante requiere por lo menos un nombre o alias identificatorio.");
      return;
    }

    const hasLatInput = tempGeoLat.trim().length > 0;
    const hasLngInput = tempGeoLng.trim().length > 0;

    if (hasLatInput !== hasLngInput) {
      alert(
        "GEOREFERENCIACION INCOMPLETA:\nLatitud y longitud deben capturarse juntas. No se completaran coordenadas automaticamente."
      );
      return;
    }

    let validatedMemberGeoreference: GangMember["georreferencia"] = undefined;

    if (hasLatInput && hasLngInput) {
      const parsedLat = Number(tempGeoLat);
      const parsedLng = Number(tempGeoLng);

      const validPair =
        Number.isFinite(parsedLat) &&
        parsedLat >= -90 &&
        parsedLat <= 90 &&
        Number.isFinite(parsedLng) &&
        parsedLng >= -180 &&
        parsedLng <= 180 &&
        parsedLat !== 0 &&
        parsedLng !== 0;

      if (!validPair) {
        alert(
          "GEOREFERENCIACION INVALIDA:\nCapture latitud y longitud validas. La plataforma no fabricara una ubicacion."
        );
        return;
      }

      const previousGeo = tempMember.georreferencia;

      const unchangedCoordinates =
        previousGeo?.lat === parsedLat &&
        previousGeo?.lng === parsedLng;

      validatedMemberGeoreference = {
        lat: parsedLat,
        lng: parsedLng,
        confidence: unchangedCoordinates
          ? (previousGeo?.confidence ?? 0)
          : 0,
        status: previousGeo?.status ?? "investigation"
      };
    }

    const previousFingerprint=editingMemberIndex===null?undefined:await legacyMemberFingerprint(integrantes[editingMemberIndex]);
    if (draftEpoch !== gangDraftEpoch.current) return;
    const danger = calculateMemberDanger(tempMember as GangMember);

    let newMember: GangMember = {
      // Preserve historical identity/evidence and fields not exposed by this editor.
      ...memberEditorCapture(editingMemberIndex !== null ? integrantes[editingMemberIndex] : undefined,tempMember),
      ...(previousFingerprint?{previousMemberFingerprint:previousFingerprint}:{newMemberRecord:true}),
      ...(tempMember.domicilios!==undefined?{domicilios:tempMember.domicilios}:{}),
      blancoPrioritario:tempMember.blancoPrioritario??false,
      motivoBlancoPrioritario:tempMember.motivoBlancoPrioritario||'',
      otraClasificacionPrioritaria:tempMember.otraClasificacionPrioritaria||'',
      nombre: tempMember.nombre || "",
      alias: tempMember.alias || "",
      rol: capturedGangRole(tempMember,editingMemberIndex===null?undefined:integrantes[editingMemberIndex]),
      edad: tempMember.edad ?? "",
      fechaNacimiento: tempMember.fechaNacimiento || undefined,
      ...(tempMember.sexo ? { sexo: tempMember.sexo } : {}),
      curp: tempMember.curp,
      domicilioConocido: tempMember.domicilioConocido,
      telefono: tempMember.telefono,
      antecedentes: tempMember.antecedentes,
      señasParticulares: tempMember.señasParticulares,
      detencionesPrevias: tempMember.detencionesPrevias,
      ingresosCentrosInternamiento: tempMember.ingresosCentrosInternamiento,
      consumoDrogas: tempMember.consumoDrogas,
      nivelViolencia: tempMember.nivelViolencia as any,
      riesgoCriminogeno: tempMember.riesgoCriminogeno as any,
      cicatrices: tempMember.cicatrices,
      marcasDistintivas: tempMember.marcasDistintivas,
      lugarTrabajo: tempMember.lugarTrabajo,
      actividadEconomica: tempMember.actividadEconomica,
      escuela: tempMember.escuela,
      tatuajes: tempMember.tatuajes,
      complexion: tempMember.complexion,
      estatura: tempMember.estatura,
      vestimentaUsual: tempMember.vestimentaUsual,
      telefonoRedes: tempMember.telefonoRedes,
      vehiculosAsociados: tempMember.vehiculosAsociados,
      ...(tempMember.estatusPandilla ? { estatusPandilla: tempMember.estatusPandilla } : {}),
      ...(danger != null ? { peligrosidadCalculada: danger } : {}),
      ...(tempMember.fotografiaUrl && !tempMember.fotografiaUrl.startsWith("data:") ? { fotografiaUrl: tempMember.fotografiaUrl } : {}),
      ...(tempMember.domicilioPrivado ? { domicilioPrivado: structuredClone(tempMember.domicilioPrivado) } : {}),
      georreferencia: validatedMemberGeoreference
    };

    try{newMember=validateMemberCapture(newMember);}catch(error){alert(error instanceof Error?error.message:'Revise los datos del integrante.');return;}

    if (!organizationIsolatedPorts) {
      const updatedMembers = editingMemberIndex === null ? [...integrantes, newMember]
        : integrantes.map((member, index) => index === editingMemberIndex ? newMember : member);
      setSavingMember(true);
      try {
        const queue=pendingMemberFiles,confirmed=await handleSaveGangToCloud(updatedMembers,true);
        if(confirmed?.id){const member=confirmed.integrantes[editingMemberIndex===null?confirmed.integrantes.length-1:editingMemberIndex];
          if(Object.values(queue).some(files=>files?.length))await flushMemberFiles(confirmed.id,member,queue);
          alert(`Expediente del integrante guardado en la nube.\nIntegrante: ${member.nombre||member.alias}\nFecha de nacimiento: ${member.fechaNacimiento||'Sin registrar'}\nBlanco Prioritario: ${member.blancoPrioritario?'Habilitado; motivo y clasificación verificados':'No habilitado'}`);
          return confirmed;
        }
      } catch(error){alert(error instanceof Error?error.message:'No se confirmó la carga de archivos.');}
      finally { setSavingMember(false); }
      return;
    }

    if (editingMemberIndex !== null) {
      const list = [...integrantes];
      list[editingMemberIndex] = newMember;
      setIntegrantes(list);
      setEditingMemberIndex(null);
    } else {
      setIntegrantes(prev => [...prev, newMember]);
    }

    // Reset member form
    setTempMember({
      nombre: "", alias: "", edad: "", fechaNacimiento: "", curp: "", domicilioConocido: "",
      telefono: "", detencionesPrevias: "", ingresosCentrosInternamiento: "", consumoDrogas: "",
      cicatrices: "", marcasDistintivas: "", lugarTrabajo: "", actividadEconomica: "", escuela: "",
      tatuajes: "", complexion: "", estatura: "", vestimentaUsual: "", telefonoRedes: "", vehiculosAsociados: "", fotografiaUrl: "",
      georreferencia: undefined
    });
    setTempGeoLat("");
    setTempGeoLng("");
    // Finish the local draft without closing its live MASTER selection; no R4 binding is created.
    changeConsultation("RESET");
  };

  const memberDraftDirty=consultation.formOpen&&(memberNameReviewPending||memberLinkPending||
    JSON.stringify(tempMember)!==JSON.stringify(editingMemberIndex===null?{}:integrantes[editingMemberIndex]??{})
    ||tempGeoLat!==(editingMemberIndex===null?'':String(integrantes[editingMemberIndex]?.georreferencia?.lat??''))
    ||tempGeoLng!==(editingMemberIndex===null?'':String(integrantes[editingMemberIndex]?.georreferencia?.lng??''))
    ||Object.values(pendingMemberFiles).some(files=>files?.length));
  useEffect(()=>{if(memberDraftDirty&&!savingModule)setModuleSaveFeedback('Hay cambios de integrante pendientes de guardar en la nube.');},[memberDraftDirty,tempMember,tempGeoLat,tempGeoLng,savingModule]);
  const handleSaveModule=async()=>{
    if(moduleSaveLock.current||savingGang||savingMember||groupImagesBusy){alert('Hay un guardado en curso. Espere la confirmación.');return;}
    moduleSaveLock.current=true;setSavingModule(true);setModuleSaveFeedback('Guardando cambios en la nube…');
    try{
      const confirmed=consultation.formOpen?await handleAddMember():await handleSaveGangToCloud();
      setModuleSaveFeedback(confirmed?.id?'Guardado confirmado en la nube para '+confirmed.nombre+'. ID: '+confirmed.id:'No se confirmó el guardado. Revise el aviso y conserve la captura antes de salir.');
    }catch{
      setModuleSaveFeedback('No se pudo confirmar el guardado. Los cambios siguen en el formulario; reintente antes de salir.');
    }finally{moduleSaveLock.current=false;setSavingModule(false);}
  };
  const handleEditMember = (index: number) => {
    if(memberDraftDirty){if(editingMemberIndex===index)return;alert('Guarde la ficha abierta con Guardar cambios en la nube, o cancele su edición, antes de abrir otro integrante.');return;}
    if (!memberWriteEnabled || (organizationIsolatedPorts && !masterSelection.reference?.())) { alert(PANDILLAS_LEGACY_EDIT_MESSAGE); return; }
    const member = integrantes[index];

    setEditingMemberIndex(index);
    setTempMember({ ...member });

    const existingLat =
      typeof member.georreferencia?.lat === "number" &&
      Number.isFinite(member.georreferencia.lat)
        ? member.georreferencia.lat
        : null;

    const existingLng =
      typeof member.georreferencia?.lng === "number" &&
      Number.isFinite(member.georreferencia.lng)
        ? member.georreferencia.lng
        : null;

    setTempGeoLat(existingLat !== null ? String(existingLat) : "");
    setTempGeoLng(existingLng !== null ? String(existingLng) : "");

    changeConsultation("REGISTER");
    setActiveTab("integrantes");
  };

  // --- RELATIONSHIPS METHODS ---
  const handleAddRelationship = () => {
    if (!legacyWriteEnabled) { alert(PANDILLAS_LEGACY_EDIT_MESSAGE); return; }
    if (!tempRel.pandillaNombre) {
      alert("⚠️ Seleccione o escriba el nombre de la pandilla vinculada.");
      return;
    }
    if (!tempRel.tipo || !tempRel.tipoVinculo?.trim()) {
      alert("Seleccione el tipo de relación y describa el vínculo antes de registrarlo.");
      return;
    }

    const newRel: GangRelationship = {
      tipo: tempRel.tipo,
      pandillaNombre: tempRel.pandillaNombre,
      tipoVinculo: tempRel.tipoVinculo.trim(),
      ...(tempRel.fechaInicio ? { fechaInicio: tempRel.fechaInicio } : {}),
      ...(tempRel.nivelSeveridad ? { nivelSeveridad: tempRel.nivelSeveridad } : {})
    };

    setRelaciones(prev => [...prev, newRel]);
    setTempRel({ pandillaNombre: "", tipoVinculo: "", fechaInicio: "" });
  };

  // --- TIMELINE EVENTS METHODS ---
  const handleAddTimelineEvent = () => {
    if (!legacyWriteEnabled) { alert(PANDILLAS_LEGACY_EDIT_MESSAGE); return; }
    if (!tempEvent.titulo || !tempEvent.descripcion) {
      alert("⚠️ Ingrese un título y descripción del evento táctico.");
      return;
    }

    const newEvent: TimelineEvent = {
      id: "event-" + Date.now(),
      ...(tempEvent.fecha ? { fecha: tempEvent.fecha } : {}),
      titulo: tempEvent.titulo,
      descripcion: tempEvent.descripcion,
      ...(tempEvent.gravedad ? { gravedad: tempEvent.gravedad } : {}),
      ...(tempEvent.categoria ? { categoria: tempEvent.categoria } : {}),
      lugar: tempEvent.lugar
    };

    setCronologiaEventos(prev => [...prev, newEvent].sort((a, b) => (b.fecha || "").localeCompare(a.fecha || "")));
    setTempEvent({ fecha: "", titulo: "", descripcion: "", lugar: "" });
  };

  const handleGisAnalysis = async () => {
    if (!caseEnabled) { alert(PANDILLAS_CASE_MESSAGE); return; }
    if (selectedGangsForGis.length === 0) {
      alert("⚠️ Seleccione al menos una pandilla para realizar el análisis.");
      return;
    }
    setIsGisAnalyzing(true);
    setGisAnalysisReport(null);
    setGisStructuredOutput(null);
    try {
      const activeLayers = [
        activeGisLayers.domiciles && "domiciles",
        activeGisLayers.influence && "influence_zones",
        activeGisLayers.corridors && "corridors",
        activeGisLayers.graffiti && "graffiti",
        activeGisLayers.history && "history",
        "incidence"
      ].filter(Boolean) as string[];

      const contextId = uiScope.caseProjectId;
      if (!contextId || (projectId && activeProject?.id && projectId !== activeProject.id)) {
        throw new Error("El expediente del componente y el contexto activo no coinciden. Seleccione nuevamente el expediente.");
      }
      const selected = selectedGangsForGis.map(name => storedGangs.filter(g => g.nombre === name));
      if (selected.some(matches => matches.length !== 1)) throw new Error("La selección de pandillas es ambigua. Actualice el catálogo.");
      const gangs = selected.map(matches => matches[0]);
      if (gangs.some(g => !g.id || g.id.startsWith('static-gang-'))) throw new Error("La selección requiere identificadores institucionales persistidos.");
      const owner = gangs.find(g => g.id === selectedGangId);
      if (geometrias.length && (!owner || JSON.stringify(geometrias) !== JSON.stringify(owner.geometrias || []))) {
        throw new Error("Hay geometrías sin guardar o modificadas. Guarde mediante el flujo autorizado o vuelva a cargar la pandilla antes de analizar.");
      }
      const payload = {
        projectId: contextId,
        selectedGangIds: gangs.map(g => g.id!),
        activeLayers,
        geometryRefs: geometrias.map(g => ({ gangId: owner!.id!, geometryId: g.id })),
        incidenceFilters
      };
      const canonical = (v: any): string => {
        if (Array.isArray(v)) return '[' + v.map(canonical).join(',') + ']';
        if (v && typeof v === 'object') return '{' + Object.keys(v).filter(k => v[k] !== undefined).sort().map(k => JSON.stringify(k) + ':' + canonical(v[k])).join(',') + '}';
        return JSON.stringify(v);
      };
      const bytes = new TextEncoder().encode(canonical([...gangs].sort((a,b) => a.id! < b.id! ? -1 : a.id! > b.id! ? 1 : 0)));
      const snapshot = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))).map(b => b.toString(16).padStart(2, '0')).join('');

      const contextStillCurrent = () => gisContextGuard.current.caseProjectId === contextId
        && gisContextGuard.current.propProjectId === projectId && gisContextGuard.current.activeProjectId === activeProject?.id
        && incidenceScopeGuard.current===incidenceCrossScope;
      if (!contextStillCurrent()) throw new Error("El contexto cambió durante la preparación. Vuelva a solicitar el análisis.");
      const response = await fetch("/api/pandillas/analyze-gis", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "If-Match": `"${snapshot}"`,
        },
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        const errData = await response.json().catch(() => ({}));
        throw new Error(errData.error || response.statusText);
      }

      const data = await response.json();
      if (!contextStillCurrent()) throw new Error("El contexto cambió durante el análisis. El resultado no se incorporó a la vista actual.");
      setGisAnalysisReport(data.report);
      setGisStructuredOutput(data.structuredOutput);
    } catch (err: any) {
      console.error("GIS Analysis error:", err);
      alert("❌ Falló el análisis de geointeligencia: " + err.message);
    } finally {
      setIsGisAnalyzing(false);
    }
  };

  // --- GRANULAR GEOSPATIAL SWEEPS ---
  const handleExecuteTargetedSweep = async () => {
    if (!caseEnabled) { alert(PANDILLAS_CASE_MESSAGE); return; }
    const contextId = uiScope.caseProjectId;
    if (!contextId || !activeProject?.id || activeProject.id !== contextId || (projectId && projectId !== contextId)) {
      alert("El barrido requiere un expediente contextual activo y coherente. Seleccione el expediente antes de continuar.");
      return;
    }
    const contextStillCurrent = () => sweepContextGuard.current.caseProjectId === contextId
      && sweepContextGuard.current.activeProjectId === contextId
      && sweepContextGuard.current.propProjectId === projectId && analysisStillCurrent();
    if (!nombre) {
      alert("⚠️ Complete los datos generales de la pandilla antes de lanzar el barrido de geointeligencia.");
      return;
    }

    setIsAnalyzing(true);
    setAnalysisResult(null);

    try {
      if (!(await (organizationIsolatedPorts ? async()=>false : canWriteInstitutionalProject)(contextId)) || !contextStillCurrent()) {
        alert("No se pudo autorizar el barrido en el expediente contextual actual.");
        return;
      }
      const steps = [
        "Iniciando Mapeador de Geointeligencia Criminal...",
        "Resolviendo demarcación territorial de Aguascalientes...",
        "Inyectando catálogo del dataset local 'Domiclios Pandillas.csv'...",
        `Iniciando rastreador OSINT especializado en: ${barridoTarget === "all" ? "Toda la pandilla" : barridoTarget === "member" ? "Integrante específico" : barridoTarget === "zone" ? "Zona de influencia" : "Polígono delimitado"}...`,
        "Conectando con endpoints gubernamentales de INEGI SCINCE para demografía...",
        "Extrayendo puntos comerciales activos en INEGI DENUE...",
        "Disparando Vertex AI Gemini 2.5 Pro con habilitación de búsqueda Google Search real...",
        "Sintetizando redes de vínculos y calculando vectores territoriales..."
      ];

      for (let i = 0; i < steps.length; i++) {
        if(!contextStillCurrent())return;
        setAnalyzeStep(steps[i]);
        await new Promise(r => setTimeout(r, 700 + Math.random() * 400));
      }

      if (!contextStillCurrent() || !(await (organizationIsolatedPorts ? async()=>false : canWriteInstitutionalProject)(contextId)) || !contextStillCurrent()) {
        alert("El contexto o la autorización cambió. No se ejecutó el barrido.");
        return;
      }
      let filterPrompt = `BARRIDO ESPECÍFICO DIRIGIDO A: `;
      if (barridoTarget === "all") {
        filterPrompt += `Toda la Pandilla: "${nombre}"`;
      } else if (barridoTarget === "member") {
        const targetM = integrantes.find(m => m.nombre === selectedTargetId || m.alias === selectedTargetId);
        filterPrompt += `Integrante: "${targetM?.alias || "Sin alias"}" (Nombre: ${targetM?.nombre || "No ident."})`;
      } else if (barridoTarget === "zone") {
        filterPrompt += `Colonia de Influencia: "${zonaInfluencia}"`;
      } else if (barridoTarget === "shape") {
        const targetShape = geometrias.find(s => s.id === selectedTargetId);
        filterPrompt += `Geometría GIS: "${targetShape?.nombre || "Polígono"}" de tipo ${targetShape?.tipo || ""}`;
      }

      const canonicalPandillasInput = adaptPandillasCanonicalInput({
        projectId: contextId,
        canonicalGeography: activeProject?.canonicalGeography,
        inSituOrchestrationItems,
        streetViewItems: album,
      });

      const inputGang: GangEntity = {
        informationReservation,
        id: storedGangs.find(g => g.id === selectedGangId)?.id,
        denueSweepArea: storedGangs.find(g => g.id === selectedGangId)?.denueSweepArea,
        projectId: contextId,
        nombre,
        zonaInfluencia,
        estatus,
        integrantes,
        relaciones,
        geometrias,
        cronologiaEventos,
        coordenadas: {
          lat: canonicalPandillasInput.representativePoint.lat,
          lng: canonicalPandillasInput.representativePoint.lng,
        },
      };

      const result = await PandillasEngine.executeFullSweep(inputGang, filterPrompt, (processed,total)=>{
        if(contextStillCurrent())setAnalyzeStep(`Street View: ${processed} de ${total} muestras consultadas.`);
      },incidenceFilters);
      if (result.exito === false && result.warning) throw new Error(result.warning);
      if (!contextStillCurrent()) {
        alert("El expediente cambió durante el barrido. El resultado no se incorporó al contexto actual.");
        return;
      }
      const sweepStatus = (result as any).sweepStatus || ((result as any).exito === false ? "VALIDATION_ERROR" : "SUCCESS");
      if (!["SUCCESS", "EMPTY"].includes(sweepStatus)) {
        throw new PandillasSweepError(sweepStatus as any, PANDILLAS_SWEEP_MESSAGES[sweepStatus as PandillasSweepStatus] || "PROVIDER_ERROR");
      }
      setAnalysisResult(result);
      setAnalyzeStep(PANDILLAS_SWEEP_MESSAGES[sweepStatus as PandillasSweepStatus]);
      
      const resultSummary = `[MESA DE INTELIGENCIA DE PANDILLAS (AI)]\nObjetivo: ${nombre}\nTipo de Barrido: ${filterPrompt}\nEstado del Barrido: ${sweepStatus}\nNivel de Peligrosidad Estimado: ${peligrosidad}\nIntegrantes Capturados: ${integrantes.length}\nModus Operandi Analizado: ${modusOperandi}\n\nResumen del Diagnóstico de Inteligencia: El barrido unificó la información de pandillas locales y generó modelos de red y distribución de riesgo territorial.`;

      if (sweepStatus === "SUCCESS" || sweepStatus === "EMPTY") {
        await registerSweep({
          engine: "Mesa de Inteligencia de Pandillas (AI)",
          source: "GEOINT",
          type: "Contextualizada",
          relevance: "Alto",
          data: resultSummary,
          initialContext: filterPrompt,
          createVisualEvidence: false
        } as any);
      }
    } catch (err: any) {
      if(!contextStillCurrent())return;
      console.error(err);
      const status = err instanceof PandillasSweepError ? err.sweepStatus : "PROVIDER_ERROR";
      const message = err.message?.startsWith("DENUE_COLONY_COVERAGE_REQUIRED")
        ? "Defina la colonia, su centroide y el radio de cobertura antes del barrido DENUE."
        : PANDILLAS_SWEEP_MESSAGES[status as PandillasSweepStatus] || err.message || PANDILLAS_SWEEP_MESSAGES.PROVIDER_ERROR;
      setAnalyzeStep(message);
      alert(`❌ ${message}`);
    } finally {
      if(contextStillCurrent())setIsAnalyzing(false);
    }
  };

  const resetGangDraft = (tab:'dashboard'|'registro'='registro') => {
    setPendingGroupImages([]);setGroupImagesNotice('');
    setInformationReservation(null);
    setModuleSaveFeedback('');setGeneralGangDraft(null);
    gangDraftEpoch.current++;memberReadSequence.current++;masterSelection.close();
    gangSaveSequence.current++;gangReloadSequence.current++;dossierReadSequence.current++;
    newGangOperation.current=null;setSelectedGangVersion(null);setRegistryInfluence(null);setPendingMemberFiles({});setPendingUploadTarget(null);
    setEditingMemberIndex(null);setTempMember({});setTempGeoLat('');setTempGeoLng('');setMemberAddressesValid(true);changeConsultation('RESET');
    setExecutiveEditingGang(null);setExecutiveEditNotice('');setSelectedGangsForGis([]);
    setR3Payload(null);setR3Review(null);setDossierPayload(null);setDossierReview(null);setDossierFile(null);setDossierError('');setDossierStatus('');
    if(dossierFileInput.current)dossierFileInput.current.value='';
      setSelectedGangId("");
      setTerritoryGang(null); setTerritoryGeneration(value => value + 1);
      setTerritoryRequest(null);
      setNombre("");
      setAliasConocidos("");
      setEstatus(undefined);
      setZonaInfluencia("");
      setColoniasAsociadas("");
      setMunicipiosAsociados("");
      setIlicitos([]);
      setEspecificarOtroIlicito("");
      setDrogasConsumidas([]);
      setModusOperandi("");
      setSimbolosIdentificacion("");
      setPeligrosidad(undefined);
      setGeoReportId("");
      setIntegrantes([]);
      setRelaciones([]);
      setGeometrias([]);
      setCronologiaEventos([]);
      setImagenesGrafiti([]);
      setArchivos([]);
      setAnalysisResult(null);
    setActiveTab(tab);
  };
  const handleResetForm = () => {
    if(gangPersistenceLock.current||savingMember){alert('Espere a que termine el guardado antes de iniciar una nueva pandilla.');return;}
    if(confirm('¿Iniciar una nueva pandilla? Se descartará la captura local sin guardar. Las pandillas guardadas se conservan.'))resetGangDraft('registro');
  };

  const handleAttachReportToWorkspace = async () => {
    if (!analysisResult || !onSaveAnalysisToCloud) return;

    try {
      const formattedIntegrantes = integrantes.map(m =>
        `- **"${m.alias || "N/A"}"** (${m.nombre || "No ident."}) - Rol: ${m.estatusPandilla || "Integrante"} | Peligrosidad: ${m.peligrosidadCalculada}/100 | Criminógeno: ${m.riesgoCriminogeno}`
      ).join("\n");

      const formattedGeometrias = geometrias.map(g =>
        `- **[CAPA ${g.tipo.toUpperCase()}]** ${g.nombre} (Control: ${g.nivelControlTerritorial})`
      ).join("\n");

      const formattedRelaciones = relaciones.map(r =>
        `- ${r.tipo === "rival" ? "❌ RIVAL" : "🤝 AFÍN"}: ${r.pandillaNombre} | Tipo: ${r.tipoVinculo} (Severidad: ${r.nivelSeveridad})`
      ).join("\n");

      alert("La emisión directa de informes está bloqueada. El producto debe pasar por REPORT_READY, certificación y publicación gobernada.");
      return;
    } catch (e: any) {
      alert("❌ Error al anexar informes: " + e.message);
    }
  };

  return (
    <div className="pandillas-workspace w-full space-y-6">
      {!organizationIsolatedPorts&&selectedGangId&&<PandillasWhatsappEvidencePanel key={'wa-evidence:'+selectedGangId} gangId={selectedGangId}/>}
{(catalogRefreshPending||dossierBusy||custodyLoading||organizationLoading||savingGang||savingMember||savingModule||isGisAnalyzing||isAnalyzing||groupImagesBusy||p27Pending)&&<div className="pandillas-operation-banner"><PandillasPending label={savingGang||savingMember||savingModule?"Guardando cambios…":isGisAnalyzing||isAnalyzing?"Analizando información…":groupImagesBusy?"Procesando imágenes…":"Cargando información…"} /></div>}
      <div className="text-xs text-slate-300 flex flex-wrap items-center gap-3">
        <span>{caseEnabled ? 'Contexto de expediente' : 'Consulta institucional de Pandillas'}</span>
        {(projectId || activeProject?.id) && <label><input type="checkbox" checked={caseEnabled}
          onChange={event => setCaseRequested(event.target.checked)} /> Contextualizar con expediente activo</label>}
        {!legacyWriteEnabled && <span>{PANDILLAS_LEGACY_EDIT_MESSAGE}</span>}
        {caseRequested && !caseEnabled && <span>{PANDILLAS_CASE_MESSAGE}</span>}
      </div>
      {executiveEditingGang&&<PandillasExecutiveEditor key={`${username}:${executiveEditingGang.id}`} gang={executiveEditingGang}
        enabled={legacyWriteEnabled&&selectedGangId===executiveEditingGang.id&&writeProjectId===executiveEditingGang.projectId}
        canDeleteMembers={adminMemberDeleteEnabled&&selectedGangId===executiveEditingGang.id}
        onManageMembers={async index=>{
          const opening=executiveEditingGang,scope=gangSaveContext.current,draftEpoch=gangDraftEpoch.current;
          if(!memberWriteEnabled||selectedGangId!==opening.id||writeProjectId!==opening.projectId)throw Error('No tiene permiso para editar los integrantes de esta pandilla.');
          let targetIndex:number|undefined;
          if(index!==undefined){
            const member=opening.integrantes[index];if(!member)throw Error('El integrante ya no está disponible. Actualice la pandilla.');
            const fingerprint=await legacyMemberFingerprint(member),fingerprints=await Promise.all(integrantes.map(member=>legacyMemberFingerprint(member)));
            const matches=fingerprints.map((value,i)=>value===fingerprint?i:-1).filter(i=>i>=0);
            if(matches.length!==1)throw Error('La ficha tiene cambios provisionales o una identidad ambigua. Revísela desde el dossier antes de continuar.');
            targetIndex=matches[0];
          }
          if(draftEpoch!==gangDraftEpoch.current||scope!==gangSaveContext.current)throw Error('La selección de pandilla cambió. Vuelva a abrir el editor.');
          setExecutiveEditingGang(null);setActiveTab('integrantes');
          if(targetIndex!==undefined)handleEditMember(targetIndex);
        }}
        onClose={()=>setExecutiveEditingGang(null)} onSave={async (value,influenceChoice)=>{
          const id=executiveEditingGang.id!,scope=gangSaveContext.current,draftEpoch=gangDraftEpoch.current;
          if(!legacyWriteEnabled||selectedGangId!==id||writeProjectId!==executiveEditingGang.projectId)throw Error('GANG_ACCESS_DENIED');
          if(draftEpoch!==gangDraftEpoch.current||scope!==gangSaveContext.current)throw Error('EDITOR_SCOPE_CHANGED');
          loadGangIntoState(value,true);setGeneralGangDraft(value);setRegistryInfluence(influenceChoice??null);
          setActiveTab('registro');
          setExecutiveEditNotice('Cambios incorporados al formulario. Pulse Guardar cambios en la nube para confirmarlos.');
          requestAnimationFrame(()=>document.getElementById('pandillas-executive-save-notice')?.scrollIntoView({block:'center',behavior:'smooth'}));
        }}/>}
      {executiveEditNotice&&<div id="pandillas-executive-save-notice" role="status" className="rounded border border-emerald-700 bg-emerald-950 p-3 text-sm text-emerald-100"><p>{executiveEditNotice}</p>{generalGangDraft&&<button type="button" aria-busy={savingGang||savingMember||savingModule} disabled={!legacyWriteEnabled||savingGang||savingMember||savingModule||groupImagesBusy} onClick={()=>void handleSaveModule()} className="mt-2 rounded bg-sky-500 px-4 py-2 font-bold text-slate-950 disabled:opacity-50">{savingGang||savingMember||savingModule?'Guardando en la nube…':'Guardar estos cambios en la nube'}</button>}</div>}
      {selectedGangId&&<section aria-label="Reserva de información de la pandilla y sus integrantes" className="rounded-xl border border-amber-700 bg-amber-950/30 p-4 space-y-2">
        <label className="font-bold text-amber-200"><input type="checkbox" disabled={!legacyWriteEnabled||savingModule||savingGang} checked={!!informationReservation} onChange={event=>setInformationReservation(event.target.checked?{unverified:true,notes:''}:null)}/> Información no validada · usar con reservas</label>
        {informationReservation&&<><p className="text-sm text-amber-100">{INFORMATION_RESERVATION_NOTICE}</p><label className="block text-sm">Anotaciones para el informe<textarea maxLength={1000} disabled={!legacyWriteEnabled||savingModule||savingGang} value={informationReservation.notes} onChange={event=>{const notes=event.target.value;setInformationReservation(previous=>previous?{...previous,notes}:previous);}} className="mt-1 block w-full rounded border border-amber-800 bg-slate-950 p-2"/></label></>}
        <p className="text-xs text-slate-400">Aplica a esta pandilla y todos sus integrantes. Se conserva con Guardar cambios en la nube. La reserva acompaña al contexto del dossier en el informe; las anotaciones libres requieren revisión antes de su incorporación formal. Quitar la marca no acredita validación.</p>
      </section>}
      {/* GLOWING HEADER BAR */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-slate-950 via-slate-900 to-slate-950 border border-slate-800 p-6 md:p-8 shadow-2xl">
        <div className="absolute right-0 top-0 h-40 w-40 rounded-full bg-sky-500/10 blur-3xl pointer-events-none" />
        <div className="absolute left-1/3 bottom-0 h-24 w-24 rounded-full bg-purple-500/5 blur-2xl pointer-events-none" />

        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-6 relative z-10">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full border border-sky-500/30 bg-sky-950/60 text-[10px] font-black tracking-widest text-sky-400 uppercase">
              <span className="h-2 w-2 rounded-full bg-sky-400 animate-pulse" />
              INTELIGENCIA TERRITORIAL
            </div>
            <h1 className="text-2xl font-black text-slate-100 uppercase tracking-tight md:text-3xl">
              Pandillas
            </h1>
            <p className="text-xs text-slate-400 max-w-3xl leading-relaxed">
              Registro, integrantes, vínculos y análisis territorial.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <button aria-busy={!!(savingGang||savingMember||savingModule)}
              onClick={handleResetForm}
              disabled={savingGang||savingMember||savingModule}
              className="px-3.5 py-1.5 rounded-lg border border-slate-800 bg-slate-900/60 hover:bg-slate-800/80 text-xs font-bold text-slate-300 transition-all flex items-center gap-1.5 shadow"
            >
              ➕ Nueva pandilla
            </button>

          </div>
        </div>
      </div>

      {/* OPERATIONAL MATRIX TABS */}
      <div aria-label="Secciones de Pandillas" className="pandillas-tabs flex flex-wrap rounded-xl border border-slate-800 bg-slate-950 p-1.5 gap-1.5 shadow-xl">
        {[
          { id: "dashboard", label: "📊 Panel Ejecutivo" },
          { id: "gip", label: "🛡️ Expediente GIP" },
          { id: "registro", label: "📋 Registro Pandilla" },
          { id: "locations", label: "📍 Zonas y reunión" },
          { id: "integrantes", label: "👥 Dossier Integrantes" },
          { id: "relaciones", label: "🕸️ Vínculos & Redes" },
          { id: "geointeligencia", label: "🗺️ Informe Georreferenciado" },
          { id: "barridos", label: "📡 Barridos & Reportes" }
        ].map(t => (
          <button
            key={t.id}
            aria-pressed={activeTab===t.id}
            onClick={() => {
              setActiveTab(t.id as any);
              setTimeout(() => {
                if ((window as any).map && typeof (window as any).map.invalidateSize === "function") {
                  (window as any).map.invalidateSize();
                }
              }, 300);
              requestAnimationFrame(() => {
                if ((window as any).map && typeof (window as any).map.invalidateSize === "function") {
                  (window as any).map.invalidateSize();
                }
              });
            }}
            className={`flex-none whitespace-normal break-words max-w-full px-3 py-2 rounded-lg text-xs font-black tracking-normal uppercase transition-all flex items-center justify-center gap-2 ${
              activeTab === t.id
                ? "bg-sky-500 text-slate-950 font-black shadow-lg shadow-sky-500/10"
                : "text-slate-400 hover:text-slate-200 hover:bg-slate-900/40"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* CORE MATRIX SCREENS */}
      <fieldset disabled={savingModule} className="contents">
      <div className="grid grid-cols-1 gap-6">

        {/* TAB 1: EXECUTIVE DASHBOARD */}
        {activeTab === "dashboard" && (
          <PandillasExecutivePanel key={String(user?.id||username)} isolated={!!organizationIsolatedPorts}><div className="space-y-6">
            {/* OPERATIONAL CARDS */}
            <div className="flex flex-wrap items-center gap-3">
              <button aria-busy={catalogRefreshPending} type="button" disabled={catalogRefreshPending||savingGang} onClick={()=>void refreshCatalogOnly()} className="rounded-lg border border-slate-600 px-3 py-2 text-xs font-bold text-sky-300 disabled:opacity-50">{catalogRefreshPending?'Actualizando totales…':'Actualizar totales de pandillas e integrantes'}</button>
              <p className="text-xs text-slate-400">El catálogo se actualiza al volver a la ventana y cada minuto mientras está visible.</p>
              {catalogRefreshNotice&&<p role="status" className="text-xs text-amber-300">{catalogRefreshNotice}</p>}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-slate-900/40 border border-slate-800 p-5 rounded-xl shadow-lg relative overflow-hidden">
                <p className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">Gangs Registradas</p>
                <p className="text-3xl font-black text-sky-400 mt-2">{gangCatalogStatus === 'ready' ? storedGangs.length : '—'}</p>
                <div className="text-[10px] text-slate-400 mt-2">Expedientes en base Firestore</div>
              </div>

              <div className="bg-slate-900/40 border border-slate-800 p-5 rounded-xl shadow-lg relative overflow-hidden">
                <p className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">Actores Documentados</p>
                <p className="text-3xl font-black text-emerald-400 mt-2">
                  {gangCatalogStatus === 'ready' ? storedGangs.reduce((acc, g) => acc + (g.integrantes?.length || 0), 0) : '—'}
                </p>
                <div className="text-[10px] text-slate-400 mt-2">Integrantes totales identificados</div>
              </div>

              <div className="bg-slate-900/40 border border-slate-800 p-5 rounded-xl shadow-lg relative overflow-hidden">
                <p className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">Pandilla Activa</p>
                <p className="text-lg font-black text-slate-200 truncate mt-3 uppercase">
                  {nombre || "Sin seleccionar"}
                </p>
                <div className="text-[10px] text-slate-400 mt-1">Estatus actual: <strong className="text-sky-400">{estatus}</strong></div>
              </div>

              <div className="bg-slate-900/40 border border-slate-800 p-5 rounded-xl shadow-lg relative overflow-hidden">
                <p className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">Nivel de Riesgo Global</p>
                <span className={`inline-block px-3 py-1 rounded text-xs font-black uppercase mt-2.5 ${
                  peligrosidad === "Crítico" ? "bg-red-950 text-red-400 border border-red-800" :
                  peligrosidad === "Alto" ? "bg-orange-950 text-orange-400 border border-orange-800" :
                  "bg-sky-950 text-sky-400 border border-sky-800"
                }`}>
                  {peligrosidad}
                </span>
                <div className="text-[10px] text-slate-400 mt-2">Peligrosidad de la pandilla activa</div>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* ALERTS CONTROL (7 cols) */}
              <div className="lg:col-span-7 bg-slate-900/30 border border-slate-800 rounded-2xl p-5 shadow-lg space-y-4">
                <div className="border-b border-slate-800 pb-2 flex justify-between items-center">
                  <h3 className="text-sm font-black text-slate-200 uppercase tracking-wide">🚨 Alertas Analíticas del Sistema</h3>
                  <span className="text-[10px] font-bold bg-slate-950 px-2 py-0.5 rounded text-sky-400 border border-slate-800">
                    {alerts.length} alertas activas
                  </span>
                </div>

                {alerts.length === 0 ? (
                  <div className="p-8 text-center text-xs text-slate-500 italic">
                    Sin alertas de riesgo territorial u operativas activas para esta pandilla.
                  </div>
                ) : (
                  <div className="space-y-2.5 max-h-[350px] overflow-y-auto pr-2">
                    {alerts.map((a, i) => (
                      <div
                        key={i}
                        className={`p-3.5 rounded-xl border flex gap-3.5 relative overflow-hidden bg-slate-950/40 ${
                          a.severidad === "Crítica" ? "border-red-900/50" :
                          a.severidad === "Alta" ? "border-orange-900/50" :
                          "border-slate-800"
                        }`}
                      >
                        <span className="text-lg">
                          {a.tipo === "territorio" ? "📍" : a.tipo === "conflicto" ? "⚔️" : "👤"}
                        </span>
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <span className={`text-[9px] font-black uppercase tracking-wider ${
                              a.severidad === "Crítica" ? "text-red-400" :
                              a.severidad === "Alta" ? "text-orange-400" :
                              "text-sky-400"
                            }`}>
                              ALERTA {a.severidad}
                            </span>
                          </div>
                          <p className="text-xs text-slate-300 leading-relaxed font-semibold">{a.mensaje}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* TIMELINE OF EVENTS (5 cols) */}
              <div className="lg:col-span-5 bg-slate-900/30 border border-slate-800 rounded-2xl p-5 shadow-lg space-y-4">
                <h3 className="text-sm font-black text-slate-200 uppercase tracking-wide border-b border-slate-800 pb-2">
                  📅 Línea de Tiempo de Confrontaciones y Eventos
                </h3>

                {/* Event creation form */}
                <div className="bg-slate-950/60 p-3 rounded-xl border border-slate-800/80 space-y-3">
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="date"
                      value={tempEvent.fecha}
                      onChange={e => setTempEvent({ ...tempEvent, fecha: e.target.value })}
                      className="bg-slate-900 border border-slate-800 rounded px-2.5 py-1 text-xs text-slate-200"
                    />
                    <select
                      value={tempEvent.gravedad ?? ""}
                      onChange={e => setTempEvent({ ...tempEvent, gravedad: e.target.value ? e.target.value as TimelineEvent["gravedad"] : undefined })}
                      className="bg-slate-900 border border-slate-800 rounded px-2 py-1 text-xs text-slate-200"
                    >
                      <option value="">Gravedad no evaluada</option>
                      <option value="Baja">Gravedad Baja</option>
                      <option value="Media">Gravedad Media</option>
                      <option value="Alta">Gravedad Alta</option>
                      <option value="Crítica">Gravedad Crítica</option>
                    </select>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      placeholder="Título del incidente"
                      value={tempEvent.titulo}
                      onChange={e => setTempEvent({ ...tempEvent, titulo: e.target.value })}
                      className="bg-slate-900 border border-slate-800 rounded px-2.5 py-1 text-xs text-slate-200"
                    />
                    <input
                      type="text"
                      placeholder="Ubicación/Lugar"
                      value={tempEvent.lugar}
                      onChange={e => setTempEvent({ ...tempEvent, lugar: e.target.value })}
                      className="bg-slate-900 border border-slate-800 rounded px-2.5 py-1 text-xs text-slate-200"
                    />
                  </div>
                  <textarea
                    placeholder="Descripción táctica..."
                    value={tempEvent.descripcion}
                    onChange={e => setTempEvent({ ...tempEvent, descripcion: e.target.value })}
                    rows={2}
                    className="w-full bg-slate-900 border border-slate-800 rounded p-2 text-xs text-slate-200 focus:outline-none"
                  />
                  <button
                    disabled={!legacyWriteEnabled} onClick={handleAddTimelineEvent}
                    className="w-full py-1.5 rounded bg-sky-600 hover:bg-sky-500 text-xs font-bold text-slate-950 uppercase"
                  >
                    ➕ Registrar Incidente
                  </button>
                </div>

                {/* Timeline visual rendering */}
                <div className="space-y-3 max-h-[220px] overflow-y-auto pr-2">
                  {cronologiaEventos.length === 0 ? (
                    <div className="text-center py-6 text-xs text-slate-500 italic">
                      Sin eventos históricos registrados.
                    </div>
                  ) : (
                    <div className="relative border-l border-slate-800 pl-4 space-y-4">
                      {cronologiaEventos.map((ev, i) => (
                        <div key={ev.id || i} className="relative">
                          <span className={`absolute -left-[21px] top-1 h-3.5 w-3.5 rounded-full border-2 border-slate-950 ${
                            ev.gravedad === "Crítica" ? "bg-red-500" : ev.gravedad === "Alta" ? "bg-orange-500" : "bg-sky-500"
                          }`} />
                          <div className="text-[10px] text-slate-500 font-bold">{ev.fecha} {ev.lugar && `· ${ev.lugar}`}</div>
                          <h4 className="text-xs font-bold text-slate-200 uppercase mt-0.5">{ev.titulo}</h4>
                          <p className="text-[11px] text-slate-400 mt-0.5 leading-relaxed">{ev.descripcion}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* SELECTION MATRIX (LOAD SYSTEM RECORDS) */}
            <div className="bg-slate-900/30 border border-slate-800 rounded-2xl p-5 shadow-lg space-y-4">
              <h3 className="text-sm font-black text-slate-200 uppercase tracking-wide border-b border-slate-800 pb-2">
                📂 Catálogo institucional de Pandillas
              </h3>
              {gangCatalogStatus === 'loading' && <p role="status">Cargando catálogo de pandillas…</p>}
              {gangCatalogStatus === 'error' && <p role="alert">No se pudo cargar el catálogo de pandillas. No se confirma ausencia de registros.</p>}
              {gangCatalogStatus === 'ready' && storedGangs.length === 0 && <p>No hay pandillas disponibles en el catálogo autorizado.</p>}
              <button type="button" disabled={!username||gangCatalogStatus==='loading'} onClick={()=>{setGangCatalogStatus('loading');void loadSavedGangs();}}
                className="rounded border border-sky-700 px-3 py-2 text-xs text-sky-200 disabled:opacity-40">Actualizar catálogo</button>
              <PandillasMemberSearch gangs={storedGangs} onOpen={async(gang,member)=>{
                if(memberDraftDirty||generalGangDraft||informationReservationDirty)throw Error('UNSAVED_CHANGES');
                const fresh=await (organizationIsolatedPorts?organizationIsolatedPorts.masterMember:readInstitutionalMasterMember)(gang.id!,member.nombre);
                if(!fresh||await legacyMemberFingerprint(fresh)!==await legacyMemberFingerprint(member))throw Error('MEMBER_CHANGED');
                const fingerprint=await legacyMemberFingerprint(fresh);loadGangIntoState(gang);setActiveTab('integrantes');setDashboardMember({gangId:gang.id!,fingerprint});
              }}/>
              {executiveSheetGangId&&<PandillasExecutiveSheet key={executiveSheetGangId} gangId={executiveSheetGangId} onClose={()=>setExecutiveSheetGangId(null)}/>}
              <PandillasCatalogList gangs={storedGangs} selectedId={selectedGangId}
                onExecutive={g=>setExecutiveSheetGangId(g.id!)}
                canEdit={g=>!!username&&!!g.projectId&&!g.id?.startsWith('static-gang-')}
                canDelete={g=>g.id===selectedGangId&&administrativeDeletionEnabled}
                onOpen={g=>{if(informationReservationDirty){alert('Guarde o descarte la reserva pendiente antes de cambiar de pandilla.');return;}loadGangIntoState(g);setActiveTab('integrantes');}}
                  onEdit={g=>{if(memberDraftDirty||informationReservationDirty||generalGangDraft&&generalGangDraft.id!==g.id){alert('Hay cambios pendientes. Guárdelos antes de editar otra pandilla.');return;}if(generalGangDraft){setExecutiveEditingGang(structuredClone(generalGangDraft));return;}setExecutiveEditNotice('');loadGangIntoState(g);setExecutiveEditingGang(structuredClone(g));}}
                onReservation={g=>{if(memberDraftDirty||generalGangDraft||informationReservationDirty){alert('Guarde o cancele la captura abierta antes de revisar la reserva.');return;}loadGangIntoState(g);setActiveTab('registro');if(!g.informationReservation)setInformationReservation({unverified:true,notes:''});setModuleSaveFeedback('Revise la reserva y pulse Guardar cambios en la nube.');}}
                onDelete={async g=>{await gangService.deleteGang(g.id!);await loadSavedGangs();if(selectedGangId===g.id)handleResetForm();}}/>

            </div>
          </div></PandillasExecutivePanel>
        )}

        {/* TAB 7: GIP INTEL PROFILE */}
        {activeTab === "gip" && (
          <div className="w-full">
            <GangIntelligenceProfile
              profile={{
                id: selectedGangId || "mock-gip-id",
                identidad: {
                  nombre: nombre || "Nueva Pandilla",
                  alias: aliasConocidos ? aliasConocidos.split(",").map((s: string) => s.trim()) : [],
                  simbolos: simbolosIdentificacion ? simbolosIdentificacion.split(",").map((s: string) => s.trim()) : []
                },
                estadoInteligencia: (estatus === "Activa" ? "vigente" : estatus === "Desarticulada" ? "historico" : "validacion") as any,
                organizacion: {
                  nivel: peligrosidad || "Medio",
                  descripcion: modusOperandi || "Sin descripción de modus operandi"
                },
                integrantes: [],
                territorios: [],
                eventos: [],
                evidencias: [],
                indicadores: {
                  riesgo: peligrosidad === "Crítico" ? 95 : peligrosidad === "Alto" ? 75 : peligrosidad === "Medio" ? 45 : 20,
                  cohesion: 65,
                  expansion: 55
                },
                createdAt: new Date(),
                updatedAt: new Date()
              }}
              members={integrantes}
              candidates={candidates}
              ileMemories={ileMemories}
              evidences={evidences}
              onCertifyCandidate={handleCertifyCandidate}
              onRejectCandidate={handleRejectCandidate}
              onEdit={() => setActiveTab("registro")}
            />
          </div>
        )}

        {/* TAB 2: PANDILLA REGISTRY FORM */}
        {activeTab === "registro" && (
          <>
          {!selectedGangId && !organizationIsolatedPorts && <section className="rounded-lg border border-slate-700 p-4 space-y-2" aria-label="Custodia institucional de Pandillas">
            <label className="block text-sm text-slate-200">Custodia autorizada para la nueva pandilla
              <select value={newGangCustody} disabled={custodyLoading} onChange={event => setNewGangCustody(event.target.value)} className="block mt-2 bg-slate-950 border border-slate-700 rounded p-2">
                <option value="">Seleccione una custodia institucional</option>
                {writeCustodies.map(custody => <option key={custody.custodyProjectId} value={custody.custodyProjectId}>{custody.label}</option>)}
              </select>
            </label>
            <p role="status" className="text-xs text-slate-400">{custodyLoading ? 'Verificando custodias autorizadas…' : custodyUnavailable ? 'No fue posible verificar la sesión o el servicio de custodia.' : writeCustodies.length ? 'La autorización se revalida en el servidor al guardar.' : 'No hay custodias disponibles con READ y WRITE vigentes.'}</p>
          </section>}
          {organizationIsolatedPorts&&<DcahProvisionalSelector key={`${selectedGangId || 'new-gang'}:${territoryGeneration}`} gang={territoryGang} onRequestChange={setTerritoryRequest} />}
          <PandillasInfluenceColonySelector key={`${selectedGangId||'new'}:${writeProjectId||''}:${territoryGeneration}`} gangId={selectedGangId||undefined} projectId={writeProjectId||undefined} currentLabel={zonaInfluencia} currentChoice={selectedMasterGang?.inegiInfluenceSelection} value={registryInfluence} disabled={!legacyWriteEnabled} onChange={(choice,label)=>{setRegistryInfluence(choice);setZonaInfluencia(label);setColoniasAsociadas(label);}}/>
          <fieldset disabled={!legacyWriteEnabled} className="contents">
          <div className="bg-slate-900/30 border border-slate-800 rounded-2xl p-6 shadow-xl space-y-6">
            <div className="border-b border-slate-800 pb-3">
              <h2 className="text-lg font-bold text-slate-200 flex items-center gap-2">
                <span>📝</span> Captura General de Pandilla o Clica Criminal
              </h2>
              <p className="text-xs text-slate-400 mt-1">Declare los datos identitarios generales y parámetros delictivos observados en campo.</p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
              {/* COLUMN Left (6 cols) */}
              <div className="md:col-span-6 space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider block">Nombre Oficial de la Pandilla</label>
                    <input
                      type="text"
                      value={nombre}
                      onChange={e => setNombre(e.target.value)}
                      placeholder="Ej. Mara Salvatrucha 13, Los de la Catorce..."
                      className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3.5 py-2 text-xs text-slate-200 focus:outline-none focus:border-sky-500 transition-colors"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider block">Alias conocidos</label>
                    <input
                      type="text"
                      value={aliasConocidos}
                      onChange={e => setAliasConocidos(e.target.value)}
                      placeholder="Ej. MS-13, Los Monstruos..."
                      className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3.5 py-2 text-xs text-slate-200 focus:outline-none focus:border-sky-500 transition-colors"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider block">Estatus de la Pandilla</label>
                    <select
                      value={estatus ?? ""}
                      onChange={e => setEstatus(e.target.value ? e.target.value as GangEntity["estatus"] : undefined)}
                      className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3.5 py-2 text-xs text-slate-200 focus:outline-none focus:border-sky-500 transition-colors"
                    >
                      <option value="">No determinado</option>
                      <option value="Activa">Activa (Operación Territorial)</option>
                      <option value="Inactiva">Inactiva</option>
                      <option value="En observación">En observación táctica</option>
                      <option value="Desarticulada">Desarticulada (Detención del liderazgo)</option>
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider block">Nivel de Peligrosidad</label>
                    <select
                      value={peligrosidad ?? ""}
                      onChange={e => setPeligrosidad(e.target.value ? e.target.value as GangEntity["peligrosidad"] : undefined)}
                      className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3.5 py-2 text-xs text-slate-200 focus:outline-none focus:border-sky-500 transition-colors"
                    >
                      <option value="">No evaluado</option>
                      <option value="Bajo">Bajo</option>
                      <option value="Medio">Medio</option>
                      <option value="Alto">Alto (Fricción armada constante)</option>
                      <option value="Crítico">Crítico (Uso de armas de alto calibre / nexos cárteles)</option>
                    </select>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider block">Zona Principal de Influencia</label>
                  <input
                    type="text"
                    value={zonaInfluencia}
                    readOnly={!!selectedGangId} title={selectedGangId?'Seleccione la colonia INEGI desde Editar pandilla, en el Panel Ejecutivo.':undefined} onChange={e => setZonaInfluencia(e.target.value)}
                    placeholder="Ej. Sector Oriente, Valle de los Cactus..."
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3.5 py-2 text-xs text-slate-200 focus:outline-none focus:border-sky-500 transition-colors"
                  />
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider block">Colonias Asociadas</label>
                    <input
                      type="text"
                      value={coloniasAsociadas}
                      onChange={e => setColoniasAsociadas(e.target.value)}
                      placeholder="Colonia 1, Colonia 2, etc."
                      className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3.5 py-2 text-xs text-slate-200 focus:outline-none"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider block">Municipios Asociados</label>
                    <input
                      type="text"
                      value={municipiosAsociados}
                      onChange={e => setMunicipiosAsociados(e.target.value)}
                      placeholder="Aguascalientes, Jesús María, etc."
                      className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3.5 py-2 text-xs text-slate-200 focus:outline-none"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider block">Modus Operandi Predominante</label>
                  <textarea
                    value={modusOperandi}
                    onChange={e => setModusOperandi(e.target.value)}
                    placeholder="Detalle de actividades, horarios, tácticas de cobro, despliegues..."
                    rows={4}
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg p-3 text-xs text-slate-200 focus:outline-none"
                  />
                </div>
              </div>

              {/* COLUMN Right (6 cols) */}
              <div className="md:col-span-6 space-y-4">
                <div className="space-y-1.5">
                  <label className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider block">Ilícitos a los que se dedica (Checklist)</label>
                  <div className="grid grid-cols-2 gap-2 bg-slate-950/60 p-4 rounded-xl border border-slate-800/80">
                    {["Narcomenudeo", "Robo", "Extorsión", "Homicidio", "Lesiones", "Daño en las cosas", "Vandalismo"].map(ili => {
                      const active = ilicitos?.includes(ili as any);
                      return (
                        <label key={ili} className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={active}
                            onChange={() => {
                              if (active) {
                                setIlicitos(ilicitos?.filter(i => i !== ili) as any);
                              } else {
                                setIlicitos([...(ilicitos || []), ili as any]);
                              }
                            }}
                            className="rounded bg-slate-900 border-slate-800 text-sky-500 focus:ring-0 focus:ring-offset-0"
                          />
                          {ili}
                        </label>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider block">Drogas consumidas por sus integrantes</label>
                  <div className="grid grid-cols-2 gap-2 bg-slate-950/60 p-4 rounded-xl border border-slate-800/80">
                    {["Cannabis", "Cocaína", "Cristal", "Fentanilo", "Inhalantes", "Pastillas Psicotrópicas"].map(dg => {
                      const active = drogasConsumidas.includes(dg);
                      return (
                        <label key={dg} className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={active}
                            onChange={() => {
                              if (active) {
                                setDrogasConsumidas(drogasConsumidas.filter(d => d !== dg));
                              } else {
                                setDrogasConsumidas([...drogasConsumidas, dg]);
                              }
                            }}
                            className="rounded bg-slate-900 border-slate-800 text-sky-500 focus:ring-0 focus:ring-offset-0"
                          />
                          {dg}
                        </label>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider block">Grafitis o Símbolos de identificación territorial</label>
                  <input
                    type="text"
                    value={simbolosIdentificacion}
                    onChange={e => setSimbolosIdentificacion(e.target.value)}
                    placeholder="Ej. Trazos numéricos de '13', aerosol color negro, coronas de 5 puntas..."
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3.5 py-2 text-xs text-slate-200 focus:outline-none focus:border-sky-500"
                  />
                </div>

                <div>
                  <PandillasGangImageGallery key={`${selectedGangId}:registration-group`} gangId={selectedGangId} kind="GROUP" onBusy={setGroupImagesBusy} enabled={!!legacyWriteEnabled&&!savingGang} {...(!selectedGangId||pendingGroupImages.length?{draftFiles:pendingGroupImages,onDraftFiles:setPendingGroupImages}:{})}/>
                  {groupImagesNotice&&<p role="status" className="text-sm text-amber-300">{groupImagesNotice}</p>}
                </div>

                {/* GALLERY OF MULTIPLE GRAFFITI / MESSAGE IMAGES */}
                <div className="bg-slate-950/40 p-4 rounded-xl border border-slate-800 space-y-3.5">
                  <p className="text-[10px] font-black text-sky-400 uppercase tracking-wider flex items-center gap-1.5">
                    <span>🖼️</span> Galería Fotográfica de Grafitis y Mensajes delictivos
                  </p>
                  
                  {/* Adder Sub-form */}
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end bg-slate-900/40 p-3 rounded-lg border border-slate-800/80">
                    <div className="sm:col-span-4 space-y-1">
                      <label className="text-[8px] font-bold text-slate-400 uppercase">Clasificación / Tipo</label>
                      <select
                        value={newGraffitiType ?? ""}
                        onChange={e => setNewGraffitiType(e.target.value ? e.target.value as GraffitiImage["tipo"] : undefined)}
                        className="w-full bg-slate-950 border border-slate-800 rounded px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none"
                      >
                        <option value="">No clasificado</option>
                        <option value="Identidad">Identidad / Marca de Clica</option>
                        <option value="Advertencia">Mensaje de Advertencia / Rivalidad</option>
                        <option value="Frontera">Límite Territorial / Frontera</option>
                        <option value="Punto de venta">Punto de Venta de Droga</option>
                        <option value="Otro">Otro / Mensaje Codificado</option>
                      </select>
                    </div>
                    <div className="sm:col-span-5 space-y-1">
                      <label className="text-[8px] font-bold text-slate-400 uppercase">Descripción / Referencia</label>
                      <input
                        type="text"
                        placeholder="Ej. Muro col. Solidaridad"
                        value={newGraffitiDesc}
                        onChange={e => setNewGraffitiDesc(e.target.value)}
                        className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none"
                      />
                    </div>
                    <div className="sm:col-span-3">
                      <label className="w-full py-2 rounded bg-sky-500 hover:bg-sky-400 text-slate-950 font-black text-[10px] uppercase text-center block cursor-pointer transition-all shadow-md">
                        📸 SUBIR IMAGEN
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={handleUploadGraffitiImage}
                        />
                      </label>
                    </div>
                  </div>

                  {/* List / Grid of Loaded Images */}
                  <div className="grid grid-cols-2 gap-3 max-h-[220px] overflow-y-auto pr-1">
                    {imagenesGrafiti.map((img) => (
                      <div key={img.id} className="relative rounded-lg border border-slate-800 bg-slate-900/50 p-2 group flex flex-col justify-between">
                        <div className="relative w-full h-24 rounded bg-slate-950 border border-slate-850 overflow-hidden">
                          <img src={img.url} className="w-full h-full object-cover" alt="Graffiti / Marca" />
                          <span className="absolute top-1 left-1 px-1.5 py-0.5 rounded text-[8px] font-black uppercase bg-slate-950/90 text-sky-400 border border-slate-800">
                            {img.tipo}
                          </span>
                          <button
                            type="button"
                            disabled={!administrativeDeletionEnabled} onClick={() => administrativeDeletionEnabled && setImagenesGrafiti(imagenesGrafiti.filter(x => x.id !== img.id))}
                            className="absolute top-1 right-1 bg-red-950/90 hover:bg-red-900/90 border border-red-950 text-[8px] font-black text-red-400 px-1.5 py-0.5 rounded transition-colors"
                          >
                            Eliminar
                          </button>
                        </div>
                        <p className="text-[10px] font-bold text-slate-300 mt-1.5 truncate uppercase">
                          {img.descripcion}
                        </p>
                        <p className="text-[8px] text-slate-500 font-mono text-right mt-0.5">
                          Reg: {img.fechaRegistro}
                        </p>
                      </div>
                    ))}
                    {imagenesGrafiti.length === 0 && (
                      <div className="col-span-2 text-center py-6 text-[10px] text-slate-500 italic border border-dashed border-slate-805/80 rounded-lg">
                        Sin imágenes de grafitis o marcas cargadas.
                      </div>
                    )}
                  </div>
                </div>


              </div>
            </div>
          </div>
          </fieldset>
          </>
        )}

        {/* TAB 3: MEMBER DOSSIER */}
        {pendingUploadTarget&&<section role="status" className="rounded border border-amber-600 p-3 text-sm">La ficha está guardada. Hay archivos pendientes.
          <button aria-busy={!!(savingMember)} type="button" disabled={savingMember} onClick={async()=>{setSavingMember(true);try{await flushMemberFiles(pendingUploadTarget.gangId,pendingUploadTarget.member,pendingMemberFiles);alert('Archivos guardados.');}catch(error){alert(error instanceof Error?error.message:'Carga no confirmada.');}finally{setSavingMember(false);}}}>Reintentar archivos pendientes</button>
        </section>}
        {activeTab === "locations" && <section className="space-y-4 rounded-xl border border-slate-700 p-4">
          <h2 className="text-xl font-bold">Zonas y reunión de la pandilla</h2>
          <p>Seleccione la colonia de influencia y coloque los dos pines dentro de ella. Cada radio es de 500 metros; los centros pueden coincidir.</p>
          <PandillasInfluenceColonySelector gangId={selectedGangId||undefined} projectId={writeProjectId||undefined} currentLabel={zonaInfluencia} currentChoice={selectedMasterGang?.inegiInfluenceSelection} value={registryInfluence} disabled={!legacyWriteEnabled||savingModule||savingGang} onChange={(choice,label)=>{setRegistryInfluence(choice);setZonaInfluencia(label);setColoniasAsociadas(label);}}/>
          <ExecutivePinEditor gang={{...selectedMasterGang,id:selectedGangId||undefined,projectId:writeProjectId||undefined,nombre,zonaInfluencia,integrantes,geometrias}} choice={registryInfluence} disabled={!legacyWriteEnabled||savingModule||savingGang} onChange={next=>{setGeometrias(next.geometrias??[]);if(selectedGangId)setGeneralGangDraft(next);}}/>
          <p className="text-sm text-slate-300">Use Guardar cambios en la nube para confirmar las ubicaciones antes de generar la Ficha Ejecutiva.</p>
        </section>}
        {activeTab === "integrantes" && (
          <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-6">
            <details className="lg:col-span-12 bg-slate-900/30 border border-slate-800 rounded-2xl p-4 space-y-2">
              <summary className="text-sm font-bold text-slate-200 cursor-pointer">IMPORTAR DOSSIER INSTITUCIONAL</summary>
              <label className="block text-sm text-slate-300">Seleccionar archivo JSON (máximo 900 KB)
                <input ref={dossierFileInput} type="file" accept=".json,application/json" disabled={!legacyWriteEnabled || dossierBusy}
                  onChange={event => { void selectDossierFile(event.target.files?.[0]); }} className="block mt-2" />
              </label>
              {dossierFile && <p className="text-xs text-slate-300">{dossierFile.name} · {dossierFile.size} bytes</p>}
              {dossierPayload && <p className="text-xs text-slate-300">Pandilla declarada: {dossierPayload.targetGangName} · Registros: {dossierPayload.members.length}</p>}
              <button type="button" disabled={!dossierTarget || (!dossierPayload && !r3Payload) || dossierBusy}
                onClick={previewInstitutionalDossier}
                className="px-4 py-2 rounded-lg bg-slate-800 text-slate-200 disabled:opacity-40">
                PREVISUALIZAR IMPORTACIÓN
              </button>
              <button type="button" disabled={!dossierCanApply || dossierBusy}
                onClick={() => { void (r3Payload ? applyInstitutionalR3() : applyInstitutionalDossier()); }}
                className="ml-2 px-4 py-2 rounded-lg bg-indigo-800 text-white disabled:opacity-40">CONFIRMAR E IMPORTAR</button>
              <p className="text-xs text-slate-400">{legacyWriteEnabled ? 'Seleccione una pandilla existente de este expediente. Solo importación textual; fotografías deshabilitadas.' : PANDILLAS_LEGACY_EDIT_MESSAGE}</p>
              <p role="status" className="text-sm text-slate-200">{dossierBusy ? 'IMPORTACIÓN EN CURSO' : dossierStatus}</p>
              {dossierError && <p role="alert" className="text-sm text-red-300">{dossierError}</p>}
              {r3Payload && <p className="text-xs text-slate-300">R3 UPDATE_ONLY · Pandilla: {r3Payload.targetGangName} · Registros: {r3Payload.membersUpdate.length}</p>}
              {r3Review && <div className="text-sm text-slate-200 space-y-1">
                <p>UPDATE_FIELDS: {r3Review.preview.summary.UPDATE_FIELDS} · NO_CHANGE_FIELDS: {r3Review.preview.summary.NO_CHANGE_FIELDS} · CONFLICTS: {r3Review.preview.summary.CONFLICTS}</p>
                <p>MEMBERS_TOUCHED: {r3Review.preview.summary.MEMBERS_TOUCHED} · GANG_FIELDS_TOUCHED: {r3Review.preview.summary.GANG_FIELDS_TOUCHED}</p>
                {r3Review.preview.conflicts.map((conflict, index) => <p key={index} role="alert">{conflict}</p>)}
                <div className="overflow-x-auto"><table className="w-full text-xs text-left">
                  <thead><tr><th>Ámbito</th><th>Nombre</th><th>Campo</th><th>Valor actual</th><th>Valor propuesto</th><th>Acción</th></tr></thead>
                  <tbody>{r3Review.preview.fields.map((field, index) => <tr key={index}>
                    <td>{field.scope}</td><td>{field.memberName ?? '—'}</td><td>{field.field}</td>
                    <td className="whitespace-pre-wrap">{JSON.stringify(field.currentValue) ?? '—'}</td>
                    <td className="whitespace-pre-wrap">{JSON.stringify(field.proposedValue) ?? '—'}</td><td>{field.classification}</td>
                  </tr>)}</tbody>
                </table></div>
              </div>}
              {dossierReview && (
                <div role="status" className="text-sm text-slate-200 space-y-1">
                  <p>Pandilla objetivo: {dossierReview.preview.targetGang}</p>
                  <p>Integrantes actuales: {dossierReview.preview.existingMemberCount}</p>
                  <p>ADD: {dossierReview.preview.summary.ADD} · UPDATE: {dossierReview.preview.summary.UPDATE} · NO_CHANGE: {dossierReview.preview.summary.NO_CHANGE} · CONFLICT: {dossierReview.preview.summary.CONFLICT}</p>
                  <div className="overflow-x-auto"><table className="w-full text-xs text-left">
                    <thead><tr><th>Nombre</th><th>Acción</th><th>Campos involucrados</th><th>Detalle de conflicto</th></tr></thead>
                    <tbody>{dossierReview.preview.entries.map((entry, index) => <tr key={index}>
                      <td>{entry.nombre}</td><td>{entry.action}</td><td>{entry.changedFields.join(', ') || '—'}</td>
                      <td>{entry.action === 'CONFLICT' ? dossierReview.preview.conflicts.join('; ') : '—'}</td>
                    </tr>)}</tbody>
                  </table></div>
                </div>
              )}
            </details>
            {/* Consultation and existing form opened on demand. */}
            <div className="lg:col-span-6 bg-slate-900/30 border border-slate-800 rounded-2xl p-6 shadow-xl space-y-4">
              <p className="text-xs text-amber-300">Al terminar de editar, pulse Guardar cambios en la nube al final del módulo. El botón incluye la ficha abierta del integrante. Espere la confirmación antes de salir.</p>
              <details className="rounded-lg border border-slate-800 p-3 text-sm">
                <summary className="cursor-pointer text-slate-400">Herramientas de diagnóstico y autorización</summary>
                <div className="mt-3 space-y-3 break-words [&_pre]:whitespace-pre-wrap [&_pre]:break-words">
              <button type="button" disabled={!domicilePreviewEnabled} onClick={() => {
                if (!domicilePreviewEnabled) return;
                setPreviewGeneration(value => value + 1); setPreviewOpenScope(previewScope);
              }}>PREVISUALIZAR DOMICILIO — SIN GUARDAR</button>
              {domicilePreviewEnabled && previewOpenScope === previewScope && <section aria-label="Previsualización provisional del domicilio">
                <p>Modo de previsualización. Los datos no se guardarán.</p>
                <DossierAddressEditor nominalMunicipalities={INEGI_MUNICIPALITY_OPTIONS} key={`${previewScope}:${previewGeneration}`} scope="" captureOnly mapsReady={isLoaded} projectId={selectedMasterGang!.projectId} gangId={selectedGangId} />
                <button type="button" onClick={() => setPreviewOpenScope(null)}>CERRAR Y DESCARTAR PREVISUALIZACIÓN</button>
              </section>}
              {consultation.selected && <section aria-label="Resolución institucional de identidad R4">
                <button type="button" disabled={!r4ResolutionEnabled||identityStatus==='PENDING'} onClick={resolveSelectedR4Identity}>VERIFICAR IDENTIDAD R4</button>
                <p role="status">{r4ResolutionMessage}</p>
              </section>}
              <p className="text-xs text-slate-400" role="status">SELECTION_DIAGNOSTIC: {masterSelection.diagnostic}</p>
              {process.env.NODE_ENV === 'development' && !organizationIsolatedPorts && <section aria-label="Diagnóstico temporal P27">
                <button aria-busy={!!(p27Pending)} type="button" disabled={p27Pending || !selectedMasterGang || !username} onClick={() => void runP27Diagnostic()}>DIAGNÓSTICO TEMPORAL P27 (SOLO LECTURA)</button>
                <button aria-busy={!!(p27Pending)} type="button" disabled={p27Pending || !selectedMasterGang || !username} onClick={() => void runP27Diagnostic(true)}>DESCARGAR ANEXO TÉCNICO CAT148 (SOLO LECTURA)</button>
                <pre role="status">{p27Pending ? 'DIAGNÓSTICO EN CURSO' : p27Result}</pre>
              </section>}
              {process.env.NODE_ENV === 'development' && !organizationIsolatedPorts && masterSelection.reference?.() && <section aria-label="Ayuda administrativa WRITE local">
                <button type="button" className="rounded bg-sky-600 px-4 py-3 font-bold text-white disabled:opacity-50" disabled={masterSelection.captureStatus!=='INACTIVE'} onClick={()=>{
                  const reference=masterSelection.reference?.();if(!reference)return;
                  window.open('/pandillas/administracion-write#'+assistanceFragment({selection:{contextId:reference.contextId,tabId:reference.tabId,selectionRevision:reference.selectionRevision}}),'_blank','noopener,noreferrer');
                }}>ABRIR AYUDA LOCAL DE AUTORIZACIÓN WRITE</button>
                <p className="text-xs text-slate-400">Abre los pasos administrativos en otra pestaña; no concede permisos ni guarda integrantes.</p>
                {masterSelection.captureStatus!=='INACTIVE'&&<p>Esta selección ya tuvo una solicitud. Recarga Pandillas solo si no hay cambios sin guardar.</p>}
              </section>}
              {!memberWriteEnabled && <section aria-label="Solicitud administrativa de autorización">
                <button type="button" disabled={!masterSelection.captureReady} onClick={() => void masterSelection.capture()}>SOLICITAR AUTORIZACIÓN WRITE</button>
                <p role="status">{masterSelection.captureStatus === 'WRITE_ADMIN_BLOCKED' ? 'Capacidad administrativa no disponible.' : masterSelection.captureStatus === 'PROPOSED' ? 'Solicitud preparada. No concede permisos ni habilita el registro.' : masterSelection.captureStatus === 'PENDING' ? 'Solicitando preparación administrativa…' : masterSelection.captureStatus !== 'INACTIVE' ? 'Solicitud no disponible para esta selección.' : 'La aprobación y ejecución requieren un procedimiento administrativo independiente.'}</p>
              </section>}
                </div>
              </details>
              {consultedIndex>=0&&selectedMasterGang&&!consultation.formOpen&&<MemberTransferControl key={`${selectedGangId}:${consultedIndex}`} source={selectedMasterGang} member={integrantes[consultedIndex]} gangs={storedGangs} enabled={!!memberWriteEnabled&&!memberDraftDirty&&!generalGangDraft&&!informationReservationDirty&&!organizationIsolatedPorts} onTransferred={async()=>{changeConsultation('CLEAR');handleResetForm();await loadSavedGangs();setActiveTab('dashboard');}}/>}
              <MemberDossierPanel formOpen={consultation.formOpen && memberWriteEnabled} registerDisabled={!memberWriteEnabled} gallery={consultedIndex>=0&&selectedGangId?<MemberImageGallery gangId={selectedGangId} member={integrantes[consultedIndex]} enabled={memberWriteEnabled} readOnly={!memberWriteEnabled}/>:null} writeDiagnostic={memberWriteDiagnosticCode} writeReason={writeAuthorization?.key===writeScopeKey && writeAuthorization.allowed===false && !writeAuthorization.checkFailed ? writeAuthorization.code ?? 'WRITE_REASON_UNKNOWN' : undefined} view={consultedView} onWord={exportConsultedMember} onClear={() => changeConsultation('CLEAR')}
                onRegister={() => { if (!memberWriteEnabled) return; if(memberDraftDirty){alert('Guarde o cancele la ficha abierta antes de registrar otro integrante.');return;} masterSelection.resume(); setEditingMemberIndex(null); setTempMember({}); setTempGeoLat(''); setTempGeoLng('');setPendingMemberFiles({}); changeConsultation('REGISTER'); }}>
              <div className="border-b border-slate-800 pb-2">
                <h3 className="text-sm font-black text-slate-200 uppercase tracking-wide">
                  {editingMemberIndex !== null ? "✏️ Editar Integrante del Dossier" : "➕ Registrar Nuevo Integrante en Dossier"}
                </h3>
              </div>

              <div className="space-y-3.5">
                {/* CORE INDIVIDUAL DATA WITH PHOTOGRAPHY */}
                <div className="flex min-w-0 flex-col gap-4 bg-slate-950/40 p-4 rounded-xl border border-slate-800">
                  <MemberPhotoInput key={String(editingMemberIndex??'new')} disabled={savingMember||!memberWriteEnabled}
                    savedUrl={editingMemberIndex===null?undefined:dossierPhotos[editingMemberIndex]?.frontUrl??dossierPhotos[editingMemberIndex]?.primary?.derivedUrl??integrantes[editingMemberIndex]?.fotografiaUrl}
                    pending={pendingMemberFiles.MEMBER_FRONT?.at(-1)?.file}
                    onSelect={file=>setPendingMemberFiles(previous=>{const next={...previous};if(file)next.MEMBER_FRONT=[{file}];else delete next.MEMBER_FRONT;return next;})}/>
                  <div className="min-w-0 w-full space-y-3">
                    <div className="space-y-1">
                      <label htmlFor="pandillas-member-name" className="block text-xs font-bold text-slate-300 uppercase">Nombre Completo</label>
                      <input
                        type="text"
                        id="pandillas-member-name"
                        placeholder="Nombre completo"
                        value={tempMember.nombre}
                        onChange={e => patchMemberDraft({ nombre: e.target.value })}
                        className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[9px] font-bold text-slate-400 uppercase">Alias / Apodo</label>
                      <input
                        type="text"
                        placeholder="Ej. El Charly"
                        value={tempMember.alias}
                        onChange={e => patchMemberDraft({ alias: e.target.value })}
                        className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none"
                      />
                    </div>
                  </div>
                </div>

                {editingMemberIndex===null&&<MemberNameMatchPicker name={tempMember.nombre??''} gangId={selectedGangId} selected={tempMember.requestedExistingMember} disabled={!memberWriteEnabled||savingMember||savingGang} onPendingChange={setMemberNameReviewPending} onClearSelection={()=>{setTempMember({nombre:tempMember.nombre});setTempGeoLat('');setTempGeoLng('');}} onSelect={(member,source,match)=>{setSelectedExistingMemberships({key:source.sourceGangId+':'+source.memberFingerprint,rows:member.gangMemberships??match.memberships.map(row=>({...row,projectId:storedGangs.find(gang=>gang.id===row.gangId)?.projectId??''}))});setTempMember(selectedExistingMemberDraft(member,source));setTempGeoLat(member.georreferencia?.lat===undefined?'':String(member.georreferencia.lat));setTempGeoLng(member.georreferencia?.lng===undefined?'':String(member.georreferencia.lng));}}/>}

                <div className="grid grid-cols-3 gap-2">
                  <div className="space-y-1">
                    <label className="text-[9px] font-bold text-slate-400 uppercase">Sexo</label>
                    <select
                      value={tempMember.sexo ?? ""}
                      onChange={e => patchMemberDraft({ sexo: e.target.value ? e.target.value as GangMember["sexo"] : undefined })}
                      className="w-full bg-slate-950 border border-slate-800 rounded px-2 py-1.5 text-xs text-slate-200"
                    >
                      <option value="">No registrado</option>
                      <option value="Masculino">Masculino</option>
                      <option value="Femenino">Femenino</option>
                      <option value="Otro">Otro</option>
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="pandillas-member-birthdate" className="text-[9px] font-bold text-slate-400 uppercase">Fecha de nacimiento</label>
                    <input
                      id="pandillas-member-birthdate"
                      type="date"
                      aria-label="Fecha de nacimiento"
                      value={tempMember.fechaNacimiento ?? ""}
                      max={new Date().toISOString().slice(0, 10)}
                      onChange={e => patchMemberDraft({ fechaNacimiento: e.target.value })}
                      className="w-full bg-slate-950 border border-slate-800 rounded px-2 py-1.5 text-xs text-slate-200"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[9px] font-bold text-slate-400 uppercase">Edad</label>
                    <input
                      type="text"
                      placeholder="Ej. 21"
                      value={tempMember.edad}
                      onChange={e => patchMemberDraft({ edad: e.target.value })}
                      className="w-full bg-slate-950 border border-slate-800 rounded px-2 py-1.5 text-xs text-slate-200"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[9px] font-bold text-slate-400 uppercase">Estatus / Jerarquía</label>
                    <select
                      value={tempMember.estatusPandilla ?? ""}
                      onChange={e => patchMemberDraft({ estatusPandilla: e.target.value ? e.target.value as GangMember["estatusPandilla"] : undefined })}
                      className="w-full bg-slate-950 border border-slate-800 rounded px-2.5 py-1.5 text-xs text-slate-200"
                    >
                      <option value="">No registrado</option>
                      {tempMember.estatusPandilla && !GANG_ROLE_OPTIONS.includes(tempMember.estatusPandilla) && <option value={tempMember.estatusPandilla}>{tempMember.estatusPandilla}</option>}
                      {GANG_ROLE_OPTIONS.map(status => <option key={status} value={status}>{status}</option>)}
                    </select>
                    {tempMember.estatusPandilla === "Otro" && <label className="block text-xs text-slate-300">Función registrada<input value={tempMember.rol || ""} onChange={e => patchMemberDraft({ rol: e.target.value })} className="w-full bg-slate-950 border border-slate-800 rounded px-2 py-1.5" /></label>}
                  </div>
                </div>

                <MemberGangLinksEditor key={`member-links:${selectedGangId}:${editingMemberIndex??'new'}`} member={tempMember} gangId={selectedGangId} gangs={storedGangs} existingMemberships={tempMember.requestedExistingMember&&selectedExistingMemberships?.key===tempMember.requestedExistingMember.sourceGangId+':'+tempMember.requestedExistingMember.memberFingerprint?selectedExistingMemberships.rows:undefined} disabled={!memberWriteEnabled||savingMember||savingGang||savingModule} onChange={rows=>patchMemberDraft({requestedGangMemberships:rows})} onPendingChange={setMemberLinkPending}/>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-[9px] font-bold text-slate-400 uppercase">CURP (Opcional)</label>
                    <input
                      type="text"
                      placeholder="CURP (18 dígitos)"
                      value={tempMember.curp}
                      onChange={e => patchMemberDraft({ curp: e.target.value })}
                      className="w-full bg-slate-950 border border-slate-800 rounded px-2.5 py-1.5 text-xs text-slate-200"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[9px] font-bold text-slate-400 uppercase">Teléfono (Opcional)</label>
                    <input
                      type="text"
                      placeholder="Ej. 4491234567"
                      value={tempMember.telefono}
                      onChange={e => patchMemberDraft({ telefono: e.target.value })}
                      className="w-full bg-slate-950 border border-slate-800 rounded px-2.5 py-1.5 text-xs text-slate-200"
                    />
                  </div>
                </div>

                <MemberAddressesEditor key={`member-addresses:${username}:${selectedGangId}:${editingMemberIndex??'new'}`} member={tempMember} gangId={selectedGangId} projectId={writeProjectId||undefined} mapsReady={isLoaded} disabled={savingMember} onValidityChange={setMemberAddressesValid} onChange={patch=>{
                  setTempMember(previous=>({...previous,...patch}));
                  setTempGeoLat(patch.georreferencia?.lat===undefined?'':String(patch.georreferencia.lat));
                  setTempGeoLng(patch.georreferencia?.lng===undefined?'':String(patch.georreferencia.lng));
                }}/>
                <section className="space-y-2 rounded-xl border border-slate-700 p-4" aria-label="Clasificación Blanco Prioritario">
                  <label className="text-sm font-bold"><input type="checkbox" checked={tempMember.blancoPrioritario??false} onChange={event=>patchMemberDraft({blancoPrioritario:event.target.checked})}/> Blanco Prioritario</label>
                  {tempMember.blancoPrioritario&&<>
                    <label className="block text-xs">Motivo obligatorio<textarea className="block w-full rounded border border-slate-700 bg-slate-950 p-2" value={tempMember.motivoBlancoPrioritario||''} onChange={event=>patchMemberDraft({motivoBlancoPrioritario:event.target.value})}/></label>
                    <label className="block text-xs">Otra clasificación o función (o indique Sin otra clasificación registrada)<input className="block w-full rounded border border-slate-700 bg-slate-950 p-2" value={tempMember.otraClasificacionPrioritaria||''} onChange={event=>patchMemberDraft({otraClasificacionPrioritaria:event.target.value})}/></label>
                  </>}
                </section>

                {/* CRIMINOLOGICAL INFORMATION */}
                <div className="bg-slate-950/40 p-4 rounded-xl border border-slate-800 space-y-3">
                  <p className="text-[10px] font-black text-sky-400 uppercase tracking-wider">⚖️ Información Criminológica & Penal</p>

                  <div className="grid grid-cols-2 gap-2">
                    <div className="space-y-1">
                      <label className="text-[8px] font-bold text-slate-400 uppercase">Nivel de Violencia</label>
                      <select
                        value={tempMember.nivelViolencia ?? ""}
                        onChange={e => patchMemberDraft({ nivelViolencia: e.target.value ? e.target.value as GangMember["nivelViolencia"] : undefined })}
                        className="w-full bg-slate-900 border border-slate-800 rounded px-2 py-1 text-xs text-slate-200"
                      >
                        <option value="">No evaluado</option>
                        <option value="Bajo">Bajo</option>
                        <option value="Medio">Medio</option>
                        <option value="Alto">Alto</option>
                      </select>
                    </div>
                    <div className="space-y-1">
                      <label className="text-[8px] font-bold text-slate-400 uppercase">Riesgo Criminógeno</label>
                      <select
                        value={tempMember.riesgoCriminogeno ?? ""}
                        onChange={e => patchMemberDraft({ riesgoCriminogeno: e.target.value ? e.target.value as GangMember["riesgoCriminogeno"] : undefined })}
                        className="w-full bg-slate-900 border border-slate-800 rounded px-2 py-1 text-xs text-slate-200"
                      >
                        <option value="">No evaluado</option>
                        <option value="Bajo">Bajo</option>
                        <option value="Medio">Medio</option>
                        <option value="Alto">Alto</option>
                        <option value="Crítico">Crítico</option>
                      </select>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <input
                      type="text"
                      placeholder="Antecedentes criminales genéricos"
                      value={tempMember.antecedentes}
                      onChange={e => patchMemberDraft({ antecedentes: e.target.value })}
                      className="w-full bg-slate-900 border border-slate-800 rounded px-2.5 py-1 text-xs text-slate-200"
                    />
                    <input
                      type="text"
                      placeholder="Detenciones previas e informes homologados (IPH)"
                      value={tempMember.detencionesPrevias}
                      onChange={e => patchMemberDraft({ detencionesPrevias: e.target.value })}
                      className="w-full bg-slate-900 border border-slate-800 rounded px-2.5 py-1 text-xs text-slate-200"
                    />
                    <input
                      type="text"
                      placeholder="Ingresos a centros de internamiento / reclusorios"
                      value={tempMember.ingresosCentrosInternamiento}
                      onChange={e => patchMemberDraft({ ingresosCentrosInternamiento: e.target.value })}
                      className="w-full bg-slate-900 border border-slate-800 rounded px-2.5 py-1 text-xs text-slate-200"
                    />
                    <input
                      type="text"
                      placeholder="Sustancias consumidas (Ej. Cristal, Solvente)"
                      value={tempMember.consumoDrogas}
                      onChange={e => patchMemberDraft({ consumoDrogas: e.target.value })}
                      className="w-full bg-slate-900 border border-slate-800 rounded px-2.5 py-1 text-xs text-slate-200"
                    />
                  </div>
                </div>

                {/* RASGOS Y OCUPACION */}
                <div className="grid grid-cols-2 gap-3 bg-slate-950/40 p-4 rounded-xl border border-slate-800">
                  <div className="space-y-2">
                    <p className="text-[10px] font-black text-sky-400 uppercase tracking-wider">🔍 Señas & Tatuajes</p>
                    <input
                      type="text"
                      placeholder="Tatuajes (brazo, cuello)"
                      value={tempMember.tatuajes}
                      onChange={e => patchMemberDraft({ tatuajes: e.target.value })}
                      className="w-full bg-slate-900 border border-slate-800 rounded px-2 py-1 text-xs text-slate-200"
                    />
                    <input
                      type="text"
                      placeholder="Cicatrices"
                      value={tempMember.cicatrices}
                      onChange={e => patchMemberDraft({ cicatrices: e.target.value })}
                      className="w-full bg-slate-900 border border-slate-800 rounded px-2 py-1 text-xs text-slate-200"
                    />
                    <input
                      type="text"
                      placeholder="Marcas distintivas"
                      value={tempMember.marcasDistintivas}
                      onChange={e => patchMemberDraft({ marcasDistintivas: e.target.value })}
                      className="w-full bg-slate-900 border border-slate-800 rounded px-2 py-1 text-xs text-slate-200"
                    />
                  </div>

                  <div className="space-y-2">
                    <p className="text-[10px] font-black text-sky-400 uppercase tracking-wider">💼 Ocupación</p>
                    <input
                      type="text"
                      placeholder="Lugar de trabajo"
                      value={tempMember.lugarTrabajo}
                      onChange={e => patchMemberDraft({ lugarTrabajo: e.target.value })}
                      className="w-full bg-slate-900 border border-slate-800 rounded px-2 py-1 text-xs text-slate-200"
                    />
                    <input
                      type="text"
                      placeholder="Actividad económica"
                      value={tempMember.actividadEconomica}
                      onChange={e => patchMemberDraft({ actividadEconomica: e.target.value })}
                      className="w-full bg-slate-900 border border-slate-800 rounded px-2 py-1 text-xs text-slate-200"
                    />
                    <input
                      type="text"
                      placeholder="Escuela"
                      value={tempMember.escuela}
                      onChange={e => patchMemberDraft({ escuela: e.target.value })}
                      className="w-full bg-slate-900 border border-slate-800 rounded px-2 py-1 text-xs text-slate-200"
                    />
                  </div>
                </div>

                <section aria-label="Datos complementarios del integrante" className="grid grid-cols-1 md:grid-cols-2 gap-3 rounded-xl border border-slate-800 p-4">
                  {([
                    ['señasParticulares','Señas particulares'],['complexion','Complexión'],['estatura','Estatura'],
                    ['vestimentaUsual','Vestimenta usual'],['telefonoRedes','Teléfono y redes'],['vehiculosAsociados','Vehículos asociados'],
                  ] as const).map(([field,label])=><label key={field} className="space-y-1 text-xs text-slate-300">{label}
                    <input aria-label={label} type="text" value={tempMember[field]??''} onChange={event=>patchMemberDraft({[field]:event.target.value})} className="block w-full rounded border border-slate-700 bg-slate-950 px-3 py-2"/>
                  </label>)}
                </section>
                {editingMemberIndex!==null&&integrantes[editingMemberIndex]&&selectedGangId
                  ?<MemberImageGallery key={`member-gallery:${selectedGangId}:${editingMemberIndex}`} gangId={selectedGangId} member={integrantes[editingMemberIndex]} enabled={memberWriteEnabled}/>
                  :<MemberDraftUploads files={pendingMemberFiles} onChange={setPendingMemberFiles} disabled={savingMember}/>}
                <div className="flex gap-2">
                  <button
                      onClick={() => { setEditingMemberIndex(null); changeConsultation("CLOSE"); }}
                      className="flex-1 py-2 rounded-lg border border-slate-800 text-xs font-bold text-slate-400 hover:bg-slate-900"
                    >
                      Cancelar
                    </button>

                </div>
                {organizationIsolatedPorts && <section aria-label="Guardado granular de integrante" className="mt-3 space-y-2">
                  <p className="text-xs text-amber-300">Los cambios provisionales y el guardado general de la pandilla son distintos de esta solicitud.</p>
                  <button type="button" disabled={!memberWriteEnabled||memberMutationState.state==='PENDING'} onClick={handleRequestMemberGranular}
                    className="rounded border border-sky-700 px-3 py-2 text-xs">Solicitar guardado de integrante</button>
                  {memberMutationState.state==='UNCERTAIN'&&<button type="button" onClick={()=>void memberMutationClient.reconcile()} className="ml-2 text-xs">Verificar resultado pendiente</button>}
                  <p role="status" className="text-xs">{memberMutationState.state==='CONFIRMED_SYNTHETIC'
                    ?'Confirmado en entorno de prueba; sin confirmación de guardado institucional.'
                    :`${memberMutationState.state}${memberMutationState.code?': '+memberMutationState.code:''}`}</p>
                </section>}
              </div>
              </MemberDossierPanel>
              {memberSheet&&consultation.selected&&memberSheet.gangId===selectedGangId&&<MemberSheetDialog key={memberSheet.gangId+memberSheet.memberKey} gangId={memberSheet.gangId} memberKey={memberSheet.memberKey} onClose={()=>setMemberSheet(null)}/>} 
            </div>

            {organization && organization.context === organizationScope && !organizationSelectionInvalid && organization.scope === consultationScope && user && activeTab === "integrantes" &&
              <TacticalOrganizationPdf snapshot={organization.snapshot} editingContext={organization.editingContext} recovery={organization.recovery}
                onDownloadPdf={organizationDocumentaryProvider&&organization.editingContext?async(snapshot,positions,context,signal)=>{
                  const scope=organization.context,selection=masterSelection.reference?.();
                  const current=()=>!signal.aborted&&organizationGuard.current===scope&&JSON.stringify(masterSelection.reference?.())===JSON.stringify(selection);
                  if(!selection||!current())throw Error('PDF_SELECTION_REJECTED');
                  const delivery=await organizationDocumentaryProvider(selection,{signal});if(!current())throw Error('PDF_CANCELLED');
                  const document=await prepareOrganizationDocument(snapshot,scope.integrantes,delivery,selection);if(!current())throw Error('PDF_CANCELLED');
                  await downloadDirectOrganizationPdf({document,context,positions,signal,isCurrent:current});
                }:undefined}
                onPositionsValidated={organizationSaveCycle.current ? positions => {
                  if (organizationGuard.current === organization.context && organizationSaveCycle.current === organizationViewerSaveCycle)
                    void organizationSaveCycle.current?.submit(positions);
                } : undefined}
                positionsActionLabel={organizationSaveCycle.current ? 'Solicitar guardado' : undefined}
                positionsActionPending={organization.saveStatus?.state === 'PENDING'} positionsActionStatus={organization.saveStatus}
                onClose={() => { organizationOpenIntent.current++; organizationRequest.current++; organizationSaveCycle.current?.cancel(); organizationSaveCycle.current = undefined;
                  organizationLoadAbort.current?.abort(); if(organizationOrdinaryMode)masterSelection.close(); setOrganization(null); setOrganizationLoading(false); }} />}
            {organizationOrdinaryMode && !masterSelection.reference?.() && <p role="status">Organigrama pendiente de selección autorizada: {masterSelection.diagnostic}. Al cerrar se requiere una selección nueva.</p>}
            {organization?.context === organizationScope && organization.loadState === 'UNAVAILABLE' &&
              <p role="status">No se pudo recuperar la distribución. No se habilita el guardado.</p>}
            {/* REGISTERED DOSSIER GRID (6 cols) */}
            <div className="lg:col-span-6 space-y-4 bg-slate-900/30 border border-slate-800 rounded-2xl p-6 shadow-xl">
              <CEIPOLButton disabled={!user || !consultationTarget} loading={organizationLoading} onClick={async () => {
                if(organizationSelectionWaiting.current)return;
                if(organizationOrdinaryMode&&!masterSelection.reference?.()){
                  const intent=++organizationOpenIntent.current;organizationSelectionWaiting.current=true;setOrganizationLoading(true);
                  masterSelection.resume();
                  let selected;
                  try{selected=await waitForOrganizationSelection(()=>masterSelection.reference?.(),()=>organizationOpenIntent.current===intent);}
                  finally{if(organizationOpenIntent.current===intent){organizationSelectionWaiting.current=false;setOrganizationLoading(false);}}
                  if(!selected||organizationOpenIntent.current!==intent)return;
                }
                const request = ++organizationRequest.current;
                const context = organizationGuard.current;
                organizationLoadAbort.current?.abort();
                organizationSaveCycle.current?.cancel(); organizationSaveCycle.current = undefined;
                const operationSelection = context.transport ? masterSelection.reference?.() : undefined;
                if (context.transport && !operationSelection) {setOrganization(null);setOrganizationLoading(false);if(organizationOrdinaryMode)masterSelection.resume();return;}
                const selectionGeneration = operationSelection?.generation ?? request;
                const loadAbort = new AbortController(); organizationLoadAbort.current = loadAbort;
                setOrganizationLoading(true);
                try {
                  // Resolve fresh signed PRIMARY capabilities before freezing the printable snapshot.
                  const evidence = await (organizationIsolatedPorts ? organizationIsolatedPorts.evidence : loadMasterOrganizationEvidence)(selectedGangId, integrantes,
                    {custodyProjectId: consultationTarget?.projectId || '', masterUpdatedAt: selectedGangVersion ?? -1}).catch(() => ({photos: [], bindings: undefined}));
                  if (organizationRequest.current !== request || organizationGuard.current !== context || context.invalid) return;
                  let snapshot: TacticalOrganizationSnapshot = createGangOrganizationSnapshot(consultationTarget?.nombre || nombre, integrantes,
                    evidence.photos.map(photo => photo.primary?.derivedUrl), undefined, evidence.bindings);
                  if(organizationIsolatedPorts){
                    const relationships=await organizationIsolatedPorts.relationships(selectedGangId,{custodyProjectId:context.custodyProjectId,masterUpdatedAt:selectedGangVersion ?? -1});
                    if(organizationRequest.current!==request||organizationGuard.current!==context||context.invalid)return;
                    const ids=new Set(snapshot.members.map(member=>member.id));
                    if(!Array.isArray(relationships)||relationships.length>1000||relationships.some(edge=>!edge||Object.keys(edge).sort().join(',')!=='evidenceReference,kind,sourceId,targetId'||!ids.has(edge.sourceId)||!ids.has(edge.targetId)||edge.sourceId===edge.targetId||!['SUBORDINACION_VERIFICADA','VINCULO_DOCUMENTADO'].includes(edge.kind)||typeof edge.evidenceReference!=='string'||!edge.evidenceReference.startsWith('synthetic-')))throw Error('ISOLATED_RELATIONSHIPS_REJECTED');
                    snapshot=Object.freeze({...snapshot,relationships:Object.freeze(relationships.map(edge=>Object.freeze({...edge})))});
                  }
                  const editingContext = organizationViewerEditingContext(snapshot, integrantes, evidence.bindings,
                    {gangId: selectedGangId, custodyProjectId: context.custodyProjectId, masterRevision: selectedGangVersion, generation: selectionGeneration});
                  if (editingContext) snapshot = Object.freeze({...snapshot, layoutScope: Object.freeze({gangId: editingContext.gangId, custodyProjectId: editingContext.custodyProjectId,
                    dossierVersion: editingContext.dossierVersion, selectionGeneration: editingContext.selectionGeneration})});
                  setOrganization({ scope: consultationScope, context, source: integrantes, snapshot, editingContext });
                  if (editingContext && context.loadProvider) {
                    try {
                      const delivery = await context.loadProvider(Object.freeze({gangId: editingContext.gangId, custodyProjectId: editingContext.custodyProjectId,
                        masterRevision: selectedGangVersion!, selectionGeneration,
                        memberIdentityIds: Object.freeze(editingContext.currentMembers.map(m => m.memberIdentityId!))}), {signal: loadAbort.signal});
                      if (loadAbort.signal.aborted || organizationRequest.current !== request || organizationGuard.current !== context) return;
                      const recovery = organizationViewerRecovery(snapshot, editingContext, delivery);
                      if(!delivery.outcome.ok || (delivery.outcome.result.status==='FOUND'&&!recovery)) {
                        setOrganization(previous=>previous?.context===context?{...previous,loadState:'UNAVAILABLE'}:previous); return;
                      }
                      if (delivery.outcome.ok === true && (recovery || delivery.outcome.result.status === 'ABSENT')) {
                        if (context.saveProvider) {
                          const lifecycle = {provider: context.saveProvider,
                          opening: Object.freeze({gangId: editingContext.gangId, custodyProjectId: editingContext.custodyProjectId, masterRevision: selectedGangVersion!,
                            selectionGeneration, memberIdentityIds: Object.freeze(editingContext.currentMembers.map(m => m.memberIdentityId!))}),
                          isCurrent: () => !loadAbort.signal.aborted && organizationRequest.current === request && organizationGuard.current === context,
                          operationId: () => globalThis.crypto.randomUUID(), status: (saveStatus: OrganizationSaveStatus) => {
                            if (!loadAbort.signal.aborted && organizationRequest.current === request && organizationGuard.current === context)
                              setOrganization(previous => previous?.context === context ? {...previous, saveStatus} : previous);
                          }};
                          organizationSaveCycle.current = recovery && delivery.validationContext
                            ? createOrganizationSaveCycle({...lifecycle, baseline: delivery.outcome.result, context: delivery.validationContext})
                            : delivery.outcome.result.status === 'ABSENT'
                              ? createDisconnectedOrganizationSaveCycle({...lifecycle, delivery}) : undefined;
                        }
                        setOrganization({scope: consultationScope, context, source: integrantes, snapshot, editingContext, recovery});
                      }
                    } catch {
                      if (!loadAbort.signal.aborted && organizationRequest.current === request && organizationGuard.current === context)
                        setOrganization({scope: consultationScope, context, source: integrantes, snapshot, editingContext, loadState: 'UNAVAILABLE'});
                    }
                  }
                } finally { if (organizationRequest.current === request) setOrganizationLoading(false); }
              }}>GENERAR ORGANIGRAMA DE LA PANDILLA</CEIPOLButton>
              <h3 className="text-sm font-black text-slate-200 uppercase tracking-wide border-b border-slate-800 pb-2">
                📋 Dossier Criminal de la Pandilla ({integrantes.length} integrantes)
              </h3>

              {integrantes.length === 0 ? (
                <div className="text-center py-12 text-xs text-slate-500 italic">
                  No hay integrantes capturados aún. Regístrelos en el panel de la izquierda.
                </div>
              ) : (
                <div className="space-y-4 max-h-[620px] overflow-y-auto pr-2">
                  {integrantes.map((m, idx) => (
                    <div
                      key={idx}
                      className="p-4 rounded-xl border border-slate-800 bg-slate-950/40 relative flex gap-4 hover:border-slate-700 transition-colors"
                    >
                      {/* Avatar Photo */}
                      <div className="w-16 h-16 rounded-lg bg-slate-900 border border-slate-800 overflow-hidden flex items-center justify-center flex-shrink-0 relative">
                        <DossierPrimaryPhoto primaryUrl={dossierPhotos[idx]?.frontUrl??dossierPhotos[idx]?.primary?.derivedUrl} legacyUrl={m.fotografiaUrl} sex={m.sexo} alt={m.alias || m.nombre} />
                        {/* Peligrosidad badge overlay */}
                        <div className="absolute bottom-0 inset-x-0 text-center bg-slate-950/80 text-[8px] font-black text-sky-400">
                          {m.peligrosidadCalculada}%
                        </div>
                      </div>

                      <div className="space-y-1.5 flex-1 min-w-0">
                        <div className="flex items-center gap-2 justify-between">
                          <h4 className="text-xs font-extrabold text-slate-200 truncate uppercase">
                            {m.alias ? `"${m.alias}"` : "Sin alias"}
                          </h4>
                          <span className="px-2 py-0.5 rounded bg-sky-950/60 border border-sky-900/40 text-[9px] text-sky-400 font-extrabold uppercase">
                            {m.estatusPandilla==='Otro'?m.rol:m.estatusPandilla||m.rol}
                          </span>
                        </div>

                        <p className="text-[11px] text-slate-400 truncate">
                          <strong className="text-slate-500">Nombre:</strong> {m.nombre || "No identificado"}
                          {m.edad && ` (${m.edad} años)`}
                        </p>

                        <div className="grid grid-cols-2 gap-2 text-[10px] text-slate-500 border-t border-slate-900 pt-2 mt-1">
                          <p>Violencia: <span className="text-slate-300 font-bold">{m.nivelViolencia}</span></p>
                          <p>Riesgo: <span className="text-slate-300 font-bold">{m.riesgoCriminogeno}</span></p>
                        </div>

                        {memberMembershipNote(m)&&<p className="text-xs text-sky-200 whitespace-normal">{memberMembershipNote(m)}</p>}
                        {/* Extra indicators */}
                        <div className="flex flex-wrap gap-1 pt-1.5">
                          {m.tatuajes && <span className="text-[8px] bg-slate-900 px-1.5 py-0.5 rounded text-slate-400 border border-slate-800">🎨 Tatuajes</span>}
                          {m.antecedentes && <span className="text-[8px] bg-red-950/30 text-red-400 px-1.5 py-0.5 rounded border border-red-900/20">⚖️ Antecedentes</span>}
                          {m.curp && <span className="text-[8px] bg-slate-900 px-1.5 py-0.5 rounded text-slate-400 border border-slate-800">📄 CURP</span>}
                        </div>
                      </div>

                      <div className="flex flex-col gap-1.5 justify-center pl-2">
                        <button onClick={() => { void consultMasterMember(m); }} className="px-2 py-1.5 rounded text-sky-300 text-xs font-bold" aria-pressed={consultation.selected === m}>CONSULTAR</button>
                        <button
                          disabled={!legacyWriteEnabled} onClick={() => handleEditMember(idx)}
                          className="p-1.5 hover:bg-slate-900 rounded text-slate-400 hover:text-sky-400 text-xs transition-colors"
                          title="Editar Ficha"
                        >
                          ✏️
                        </button>
                        <DeleteGangMemberButton memberName={m.nombre||m.alias||'Sin nombre'} gangName={nombre}
                          disabled={!adminMemberDeleteEnabled||!!m.sharedProfileId} onDelete={async()=>{
                            if(!adminMemberDeleteEnabled || integrantes[idx]!==m)return;
                            await handleSaveGangToCloud(integrantes.filter((_,memberIndex)=>memberIndex!==idx));
                          }}/>
                        <p className="max-w-48 text-[9px] text-slate-400">
                          Solo administradores pueden eliminar. La confirmación guarda la baja y los cambios provisionales de la pandilla.
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 4: RELATIONSHIPS & LINK NETWORK */}
        {activeTab === "relaciones" && (
          <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* LINK REGISTRATION (5 cols) */}
            <div className="lg:col-span-5 bg-slate-900/30 border border-slate-800 rounded-2xl p-6 shadow-xl space-y-4">
              <div className="border-b border-slate-800 pb-2">
                <h3 className="text-sm font-black text-slate-200 uppercase tracking-wide">
                  🕸️ Declaración de Vínculos Inter-Pandillas
                </h3>
                <p className="text-[10px] text-slate-400 mt-1">Defina relaciones binarias (Rivalidades/Alianzas) con otras clicas registradas en el sistema.</p>
              </div>

              <div className="space-y-4">
                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-slate-400 uppercase">Tipo de Vínculo</label>
                  <select
                    value={tempRel.tipo ?? ""}
                    onChange={e => setTempRel({ ...tempRel, tipo: e.target.value ? e.target.value as GangRelationship["tipo"] : undefined })}
                    className="w-full bg-slate-950 border border-slate-800 rounded px-3 py-1.5 text-xs text-slate-200"
                  >
                    <option value="">Seleccione tipo de vínculo</option>
                    <option value="rival">Pandilla Antagónica (Rivalidad)</option>
                    <option value="asociado">Pandilla Afín (Alianza)</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-slate-400 uppercase">Nombre de la Pandilla Destino</label>
                  <input
                    type="text"
                    placeholder="Escriba o seleccione pandilla"
                    value={tempRel.pandillaNombre}
                    onChange={e => setTempRel({ ...tempRel, pandillaNombre: e.target.value })}
                    className="w-full bg-slate-950 border border-slate-800 rounded px-3 py-1.5 text-xs text-slate-200"
                    list="registered-gangs"
                  />
                  <datalist id="registered-gangs">
                    {storedGangs.map(g => <option key={g.id} value={g.nombre} />)}
                  </datalist>
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-slate-400 uppercase">Detalle/Tipo del Vínculo</label>
                  <input
                    type="text"
                    placeholder="Ej. Conflicto por control de plaza, distribución conjunta"
                    value={tempRel.tipoVinculo}
                    onChange={e => setTempRel({ ...tempRel, tipoVinculo: e.target.value })}
                    className="w-full bg-slate-950 border border-slate-800 rounded px-3 py-1.5 text-xs text-slate-200"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1">
                    <label className="text-[10px] font-bold text-slate-400 uppercase">Fecha de inicio</label>
                    <input
                      type="date"
                      value={tempRel.fechaInicio}
                      onChange={e => setTempRel({ ...tempRel, fechaInicio: e.target.value })}
                      className="w-full bg-slate-950 border border-slate-800 rounded px-2 py-1.5 text-xs text-slate-200"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-[10px] font-bold text-slate-400 uppercase">Nivel de Confrontación / Alianza</label>
                    <select
                    value={tempRel.nivelSeveridad ?? ""}
                    onChange={e => setTempRel({ ...tempRel, nivelSeveridad: e.target.value ? e.target.value as GangRelationship["nivelSeveridad"] : undefined })}
                      className="w-full bg-slate-950 border border-slate-800 rounded px-2 py-1.5 text-xs text-slate-200"
                    >
                      <option value="">No evaluado</option>
                      <option value="Bajo">Bajo</option>
                      <option value="Medio">Medio</option>
                      <option value="Alto">Alto</option>
                      <option value="Crítico">Crítico</option>
                    </select>
                  </div>
                </div>

                <button
                  disabled={!legacyWriteEnabled} onClick={handleAddRelationship}
                  className="w-full py-2 bg-sky-600 hover:bg-sky-500 text-xs font-bold text-slate-950 uppercase rounded shadow"
                >
                  ➕ Enlazar Pandillas
                </button>
              </div>

              {/* LIST OF ENROLLED BINDINGS */}
              <div className="border-t border-slate-800 pt-4 space-y-2">
                <h4 className="text-xs font-bold text-slate-400 uppercase">Vínculos Registrados</h4>
                {relaciones.length === 0 ? (
                  <p className="text-xs text-slate-500 italic">No hay relaciones registradas aún.</p>
                ) : (
                  <div className="space-y-2 max-h-[200px] overflow-y-auto pr-2">
                    {relaciones.map((rel, idx) => (
                      <div key={idx} className="p-2.5 rounded border border-slate-800 bg-slate-950/40 flex justify-between items-center text-xs">
                        <div>
                          <span className={`inline-block px-1.5 py-0.5 rounded text-[9px] font-black uppercase mr-2 ${
                            rel.tipo === "rival" ? "bg-red-950 text-red-400 border border-red-900" : "bg-emerald-950 text-emerald-400 border border-emerald-900"
                          }`}>
                            {rel.tipo}
                          </span>
                          <span className="font-extrabold text-slate-200 uppercase">{rel.pandillaNombre}</span>
                          <p className="text-[10px] text-slate-500 mt-0.5">Motivo: {rel.tipoVinculo} (Severidad: {rel.nivelSeveridad})</p>
                        </div>
                        <button
                          disabled={!legacyWriteEnabled} onClick={() => legacyWriteEnabled && setRelaciones(relaciones.filter((_, i) => i !== idx))}
                          className="text-slate-500 hover:text-red-400 text-xs"
                        >
                          ✕
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* INTERACTIVE LINK NETWORK VISUAL (7 cols) */}
            <div className="lg:col-span-7 bg-slate-900/30 border border-slate-800 rounded-2xl p-6 shadow-xl space-y-4">
              <h3 className="text-sm font-black text-slate-200 uppercase tracking-wide border-b border-slate-800 pb-2">
                🔗 Red de Vínculos del Crimen Organizado (Grafo de Inteligencia)
              </h3>

              <div className="h-96 w-full bg-slate-950 rounded-2xl border border-slate-800 relative overflow-hidden shadow-inner">
                {/* Visual SVG math */}
                <svg className="w-full h-full">
                  {/* Edges */}
                  {relaciones.map((rel, i) => {
                    const total = relaciones.length;
                    const angle = (i / total) * Math.PI * 2;
                    const r = 130;
                    const startX = 220;
                    const startY = 180;
                    const targetX = startX + Math.cos(angle) * r;
                    const targetY = startY + Math.sin(angle) * r;

                    return (
                      <g key={i}>
                        <line
                          x1={startX}
                          y1={startY}
                          x2={targetX}
                          y2={targetY}
                          stroke={rel.tipo === "rival" ? "#ef4444" : "#10b981"}
                          strokeWidth={rel.nivelSeveridad === "Crítico" ? 3 : 1.5}
                          strokeDasharray={rel.tipo === "rival" ? "4,4" : undefined}
                          opacity={0.7}
                        />
                        {/* Relationship label */}
                        <text
                          x={(startX + targetX) / 2}
                          y={(startY + targetY) / 2 - 5}
                          fill="#64748b"
                          fontSize="8"
                          textAnchor="middle"
                          fontFamily="monospace"
                        >
                          {rel.tipoVinculo.substring(0, 15)}
                        </text>
                      </g>
                    );
                  })}

                  {/* Node Primary */}
                  <g transform="translate(220, 180)">
                    <circle r="18" fill="#0284c7" stroke="#38bdf8" strokeWidth="2.5" />
                    <text y="32" textAnchor="middle" fill="#f8fafc" fontSize="10" fontWeight="bold" className="uppercase">
                      {nombre || "PANDILLA BASE"}
                    </text>
                  </g>

                  {/* Nodes Sibling */}
                  {relaciones.map((rel, i) => {
                    const total = relaciones.length;
                    const angle = (i / total) * Math.PI * 2;
                    const r = 130;
                    const startX = 220;
                    const startY = 180;
                    const targetX = startX + Math.cos(angle) * r;
                    const targetY = startY + Math.sin(angle) * r;

                    return (
                      <g key={i} transform={`translate(${targetX}, ${targetY})`}>
                        <circle
                          r="12"
                          fill={rel.tipo === "rival" ? "#7f1d1d" : "#064e3b"}
                          stroke={rel.tipo === "rival" ? "#ef4444" : "#10b981"}
                          strokeWidth="1.5"
                        />
                        <text
                          y="22"
                          textAnchor="middle"
                          fill="#cbd5e1"
                          fontSize="9"
                          className="uppercase font-semibold"
                        >
                          {rel.pandillaNombre}
                        </text>
                      </g>
                    );
                  })}
                </svg>
              </div>
            </div>
          </div>
        )}

        {/* TAB 5: GEOINTELIGENCIA TÁCTICA */}
        {activeTab === "geointeligencia" && (
          <div className="w-full space-y-6">
            <details className="rounded-xl border border-cyan-800 bg-slate-950 p-4">
              <summary className="cursor-pointer text-lg font-bold text-cyan-300">Crear diagnóstico por polígonos · Colonias</summary>
              <div className="mt-4"><PandillasPolygonDiagnostic key={`${uiScope.caseProjectId??''}:${user?.id??''}`} projectId={uiScope.caseProjectId??null}/></div>
            </details>
            <PandillasReportNavigation onShowMap={()=>setGeointSubTab('mapa')}/>
            <PandillasReportEntry key={`${uiScope.caseProjectId??''}:${user?.id??''}`} projectId={uiScope.caseProjectId??null} externalDraft={reportActiveDraft}
              beforeSwitch={async draft=>draft?await saveReportFields(draft):null}
              onCreated={draft=>{const names=reportGangNamesFromIds(draft.selectedGangIds,storedGangs);setReportPlan(draft.plan);setSelectedGangsForGis(names);setReportActiveDraft(draft);}}>
            {entry=><PandillasReportSetup value={reportPlan} onChange={setReportPlan}
              onSave={async()=>{const saved=await saveReportFields(entry.initialDraft);entry.onSaved(saved);return saved;}}
              attachments={reportPlan.selectedSources.includes('documents')?<PandillasReportAttachments draft={entry.initialDraft} save={async()=>{const saved=await saveReportFields(entry.initialDraft);entry.onSaved(saved);return saved;}}/>:null}
              sourceControls={<PandillasReportSourceRun enabled={entry.contextReady} scope={JSON.stringify([entry.initialDraft?.reportIdentity?.id,reportPlan.selectedSources,reportPlan.sourceInstructions,reportPlan.startDate,reportPlan.endDate,selectedGangsForGis])}
                save={async()=>{const saved=await saveReportFields(entry.initialDraft);entry.onSaved(saved);return saved;}}/>}
              contextControls={<PandillasSocioeconomicContext projectId={entry.projectId} draft={entry.initialDraft} value={reportPlan}
                selectedGangIds={storedGangs.filter(g=>g.id&&selectedGangsForGis.includes(g.nombre)).map(g=>g.id!)} onSaved={saved=>{entry.onSaved(saved);setReportActiveDraft(saved);}} onReady={entry.onContextReady}/>}
              draftControls={entry.initialDraft?.reportIdentity&&!entry.contextReady?<p className="text-sm text-slate-400">Genere el contexto socioeconómico para continuar con las fuentes y el proceso del informe.</p>:<PandillasReportDraftControls key={`${uiScope.caseProjectId??''}:${user?.id??''}:${username}:${user?.role??''}`}
                projectId={entry.projectId} initialDraft={entry.initialDraft} onSaved={saved=>{entry.onSaved(saved);setReportActiveDraft(saved);}} value={reportPlan}
                onChange={plan=>{if(reportDraftScopeGuard.current===reportDraftScopeKey)setReportPlan(plan);}}
                selection={{gangs:storedGangs,names:selectedGangsForGis,onChange:names=>{
                  if(reportDraftScopeGuard.current===reportDraftScopeKey)setSelectedGangsForGis(names);
                }}}/>}
              territory={<PandillasReportTerritorySelector gangs={storedGangs} selectedNames={selectedGangsForGis}
                onChange={names=>{setSelectedGangsForGis(names);if(reportPlan.areaClassifications){const ids=new Set(storedGangs.filter(g=>names.includes(g.nombre)).map(g=>g.id));setReportPlan({...reportPlan,areaClassifications:Object.fromEntries(Object.entries(reportPlan.areaClassifications).filter(([id])=>ids.has(id)))});}}} palette={reportGangPalette}
                classifications={reportPlan.areaClassifications} onClassify={(id,kinds)=>{const areas={...reportPlan.areaClassifications};if(kinds.length)areas[id]=kinds;else delete areas[id];setReportPlan({...reportPlan,areaClassifications:areas});}}/>}/>}
            </PandillasReportEntry>
            <PandillasReportOutlinePreview plan={reportPlan}/>
            {activeGisLayers.domiciles&&<aside aria-label="Simbología de roles documentados" className="rounded border border-slate-700 p-3 text-xs text-slate-300">
              <details><summary className="cursor-pointer font-semibold">Simbología de roles documentados</summary>
              <p className="mb-2">El símbolo indica el rol registrado; el color identifica la pandilla.</p>
              <ul className="flex flex-wrap gap-4">{Object.entries(ROLE_MARKER_SYMBOLS).map(([key,symbol])=><li key={key} className="flex items-center gap-1">
                <svg aria-hidden="true" width="24" height="24" viewBox="-12 -12 24 24"><path d={symbol.path} fill="currentColor" stroke="currentColor" strokeWidth="0.8"/></svg>{symbol.label}
              </li>)}</ul>
              </details>
            </aside>}
            
            {/* Sub-tab selection: Mapa Táctico vs Álbum de Pandilla */}
            <div id="report-territory-map" className="scroll-mt-4 flex border-b border-slate-800 pb-2 gap-4">
              <button
                type="button"
                onClick={() => setGeointSubTab("mapa")}
                className={`pb-2 px-1 text-xs font-black uppercase tracking-wider transition-all border-b-2 ${
                  geointSubTab === "mapa"
                    ? "border-sky-500 text-sky-400"
                    : "border-transparent text-slate-500 hover:text-slate-300"
                }`}
              >
                🗺️ Mapa Táctico GIS
              </button>
              <button
                type="button"
                onClick={() => setGeointSubTab("album")}
                className={`pb-2 px-1 text-xs font-black uppercase tracking-wider transition-all border-b-2 ${
                  geointSubTab === "album"
                    ? "border-sky-500 text-sky-400"
                    : "border-transparent text-slate-500 hover:text-slate-300"
                }`}
              >
                📁 Álbum de Pandilla
              </button>
            </div>

            {geointSubTab === "mapa" && (
              <>
                <PandillasIncidenceCrossPanel gangOptions={storedGangs.filter(g=>!!g.id).map(g=>({id:g.id!,name:g.nombre,colonies:[...new Set([g.zonaInfluencia,...(g.coloniasAsociadas??[])].filter(Boolean))]}))} mapsReady={isLoaded} gangIds={incidenceGangIds} scope={incidenceCrossScope} value={incidenceFilters} onChange={setIncidenceFilters} result={visibleIncidenceCross} onResult={onIncidenceCrossResult} options={incidenceMapOptions} onOptions={setIncidenceMapOptions}/>
                <PandillasSelectedBaseMapNotice state={selectedBaseMap} previewRadii={previewSelectedRadii} onPreviewRadiiChange={enabled=>setRadiusPreview({view:selectedBaseMap.view,enabled})}/>
                {/* 1. MAPA GIS PANDILLAS (Elemento central absoluto, 100% ancho, h-[70vh]) */}
                <PandillasGisViewport map={mapInstance}>
                  {!isLoaded ? (
                    <div className="w-full h-full rounded-xl border border-slate-800 bg-slate-950 flex items-center justify-center text-xs text-slate-500">
                      Cargando cartografía táctica...
                    </div>
                  ) : (
                    <div id="gis-tactical-map" className="relative h-full w-full rounded-xl border border-slate-800 bg-slate-950 overflow-hidden shadow-2xl">
                      {/* Zoom & Base Layer Controls Overlay */}
                      <div className="absolute top-4 right-4 z-10 flex flex-col gap-2 bg-slate-950/90 border border-slate-800 p-2.5 rounded-xl shadow-2xl">
                        <div className="text-[9px] uppercase font-black tracking-wider text-slate-400 border-b border-slate-850 pb-1 mb-1">
                          Controles Zoom
                        </div>
                        <div className="flex gap-1.5 justify-center mb-1">
                          <button
                            onClick={handleZoomIn}
                            className="w-7 h-7 rounded-md bg-slate-900 hover:bg-slate-800 hover:text-blue-400 text-white font-extrabold text-sm border border-slate-800 flex items-center justify-center transition-all cursor-pointer select-none"
                            title="Zoom In"
                          >
                            +
                          </button>
                          <button
                            onClick={handleZoomOut}
                            className="w-7 h-7 rounded-md bg-slate-900 hover:bg-slate-800 hover:text-blue-400 text-white font-extrabold text-sm border border-slate-800 flex items-center justify-center transition-all cursor-pointer select-none"
                            title="Zoom Out"
                          >
                            -
                          </button>
                          <button
                            onClick={handleResetView}
                            className="px-2 h-7 rounded-md bg-slate-900 hover:bg-slate-800 hover:text-blue-400 text-slate-350 font-bold text-[8px] uppercase border border-slate-800 transition-all cursor-pointer flex items-center justify-center select-none"
                            title="Reset View"
                          >
                            Reset
                          </button>
                        </div>

                        <div className="text-[9px] uppercase font-black tracking-wider text-slate-400 border-b border-slate-850 pb-1 mb-1">
                          Capa Base
                        </div>
                        <div className="flex gap-1.5">
                          <button
                            onClick={() => setBaseLayer("standard")}
                            className={`flex-1 py-1 px-2 rounded text-[8px] font-black uppercase border transition-all ${
                              baseLayer === "standard"
                                ? "bg-blue-600/20 text-blue-400 border-blue-500/40"
                               : "bg-slate-900 border-slate-800 text-slate-500 hover:text-slate-350"
                            }`}
                          >
                            Mapa
                          </button>
                          <button
                            onClick={() => setBaseLayer("satellite")}
                            className={`flex-1 py-1 px-2 rounded text-[8px] font-black uppercase border transition-all ${
                              baseLayer === "satellite"
                                ? "bg-blue-600/20 text-blue-400 border-blue-500/40"
                                : "bg-slate-900 border-slate-800 text-slate-500 hover:text-slate-350"
                            }`}
                          >
                            Satélite
                          </button>
                        </div>
                      </div>

                      <GoogleMap
                        mapContainerStyle={{ width: "100%", height: "100%" }}
                        center={mapCenter}
                        zoom={13}
                        onLoad={onMapLoad}
                        mapTypeId={baseLayer === "standard" ? "roadmap" : "satellite"}
                        options={{
                          streetViewControl: false,
                          mapTypeControl: false,
                          fullscreenControl: false,
                          styles: baseLayer === "standard" ? darkMapStyles : [],
                          disableDefaultUI: true,
                          scrollwheel: false,
                          gestureHandling: "cooperative"
                        }}
                      >
                        <PandillasExecutivePinLayer gangs={storedGangs.filter(g=>selectedBaseMapIds.includes(g.id!))}/>
                        <PandillasIncidenceCrossLayer result={visibleIncidenceCross} options={incidenceMapOptions}/>
                        {/* 1. Domicilios de integrantes */}
                        <PandillasSelectedBaseMapLayer state={selectedBaseMap} palette={reportGangPalette} previewRadii={previewSelectedRadii}/>
                        <PandillasStreetViewCoverageLayer coverage={streetViewCoverage} visible={showStreetViewCoverage}/>
                        {showGisNodes && filteredGisData.nodes.map((node) => {
                          const gangColor = getGangColor(node.gang);
                          return (
                            <Marker
                              key={node.member_id}
                              position={node.location}
                              title={`${node.alias || "Integrante"} (${node.gang})`}
                              onClick={() => {
                                setSelectedGisNode(node);
                                setSelectedGisElement({
                                  tipo: "Domicilio de Integrante",
                                  titulo: node.alias || "Integrante",
                                  subtitulo: node.gang,
                                  rol: node.rol || "Integrante",
                                  detalle: node.domicilioExacto || "Sin dirección exacta registrada.",
                                  gang: node.gang,
                                  color: gangColor,
                                  lat: node.location.lat,
                                  lng: node.location.lng,
                                  source: node.source
                                });
                              }}
                              onMouseOver={() => setHoveredGisElement(node)}
                              onMouseOut={() => setHoveredGisElement(null)}
                              icon={getMarkerIcon(node.rol, gangColor)}
                            />
                          );
                        })}
                        
                        {/* 2. Zonas de influencia */}
                        {showGisZones && filteredGisData.zones.map((zone) => {
                          const gangColor = getGangColor(zone.gang);
                          return (
                            <Polygon
                              key={zone.zone_id}
                              paths={zone.points}
                              onClick={() => {
                                const firstPoint = zone.points?.[0];

                                if (!firstPoint) {
                                  setSelectedGisElement(null);
                                  return;
                                }

                                setSelectedGisZone(zone);
                                setSelectedGisElement({
                                  tipo: "Agrupamiento de domicilios",
                                  titulo: `Agrupamiento de domicilios (DBSCAN)`,
                                  subtitulo: zone.gang,
                                  detalle: `Agrupamiento exploratorio de domicilios registrados (DBSCAN); no equivale a la zona de influencia capturada ni acredita control territorial. Contiene ${zone.memberCount} integrantes mapeados con una densidad de ${zone.density.toFixed(2)} integrantes/km². Score de influencia: ${zone.influence_score}.`,
                                  gang: zone.gang,
                                  color: gangColor,
                                  lat: firstPoint.lat,
                                  lng: firstPoint.lng,
                                  source: "Análisis Espacial DBSCAN"
                                });
                              }}
                              options={{
                                strokeColor: gangColor,
                                strokeOpacity: 0.6,
                                strokeWeight: 2,
                                fillColor: gangColor,
                                fillOpacity: 0.25,
                              }}
                            />
                          );
                        })}
                        
                        {/* 3. Corredores de movilidad */}
                        {activeGisLayers.corridors && realCorridors.map((corr) => {
                          const gangColor = getGangColor(corr.gang);
                          return (
                            <Polyline
                              key={corr.id}
                              path={corr.path}
                              onClick={() => {
                                setSelectedGisElement({
                                  tipo: "Corredor de Movilidad",
                                  titulo: corr.nombre || "Corredor Táctico",
                                  subtitulo: corr.gang,
                                  detalle: `Ruta de desplazamiento y corredor de movilidad delictiva identificado para la organización. Nivel de control territorial: ${corr.nivel || "Medio"}.`,
                                  gang: corr.gang,
                                  color: gangColor,
                                  lat: corr.path[0]?.lat || 21.88,
                                  lng: corr.path[0]?.lng || -102.29,
                                  source: "Registros del Inventario"
                                });
                              }}
                              options={{
                                strokeColor: gangColor,
                                strokeOpacity: 0.85,
                                strokeWeight: 4.5,
                              }}
                            />
                          );
                        })}
                        
                        {/* 4. Grafitis registrados */}
                        {activeGisLayers.graffiti && realGraffiti.map((graf) => {
                          const gangColor = getGangColor(graf.gang);
                          return (
                            <Marker
                              key={graf.id}
                              position={graf.location}
                              title={`${graf.text} (${graf.gang})`}
                              onClick={() => {
                                setSelectedGisElement({
                                  tipo: "Grafiti / Marcaje Territorial",
                                  titulo: graf.text || "Grafiti de Marcaje",
                                  subtitulo: graf.gang,
                                  detalle: graf.description || "Evidencia física de marcaje e identificación territorial por grafiti.",
                                  gang: graf.gang,
                                  color: gangColor,
                                  lat: graf.location.lat,
                                  lng: graf.location.lng,
                                  date: graf.date,
                                  source: graf.source
                                });
                              }}
                              onMouseOver={() => setHoveredGisElement(graf)}
                              onMouseOut={() => setHoveredGisElement(null)}
                              icon={{
                                path: ICON_PATHS.dot,
                                scale: 1.5,
                                fillColor: gangColor,
                                fillOpacity: 1,
                                strokeColor: "#f97316",
                                strokeWeight: 2,
                              }}
                            />
                          );
                        })}
                        
                        {/* 5. Eventos históricos */}
                        {activeGisLayers.history && realHistory.map((hist) => {
                          const gangColor = getGangColor(hist.gang);
                          return (
                            <Marker
                              key={hist.id}
                              position={hist.location}
                              title={`${hist.text} (${hist.date})`}
                              onClick={() => {
                                setSelectedGisElement({
                                  tipo: `Evento Histórico - ${hist.categoria?.toUpperCase() || "INTELIGENCIA"}`,
                                  titulo: hist.text,
                                  subtitulo: hist.gang,
                                  detalle: hist.description || "Registro histórico de interés criminológico y de seguridad pública.",
                                  gang: hist.gang,
                                  color: gangColor,
                                  lat: hist.location.lat,
                                  lng: hist.location.lng,
                                  date: hist.date,
                                  source: "Cronología CEIPOL"
                                });
                              }}
                              onMouseOver={() => setHoveredGisElement(hist)}
                              onMouseOut={() => setHoveredGisElement(null)}
                              icon={{
                                path: ICON_PATHS.dot,
                                scale: 1.6,
                                fillColor: gangColor,
                                fillOpacity: 1,
                                strokeColor: "#ef4444",
                                strokeWeight: 2,
                              }}
                            />
                          );
                        })}

                        {/* Tooltip en Hover */}
                        {hoveredGisElement && (
                          <InfoWindow
                            onCloseClick={()=>setHoveredGisElement(null)}
                            position={hoveredGisElement.location}
                            options={{
                              disableAutoPan: true,
                              pixelOffset: new window.google.maps.Size(0, -35)
                            }}
                          >
                            <div className="bg-slate-950/95 text-slate-200 p-3.5 rounded-xl border border-slate-850 shadow-2xl w-72 max-w-[320px] text-xs space-y-2 font-sans">
                              {hoveredGisElement.alias ? (
                                <>
                                  <p className="font-black text-sky-400 text-sm flex items-center gap-1">🏠 {hoveredGisElement.alias}</p>
                                  <p className="leading-relaxed"><span className="text-slate-500 font-bold">Rol:</span> {hoveredGisElement.rol || "Integrante"}</p>
                                  <p className="leading-relaxed"><span className="text-slate-500 font-bold">Pandilla:</span> {hoveredGisElement.gang}</p>
                                  {hoveredGisElement.domicilioExacto && (
                                    <p className="leading-relaxed whitespace-pre-wrap"><span className="text-slate-500 font-bold">Dirección:</span> {hoveredGisElement.domicilioExacto}</p>
                                  )}
                                </>
                              ) : (
                                <>
                                  <p className="font-black text-rose-400 text-sm flex items-center gap-1">📍 {hoveredGisElement.text}</p>
                                  <p className="leading-relaxed"><span className="text-slate-500 font-bold">Pandilla:</span> {hoveredGisElement.gang}</p>
                                  {hoveredGisElement.date && (
                                    <p className="leading-relaxed"><span className="text-slate-500 font-bold">Fecha:</span> {hoveredGisElement.date}</p>
                                  )}
                                  {hoveredGisElement.description && (
                                    <p className="line-clamp-3 text-slate-300 italic leading-relaxed bg-slate-900/60 p-2 rounded border border-slate-850 mt-1">
                                      "{hoveredGisElement.description}"
                                    </p>
                                  )}
                                </>
                              )}
                            </div>
                          </InfoWindow>
                        )}
                      </GoogleMap>
                    </div>
                  )}
                </PandillasGisViewport>
                {analysisResult?.streetViewInfo&&<PandillasStreetViewCoverageLegend coverage={streetViewCoverage}
                  visible={showStreetViewCoverage} onChange={setShowStreetViewCoverage}/>}
                {analysisResult?.streetViewInfo&&selectedMasterGang&&!selectedGangsForGis.includes(selectedMasterGang.nombre)
                  &&<p className="text-xs text-slate-400">Para mostrar esta cobertura, seleccione también {selectedMasterGang.nombre} en las pandillas del informe. Solo representa su último barrido disponible.</p>}

                {/* 2. DETALLE EXPANDIDO DE INTELIGENCIA TERRITORIAL (Clic en marcador, abajo del mapa) */}
                {selectedGisElement && (
                  <div className="bg-slate-950/80 border rounded-2xl p-5 shadow-2xl animate-fadeIn space-y-4" style={{ borderColor: selectedGisElement.color }}>
                    <div className="flex justify-between items-start border-b border-slate-900 pb-3">
                      <div>
                        <span className="text-[10px] uppercase font-black tracking-widest px-2 py-0.5 rounded animate-pulse" style={{ backgroundColor: `${selectedGisElement.color}20`, color: selectedGisElement.color }}>
                          {selectedGisElement.tipo}
                        </span>
                        <h3 className="text-base font-black text-slate-100 uppercase mt-2">
                          {selectedGisElement.titulo}
                        </h3>
                        <p className="text-xs text-slate-400 mt-0.5">Pandilla: <strong style={{ color: selectedGisElement.color }}>{selectedGisElement.subtitulo}</strong></p>
                      </div>
                      <button 
                        onClick={() => setSelectedGisElement(null)}
                        className="text-slate-500 hover:text-slate-300 text-xs font-bold uppercase transition-colors"
                      >
                        ❌ Cerrar Detalle
                      </button>
                    </div>
                    
                    <div className="grid grid-cols-1 md:grid-cols-12 gap-4 text-xs">
                      <div className="md:col-span-8 space-y-3">
                        {selectedGisElement.rol && (
                          <p><strong className="text-slate-400">Rol en Estructura:</strong> <span className="font-bold text-slate-200">{selectedGisElement.rol}</span></p>
                        )}
                        <p><strong className="text-slate-400">Detalle Operativo:</strong></p>
                        <p className="bg-slate-900/60 p-3 rounded-lg border border-slate-850 text-slate-300 leading-relaxed italic">
                          {selectedGisElement.detalle}
                        </p>
                      </div>
                      <div className="md:col-span-4 bg-slate-900/40 p-4 rounded-xl border border-slate-850 space-y-2">
                        <span className="text-[9px] text-slate-500 uppercase font-black tracking-wider block">Metadatos Geográficos</span>
                        <p><strong className="text-slate-400">Latitud:</strong> <span className="font-mono">{selectedGisElement.lat.toFixed(6)}</span></p>
                        <p><strong className="text-slate-400">Longitud:</strong> <span className="font-mono">{selectedGisElement.lng.toFixed(6)}</span></p>
                        {selectedGisElement.date && (
                          <p><strong className="text-slate-400">Fecha de Registro:</strong> <span>{selectedGisElement.date}</span></p>
                        )}
                        {selectedGisElement.source && (
                          <p><strong className="text-slate-400">Fuente:</strong> <span className="px-1.5 py-0.5 bg-slate-800 text-[10px] text-slate-300 rounded font-bold">{selectedGisElement.source}</span></p>
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {/* 3. BARRA DE CONTROLES INFERIOR (Debajo del mapa) */}
                <div className="w-full grid grid-cols-1 md:grid-cols-12 gap-6 bg-slate-950/60 border border-slate-800 rounded-2xl p-5 shadow-xl">
                  
                  {/* SECCIÓN 1: SELECCIÓN DE PANDILLAS */}
                  <div className="md:col-span-6 space-y-3 border-r border-slate-800/60 pr-6">
                    <h3 className="text-sm font-semibold text-slate-200">Territorio seleccionado</h3>
                    <p className="text-xs text-slate-400">{selectedGangsForGis.length} pandillas para este análisis de registros.</p>
                    <a href="#report-territory" className="inline-block rounded border border-slate-600 px-3 py-2 text-xs text-slate-200">Cambiar pandillas y colonias</a>
                    <a href="#report-sources" className="block text-xs text-cyan-300 underline">Configurar las fuentes del informe</a>
                  </div>
                  
                  {/* SECCIÓN 2: CAPAS GIS ACTIVAS & EJECUTAR ANÁLISIS */}
                  <div className="md:col-span-6 flex flex-col justify-between space-y-4">
                    <div className="space-y-3">
                      <div className="border-b border-slate-850 pb-2">
                        <h3 className="text-xs font-black text-slate-200 uppercase tracking-wider">
                          Elementos registrados visibles en el mapa
                        </h3>
                      </div>
                      
                      <div className="grid grid-cols-2 gap-2">
                        {[
                          { id: "domiciles", label: "🏠 Domicilios de integrantes", color: "bg-cyan-500" },
                          { id: "influence", label: "🗺️ Agrupamientos (DBSCAN)", color: "bg-yellow-500" },
                          { id: "corridors", label: "📈 Corredores de movilidad", color: "bg-purple-500" },
                          { id: "graffiti", label: "🎨 Grafitis registrados", color: "bg-orange-500" },
                          { id: "history", label: "⚠️ Eventos históricos", color: "bg-red-500" }
                        ].map(layer => (
                          <label key={layer.id} className="flex items-center justify-between text-xs text-slate-300 cursor-pointer hover:bg-slate-900/20 p-1.5 rounded transition-colors border border-slate-900">
                            <span className="flex items-center gap-2">
                              <span className={`w-2 h-2 rounded-full ${layer.color}`} />
                              {layer.label}
                            </span>
                            <input
                              type="checkbox"
                              checked={!!activeGisLayers[layer.id]}
                              onChange={(e) => {
                                setActiveGisLayers(prev => ({
                                  ...prev,
                                  [layer.id]: e.target.checked
                                }));
                              }}
                              className="rounded bg-slate-900 border-slate-800 text-sky-500 focus:ring-0 w-3.5 h-3.5 cursor-pointer"
                            />
                          </label>
                        ))}
                      </div>
                    </div>
                    
                    {/* BOTÓN PRINCIPAL: EJECUTAR ANÁLISIS */}
                    <button aria-busy={isGisAnalyzing}
                      type="button"
                      onClick={handleGisAnalysis}
                      disabled={!caseEnabled || isGisAnalyzing || selectedGangsForGis.length === 0}
                      className="w-full py-3 bg-gradient-to-r from-sky-400 to-indigo-600 hover:opacity-90 disabled:opacity-40 text-slate-950 text-xs font-black uppercase rounded-xl shadow-lg flex items-center justify-center gap-1.5 transition-all cursor-pointer active:scale-[0.98]"
                    >
                      {isGisAnalyzing ? (
                        <>
                          <div className="animate-spin rounded-full h-3.5 w-3.5 border-2 border-slate-950 border-t-transparent" />
                          <span>Analizando...</span>
                        </>
                      ) : (
                        <span>Analizar registros seleccionados</span>
                      )}
                    </button>
                  </div>
                </div>
                
                {/* 4. INTERPRETACIÓN GEOINT & BOTÓN FINAL */}
                {gisAnalysisReport && (
                  <div className="w-full bg-slate-950/60 border border-slate-800 rounded-2xl p-6 shadow-xl space-y-6 animate-fadeIn">
                    <div className="border-b border-slate-900 pb-3">
                      <h2 className="text-lg font-black text-slate-100 uppercase tracking-wider flex items-center gap-2">
                        📋 Interpretación GEOINT
                      </h2>
                      <p className="text-xs text-slate-400 mt-1">Análisis territorial narrativo de geointeligencia del sector.</p>
                    </div>
                    
                    {/* 🧠 VERDAD OPERACIONAL CRIMINAL (CICE) */}
                    {gisStructuredOutput?.cice_report && (
                      <div className="bg-slate-900/60 border border-slate-800 rounded-xl p-5 shadow-inner space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3">
                          <div>
                            <h4 className="text-sm font-black text-rose-400 uppercase tracking-wider flex items-center gap-1.5">
                              🧠 Verdad Operacional Criminal (CICE Telemetry)
                            </h4>
                            <p className="text-[10px] text-slate-500">
                              Consenso dinámico y nivel de confianza analítico de inteligencia criminal
                            </p>
                          </div>
                          <div className="flex items-center gap-3">
                            <div className="flex flex-col items-end">
                              <span className="text-[9px] text-slate-400 uppercase font-extrabold tracking-wider">Confianza CICE</span>
                              <span className="text-xl font-mono font-black text-rose-400">
                                {gisStructuredOutput.cice_report.dominantScore}%
                              </span>
                            </div>
                          </div>
                        </div>

                        {/* Dominant source and reason */}
                        <div className="grid grid-cols-1 md:grid-cols-12 gap-4 bg-slate-950/40 p-4 rounded-xl border border-slate-850">
                          <div className="md:col-span-4 border-r border-slate-850/60 pr-2">
                            <span className="text-[9px] text-slate-500 uppercase font-black tracking-wider block">Fuente Dominante</span>
                            <span className="text-xs font-black text-slate-200 mt-1 block uppercase truncate" title={gisStructuredOutput.cice_report.dominantProvider}>
                              👑 {gisStructuredOutput.cice_report.dominantProvider}
                            </span>
                          </div>
                          <div className="md:col-span-8 pl-1">
                            <span className="text-[9px] text-slate-500 uppercase font-black tracking-wider block">Justificación Metodológica</span>
                            <p className="text-[11px] text-slate-300 italic leading-relaxed mt-1">
                              {gisStructuredOutput.cice_report.dominantReason}
                            </p>
                          </div>
                        </div>

                        {/* Consensus & Uncertainty progress bars */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                          <div className="space-y-1.5">
                            <div className="flex justify-between items-center text-[10px]">
                              <span className="text-slate-400 font-extrabold">NIVEL DE CONSENSO:</span>
                              <span className="text-emerald-400 font-mono font-black">{gisStructuredOutput.cice_report.consensusLevel}%</span>
                            </div>
                            <div className="w-full bg-slate-950 rounded-full h-1.5 border border-slate-850">
                              <div 
                                className="bg-emerald-500 h-1.5 rounded-full transition-all duration-500" 
                                style={{ width: `${gisStructuredOutput.cice_report.consensusLevel}%` }}
                              />
                            </div>
                          </div>
                          <div className="space-y-1.5">
                            <div className="flex justify-between items-center text-[10px]">
                              <span className="text-slate-400 font-extrabold">NIVEL DE INCERTIDUMBRE:</span>
                              <span className="text-amber-500 font-mono font-black">{gisStructuredOutput.cice_report.uncertaintyLevel}%</span>
                            </div>
                            <div className="w-full bg-slate-950 rounded-full h-1.5 border border-slate-850">
                              <div 
                                className="bg-amber-500 h-1.5 rounded-full transition-all duration-500" 
                                style={{ width: `${gisStructuredOutput.cice_report.uncertaintyLevel}%` }}
                              />
                            </div>
                          </div>
                        </div>

                        {/* Institutional Inventories Used */}
                        {gisStructuredOutput.cice_report.institutionalInventoryUsed && gisStructuredOutput.cice_report.institutionalInventoryUsed.length > 0 && (
                          <div className="space-y-1 bg-slate-950/20 p-3 rounded-lg border border-slate-850/50">
                            <span className="text-[9px] text-slate-500 uppercase font-black tracking-wider block">Inventario Institucional Utilizado</span>
                            <div className="flex flex-wrap gap-1.5 mt-1">
                              {gisStructuredOutput.cice_report.institutionalInventoryUsed.map((inv: string, idx: number) => (
                                <span key={idx} className="px-2 py-0.5 bg-rose-950/50 text-rose-300 border border-rose-900/40 rounded text-[9px] font-bold">
                                  🛡️ {inv}
                                </span>
                              ))}
                            </div>
                          </div>
                        )}

                        {/* Correlations Detected */}
                        {gisStructuredOutput.cice_report.correlationsDetected && gisStructuredOutput.cice_report.correlationsDetected.length > 0 && (
                          <div className="space-y-1.5">
                            <span className="text-[9px] text-slate-500 uppercase font-black tracking-wider block">Correlaciones Cruzadas Detectadas</span>
                            <ul className="space-y-1 pl-1">
                              {gisStructuredOutput.cice_report.correlationsDetected.map((corr: string, idx: number) => (
                                <li key={idx} className="text-[10.5px] text-cyan-300 leading-normal flex items-start gap-1.5 bg-cyan-950/20 p-2 border border-cyan-900/30 rounded-lg">
                                  <span className="text-cyan-400 select-none mt-0.5">🔗</span>
                                  <span>{corr}</span>
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}

                        {/* Sources detail */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-900/60">
                          <div className="space-y-1">
                            <span className="text-[9px] text-slate-500 uppercase font-black tracking-wider block">Fuentes Utilizadas</span>
                            <div className="flex flex-wrap gap-1 mt-1">
                              {gisStructuredOutput.cice_report.activeUsedProviders?.map((prov: string, idx: number) => (
                                <span key={idx} className="px-2 py-0.5 bg-emerald-950/50 text-emerald-300 border border-emerald-900/30 rounded text-[9px] font-bold">
                                  {prov}
                                </span>
                              ))}
                            </div>
                          </div>
                          <div className="space-y-1">
                            <span className="text-[9px] text-slate-500 uppercase font-black tracking-wider block">Fuentes Descartadas</span>
                            <div className="flex flex-wrap gap-1 mt-1">
                              {gisStructuredOutput.cice_report.activeDiscardedProviders?.map((prov: string, idx: number) => (
                                <span key={idx} className="px-2 py-0.5 bg-slate-950/60 text-slate-400 border border-slate-850 rounded text-[9px] font-semibold line-through opacity-60">
                                  {prov}
                                </span>
                              ))}
                              {(!gisStructuredOutput.cice_report.activeDiscardedProviders || gisStructuredOutput.cice_report.activeDiscardedProviders.length === 0) && (
                                <span className="text-[9px] text-slate-600 italic">Ninguna fuente descartada.</span>
                              )}
                            </div>
                          </div>
                        </div>
                      </div>
                    )}

                    <div className="bg-slate-900/40 p-5 rounded-xl border border-slate-850 whitespace-pre-wrap font-sans text-slate-300 text-xs leading-relaxed font-medium">
                      {gisAnalysisReport}
                    </div>
                    
                    {/* BOTÓN FINAL: GENERAR MAPA REPORT */}
                    <div className="flex flex-wrap gap-3 pt-2 border-t border-slate-900 justify-end">
                      <button
                        type="button"
                        onClick={() => handleGenerateMap("png")}
                        className="px-5 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-200 font-extrabold rounded-lg text-xs uppercase transition-all shadow-md active:scale-[0.98] cursor-pointer"
                      >
                        🖼️ Exportar como PNG
                      </button>
                      <button
                        type="button"
                        onClick={() => handleGenerateMap("pdf")}
                        className="px-5 py-2.5 bg-sky-500 hover:bg-sky-400 text-slate-950 font-black rounded-lg text-xs uppercase transition-all shadow-md active:scale-[0.98] cursor-pointer"
                      >
                        📄 Exportar como PDF (Dictamen Oficial)
                      </button>
                    </div>
                  </div>
                )}
              </>
            )}

            {geointSubTab === "album" && (
              <div className="w-full space-y-6">
                <div className="w-full bg-slate-950/60 border border-slate-800 rounded-2xl p-5 shadow-xl space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-900 pb-3">
                    <div>
                      <h3 className="text-sm font-black text-slate-200 uppercase tracking-wider">📁 Álbum de Pandilla</h3>
                      <p className="text-[10px] text-slate-500">Expediente visual estructurado de cada organización criminal.</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <label className="text-xs text-slate-400 font-bold uppercase">Expediente:</label>
                      <select
                        value={albumSelection.gangId}
                        onChange={e => {setAlbumGangId(e.target.value);const gang=albumSelection.options.find(g=>g.id===e.target.value);if(gang&&!selectedGangsForGis.includes(gang.nombre))setSelectedGangsForGis([gang.nombre]);}}
                        className="bg-slate-900 border border-slate-800 text-xs font-bold text-slate-200 rounded px-2.5 py-1.5 focus:ring-0"
                      >
                        <option value="">Seleccione una pandilla</option>
                        {albumSelection.options.map(g => (
                          <option key={g.id} value={g.id}>👥 {g.nombre}</option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {(() => {
                    const activeAlbumGang = activeReportAlbumGang;
                    if (!activeAlbumGang) {
                      return (
                        <div className="p-8 text-center text-xs text-slate-500 italic">
                          No hay pandillas disponibles para esta sesión institucional.
                        </div>
                      );
                    }

                    // 1. Identidad General
                    const codeSnippet = activeAlbumGang.id ? activeAlbumGang.id.substring(0, 8).toUpperCase() : "N/A";
                    
                    // 2. Estructura Criminal Grouping
                    const gangMembers = activeAlbumGang.integrantes || [];
                    const lideres = gangMembers.filter(m => {
                      const r = (m.estatusPandilla || m.rol || "").toLowerCase();
                      return r.includes("lider") || r.includes("segundo");
                    });
                    const sicarios = gangMembers.filter(m => {
                      const r = (m.estatusPandilla || m.rol || "").toLowerCase();
                      return r.includes("sicario") || r.includes("distribuidor");
                    });
                    const halcones = gangMembers.filter(m => {
                      const r = (m.estatusPandilla || m.rol || "").toLowerCase();
                      return r.includes("halcon") || r.includes("vigilante");
                    });
                    const operadores = gangMembers.filter(m => {
                      const r = (m.estatusPandilla || m.rol || "").toLowerCase();
                      return r.includes("operador") || r.includes("reclutador");
                    });
                    const miembros = gangMembers.filter(m => {
                      const r = (m.estatusPandilla || m.rol || "").toLowerCase();
                      return !r.includes("lider") && !r.includes("segundo") && !r.includes("sicario") && !r.includes("distribuidor") && !r.includes("halcon") && !r.includes("vigilante") && !r.includes("operador") && !r.includes("reclutador");
                    });

                    // 3. Domicilios Registrados
                    const gangNodes = filteredGisData.nodes.filter(n => n.gang === activeAlbumGang.nombre);

                    // 4. Zonas de Influencia
                    const gangZones = filteredGisData.zones.filter(z => z.gang === activeAlbumGang.nombre);

                    // 5. Evidencia Visual
                    const gangGraffiti = activeAlbumGang.imagenesGrafiti || [];
                    const associatedPhotos = projectPhotos.filter(p => {
                      const comment = (p.comentario || "").toLowerCase();
                      const name = (p.nombre || "").toLowerCase();
                      const gangName = activeAlbumGang.nombre.toLowerCase();
                      return comment.includes(gangName) || name.includes(gangName);
                    });

                    // 6. Eventos Históricos
                    const gangEvents = activeAlbumGang.cronologiaEventos || [];

                    // 7. Relaciones
                    const gangRelations = activeAlbumGang.relaciones || [];

                    // 8. Análisis Automático
                    let riskScore = 3.0; // Baseline
                    if (activeAlbumGang.peligrosidad === "Crítico") riskScore += 3.0;
                    else if (activeAlbumGang.peligrosidad === "Alto") riskScore += 2.0;
                    else if (activeAlbumGang.peligrosidad === "Medio") riskScore += 1.0;
                    riskScore += Math.min(2.0, gangMembers.length * 0.2);
                    const riskText = riskScore >= 7.0 ? "Crítico" : riskScore >= 5.0 ? "Alto" : riskScore >= 3.0 ? "Medio" : "Bajo";

                    const corridorCount = (activeAlbumGang.geometrias || []).filter(s => s.tipo === "corredor").length;
                    const growthTrend = gangMembers.length >= 8 ? "Expansión Territorial Alta" : gangMembers.length >= 4 ? "Estable / Crecimiento Moderado" : "Bajo Control";
                    
                    const patterns: string[] = [];
                    if (lideres.length > 0 && sicarios.length > 0) {
                      patterns.push("Estructura Operativa Completa: Se detecta coexistencia de mando táctico (líderes) y ejecutores de calle (sicarios).");
                    }
                    if (gangZones.length > 1) {
                      patterns.push("Fraccionamiento Territorial: Presencia de múltiples cuadrantes de influencia DBSCAN denota una distribución descentralizada.");
                    }
                    const gangRivals = gangRelations.filter(r => r.tipo === "rival");
                    if (gangRivals.length > 0) {
                      patterns.push(`Conflicto de Frontera Activo: Rivalidad declarada con ${gangRivals.map(r => r.pandillaNombre).join(", ")}, elevando el riesgo de colisión.`);
                    }
                    if (patterns.length === 0) {
                      patterns.push("Célula Local Autónoma: Estructura simple orientada al control de un cuadrante menor.");
                    }

                    // Navigation handlers
                    const zoomToCoords = (coords: { lat: number; lng: number }, elementData: any) => {
                      setSelectedGisElement(elementData);
                      setGeointSubTab("mapa");
                      setTimeout(() => {
                        if (mapInstance) {
                          mapInstance.panTo(coords);
                          mapInstance.setZoom(16);
                        }
                      }, 100);
                    };

                    const handleMemberClick = (m: GangMember) => {
                      const node = gangNodes.find(n => n.alias === m.alias || n.alias === m.nombre);
                      if (node) {
                        zoomToCoords(node.location, {
                          tipo: "Domicilio de Integrante",
                          titulo: node.alias || "Integrante",
                          subtitulo: node.gang,
                          rol: node.rol || "Integrante",
                          detalle: node.domicilioExacto || "Sin dirección exacta registrada.",
                          gang: node.gang,
                          color: getGangColor(node.gang),
                          lat: node.location.lat,
                          lng: node.location.lng,
                          source: node.source
                        });
                        setSelectedGisNode(node);
                      } else {
                        alert("⚠️ Este integrante no tiene coordenadas válidas en el mapa.");
                      }
                    };

                    const handleZoneClick = (z: any) => {
                      if (z.points && z.points.length > 0) {
                        zoomToCoords(z.points[0], {
                          tipo: "Agrupamiento de domicilios",
                          titulo: `Agrupamiento de domicilios (DBSCAN)`,
                          subtitulo: z.gang,
                          detalle: `Área de control territorial calculada mediante agrupamiento de domicilios. Contiene ${z.memberCount} integrantes. Score: ${z.influence_score}.`,
                          gang: z.gang,
                          color: getGangColor(z.gang),
                          lat: z.points[0].lat,
                          lng: z.points[0].lng,
                          source: "Análisis Espacial DBSCAN"
                        });
                        setSelectedGisZone(z);
                      }
                    };

                    const handleEventClick = (ev: any) => {
                      const coords = parseCoordinates(ev.lugar);
                      if (coords) {
                        zoomToCoords(coords, {
                          tipo: `Evento Histórico - ${ev.categoria?.toUpperCase() || "INTELIGENCIA"}`,
                          titulo: ev.titulo,
                          subtitulo: activeAlbumGang.nombre,
                          detalle: ev.descripcion || "Registro histórico de interés criminológico.",
                          gang: activeAlbumGang.nombre,
                          color: getGangColor(activeAlbumGang.nombre),
                          lat: coords.lat,
                          lng: coords.lng,
                          date: ev.fecha,
                          source: "Cronología CEIPOL"
                        });
                      } else {
                        alert("⚠️ Este evento no tiene coordenadas georreferenciadas.");
                      }
                    };

                    const handleResaltarGang = () => {
                      setSelectedGangsForGis([activeAlbumGang.nombre]);
                      setGeointSubTab("mapa");
                      if (gangNodes.length > 0) {
                        setTimeout(() => {
                          if (mapInstance) {
                            mapInstance.panTo(gangNodes[0].location);
                            mapInstance.setZoom(13);
                          }
                        }, 100);
                      }
                    };

                    return (
                      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                        
                        {/* LEFT COLUMN: GENERAL & STRUCTURE (7 cols) */}
                        <div className="lg:col-span-7 space-y-6">
                          
                          {/* 1. IDENTIDAD GENERAL */}
                          <div className="bg-slate-900/40 border border-slate-800 rounded-xl p-5 shadow space-y-4">
                            <div className="flex justify-between items-start border-b border-slate-800 pb-2">
                              <h4 className="text-xs font-black text-sky-400 uppercase tracking-wider flex items-center gap-1.5">
                                🧠 1. Identidad General
                              </h4>
                              <button
                                type="button"
                                onClick={handleResaltarGang}
                                className="px-2.5 py-1 bg-sky-950 hover:bg-sky-900 text-sky-400 border border-sky-850 rounded text-[10px] font-bold uppercase transition-colors"
                              >
                                🗺️ Resaltar en Mapa Táctico
                              </button>
                            </div>
                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
                              <div>
                                <span className="text-[10px] text-slate-500 uppercase font-bold block">Nombre</span>
                                <span className="font-extrabold text-slate-200 mt-1 block uppercase">{activeAlbumGang.nombre}</span>
                              </div>
                              <div>
                                <span className="text-[10px] text-slate-500 uppercase font-bold block">Código Interno</span>
                                <span className="font-mono font-bold text-slate-200 mt-1 block">{codeSnippet}</span>
                              </div>
                              <div>
                                <span className="text-[10px] text-slate-500 uppercase font-bold block">Nivel de Actividad</span>
                                <span className="font-bold text-emerald-400 mt-1 block uppercase">{activeAlbumGang.estatus}</span>
                              </div>
                              <div>
                                <span className="text-[10px] text-slate-500 uppercase font-bold block">Peligrosidad</span>
                                <span className={`inline-block px-1.5 py-0.5 rounded text-[10px] font-black uppercase mt-1 ${
                                  activeAlbumGang.peligrosidad === "Crítico" ? "bg-red-950 text-red-400 border border-red-900/40" :
                                  activeAlbumGang.peligrosidad === "Alto" ? "bg-orange-950 text-orange-400 border border-orange-900/40" :
                                  "bg-sky-950 text-sky-400 border border-sky-900/40"
                                }`}>
                                  {activeAlbumGang.peligrosidad || "Medio"}
                                </span>
                              </div>
                            </div>
                            <div className="text-xs bg-slate-950/40 p-3 rounded-lg border border-slate-850">
                              <span className="text-[9px] text-slate-500 uppercase font-bold block">Zona Principal de Operación</span>
                              <p className="text-slate-300 mt-1 font-semibold">{activeAlbumGang.zonaInfluencia || "Sin delimitar en catálogo."}</p>
                            </div>
                          </div>

                          {/* 2. ESTRUCTURA CRIMINAL */}
                          <div className="bg-slate-900/40 border border-slate-800 rounded-xl p-5 shadow space-y-4">
                            <h4 className="text-xs font-black text-sky-400 uppercase tracking-wider border-b border-slate-800 pb-2 flex items-center justify-between">
                              <span>👥 2. Estructura Criminal ({gangMembers.length} integrantes)</span>
                              <span className="text-[10px] text-slate-500 font-bold">Haz clic en un integrante para ubicar su domicilio</span>
                            </h4>

                            {gangMembers.length === 0 ? (
                              <p className="text-xs text-slate-500 italic text-center py-4">No hay integrantes registrados en esta pandilla.</p>
                            ) : (
                              <div className="space-y-4 max-h-[380px] overflow-y-auto pr-1">
                                {/* Group: Líderes */}
                                {lideres.length > 0 && (
                                  <div className="space-y-2">
                                    <h5 className="text-[10px] text-rose-400 font-black uppercase tracking-wider flex items-center gap-1">👑 Líderes / Mandos ({lideres.length})</h5>
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                      {lideres.map((m, i) => (
                                        <div key={i} onClick={() => handleMemberClick(m)} className="flex items-center gap-2.5 p-2 bg-slate-950/50 hover:bg-slate-900/60 border border-slate-850 rounded-lg cursor-pointer transition-all hover:scale-[1.01]">
                                          <span className="w-8 h-8 rounded-full border border-slate-800 inline-flex items-center justify-center overflow-hidden"><DossierPrimaryPhoto primaryUrl={albumDossierPhotos[albumMembers.indexOf(m)]?.primary?.derivedUrl} legacyUrl={m.fotografiaUrl} sex={m.sexo} alt={m.alias || m.nombre} /></span>
                                          <div className="min-w-0 flex-1">
                                            <p className="text-xs font-bold text-slate-200 truncate">"{m.alias || "Sin alias"}"</p>
                                            <p className="text-[9px] text-slate-400 truncate">{m.nombre || "Nombre sin registrar"}</p>
                                          </div>
                                          <span className="text-[8px] font-black uppercase px-1.5 py-0.5 bg-rose-950/40 text-rose-400 border border-rose-900/30 rounded">LÍDER</span>
                                        </div>
                                      ))}
                                    </div>
                                  </div>
                                )}

                                {/* Group: Sicarios */}
                                {sicarios.length > 0 && (
                                  <div className="space-y-2">
                                    <h5 className="text-[10px] text-amber-500 font-black uppercase tracking-wider flex items-center gap-1">🎯 Sicarios / Distribuidores ({sicarios.length})</h5>
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                      {sicarios.map((m, i) => (
                                        <div key={i} onClick={() => handleMemberClick(m)} className="flex items-center gap-2.5 p-2 bg-slate-950/50 hover:bg-slate-900/60 border border-slate-850 rounded-lg cursor-pointer transition-all hover:scale-[1.01]">
                                          <span className="w-8 h-8 rounded-full border border-slate-800 inline-flex items-center justify-center overflow-hidden"><DossierPrimaryPhoto primaryUrl={albumDossierPhotos[albumMembers.indexOf(m)]?.primary?.derivedUrl} legacyUrl={m.fotografiaUrl} sex={m.sexo} alt={m.alias || m.nombre} /></span>
                                          <div className="min-w-0 flex-1">
                                            <p className="text-xs font-bold text-slate-200 truncate">"{m.alias || "Sin alias"}"</p>
                                            <p className="text-[9px] text-slate-400 truncate">{m.nombre || "Nombre sin registrar"}</p>
                                          </div>
                                          <span className="text-[8px] font-black uppercase px-1.5 py-0.5 bg-amber-950/40 text-amber-500 border border-amber-900/30 rounded">SICARIO</span>
                                        </div>
                                      ))}
                                    </div>
                                  </div>
                                )}

                                {/* Group: Halcones */}
                                {halcones.length > 0 && (
                                  <div className="space-y-2">
                                    <h5 className="text-[10px] text-sky-400 font-black uppercase tracking-wider flex items-center gap-1">👁️ Halcones / Vigilantes ({halcones.length})</h5>
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                      {halcones.map((m, i) => (
                                        <div key={i} onClick={() => handleMemberClick(m)} className="flex items-center gap-2.5 p-2 bg-slate-950/50 hover:bg-slate-900/60 border border-slate-850 rounded-lg cursor-pointer transition-all hover:scale-[1.01]">
                                          <span className="w-8 h-8 rounded-full border border-slate-800 inline-flex items-center justify-center overflow-hidden"><DossierPrimaryPhoto primaryUrl={albumDossierPhotos[albumMembers.indexOf(m)]?.primary?.derivedUrl} legacyUrl={m.fotografiaUrl} sex={m.sexo} alt={m.alias || m.nombre} /></span>
                                          <div className="min-w-0 flex-1">
                                            <p className="text-xs font-bold text-slate-200 truncate">"{m.alias || "Sin alias"}"</p>
                                            <p className="text-[9px] text-slate-400 truncate">{m.nombre || "Nombre sin registrar"}</p>
                                          </div>
                                          <span className="text-[8px] font-black uppercase px-1.5 py-0.5 bg-sky-950/40 text-sky-400 border border-sky-900/30 rounded">HALCÓN</span>
                                        </div>
                                      ))}
                                    </div>
                                  </div>
                                )}

                                {/* Group: Operadores */}
                                {operadores.length > 0 && (
                                  <div className="space-y-2">
                                    <h5 className="text-[10px] text-purple-400 font-black uppercase tracking-wider flex items-center gap-1">⚙️ Operadores ({operadores.length})</h5>
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                      {operadores.map((m, i) => (
                                        <div key={i} onClick={() => handleMemberClick(m)} className="flex items-center gap-2.5 p-2 bg-slate-950/50 hover:bg-slate-900/60 border border-slate-850 rounded-lg cursor-pointer transition-all hover:scale-[1.01]">
                                          <span className="w-8 h-8 rounded-full border border-slate-800 inline-flex items-center justify-center overflow-hidden"><DossierPrimaryPhoto primaryUrl={albumDossierPhotos[albumMembers.indexOf(m)]?.primary?.derivedUrl} legacyUrl={m.fotografiaUrl} sex={m.sexo} alt={m.alias || m.nombre} /></span>
                                          <div className="min-w-0 flex-1">
                                            <p className="text-xs font-bold text-slate-200 truncate">"{m.alias || "Sin alias"}"</p>
                                            <p className="text-[9px] text-slate-400 truncate">{m.nombre || "Nombre sin registrar"}</p>
                                          </div>
                                          <span className="text-[8px] font-black uppercase px-1.5 py-0.5 bg-purple-950/40 text-purple-400 border border-purple-900/30 rounded">OPERADOR</span>
                                        </div>
                                      ))}
                                    </div>
                                  </div>
                                )}

                                {/* Group: Miembros standard */}
                                {miembros.length > 0 && (
                                  <div className="space-y-2">
                                    <h5 className="text-[10px] text-slate-400 font-black uppercase tracking-wider flex items-center gap-1">🟢 Miembros / Colaboradores ({miembros.length})</h5>
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                      {miembros.map((m, i) => (
                                        <div key={i} onClick={() => handleMemberClick(m)} className="flex items-center gap-2.5 p-2 bg-slate-950/50 hover:bg-slate-900/60 border border-slate-850 rounded-lg cursor-pointer transition-all hover:scale-[1.01]">
                                          <span className="w-8 h-8 rounded-full border border-slate-850 inline-flex items-center justify-center overflow-hidden"><DossierPrimaryPhoto primaryUrl={albumDossierPhotos[albumMembers.indexOf(m)]?.primary?.derivedUrl} legacyUrl={m.fotografiaUrl} sex={m.sexo} alt={m.alias || m.nombre} /></span>
                                          <div className="min-w-0 flex-1">
                                            <p className="text-xs font-bold text-slate-200 truncate">"{m.alias || "Sin alias"}"</p>
                                            <p className="text-[9px] text-slate-400 truncate">{m.nombre || "Nombre sin registrar"}</p>
                                          </div>
                          <span className="text-[8px] font-black uppercase px-1.5 py-0.5 bg-slate-900 text-slate-400 border border-slate-800 rounded">MIEMBRO</span>
                                        </div>
                                      ))}
                                    </div>
                                  </div>
                                )}
                              </div>
                            )}
                          </div>

                          {/* 3. DOMICILIOS REGISTRADOS */}
                          <div className="bg-slate-900/40 border border-slate-800 rounded-xl p-5 shadow space-y-4">
                            <h4 className="text-xs font-black text-sky-400 uppercase tracking-wider border-b border-slate-800 pb-2">
                              🏠 3. Domicilios Registrados & Cartografía Embebida
                            </h4>
                            
                            {/* Embedded Map */}
                            {isLoaded && (
                              <div className="w-full h-[250px] rounded-lg border border-slate-850 overflow-hidden shadow-inner bg-slate-950 relative">
                                {/* Compact overlay controls */}
                                <div className="absolute top-2 right-2 z-10 flex items-center gap-1.5 bg-slate-950/90 border border-slate-850 p-1.5 rounded-lg shadow-xl">
                                  <button
                                    onClick={handleMiniZoomIn}
                                    className="w-5 h-5 rounded bg-slate-900 hover:bg-slate-800 text-white font-extrabold text-[10px] border border-slate-800 flex items-center justify-center cursor-pointer select-none"
                                  >
                                    +
                                  </button>
                                  <button
                                    onClick={handleMiniZoomOut}
                                    className="w-5 h-5 rounded bg-slate-900 hover:bg-slate-800 text-white font-extrabold text-[10px] border border-slate-800 flex items-center justify-center cursor-pointer select-none"
                                  >
                                    -
                                  </button>
                                  <button
                                    onClick={() => handleMiniResetView(activeAlbumGang.coordenadas || (gangNodes[0]?.location) || undefined)}
                                    className="px-1.5 h-5 rounded bg-slate-900 hover:bg-slate-800 text-slate-350 font-bold text-[8px] uppercase border border-slate-800 flex items-center justify-center cursor-pointer select-none"
                                  >
                                    Rst
                                  </button>
                                  <span className="w-[1px] h-3 bg-slate-800 mx-0.5"></span>
                                  <button
                                    onClick={() => setBaseLayer("standard")}
                                    className={`py-0.5 px-1 rounded text-[7px] font-black uppercase border transition-all ${
                                      baseLayer === "standard"
                                        ? "bg-blue-600/20 text-blue-400 border-blue-500/40"
                                        : "bg-slate-900 border-slate-800 text-slate-500"
                                    }`}
                                  >
                                    Map
                                  </button>
                                  <button
                                    onClick={() => setBaseLayer("satellite")}
                                    className={`py-0.5 px-1 rounded text-[7px] font-black uppercase border transition-all ${
                                      baseLayer === "satellite"
                                        ? "bg-blue-600/20 text-blue-400 border-blue-500/40"
                                        : "bg-slate-900 border-slate-800 text-slate-500"
                                    }`}
                                  >
                                    Sat
                                  </button>
                                </div>

                                <GoogleMap
                                  mapContainerStyle={{ width: "100%", height: "100%" }}
                                  center={activeAlbumGang.coordenadas || (gangNodes[0]?.location) || canonicalProjectCenter || { lat: 21.8853, lng: -102.2916 }}
                                  zoom={13}
                                  onLoad={(map) => setMiniMapInstance(map)}
                                  mapTypeId={baseLayer === "standard" ? "roadmap" : "satellite"}
                                  options={{
                                    streetViewControl: false,
                                    mapTypeControl: false,
                                    fullscreenControl: false,
                                    styles: baseLayer === "standard" ? darkMapStyles : [],
                                    disableDefaultUI: true,
                                    scrollwheel: false,
                                    gestureHandling: "cooperative"
                                  }}
                                >
                                  <PandillasExecutivePinLayer gangs={[activeAlbumGang]}/>
                                  {gangNodes.map(node => (
                                    <Marker
                                      key={node.member_id}
                                      position={node.location}
                                      icon={getMarkerIcon(node.rol, getGangColor(node.gang))}
                                      title={node.alias}
                                      onMouseOver={()=>setHoveredMiniPin(node)}
                                      onMouseOut={()=>setHoveredMiniPin(null)}
                                    />
                                  ))}
                                  {hoveredMiniPin&&gangNodes.some(n=>n.member_id===hoveredMiniPin.member_id)&&<InfoWindow position={hoveredMiniPin.location} options={{disableAutoPan:true}} onCloseClick={()=>setHoveredMiniPin(null)}><div className="max-w-xs text-xs text-slate-950"><strong>{hoveredMiniPin.alias||'Integrante registrado'}</strong><p>{hoveredMiniPin.gang} · {hoveredMiniPin.rol||'Sin rol registrado'}</p><p>{hoveredMiniPin.domicilioExacto||'Sin domicilio registrado'}</p></div></InfoWindow>}
                                </GoogleMap>
                              </div>
                            )}

                            {/* Addresses List */}
                            <div className="space-y-1.5 max-h-[220px] overflow-y-auto text-xs pr-1">
                              {gangMembers.map((m, i) => {
                                const node = gangNodes.find(n => n.alias === m.alias || n.alias === m.nombre);
                                return (
                                  <div key={i} onClick={() => handleMemberClick(m)} className="p-2.5 bg-slate-950/40 border border-slate-900 rounded-lg hover:bg-slate-900/35 transition-colors cursor-pointer flex justify-between items-center gap-4">
                                    <div className="min-w-0 flex-1">
                                      <p className="font-extrabold text-slate-200">🏠 "{m.alias || "Integrante"}"</p>
                                      <p className="text-[10px] text-slate-400 truncate mt-0.5">{m.domicilioConocido || "Sin dirección exacta registrada."}</p>
                                    </div>
                                    {node ? (
                                      <div className="flex flex-col items-end shrink-0">
                                        <span className="font-mono text-[9px] text-emerald-400 font-bold">{node.location.lat.toFixed(5)}, {node.location.lng.toFixed(5)}</span>
                                        <span className="text-[8px] bg-emerald-950/50 text-emerald-400 border border-emerald-900/30 px-1 rounded font-bold uppercase tracking-wider mt-0.5">GEORREFERENCIADO</span>
                                      </div>
                                    ) : (
                                      <span className="text-[8px] bg-slate-900 text-slate-500 border border-slate-800 px-1 rounded font-bold uppercase tracking-wider shrink-0">SIN COORDENADAS</span>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          </div>

                        </div>

                        {/* RIGHT COLUMN: ZONES, PHOTOS, TIMELINE, RELATIONS & AI (5 cols) */}
                        <div className="lg:col-span-5 space-y-6">
                          
                          {/* 4. ZONAS DE INFLUENCIA */}
                          <div className="bg-slate-900/40 border border-slate-800 rounded-xl p-5 shadow space-y-4">
                            <h4 className="text-xs font-black text-sky-400 uppercase tracking-wider border-b border-slate-800 pb-2">
                              🗺️ 4. Agrupamientos de domicilios
                            </h4>
                            {gangZones.length === 0 ? (
                              <p className="text-xs text-slate-500 italic text-center py-4">No hay agrupamientos DBSCAN calculados para esta pandilla. Se requiere un mínimo de 2 integrantes geolocalizados.</p>
                            ) : (
                              <div className="space-y-2">
                                {gangZones.map((z, idx) => (
                                  <div key={idx} onClick={() => handleZoneClick(z)} className="p-3 bg-slate-950/40 hover:bg-slate-900/35 border border-slate-900 rounded-xl transition-all cursor-pointer space-y-2 relative overflow-hidden" style={{ borderLeft: `4px solid ${getGangColor(z.gang)}` }}>
                                    <div className="flex justify-between items-center">
                                      <span className="text-[9px] font-black uppercase text-slate-400">POLÍGONO DBSCAN</span>
                                      <span className={`px-1.5 py-0.5 rounded text-[8px] font-black uppercase ${
                                        z.intensity === "alto" ? "bg-red-950 text-red-400 border border-red-900/40" :
                                        z.intensity === "medio" ? "bg-orange-950 text-orange-400 border border-orange-900/40" :
                                        "bg-yellow-950 text-yellow-400 border border-yellow-900/40"
                                      }`}>
                                        INTENSIDAD {z.intensity.toUpperCase()}
                                      </span>
                                    </div>
                                    <p className="text-xs text-slate-200 leading-normal font-semibold">
                                      Área de influencia con un total de <strong>{z.memberCount} integrantes</strong> agrupados.
                                    </p>
                                    <div className="grid grid-cols-2 gap-2 text-[10px]">
                                      <div>
                                        <span className="text-slate-500 block font-bold">Score de Influencia:</span>
                                        <span className="text-sky-400 font-extrabold">{z.influence_score}</span>
                                      </div>
                                      <div>
                                        <span className="text-slate-500 block font-bold">Densidad / km²:</span>
                                        <span className="text-emerald-400 font-extrabold">{z.density}</span>
                                      </div>
                                    </div>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>

                          <div className="space-y-4"><PandillasGangImageGallery key={activeAlbumGang.id+':graffiti'} gangId={activeAlbumGang.id!} kind="GRAFFITI" enabled={false} readOnly/>
                          <PandillasGangImageGallery key={activeAlbumGang.id+':group'} gangId={activeAlbumGang.id!} kind="GROUP" enabled={false} readOnly/></div>
                          {/* 5. EVIDENCIA VISUAL */}
                          <div className="bg-slate-900/40 border border-slate-800 rounded-xl p-5 shadow space-y-4">
                            <h4 className="text-xs font-black text-sky-400 uppercase tracking-wider border-b border-slate-800 pb-2">
                              📸 5. Evidencia Visual
                            </h4>
                            
                            {gangGraffiti.length === 0 && associatedPhotos.length === 0 ? (
                              <p className="text-xs text-slate-500 italic text-center py-4">Sin evidencia heredada en este apartado. Consulte también las galerías de grafitis y fotografías grupales.</p>
                            ) : (
                              <div className="grid grid-cols-2 gap-2 max-h-[220px] overflow-y-auto pr-1">
                                {gangGraffiti.map((img, i) => (
                                  <div key={i} className="bg-slate-950/40 border border-slate-900 rounded-lg overflow-hidden relative group">
                                    <img src={img.url} alt="Grafiti" className="w-full h-24 object-cover" />
                                    <div className="p-1.5 text-[9px] text-slate-400 truncate bg-slate-950/80 absolute bottom-0 left-0 right-0">
                                      🎨 {img.descripcion || "Marcaje Territorial"}
                                    </div>
                                  </div>
                                ))}
                                {associatedPhotos.map((img, i) => (
                                  <div key={i} className="bg-slate-950/40 border border-slate-900 rounded-lg overflow-hidden relative group">
                                    <img src={img.imageUrl || img.url} alt="Foto" className="w-full h-24 object-cover" />
                                    <div className="p-1.5 text-[9px] text-slate-400 truncate bg-slate-950/80 absolute bottom-0 left-0 right-0">
                                      📸 {img.description || "Foto de Evidencia"}
                                    </div>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>

                          {/* 6. EVENTOS HISTÓRICOS */}
                          <div className="bg-slate-900/40 border border-slate-800 rounded-xl p-5 shadow space-y-4">
                            <h4 className="text-xs font-black text-sky-400 uppercase tracking-wider border-b border-slate-800 pb-2">
                              ⚠️ 6. Eventos Históricos
                            </h4>
                            {gangEvents.length === 0 ? (
                              <p className="text-xs text-slate-500 italic text-center py-4">No hay incidentes registrados en la cronología.</p>
                            ) : (
                              <div className="space-y-2.5 max-h-[250px] overflow-y-auto pr-1">
                                {gangEvents.map((ev, i) => (
                                  <div key={ev.id || i} onClick={() => handleEventClick(ev)} className="p-2.5 bg-slate-950/40 border border-slate-900 hover:bg-slate-900/35 rounded-lg cursor-pointer transition-colors space-y-1 relative">
                                    <div className="flex justify-between items-center text-[9px]">
                                      <span className="text-slate-500 font-bold">{ev.fecha}</span>
                                      <span className={`px-1 rounded-[3px] font-black uppercase text-[8px] ${
                                        ev.gravedad === "Crítica" ? "bg-red-500" : ev.gravedad === "Alta" ? "bg-orange-500" : "bg-sky-500"
                                      }`}>
                                        {ev.gravedad}
                                      </span>
                                    </div>
                                    <h5 className="text-xs font-bold text-slate-200 uppercase truncate">💥 {ev.titulo}</h5>
                                    <p className="text-[10px] text-slate-400 leading-normal line-clamp-2">{ev.descripcion}</p>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>

                          {/* 7. RELACIONES */}
                          <div className="bg-slate-900/40 border border-slate-800 rounded-xl p-5 shadow space-y-4">
                            <h4 className="text-xs font-black text-sky-400 uppercase tracking-wider border-b border-slate-800 pb-2">
                              🔗 7. Relaciones & Alianzas
                            </h4>
                            {gangRelations.length === 0 ? (
                              <p className="text-xs text-slate-500 italic text-center py-4">No hay relaciones inter-pandillas declaradas.</p>
                            ) : (
                              <div className="space-y-2">
                                {gangRelations.map((rel, i) => (
                                  <div key={i} className="p-2.5 bg-slate-950/40 border border-slate-900 rounded-lg flex items-center justify-between gap-4 text-xs">
                                    <div className="min-w-0">
                                      <p className="font-extrabold text-slate-200">👥 {rel.pandillaNombre}</p>
                                      <p className="text-[10px] text-slate-500 font-semibold uppercase mt-0.5">{rel.tipoVinculo || "Actividad delictiva"}</p>
                                    </div>
                                    <span className={`px-2 py-0.5 rounded text-[9px] font-black uppercase shrink-0 ${
                                      rel.tipo === "rival" ? "bg-red-950 text-red-400 border border-red-900/40" : "bg-emerald-950 text-emerald-400 border border-emerald-900/40"
                                    }`}>
                                      {rel.tipo === "rival" ? "⚔️ RIVAL" : "🤝 ALIANZA"}
                                    </span>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>

                          {/* 8. ANÁLISIS AUTOMÁTICO */}
                          <div className="bg-slate-900/40 border border-slate-800 rounded-xl p-5 shadow space-y-4">
                            <h4 className="text-xs font-black text-sky-400 uppercase tracking-wider border-b border-slate-800 pb-2">
                              📈 8. Análisis Automático (GEOINT AI)
                            </h4>
                            <div className="space-y-3.5 text-xs">
                              <div className="grid grid-cols-2 gap-3">
                                <div className="bg-slate-950/30 p-2.5 rounded-lg border border-slate-900">
                                  <span className="text-[9px] text-slate-500 font-bold uppercase block">Riesgo Calculado</span>
                                  <span className={`font-black uppercase text-xs mt-1 block ${
                                    riskText === "Crítico" ? "text-red-400 animate-pulse" : riskText === "Alto" ? "text-orange-400" : "text-sky-400"
                                  }`}>{riskText} ({riskScore.toFixed(1)}/10)</span>
                                </div>
                                <div className="bg-slate-950/30 p-2.5 rounded-lg border border-slate-900">
                                  <span className="text-[9px] text-slate-500 font-bold uppercase block">Tendencia de Crecimiento</span>
                                  <span className="font-extrabold text-slate-200 mt-1 block truncate">{growthTrend}</span>
                                </div>
                              </div>
                              <div className="bg-slate-950/30 p-2.5 rounded-lg border border-slate-900">
                                <span className="text-[9px] text-slate-500 font-bold uppercase block">Movilidad y Control</span>
                                <span className="font-extrabold text-slate-300 mt-1 block">
                                  {corridorCount} Corredores de Movilidad Tácticos identificados en cuadrícula.
                                </span>
                              </div>
                              <div className="space-y-1.5">
                                <span className="text-[9px] text-slate-500 font-bold uppercase block">Patrones Operacionales Inferidos</span>
                                <div className="space-y-1.5">
                                  {patterns.map((pat, idx) => (
                                    <div key={idx} className="p-2.5 bg-sky-950/20 text-sky-300 border border-sky-900/30 rounded-lg text-[10.5px] leading-normal flex items-start gap-1.5">
                                      <span className="text-sky-400 mt-0.5">🧠</span>
                                      <span>{pat}</span>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            </div>
                          </div>

                        </div>
                      </div>
                    );
                  })()}
                </div>
              </div>
            )}
            <PandillasReportPrintControls key={reportActiveDraft?.reportIdentity?.id??'NO_REPORT'} draft={reportActiveDraft} save={()=>saveReportFields(reportActiveDraft)}/>
          </div>
        )}
        {/* TAB 6: SWEEPS & SPECIALIZED REPORTS */}
        {activeTab === "barridos" && (
          <div className="space-y-6">
            {/* TARGET CAPTURE & EXECUTION HEADER */}
            <div className="bg-slate-900/30 border border-slate-800 rounded-2xl p-5 shadow-lg space-y-4">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="space-y-1">
                  <h3 className="text-sm font-black text-slate-200 uppercase tracking-wide">📡 Parametrizar Barrido Geointeligente CEIPOL</h3>
                  <p className="text-[10px] text-slate-400">Seleccione el objeto de rastreo y unifique la búsqueda con Vertex AI.</p>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <div className="flex items-center gap-1.5 bg-slate-950 p-1.5 rounded-lg border border-slate-800">
                    <span className="text-xs text-slate-400 px-2 font-extrabold uppercase">Objetivo:</span>
                    {[
                      { id: "all", label: "Toda Pandilla" },
                      { id: "member", label: "Integrante" },
                      { id: "zone", label: "Zona" },
                      { id: "shape", label: "Geometría GIS" }
                    ].map(tar => (
                      <button
                        key={tar.id}
                        type="button"
                        onClick={() => {
                          setBarridoTarget(tar.id as any);
                          setSelectedTargetId("");
                        }}
                        className={`px-3 py-1 rounded text-[10px] font-black uppercase transition-all ${
                          barridoTarget === tar.id
                            ? "bg-sky-500 text-slate-950"
                            : "text-slate-400 hover:text-slate-200"
                        }`}
                      >
                        {tar.label}
                      </button>
                    ))}
                  </div>

                  {/* Selective target dropdowns */}
                  {barridoTarget === "member" && (
                    <select
                      value={selectedTargetId}
                      onChange={e => setSelectedTargetId(e.target.value)}
                      className="bg-slate-950 border border-slate-800 rounded p-1.5 text-xs text-slate-200 font-extrabold"
                    >
                      <option value="">Seleccione Integrante...</option>
                      {integrantes.map((m, idx) => (
                        <option key={idx} value={m.alias || m.nombre}>
                          {m.alias || m.nombre} ({m.estatusPandilla})
                        </option>
                      ))}
                    </select>
                  )}

                  {barridoTarget === "shape" && (
                    <select
                      value={selectedTargetId}
                      onChange={e => setSelectedTargetId(e.target.value)}
                      className="bg-slate-950 border border-slate-800 rounded p-1.5 text-xs text-slate-200 font-extrabold"
                    >
                      <option value="">Seleccione Capa GIS...</option>
                      {geometrias.map(geo => (
                        <option key={geo.id} value={geo.id}>
                          {geo.nombre} ({geo.tipo})
                        </option>
                      ))}
                    </select>
                  )}

                  <button aria-busy={!!(isAnalyzing)}
                    onClick={handleExecuteTargetedSweep}
                    disabled={!caseEnabled || isAnalyzing}
                    className="px-5 py-2 rounded-lg bg-gradient-to-r from-sky-400 to-indigo-600 hover:from-sky-300 hover:to-indigo-500 text-slate-950 text-xs font-black uppercase shadow-lg"
                  >
                    📡 Lanzar Barrido
                  </button>
                </div>
              </div>

              {isAnalyzing && (
                <div className="p-8 border border-sky-500/20 bg-slate-950/80 rounded-xl flex flex-col items-center justify-center space-y-3">
                  <div className="animate-spin rounded-full h-8 w-8 border-4 border-sky-500 border-t-transparent" />
                  <p className="text-xs text-sky-400 font-mono tracking-widest uppercase animate-pulse">{analyzeStep}</p>
                </div>
              )}
            </div>

            {/* RESULTS VIEW REPORT & PRODUCTS */}
            {analysisResult && (
              <div className="space-y-6">
                {(analysisResult as any).placesInfo && <GooglePlacesSourcePanel data={(analysisResult as any).placesInfo}/>}
                {(analysisResult as any).rssInfo && <RssNewsSourcePanel data={(analysisResult as any).rssInfo}/>}
                {(analysisResult as any).xInfo && <XSourcePanel data={(analysisResult as any).xInfo}/>}
                {(analysisResult as any).googleWebInfo && <GoogleWebSourcePanel data={(analysisResult as any).googleWebInfo}/>}
                {(analysisResult as any).telegramInfo && <TelegramSourcePanel data={(analysisResult as any).telegramInfo}/>}
                {(analysisResult as any).streetViewInfo && <div className="rounded-lg border border-slate-700 p-3 text-sm">
                  <strong>Street View: {(analysisResult as any).streetViewInfo.status}</strong>
                  <p>Muestras consultadas: {(analysisResult as any).streetViewInfo.processed ?? 0} de {(analysisResult as any).streetViewInfo.plan?.totalSamples ?? 0}. Panoramas analizados: {(analysisResult as any).streetViewInfo.counts?.analyzed ?? 0}. Muestras sin observación: {(analysisResult as any).streetViewInfo.unobservedSamples?.length ?? 0}.</p>
                  <p>Imágenes históricas y resultados pendientes de revisión. La consulta de las muestras no acredita cobertura visual continua ni condiciones actuales.</p>
                  <p>Vialidades de referencia: INEGI {(analysisResult as any).streetViewInfo.plan?.roadReferenceYear ?? 'fecha no disponible'}. Las calles posteriores a esa cartografía pueden no estar representadas.</p>
                  <details className="mt-2"><summary>Consultar capturas y procedencia (hasta 20 panoramas)</summary>
                    {((analysisResult as any).streetViewInfo.observations||[]).slice(0,20).map((observation:any)=><div key={observation.panoId} className="mt-3 border-t border-slate-700 pt-2">
                      <p>Panorama: {observation.panoId}. Fecha de imagen: {observation.captureDate||'No disponible'}. Coordenadas: {observation.coordinates?.lat}, {observation.coordinates?.lng}.</p>
                      <div className="grid grid-cols-2 gap-2">{observation.captures.map((capture:any)=><a key={capture.heading} href={capture.imageReference} target="_blank" rel="noreferrer">Ver orientación {capture.heading}°</a>)}</div>
                    </div>)}
                  </details>
                </div>}
                <div className="flex rounded-lg border border-slate-800 bg-slate-950 p-1 gap-1 max-w-xl no-print">
                  <button
                    onClick={() => setActiveReport("estructura")}
                    className={`flex-1 py-1.5 rounded text-[10px] font-black uppercase transition-all ${
                      activeReport === "estructura" ? "bg-sky-500 text-slate-950" : "text-slate-400"
                    }`}
                  >
                    Reporte 1: Estructura & Vínculos
                  </button>
                  <button
                    onClick={() => setActiveReport("riesgo")}
                    className={`flex-1 py-1.5 rounded text-[10px] font-black uppercase transition-all ${
                      activeReport === "riesgo" ? "bg-sky-500 text-slate-950" : "text-slate-400"
                    }`}
                  >
                    Reporte 2: Riesgo Territorial
                  </button>
                  <button
                    onClick={() => setActiveReport("completo")}
                    className={`flex-1 py-1.5 rounded text-[10px] font-black uppercase transition-all ${
                      activeReport === "completo" ? "bg-sky-500 text-slate-950" : "text-slate-400"
                    }`}
                  >
                    Reporte 3: Informe Integral de Pandilla
                  </button>
                </div>

                {/* PRODUCT 1: STRUCTURE & LINK NETWORK */}
                {activeReport === "estructura" && (
                  <div id="print-structure-report" className="bg-slate-900/40 border border-slate-800 rounded-2xl p-8 space-y-6 shadow-2xl relative">
                    {informationReservation&&<p className="border border-amber-700 p-4 text-sm text-amber-200">{informationReservationText(informationReservation)}</p>}
                    <div className="flex justify-between border-b border-slate-800 pb-4">
                      <div>
                        <span className="text-[10px] font-black text-sky-400 uppercase tracking-widest">VISTA ANALÍTICA PRELIMINAR CEIPOL</span>
                        <h2 className="text-2xl font-black text-slate-100 uppercase mt-1">Estructura & Red de Vínculos</h2>
                      </div>
                      <div className="text-right">
                        <span className="text-xs font-bold text-slate-400 font-mono">Alias GEOINT heredado: {geoReportId || "Sin alias GEOINT heredado"}</span>
                        <p className="text-[10px] text-slate-500 mt-1">Fecha: {new Date().toLocaleDateString("es-MX")}</p>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      <div className="space-y-2">
                        <h4 className="text-xs font-black text-slate-400 uppercase tracking-wider">1. Identificación de la Pandilla</h4>
                        <div className="bg-slate-950/60 p-4 rounded-xl border border-slate-800 space-y-2 text-xs">
                          <p><strong className="text-slate-500 uppercase">Nombre:</strong> {nombre}</p>
                          {aliasConocidos && <p><strong className="text-slate-500 uppercase">Alias:</strong> {aliasConocidos}</p>}
                          <p><strong className="text-slate-500 uppercase">Estatus:</strong> <span className="text-sky-400 font-bold">{estatus}</span></p>
                          <p><strong className="text-slate-500 uppercase">Peligrosidad global:</strong> <span className="text-red-400 font-bold">{peligrosidad}</span></p>
                        </div>
                      </div>

                      <div className="space-y-2">
                        <h4 className="text-xs font-black text-slate-400 uppercase tracking-wider">2. Jerarquía & Organigrama Interno</h4>
                        <div className="bg-slate-950/60 p-4 rounded-xl border border-slate-800 text-xs space-y-2.5">
                          {integrantes.filter(m => m.estatusPandilla === "Líder" || m.estatusPandilla === "Segundo al mando").map((m, i) => (
                            <div key={i} className="flex justify-between items-center border-b border-slate-900 pb-1.5 last:border-0 last:pb-0">
                              <div>
                                <span className="font-extrabold text-slate-200">"{m.alias || "N/A"}"</span>
                                <p className="text-[10px] text-slate-500">Nombre: {m.nombre || "No ident."}</p>
                              </div>
                              <span className="px-2 py-0.5 rounded bg-red-950 text-red-400 text-[9px] font-black uppercase border border-red-800">
                                {m.estatusPandilla==='Otro'?m.rol:m.estatusPandilla||m.rol}
                              </span>
                            </div>
                          ))}
                          {integrantes.length === 0 && (
                            <p className="text-xs text-slate-500 italic">Sin integrantes documentados.</p>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="space-y-2">
                      <h4 className="text-xs font-black text-slate-400 uppercase tracking-wider">3. Red de Relaciones y Bilateralidad</h4>
                      <table className="w-full text-xs text-left bg-slate-950/60 rounded-xl border border-slate-800 overflow-hidden">
                        <thead>
                          <tr className="border-b border-slate-800 text-slate-500">
                            <th className="p-3">Pandilla Asociada</th>
                            <th className="p-3">Vínculo</th>
                            <th className="p-3">Detalle</th>
                            <th className="p-3">Severidad</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-900">
                          {relaciones.map((r, idx) => (
                            <tr key={idx} className="hover:bg-slate-900/20 text-slate-300">
                              <td className="p-3 font-extrabold uppercase">{r.pandillaNombre}</td>
                              <td className="p-3">
                                <span className={`px-2 py-0.5 rounded text-[9px] font-black uppercase ${
                                  r.tipo === "rival" ? "bg-red-950 text-red-400 border border-red-950" : "bg-emerald-950 text-emerald-400 border border-emerald-950"
                                }`}>
                                  {r.tipo}
                                </span>
                              </td>
                              <td className="p-3">{r.tipoVinculo}</td>
                              <td className="p-3 font-bold">{r.nivelSeveridad}</td>
                            </tr>
                          ))}
                          {relaciones.length === 0 && (
                            <tr>
                              <td colSpan={4} className="p-4 text-center text-xs text-slate-500 italic">No hay vínculos binarios cargados.</td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>

                    <div className="flex justify-end gap-3 pt-4 border-t border-slate-800">
                      <button
                        disabled={!caseEnabled} onClick={handleAttachReportToWorkspace}
                        className="px-4 py-2 rounded-lg border border-sky-500/40 bg-sky-950/30 hover:bg-sky-900/40 text-xs font-bold text-sky-400 uppercase"
                      >
                        📄 Anexar Reporte al Expediente
                      </button>
                      <button
                        onClick={() => void import('@/utils/governReportHtml').then(({printGovernedPage})=>printGovernedPage(projectId||activeProject?.id||selectedMasterGang?.projectId||'','Pan')).catch(error=>alert(error.message))}
                        className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-100 uppercase"
                      >
                        🖨️ Imprimir
                      </button>
                    </div>
                  </div>
                )}

                {/* PRODUCT 2: TERRITORIAL RISK */}
                {activeReport === "riesgo" && (
                  <div id="print-risk-report" className="bg-slate-900/40 border border-slate-800 rounded-2xl p-8 space-y-6 shadow-2xl relative">
                    {informationReservation&&<p className="border border-amber-700 p-4 text-sm text-amber-200">{informationReservationText(informationReservation)}</p>}
                    <div className="flex justify-between border-b border-slate-800 pb-4">
                      <div>
                        <span className="text-[10px] font-black text-sky-400 uppercase tracking-widest">VISTA ANALÍTICA PRELIMINAR CEIPOL</span>
                        <h2 className="text-2xl font-black text-slate-100 uppercase mt-1">Vista Analítica de Riesgo Territorial — No Certificada</h2>
                      </div>
                      <div className="text-right">
                        <span className="text-xs font-bold text-slate-400 font-mono">Alias GEOINT heredado: {geoReportId || "Sin alias GEOINT heredado"}</span>
                        <p className="text-[10px] text-slate-500 mt-1">Fecha: {new Date().toLocaleDateString("es-MX")}</p>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      <div className="space-y-2">
                        <h4 className="text-xs font-black text-slate-400 uppercase tracking-wider">1. Capas y Zonas de Influencia Georreferenciadas</h4>
                        <div className="bg-slate-950/60 p-4 rounded-xl border border-slate-800 space-y-2 text-xs">
                          {geometrias.map(geo => (
                            <div key={geo.id} className="flex justify-between border-b border-slate-900 pb-1.5 last:border-0 last:pb-0">
                              <div>
                                <span className="font-extrabold text-slate-300 uppercase">{geo.nombre}</span>
                                <p className="text-[10px] text-slate-500">Tipo: {geo.tipo} {geo.radio && `(R: ${geo.radio}m)`}</p>
                              </div>
                              <span className="text-sky-400 font-bold uppercase">{geo.nivelControlTerritorial}</span>
                            </div>
                          ))}
                          {geometrias.length === 0 && (
                            <p className="text-xs text-slate-500 italic">Sin capas GIS delineadas.</p>
                          )}
                        </div>
                      </div>

                      <div className="space-y-2">
                        <h4 className="text-xs font-black text-slate-400 uppercase tracking-wider">2. Diagnóstico Técnico Táctico</h4>
                        <div className="bg-slate-950/60 p-4 rounded-xl border border-slate-800 text-xs leading-relaxed font-medium text-slate-300">
                          {analysisResult.ficha.resumenInteligencia}
                        </div>
                      </div>
                    </div>

                    <div className="space-y-2">
                      <h4 className="text-xs font-black text-slate-400 uppercase tracking-wider">3. Cruzamiento de Actores con Alta Peligrosidad</h4>
                      <table className="w-full text-xs text-left bg-slate-950/60 rounded-xl border border-slate-800 overflow-hidden">
                        <thead>
                          <tr className="border-b border-slate-800 text-slate-500">
                            <th className="p-3">Alias</th>
                            <th className="p-3">Rol</th>
                            <th className="p-3">Riesgo Criminógeno</th>
                            <th className="p-3">Peligrosidad Calculada</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-900">
                          {integrantes.map((m, idx) => (
                            <tr key={idx} className="hover:bg-slate-900/20 text-slate-300">
                              <td className="p-3 font-extrabold uppercase">"{m.alias || "N/A"}"</td>
                              <td className="p-3">{m.estatusPandilla}</td>
                              <td className="p-3 font-semibold">{m.riesgoCriminogeno}</td>
                              <td className="p-3 font-black text-sky-400">{m.peligrosidadCalculada}/100</td>
                            </tr>
                          ))}
                          {integrantes.length === 0 && (
                            <tr>
                              <td colSpan={4} className="p-4 text-center text-xs text-slate-500 italic">No hay integrantes documentados.</td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>

                    <div className="space-y-2">
                      <h4 className="text-xs font-black text-slate-400 uppercase tracking-wider">4. Proyección Jurídico Operativa</h4>
                      <div className="bg-red-950/5 border border-red-900/20 p-4 rounded-xl text-xs leading-relaxed font-semibold text-slate-300">
                        {analysisResult.ficha.crossCheckJuridico}
                      </div>
                    </div>

                    <div className="flex justify-end gap-3 pt-4 border-t border-slate-800">
                      <button
                        disabled={!caseEnabled} onClick={handleAttachReportToWorkspace}
                        className="px-4 py-2 rounded-lg border border-sky-500/40 bg-sky-950/30 hover:bg-sky-900/40 text-xs font-bold text-sky-400 uppercase"
                      >
                        📄 Anexar Reporte al Expediente
                      </button>
                      <button
                        onClick={() => void import('@/utils/governReportHtml').then(({printGovernedPage})=>printGovernedPage(projectId||activeProject?.id||selectedMasterGang?.projectId||'','Pan')).catch(error=>alert(error.message))}
                        className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-100 uppercase"
                      >
                        🖨️ Imprimir
                      </button>
                    </div>
                  </div>
                )}

                {/* PRODUCT 3: COMPLETE INTELLIGENCE REPORT */}
                {activeReport === "completo" && (
                  <div id="print-complete-report" className="bg-slate-900/40 border border-slate-800 rounded-2xl p-8 space-y-8 shadow-2xl relative">
                    <style dangerouslySetInnerHTML={{ __html: `
                      @media print {
                        body {
                          background: #ffffff !important;
                          color: #000000 !important;
                        }
                        #print-complete-report {
                          background: #ffffff !important;
                          color: #000000 !important;
                          border: none !important;
                          box-shadow: none !important;
                          padding: 0 !important;
                          width: 100% !important;
                        }
                        .no-print {
                          display: none !important;
                        }
                        h1, h2, h3, h4, h5, h6, p, td, th, span, div, strong, label {
                          color: #000000 !important;
                        }
                        .border, .border-b, .border-t, .border-slate-800, .border-slate-900 {
                          border-color: #d1d5db !important;
                        }
                        .bg-slate-950, .bg-slate-950/60, .bg-slate-900/40, .bg-slate-900, .bg-slate-950/40, .bg-slate-900/50, .bg-slate-900/80 {
                          background-color: #f3f4f6 !important;
                          background: #f3f4f6 !important;
                        }
                        .bg-red-950, .bg-sky-950, .bg-sky-950/60, .bg-emerald-950 {
                          background-color: #e5e7eb !important;
                          border-color: #9ca3af !important;
                        }
                        .text-sky-400, .text-red-400, .text-emerald-400 {
                          color: #000000 !important;
                          font-weight: bold !important;
                        }
                        /* Page breaks */
                        .page-break {
                          page-break-before: always;
                        }
                      }
                    `}} />

                    {/* Institutional Header */}
                    <div className="flex justify-between border-b-2 border-sky-500/40 pb-6">
                      <div>
                        <span className="text-[10px] font-black text-sky-400 uppercase tracking-widest block font-mono">
                          ESTADO DE AGUASCALIENTES • SECRETARÍA DE SEGURIDAD PÚBLICA
                        </span>
                        <span className="text-[10px] font-bold text-red-500 uppercase tracking-widest block font-mono">
                          SECRETÓ / CLASIFICADO • EXCLUSIVO PARA USO OPERATIVO
                        </span>
                        <h2 className="text-3xl font-black text-slate-100 uppercase mt-2 tracking-tight">
                          VISTA ANALÍTICA INTEGRAL — NO CERTIFICADA
                        </h2>
                        <p className="text-xs text-slate-400 font-bold mt-1 uppercase">
                          SISTEMA DE PERFILAMIENTO REMOTO Y GEOINTELIGENCIA CRITICA (CEIPOL)
                        </p>
                      </div>
                      <div className="text-right flex flex-col justify-between">
                        <div>
                          <span className="text-xs font-black text-slate-400 font-mono bg-slate-950/80 px-2.5 py-1 rounded border border-slate-800">
                            Alias GEOINT heredado: {geoReportId || "Sin alias GEOINT heredado"}
                          </span>
                        </div>
                        <div className="mt-4">
                          <p className="text-[10px] text-slate-400 font-bold font-mono">ACTUALIZACIÓN DE VISTA: {new Date().toLocaleDateString("es-MX")} {new Date().toLocaleTimeString("es-MX")}</p>
                          <p className="text-[9px] text-slate-500 font-mono">PERFILADOR DE PANDILLAS V2.1</p>
                        </div>
                      </div>
                    </div>

                    {informationReservation&&<p className="border border-amber-700 p-4 text-sm text-amber-200">{informationReservationText(informationReservation)}</p>}
                    {/* SECTION 1: RESUMEN GENERAL */}
                    <div className="space-y-4">
                      <div className="flex items-center gap-2 border-b border-slate-800 pb-2">
                        <span className="text-sky-400 text-lg">📊</span>
                        <h3 className="text-sm font-black text-slate-100 uppercase tracking-wider">
                          1. RESUMEN EJECUTIVO Y DATOS DE LA ESTRUCTURA
                        </h3>
                      </div>

                      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                        <div className="lg:col-span-1 bg-slate-950/60 p-5 rounded-2xl border border-slate-850 space-y-3.5 text-xs">
                          <h4 className="text-[10px] font-black text-sky-400 uppercase tracking-wider border-b border-slate-900 pb-1.5">
                            Identificación de la Organización
                          </h4>
                          <p className="flex justify-between">
                            <strong className="text-slate-500 uppercase font-bold">Nombre:</strong> 
                            <span className="text-slate-200 font-black uppercase">{nombre}</span>
                          </p>
                          <p className="flex justify-between">
                            <strong className="text-slate-500 uppercase font-bold">Alias Conocidos:</strong> 
                            <span className="text-slate-300 font-bold">{aliasConocidos || "N/A"}</span>
                          </p>
                          <p className="flex justify-between">
                            <strong className="text-slate-500 uppercase font-bold">Estatus:</strong> 
                            <span className="px-2 py-0.5 rounded text-[10px] font-black uppercase bg-emerald-950/40 text-emerald-400 border border-emerald-900/40">
                              {estatus}
                            </span>
                          </p>
                          <p className="flex justify-between">
                            <strong className="text-slate-500 uppercase font-bold">Peligrosidad:</strong> 
                            <span className={`px-2 py-0.5 rounded text-[10px] font-black uppercase ${
                              peligrosidad === "Crítico" ? "bg-red-950 text-red-400 border border-red-900" :
                              peligrosidad === "Alto" ? "bg-orange-950 text-orange-400 border border-orange-900" :
                              "bg-slate-900 text-slate-300 border border-slate-800"
                            }`}>
                              {peligrosidad || "Media"}
                            </span>
                          </p>
                          <p className="flex justify-between">
                            <strong className="text-slate-500 uppercase font-bold">Colonia de Influencia:</strong> 
                            <span className="text-slate-300 font-semibold">{zonaInfluencia || "No registrada"}</span>
                          </p>
                          <div className="space-y-1 mt-2">
                            <strong className="text-slate-500 uppercase font-bold text-[10px] block">Áreas Geográficas:</strong>
                            <div className="flex flex-wrap gap-1 mt-1">
                              {municipiosAsociados && (
                                <span className="px-1.5 py-0.5 rounded bg-slate-900 text-slate-400 text-[9px] font-mono border border-slate-800 uppercase">
                                  Mun: {municipiosAsociados}
                                </span>
                              )}
                              {coloniasAsociadas && (
                                <span className="px-1.5 py-0.5 rounded bg-slate-900 text-slate-400 text-[9px] font-mono border border-slate-800 uppercase">
                                  Col: {coloniasAsociadas}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="lg:col-span-2 space-y-4">
                          <div className="bg-slate-950/60 p-5 rounded-2xl border border-slate-850 space-y-3">
                            <h4 className="text-[10px] font-black text-sky-400 uppercase tracking-wider border-b border-slate-900 pb-1.5">
                              Diagnóstico Táctico CEIPOL (Motor OSINT/Geointeligencia)
                            </h4>
                            <div className="text-xs leading-relaxed font-medium text-slate-300 space-y-2">
                              <p className="whitespace-pre-line">{analysisResult.ficha.resumenInteligencia}</p>
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* SECTION 2: INTEGRANTES & DOSSIER */}
                    <div className="space-y-4 page-break">
                      <div className="flex items-center gap-2 border-b border-slate-800 pb-2">
                        <span className="text-sky-400 text-lg">💀</span>
                        <h3 className="text-sm font-black text-slate-100 uppercase tracking-wider">
                          2. DOSSIER OPERATIVO DE INTEGRANTES Y JERARQUÍA ("CALIDAD")
                        </h3>
                      </div>

                      {integrantes.length === 0 ? (
                        <div className="bg-slate-950/40 p-6 rounded-2xl text-center text-xs text-slate-500 italic border border-slate-850">
                          No hay integrantes documentados en la base de datos de esta estructura.
                        </div>
                      ) : (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                          {integrantes.map((m, idx) => (
                            <div key={idx} className="bg-slate-950/60 rounded-2xl border border-slate-850 p-4 flex flex-col justify-between space-y-4 shadow-lg hover:border-slate-700 transition-all">
                              <div className="flex gap-4">
                                {/* Photo Box */}
                                <div className="w-24 h-24 rounded-xl bg-slate-900 border border-slate-800 overflow-hidden flex items-center justify-center flex-shrink-0 relative shadow-inner">
                                  {m.fotografiaUrl ? (
                                    <img src={m.fotografiaUrl} className="w-full h-full object-cover" alt={m.alias || m.nombre} />
                                  ) : (
                                    <span className="text-4xl">{m.sexo === "Femenino" ? "👩" : "👨"}</span>
                                  )}
                                  <div className="absolute bottom-0 inset-x-0 text-center bg-slate-950/95 py-0.5 border-t border-slate-900">
                                    <span className="text-[9px] font-black text-sky-400 tracking-wider">
                                      PELIGRO: {m.peligrosidadCalculada || 0}%
                                    </span>
                                  </div>
                                </div>

                                {/* Main details */}
                                <div className="space-y-1 min-w-0 flex-1">
                                  <div className="flex justify-between items-start gap-1">
                                    <h4 className="text-sm font-black text-slate-100 truncate uppercase">
                                      {m.alias ? `"${m.alias}"` : "Sin alias"}
                                    </h4>
                                    <span className="px-2 py-0.5 rounded bg-red-950 text-red-400 text-[8px] font-black uppercase border border-red-900">
                                      {m.estatusPandilla || "Integrante"}
                                    </span>
                                  </div>
                                  <p className="text-[11px] text-slate-300 font-semibold truncate uppercase">
                                    {m.nombre || "No identificado"}
                                  </p>
                                  <p className="text-[10px] text-slate-400 font-bold">
                                    <span className="text-slate-500 font-bold">EDAD:</span> {m.edad ? `${m.edad} años` : "No reg."} | <span className="text-slate-500 font-bold">SEXO:</span> {m.sexo || "No reg."}
                                  </p>
                                  <p className="text-[10px] text-slate-400 truncate">
                                    <span className="text-slate-500 font-bold uppercase">CURP:</span> <span className="font-mono text-[9px] font-bold text-slate-300">{m.curp || "N/A"}</span>
                                  </p>
                                  <p className="text-[10px] text-slate-400 truncate">
                                    <span className="text-slate-500 font-bold uppercase">DOMICILIO:</span> <span className="text-slate-300 font-bold">{memberDomicilesText(m) || "No reg."}</span>
                                  </p>
                                </div>
                              </div>

                              {/* Technical features & traits grid */}
                              <div className="grid grid-cols-2 gap-3 border-t border-slate-900 pt-3 text-[10px]">
                                <div className="space-y-1 bg-slate-900/40 p-2 rounded-lg border border-slate-900/60">
                                  <p className="font-black text-[9px] text-sky-400 uppercase tracking-wider">Perfil Criminológico</p>
                                  <p><span className="text-slate-500 font-bold">Riesgo:</span> <strong className="text-red-400">{m.riesgoCriminogeno || "No calif."}</strong></p>
                                  <p><span className="text-slate-500 font-bold">Violencia:</span> <strong className="text-slate-300">{m.nivelViolencia || "No calif."}</strong></p>
                                  <p className="truncate"><span className="text-slate-500 font-bold">Droga consumo:</span> <strong className="text-slate-300">{m.consumoDrogas || "N/A"}</strong></p>
                                </div>
                                <div className="space-y-1 bg-slate-900/40 p-2 rounded-lg border border-slate-900/60">
                                  <p className="font-black text-[9px] text-sky-400 uppercase tracking-wider">Señas Particulares</p>
                                  <p className="truncate"><span className="text-slate-500 font-bold">Tatuajes:</span> <span className="text-slate-300 font-semibold">{m.tatuajes || "N/A"}</span></p>
                                  <p className="truncate"><span className="text-slate-500 font-bold">Marcas/Cicatriz:</span> <span className="text-slate-300 font-semibold">{m.marcasDistintivas || m.cicatrices || "N/A"}</span></p>
                                  <p className="truncate"><span className="text-slate-500 font-bold">Complexión:</span> <span className="text-slate-300 font-semibold">{m.complexion || "N/A"} ({m.estatura || "N/A"})</span></p>
                                </div>
                              </div>

                              {/* Antecedentes and detention history block */}
                              <div className="bg-slate-900/80 p-2.5 rounded-xl border border-slate-900 text-[10px] space-y-1 leading-relaxed">
                                <p className="font-black text-[9px] text-red-400 uppercase tracking-wider">Antecedentes Penales y Detenciones</p>
                                <p className="text-slate-300 font-semibold italic">
                                  {m.detencionesPrevias || m.antecedentes || m.ingresosCentrosInternamiento || "No registra detenciones o antecedentes cargados en base de datos local."}
                                </p>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* SECTION 3: GEOINTELIGENCIA & TERRITORIO */}
                    <div className="space-y-4 page-break">
                      <div className="flex items-center gap-2 border-b border-slate-800 pb-2">
                        <span className="text-sky-400 text-lg">🗺️</span>
                        <h3 className="text-sm font-black text-slate-100 uppercase tracking-wider">
                          3. GEOMATRIZ DE CONTROL TERRITORIAL Y CAPAS GIS
                        </h3>
                      </div>

                      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                        <div className="space-y-3">
                          <h4 className="text-[11px] font-black text-slate-400 uppercase tracking-wider">
                            Delimitaciones GIS Georreferenciadas
                          </h4>
                          <div className="bg-slate-950/60 rounded-2xl border border-slate-850 p-4 space-y-3.5 text-xs">
                            {geometrias.map((geo, gIdx) => (
                              <div key={geo.id} className="border-b border-slate-900 pb-3 last:border-0 last:pb-0">
                                <div className="flex justify-between items-center mb-1">
                                  <span className="font-extrabold text-slate-200 uppercase text-xs">{gIdx + 1}. {geo.nombre}</span>
                                  <span className={`px-2 py-0.5 rounded text-[9px] font-black uppercase ${
                                    geo.nivelControlTerritorial === "Absoluto" || geo.nivelControlTerritorial === "Alto" ? "bg-red-950 text-red-400" : "bg-sky-950 text-sky-400"
                                  }`}>
                                    Control {geo.nivelControlTerritorial}
                                  </span>
                                </div>
                                <p className="text-[10px] text-slate-400">
                                  <span className="text-slate-500 font-bold uppercase">Tipo Capa:</span> {geo.tipo.toUpperCase()} {geo.radio && ` | Radio: ${geo.radio}m`}
                                </p>
                                <p className="text-[9px] text-slate-500 font-mono mt-1 break-all">
                                  <span className="text-slate-600 font-bold">PUNTOS COORDENADAS:</span> {geo.puntos.map(p => `[${p.lat.toFixed(5)}, ${p.lng.toFixed(5)}]`).join(", ")}
                                </p>
                              </div>
                            ))}
                            {geometrias.length === 0 && (
                              <p className="text-xs text-slate-500 italic text-center py-4">No se han registrado polígonos o capas geográficas.</p>
                            )}
                          </div>
                        </div>

                        <div className="space-y-3">
                          <h4 className="text-[11px] font-black text-slate-400 uppercase tracking-wider">
                            Análisis Crítico de Expansión
                          </h4>
                          <div className="bg-slate-950/60 rounded-2xl border border-slate-850 p-4 text-xs leading-relaxed font-semibold text-slate-300">
                            <p className="whitespace-pre-line">{analysisResult.ficha.crossCheckJuridico}</p>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* SECTION 4: GALERIA DE GRAFITIS */}
                    <div className="space-y-4 page-break">
                      <div className="flex items-center gap-2 border-b border-slate-800 pb-2">
                        <span className="text-sky-400 text-lg">🎨</span>
                        <h3 className="text-sm font-black text-slate-100 uppercase tracking-wider">
                          4. GALERÍA DE GRAFITIS IDENTITARIOS Y MENSAJES OPERATIVOS
                        </h3>
                      </div>

                      {imagenesGrafiti.length === 0 ? (
                        <div className="bg-slate-950/40 p-6 rounded-2xl text-center text-xs text-slate-500 italic border border-slate-850">
                          No se han cargado evidencias visuales de marcas, grafitis identitarios o mensajes de advertencia para esta pandilla.
                        </div>
                      ) : (
                        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
                          {imagenesGrafiti.map((img) => (
                            <div key={img.id} className="bg-slate-950/60 rounded-2xl border border-slate-850 p-3 flex flex-col justify-between space-y-2 shadow-md">
                              <div className="relative w-full h-32 rounded-xl bg-slate-900 border border-slate-900 overflow-hidden shadow-inner">
                                <img src={img.url} className="w-full h-full object-cover" alt="Grafiti" />
                                <span className="absolute top-2 left-2 px-2 py-0.5 rounded text-[8px] font-black uppercase bg-slate-950/95 text-sky-400 border border-slate-800 shadow">
                                  {img.tipo || "No clasificado"}
                                </span>
                              </div>
                              <div className="space-y-1">
                                <p className="text-[11px] font-bold text-slate-200 uppercase truncate">
                                  {img.descripcion || "Sin descripción"}
                                </p>
                                <p className="text-[9px] text-slate-500 font-mono text-right">
                                  Capturado: {img.fechaRegistro || "N/A"}
                                </p>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* SECTION 5: RELACIONES & VINCULOS */}
                    <div className="space-y-4 page-break">
                      <div className="flex items-center gap-2 border-b border-slate-800 pb-2">
                        <span className="text-sky-400 text-lg">🔗</span>
                        <h3 className="text-sm font-black text-slate-100 uppercase tracking-wider">
                          5. RED DE VÍNCULOS Y RELACIONES BILATERALES
                        </h3>
                      </div>

                      <table className="w-full text-xs text-left bg-slate-950/60 rounded-2xl border border-slate-850 overflow-hidden shadow">
                        <thead>
                          <tr className="border-b border-slate-800 text-slate-400 bg-slate-900/50">
                            <th className="p-3.5">Organización Antagónica / Asociada</th>
                            <th className="p-3.5">Bilateralidad</th>
                            <th className="p-3.5">Tipo de Vínculo Táctico</th>
                            <th className="p-3.5 text-center">Nivel Severidad / Riesgo</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-900">
                          {relaciones.map((r, idx) => (
                            <tr key={idx} className="hover:bg-slate-900/10 text-slate-300">
                              <td className="p-3.5 font-black uppercase tracking-wide">{r.pandillaNombre}</td>
                              <td className="p-3.5">
                                <span className={`px-2 py-0.5 rounded text-[9px] font-black uppercase tracking-wider ${
                                  r.tipo === "rival" ? "bg-red-950 text-red-400 border border-red-950/40" : "bg-emerald-950 text-emerald-400 border border-emerald-950/40"
                                }`}>
                                  {r.tipo.toUpperCase()}
                                </span>
                              </td>
                              <td className="p-3.5 font-medium">{r.tipoVinculo}</td>
                              <td className="p-3.5 text-center font-black">
                                <span className={`px-2.5 py-0.5 rounded text-[9px] font-bold ${
                                  r.nivelSeveridad === "Crítico" ? "bg-red-950 text-red-400" :
                                  r.nivelSeveridad === "Alto" ? "bg-orange-950 text-orange-400" :
                                  "bg-slate-900 text-slate-400"
                                }`}>
                                  {r.nivelSeveridad || "Medio"}
                                </span>
                              </td>
                            </tr>
                          ))}
                          {relaciones.length === 0 && (
                            <tr>
                              <td colSpan={4} className="p-5 text-center text-xs text-slate-500 italic">No se han registrado relaciones bilaterales con otras estructuras.</td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>

                    {/* CEIPOL Validation Block */}
                    <div className="border-t border-slate-800 pt-8 mt-12 grid grid-cols-2 gap-12 text-center text-[10px] uppercase font-bold text-slate-400 page-break">
                      <div className="space-y-12">
                        <p>PERFILADO Y CAPTURADO POR:</p>
                        <div className="border-t border-slate-800 pt-2 w-2/3 mx-auto">
                          <p className="text-slate-300 font-extrabold font-mono">FIRMA DE AGENTE ANALISTA</p>
                          <p className="text-[9px] text-slate-500 font-medium">CEIPOL • SSP AGUASCALIENTES</p>
                        </div>
                      </div>
                      <div className="space-y-12">
                        <p>SISTEMA DE SEGURIDAD PÚBLICA:</p>
                        <div className="border-t border-slate-800 pt-2 w-2/3 mx-auto">
                          <p className="text-slate-300 font-extrabold font-mono">SELLO DE VALIDACIÓN TÁCTICA</p>
                          <p className="text-[9px] text-slate-500 font-medium">CENTRO DE INTELIGENCIA OPERATIVA</p>
                        </div>
                      </div>
                    </div>

                    {/* Report action buttons */}
                    <div className="flex justify-end gap-3 pt-6 border-t border-slate-800 no-print">
                      <button
                        disabled={!caseEnabled} onClick={handleAttachReportToWorkspace}
                        className="px-5 py-2.5 rounded-xl border border-sky-500/40 bg-sky-950/30 hover:bg-sky-900/40 text-xs font-black text-sky-400 uppercase tracking-wider shadow-lg transition-colors"
                      >
                        📄 Anexar Reporte Integral al Expediente
                      </button>
                      <button
                        onClick={() => void import('@/utils/governReportHtml').then(({printGovernedPage})=>printGovernedPage(projectId||activeProject?.id||selectedMasterGang?.projectId||'','Pan')).catch(error=>alert(error.message))}
                        className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-slate-800 to-slate-700 hover:from-slate-700 hover:to-slate-600 text-xs font-black text-slate-100 uppercase tracking-wider shadow-lg transition-all"
                      >
                        🖨️ Imprimir Reporte
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

      </div>

      </fieldset>
      {(activeTab === "registro" || (activeTab === "integrantes" && consultation.formOpen)) && <div className="sticky bottom-0 z-20 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-sky-700 bg-slate-950 p-4 shadow-xl" aria-label="Guardado único del módulo de Pandillas">
        <div><p className="text-sm text-slate-200">{nombre?'Pandilla: '+nombre:'Nueva pandilla'}</p><p role="status" aria-live="polite" className="text-xs text-sky-300">{moduleSaveFeedback||(!legacyWriteEnabled?'El guardado se habilitará al confirmar la sesión y los permisos de la pandilla.':'Incluye los cambios de la pandilla y la ficha de integrante que esté abierta.')}</p></div>
        <button aria-busy={!!(savingGang||savingMember||savingModule)} type="button" disabled={!legacyWriteEnabled||savingGang||savingMember||savingModule||groupImagesBusy} onClick={()=>void handleSaveModule()} className="rounded-lg bg-sky-500 px-5 py-3 font-bold text-slate-950 disabled:opacity-50">{savingGang||savingMember||savingModule?'Guardando en la nube…':'Guardar cambios en la nube'}</button>
      </div>}
    </div>
  );
}
