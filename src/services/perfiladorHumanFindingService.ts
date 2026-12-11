import 'server-only';
import {createHash} from 'crypto';
import {getInstitutionalAdminDb} from '@/lib/firebaseAdmin';
import {authorizeInstitutionalProjectAccess} from './institutionalProjectAccessService';
import {executeInstitutionalGeointEntity} from './institutionalGeointEntityBoundary';
import {inspectEvidenceReviewSeal} from './institutionalEvidenceReviewSeal';
import {evidenceReviewLocatorId,ppcReviewDisplayStatus,reviewVersion,type EvidenceReviewSource} from '@/utils/institutionalEvidenceReview';
import {validAuthorizationId} from './institutionalAuthorizationProjectionService';
import {buildStreetViewFindingLineage} from '@/utils/evidenceLineage';
import {GeointGovernanceStatus} from '@/types/geointGovernance';
type Input={projectId:string;source:EvidenceReviewSource;id:string;observation:string};
type Dependencies={authorize:typeof authorizeInstitutionalProjectAccess;database:typeof getInstitutionalAdminDb;execute:typeof executeInstitutionalGeointEntity};
/** The observation is written by the reviewer; identities, coordinates and review authority come from persisted evidence. */
export async function registerPerfiladorHumanFinding(session:unknown,input:Input,overrides:Partial<Dependencies>={}){
 if(!validAuthorizationId(input?.projectId)||!validAuthorizationId(input?.id)||!['PHOTO','DOCUMENT_PHOTO','TACTICAL_STREET_VIEW'].includes(input.source)||typeof input.observation!=='string'||input.observation.trim().length<10||input.observation.length>4000)throw Error('HUMAN_FINDING_INPUT_INVALID');
 const deps={authorize:authorizeInstitutionalProjectAccess,database:getInstitutionalAdminDb,execute:executeInstitutionalGeointEntity,...overrides};
 const access=await deps.authorize({sessionToken:session,projectId:input.projectId,action:'WRITE'});if(!access.allowed)throw Error('HUMAN_FINDING_ACCESS_DENIED');
 const db=deps.database(),parent=(await db.doc('projects/'+access.projectId).get()).data();
 if(!parent||parent.deleted||['ARCHIVADO','CERRADO'].includes(parent.estado)||parent.status==='ARCHIVADO')throw Error('HUMAN_FINDING_ACCESS_DENIED');
 const evidence=input.source==='TACTICAL_STREET_VIEW'?(parent.tacticalStreetViews||[]).find((r:any)=>evidenceReviewLocatorId(r)===input.id):(await db.doc('projects/'+access.projectId+'/'+(input.source==='PHOTO'?'photos':'documents')+'/'+input.id).get()).data();
 if(!evidence||evidence.deleted||ppcReviewDisplayStatus(evidence)!=='APPROVED')throw Error('HUMAN_FINDING_IMAGE_REVIEW_REQUIRED');
 const sealId=evidence.institutionalReviewSealId;
 if(typeof sealId!=='string'||!/^[a-f0-9]{64}$/.test(sealId))throw Error('HUMAN_FINDING_IMAGE_REVIEW_REQUIRED');
 inspectEvidenceReviewSeal((await db.doc('projects/'+access.projectId+'/institutionalEvidenceReviewSeals/'+sealId).get()).data(),evidence,access.projectId,input.source,input.id);
 const coordinates=evidence.coordenadas||evidence.coordinates||evidence.multimodalEvidence?.coordinates||evidence;
 const lat=coordinates.lat==null||coordinates.lat===''?NaN:Number(coordinates.lat),lng=coordinates.lng==null||coordinates.lng===''?NaN:Number(coordinates.lng),geographyId=parent.canonicalGeography?.geographyId;
 if(!Number.isFinite(lat)||!Number.isFinite(lng)||Math.abs(lat)>90||Math.abs(lng)>180||(lat===0&&lng===0)||!geographyId||parent.canonicalGeography.validationStatus!=='VALID'||evidence.geographyId&&evidence.geographyId!==geographyId)throw Error('HUMAN_FINDING_GEOGRAPHY_REQUIRED');
 const observation=input.observation.trim(),id='observation-'+createHash('sha256').update(JSON.stringify([access.projectId,input.source,input.id,sealId,observation])).digest('hex');
 const sourceEvidenceId=evidence.evidenceId||evidence.id||evidence.sourceEvidenceId||evidence.captureId;
 if(typeof sourceEvidenceId!=='string'||!sourceEvidenceId.trim())throw Error('HUMAN_FINDING_IMAGE_IDENTITY_REQUIRED');
 const captureDate=evidence.streetViewMetadata?.captureDate||evidence.googleIntelligenceEvidence?.metadata?.streetView?.captureDate||evidence.captureDate;
 const description=observation+'\nFuente visual: '+(typeof captureDate==='string'?captureDate:'fecha de captura no acreditada')+'. La fecha de registro de esta observación no actualiza la imagen.';
 const data={id,expedienteId:access.projectId,sourceEvidenceId,captureId:input.id,geographyId,coordenadas:{lat,lng},categoria:'OSINT_GENERAL',estado:GeointGovernanceStatus.PENDING_REVIEW,
  descripcion:description,observaciones_visual:observation,origenRevision:'MANUAL',traceabilityId:'trace:human-observation:'+id,supportingEvidenceIds:[sourceEvidenceId],
  lineage:buildStreetViewFindingLineage({findingId:id,evidenceId:sourceEvidenceId,sourceReference:'projects/'+access.projectId+'/'+input.source+'/'+input.id,geographyId,geographyType:parent.canonicalGeography?.type}),lineageStatus:'SUPPORTED',
  imagen:evidence.imagen||evidence.imageUrl||evidence.url||''};
 const existing=(await db.doc('projects/'+access.projectId+'/streetview_findings/'+id).get()).data();
 if(existing&&(existing.expedienteId!==access.projectId||existing.sourceEvidenceId!==sourceEvidenceId||existing.descripcion!==description))throw Error('HUMAN_FINDING_INPUT_INVALID');
 const saved=existing||await deps.execute(session,{projectId:access.projectId,kind:'STREETVIEW',operation:'SAVE',id,data});
 // A retry after a completed response does not create another finding or approve it again.
 if(ppcReviewDisplayStatus(saved)==='APPROVED'){
  const findingSeal=(await db.doc('projects/'+access.projectId+'/institutionalEvidenceReviewSeals/'+saved.institutionalReviewSealId).get()).data();
  inspectEvidenceReviewSeal(findingSeal,saved,access.projectId,'STREETVIEW_FINDING',id);
  return {...saved,reviewTarget:{source:'STREETVIEW_FINDING',id}};
 }
 return deps.execute(session,{projectId:access.projectId,kind:'STREETVIEW',operation:'REVIEW',id,data:{projectId:access.projectId,source:'STREETVIEW_FINDING',id,action:'APPROVE',comment:observation,expectedReview:reviewVersion(saved)}});
}
