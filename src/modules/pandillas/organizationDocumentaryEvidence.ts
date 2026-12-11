import {bindInstitutionalOrganizationMembers} from './organizationInstitutionalBindings';
import {bindDossierPhotos,type DossierPhoto} from './photo-evidence/dossierPhotoDisplay';
import type {GangMember} from './pandillas.mapper';
import type {TacticalOrganizationSnapshot,VerifiedRelationship} from './components/TacticalOrganizationPdf';
import {pagesFor} from './organizationCanonicalPagination';
import type {SimulatedSelection} from './organizationLayoutSimulationService';
export type DocumentaryPhotoState='PRIMARY_R4'|'LEGACY_UNCERTIFIED'|'ABSENT'|'EXPIRED'|'UNAUTHORIZED';
export interface OrganizationDocumentaryDelivery {
 selection:Readonly<SimulatedSelection>;
 scope:{gangId:string;custodyProjectId:string;masterUpdatedAt:number};
 photos:unknown;
 relationSource:'BLOCKED';
 relationships:readonly [];
}
export type OrganizationDocumentaryProvider=(selection:Readonly<SimulatedSelection>,options:{signal:AbortSignal})=>Promise<OrganizationDocumentaryDelivery>;
export interface PreparedOrganizationDocument {
 snapshot:TacticalOrganizationSnapshot;
 expiresAt:number;
 photoStates:Readonly<Record<string,DocumentaryPhotoState>>;
 photos:Readonly<Record<string,DossierPhoto>>;
 relationSource:'BLOCKED';
}
/** Structural projection of an authorized server delivery; never authenticates browser metadata. */
export async function prepareOrganizationDocument(snapshot:TacticalOrganizationSnapshot,members:readonly GangMember[],delivery:OrganizationDocumentaryDelivery,selection:Readonly<SimulatedSelection>,now=Date.now()):Promise<PreparedOrganizationDocument>{
 const scope=snapshot.layoutScope,data=delivery.photos as any;
 if(!scope||Object.keys(selection).sort().join(',')!=='contextId,generation,selectionRevision,tabId'
 ||Object.keys(selection).some(k=>selection[k as keyof typeof selection]!==delivery.selection[k as keyof typeof selection])
 ||scope.gangId!==delivery.scope.gangId||scope.custodyProjectId!==delivery.scope.custodyProjectId||scope.dossierVersion!==String(delivery.scope.masterUpdatedAt)||scope.selectionGeneration!==selection.generation
 ||!snapshot.members.length||snapshot.members.length>200||members.length!==snapshot.members.length||delivery.relationSource!=='BLOCKED'||delivery.relationships.length)throw Error('DOCUMENTARY_SCOPE_REJECTED');
 const bindings=await bindInstitutionalOrganizationMembers(members,delivery.scope,data,now);
 if(!bindings)throw Error(data&&Number.isFinite(data.expiresAt)&&data.expiresAt<=now?'DOCUMENTARY_EXPIRED':'DOCUMENTARY_IDENTITY_REJECTED');
 const bound=bindDossierPhotos(delivery.scope.custodyProjectId,delivery.scope.gangId,data.items.map((row:any)=>row.memberFingerprint),data);
 if(snapshot.members.some((m,i)=>m.id!==bindings.get(members[i])||(['nombre','alias','edad','rol','estatusPandilla'] as const).some(k=>m[k]!==members[i][k])))throw Error('DOCUMENTARY_IDENTITY_REJECTED');
 const ids=snapshot.members.map(m=>m.id);if(ids.some(id=>!id)||new Set(ids).size!==ids.length||[...bindings.values()].some(id=>!ids.includes(id)))throw Error('DOCUMENTARY_IDENTITY_REJECTED');
 const photos:Record<string,DossierPhoto>={},states:Record<string,DocumentaryPhotoState>={};
 const clean=snapshot.members.map(member=>{
  const index=data.items.findIndex((r:any)=>r.memberId===member.id),row=data.items[index],candidate=bound[index]?.primary,primary=candidate&&Number.isSafeInteger(candidate.selectionVersion)&&Number(candidate.selectionVersion)>0?candidate:undefined;
  const state:DocumentaryPhotoState=primary?'PRIMARY_R4':row?.hasPrimaryPhoto?'UNAUTHORIZED':member.fotografiaUrl?'LEGACY_UNCERTIFIED':'ABSENT';
  states[member.id!]=state;if(primary)photos[member.id!]=Object.freeze({...primary});
  return Object.freeze({...member,fotografiaUrl:undefined,primaryUrl:primary?.derivedUrl});
 });
 return Object.freeze({snapshot:Object.freeze({...snapshot,members:Object.freeze(clean),relationships:Object.freeze([])}),expiresAt:data.expiresAt,photoStates:Object.freeze(states),photos:Object.freeze(photos),relationSource:'BLOCKED'});
}
/** Future-source structural validator only. It is NOT wired to relaciones_analiticas.
 * Without an accredited server source it returns no connectors. */
export function projectDocumentedRelationships(snapshot:TacticalOrganizationSnapshot,source:{accredited:boolean;gangId:string;custodyProjectId:string;expiresAt:number;records:readonly {sourceId:string;targetId:string;kind:VerifiedRelationship['kind'];evidenceReference:string;status:'ACTIVE'|'RETIRED';authorized:boolean;identityVerified:boolean}[]}|undefined,now=Date.now()){
 const empty={state:'BLOCKED' as const,relationships:[] as VerifiedRelationship[],crossPage:[] as {sourceId:string;targetId:string;sourcePage:number;targetPage:number;evidenceReference:string}[]};
 if(!source?.accredited||!snapshot.layoutScope||source.gangId!==snapshot.layoutScope.gangId||source.custodyProjectId!==snapshot.layoutScope.custodyProjectId||!Number.isFinite(source.expiresAt)||source.expiresAt<=now)return empty;
 const pageById=new Map(pagesFor(snapshot.members).flatMap(page=>page.nodes.map(node=>[node.member.id,page.number] as const)));
 if(source.records.some(e=>e.status!=='ACTIVE'||e.authorized!==true||e.identityVerified!==true||!pageById.has(e.sourceId)||!pageById.has(e.targetId)||e.sourceId===e.targetId||!['SUBORDINACION_VERIFICADA','VINCULO_DOCUMENTADO'].includes(e.kind)||!e.evidenceReference?.trim()))return empty;
 const relationships=source.records.map(({sourceId,targetId,kind,evidenceReference})=>({sourceId,targetId,kind,evidenceReference}));
 const crossPage=relationships.filter(e=>pageById.get(e.sourceId)!==pageById.get(e.targetId)).map(e=>({...e,sourcePage:pageById.get(e.sourceId)!,targetPage:pageById.get(e.targetId)!}));
 return {state:'PREPARED' as const,relationships,crossPage};
}
