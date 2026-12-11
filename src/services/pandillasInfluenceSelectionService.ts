import {authorizePandillasCatalogCreation} from './pandillasCatalogReadAccess';
import 'server-only';
import {randomUUID} from 'crypto';
import index from '@/data/dcah/settlement-index-2025-01.json';
import {getInstitutionalAdminDb} from '@/lib/firebaseAdmin';
import {getInstitutionalAccessPool} from '@/lib/db';
import {authorizePandillasGangAccess} from './pandillasCatalogReadAccess';
import {createPandillasDcahCandidateReader} from './pandillasDcahCandidateReader';
import {parseInfluenceChoice} from '@/modules/pandillas/pandillasInfluenceSelection';
import {reportContextId} from '@/modules/pandillas/pandillasReportDraftContract';
export function influenceGeometryReader(){return createPandillasDcahCandidateReader({query:async(_sql,values)=>getInstitutionalAccessPool().query('SELECT * FROM public.ceipol_dcah_candidate_read($1,$2)',values)});}
export async function prepareInfluenceSelection(choice:unknown,gangId:string,custody:string,actor:{institutionalUserId:string;username:string;role:string},reader=influenceGeometryReader()){
 const v=parseInfluenceChoice(choice),entry=index.items.find(e=>e.cvegeo===v.cvegeo&&e.municipalityCode===v.municipalityCode);if(!entry||!reportContextId(gangId)||!reportContextId(custody))throw Error('INFLUENCE_SELECTION_INVALID');
 const result=await reader.readBaseCartographyGeometry({...v,datasetVersionId:index.datasetVersionId});if(result.status!=='BASE_CARTOGRAPHY_RESOLVED'||result.value.name!==entry.name)throw Error('INFLUENCE_GEOMETRY_UNAVAILABLE');
 const r=result.value,decisionReference='influence-'+randomUUID(),at=new Date().toISOString();
 const link={schemaVersion:'PANDILLAS_BASE_MAP_LINK_V2' as const,gangId,custodyProjectId:custody,...v,datasetVersionId:index.datasetVersionId,geometryFingerprint:r.geometryFingerprint,sourcePackageSha256:r.sourcePackageSha256,sourceAuthorizationReference:r.baseCartographyAuthorization.decisionReference,confirmedColonyLabel:entry.name,decisionReference,confirmedAt:at,confirmationChannel:'AUTHENTICATED_APPLICATION_SELECTION' as const,responsibleDeclared:{name:actor.username,role:['ADMIN','SUPER_ADMIN'].includes(actor.role)?'Admin':'Usuario'},scope:'VISUALIZATION_ONLY' as const,analysisAuthorized:false as const,sweepRadiiAuthorized:false as const,territorialControlClaim:false as const};
 return {name:entry.name,link,selection:{schemaVersion:'PANDILLAS_INFLUENCE_SELECTION_V1',...v,decisionReference,datasetVersionId:index.datasetVersionId,geometryFingerprint:r.geometryFingerprint,sourcePackageSha256:r.sourcePackageSha256,colonyName:entry.name,coverage:{center:r.envelope.center,radiusMeters:r.envelope.radiusMeters},selectedAt:at,selectedBy:actor.institutionalUserId,executionMode:'EXPLICIT_SINGLE_SOURCE_INEGI_ONLY'}};
}
export function createInfluenceCatalogService(deps={database:getInstitutionalAdminDb,authorize:authorizePandillasGangAccess}){return {async listNew(token:unknown,projectId:string,municipalityCode:string){
 if(!reportContextId(projectId)||!/^00[1-9]$|^01[01]$/.test(municipalityCode))throw Error('INFLUENCE_SELECTION_INVALID');
 const access=await authorizePandillasCatalogCreation({sessionToken:token,projectId,action:'WRITE'});if(!access.allowed)throw Error('INFLUENCE_DENIED');
 return {datasetVersionId:index.datasetVersionId,items:index.items.filter(entry=>entry.municipalityCode===municipalityCode)};
 },async list(token:unknown,gangId:string,municipalityCode:string){
 if(!reportContextId(gangId)||!/^00[1-9]$|^01[01]$/.test(municipalityCode))throw Error('INFLUENCE_SELECTION_INVALID');
 const gang=(await deps.database().doc('pandillas/'+gangId).get()).data();if(!gang||gang.deleted||!reportContextId(gang.projectId))throw Error('INFLUENCE_DENIED');
 const grant=await deps.authorize({sessionToken:token,projectId:gang.projectId,gangId,action:'READ'});if(!grant.allowed)throw Error('INFLUENCE_DENIED');
 const items=index.items.filter(e=>e.municipalityCode===municipalityCode);return {datasetVersionId:index.datasetVersionId,items};
 }};}
