import 'server-only';
import {createHash} from 'crypto';
import {buildEvidenceLineage,validateLineage} from '@/utils/evidenceLineage';
import {photoReviewContext,ppcReviewDisplayStatus,type EvidenceReviewSource} from '@/utils/institutionalEvidenceReview';
import {geographicEvidenceCoordinates} from '@/utils/geographicEvidencePresentation';
import {inspectEvidenceReviewSeal,reviewedMetadataHash} from './institutionalEvidenceReviewSeal';
export const PERFILADOR_CONTEXT_OBSERVATION_SCHEMA='PERFILADOR_CONTEXT_OBSERVATION_V1';
export const contextObservationId=(projectId:string,source:string,id:string,sealId:string)=>'context-'+createHash('sha256').update(JSON.stringify([projectId,source,id,sealId])).digest('hex');
const active=(item:any)=>item&&!item.deleted&&!item.lifecycleDeletionPending&&!item.replacedByInitialPhotoId;
/** A documentary observation reproduces explicitly confirmed human context.
 * Case membership is distinct from the source file's optional geolocation. */
export function buildPerfiladorContextObservation(input:{projectId:string;source:'PHOTO'|'DOCUMENT_PHOTO';id:string;evidence:any;project:any;actor:any;reviewedAt:string}){
 const {projectId,source,id,evidence,project,actor,reviewedAt}=input,text=photoReviewContext(evidence),geography=project.canonicalGeography,sealId=evidence.institutionalReviewSealId;
 if(!['PHOTO','DOCUMENT_PHOTO'].includes(source)||typeof actor?.institutionalUserId!=='string'||!actor.institutionalUserId.trim()||typeof actor.username!=='string'||!actor.username.trim()||!Number.isFinite(Date.parse(reviewedAt))||!active(evidence)||ppcReviewDisplayStatus(evidence)!=='APPROVED'||typeof sealId!=='string'||!/^[a-f0-9]{64}$/.test(sealId)||text.length<10||text.length>20000||!geography?.geographyId||geography.validationStatus!=='VALID'||evidence.geographyId&&evidence.geographyId!==geography.geographyId)throw Error('CONTEXT_OBSERVATION_SOURCE_INVALID');
 const findingId=contextObservationId(projectId,source,id,sealId),evidenceId=evidence.evidenceId||evidence.multimodalEvidence?.evidenceId||evidence.id||id,sourceReference='projects/'+projectId+'/'+(source==='PHOTO'?'photos':'documents')+'/'+id;
 const lineage=buildEvidenceLineage({sourceId:sourceReference,sourceReference,geographyId:geography.geographyId,geographyType:geography.type,evidenceId,findingId});
 if(validateLineage(lineage).status!=='SUPPORTED')throw Error('CONTEXT_OBSERVATION_LINEAGE_INVALID');
 const coordinates=geographicEvidenceCoordinates(evidence),record={schemaVersion:PERFILADOR_CONTEXT_OBSERVATION_SCHEMA,id:findingId,findingId,projectId,expedienteId:projectId,source:'HUMAN_CONFIRMED_IMAGE_CONTEXT',title:'Contexto documental confirmado',evidenceIds:[evidenceId],evidenceReferences:[evidenceId],sourceStep:'album',sourceEvidenceId:evidenceId,sourceLocator:{source,id},sourceReviewSealId:sealId,sourceMetadataHash:reviewedMetadataHash(evidence),sourceReference,sourceReferences:[sourceReference],geographyId:geography.geographyId,geographyType:geography.type,geographicRelation:'CASE_MEMBERSHIP_ONLY',coordinates,geolocationStatus:coordinates?'SOURCE_COORDINATES_AVAILABLE':'NOT_PROVIDED',description:text,descripcion:text,text,observaciones_visual:text,semanticRole:'OBSERVATION',acquisitionMode:'OBSERVED',epistemicClass:'HUMAN_CONFIRMED_CONTEXT',humanValidationStatus:'APPROVED',validationStatus:'APPROVED',validationSource:'ADR_020_24_HUMAN_ACTION',validatedBy:{id:actor.institutionalUserId,uid:'user:'+actor.institutionalUserId,name:actor.username,role:actor.role},validatedAt:reviewedAt,createdAt:reviewedAt,usedInReport:true,traceabilityId:'context-observation:'+findingId,lineage,lineageStatus:'SUPPORTED',captureDate:evidence.streetViewMetadata?.captureDate??evidence.captureDate??null,limitations:['Observación documental confirmada por el analista; no acredita por sí sola delitos, actualidad de la imagen ni atribuciones personales.',...(coordinates?[]:['El archivo no aporta coordenadas. Su pertenencia al expediente no acredita una ubicación propia.'])]};
 const ref={schemaVersion:PERFILADOR_CONTEXT_OBSERVATION_SCHEMA,findingId,sourceEvidenceId:evidenceId,sourceLocator:{source,id},sourceReviewSealId:sealId,geographyId:geography.geographyId,traceabilityId:record.traceabilityId,humanValidationStatus:'APPROVED',validationStatus:'APPROVED',validationSource:record.validationSource,validatedBy:record.validatedBy,validatedAt:reviewedAt,lineageStatus:'SUPPORTED',usedInReport:true};
 const seal={schemaVersion:'PERFILADOR_CONTEXT_OBSERVATION_SEAL_V1',projectId,findingId,actorId:actor.institutionalUserId,reviewedAt,sourceReviewSealId:sealId,recordHash:reviewedMetadataHash(record)};
 return {record,ref,seal};
}
export function assertPerfiladorContextObservation(input:{projectId:string;project:any;reference:any;record:any;seal:any;evidence:any;evidenceSeal:any}){
 const {projectId,project,reference:r,record:v,seal,evidence,evidenceSeal}=input;
 if(!active(evidence)||ppcReviewDisplayStatus(evidence)!=='APPROVED'||r?.schemaVersion!==PERFILADOR_CONTEXT_OBSERVATION_SCHEMA||v?.schemaVersion!==PERFILADOR_CONTEXT_OBSERVATION_SCHEMA||v.projectId!==projectId||v.findingId!==r.findingId||v.findingId!==contextObservationId(projectId,v.sourceLocator?.source,v.sourceLocator?.id,v.sourceReviewSealId)||!['PHOTO','DOCUMENT_PHOTO'].includes(v.sourceLocator?.source)||evidence.reportContextObservationRef!==v.findingId||evidence.institutionalReviewSealId!==v.sourceReviewSealId||v.description!==photoReviewContext(evidence)||v.sourceMetadataHash!==reviewedMetadataHash(evidence)||v.geographyId!==project.canonicalGeography?.geographyId)throw Error('CONTEXT_OBSERVATION_STALE');
 inspectEvidenceReviewSeal(evidenceSeal,evidence,projectId,v.sourceLocator.source as EvidenceReviewSource,v.sourceLocator.id);
 const expected=buildPerfiladorContextObservation({projectId,source:v.sourceLocator.source,id:v.sourceLocator.id,evidence,project,actor:{institutionalUserId:v.validatedBy?.id,username:v.validatedBy?.name,role:v.validatedBy?.role},reviewedAt:v.validatedAt});
 const descriptor=Object.fromEntries(Object.keys(expected.ref).map(key=>[key,r?.[key]]));
 if(r.usedInReport===false||reviewedMetadataHash(expected.record)!==reviewedMetadataHash(v)||reviewedMetadataHash(expected.ref)!==reviewedMetadataHash(descriptor)||reviewedMetadataHash(expected.seal)!==reviewedMetadataHash(seal))throw Error('CONTEXT_OBSERVATION_SEAL_INVALID');
 return v;
}
/** Ignore stale derived observations while preserving their immutable history.
 * The source file and its explicit human review remain independently available. */
export async function materializePerfiladorContextObservations(projectId:string,project:any,db:any,rawSources?:Map<string,any>){
 const references:any[]=Array.isArray(project.approvedFindingRefs)?project.approvedFindingRefs:[],current:any[]=[],excluded:string[]=[];
 if(!references.some(r=>r?.schemaVersion===PERFILADOR_CONTEXT_OBSERVATION_SCHEMA||/^context-[a-f0-9]{64}$/.test(r?.findingId??'')))return project;
 for(const ref of references){if(ref?.schemaVersion!==PERFILADOR_CONTEXT_OBSERVATION_SCHEMA&&!/^context-[a-f0-9]{64}$/.test(ref?.findingId??'')){current.push(ref);continue;}
  try{if(typeof ref.findingId!=='string'||!/^context-[a-f0-9]{64}$/.test(ref.findingId)||!['PHOTO','DOCUMENT_PHOTO'].includes(ref.sourceLocator?.source)||typeof ref.sourceLocator?.id!=='string'||!ref.sourceLocator.id||/[\/\x00-\x1f]/.test(ref.sourceLocator.id))throw Error();
   const path=(ref.sourceLocator.source==='PHOTO'?'photos':'documents')+'/'+ref.sourceLocator.id,evidence=rawSources?.get(path)??(await db.doc('projects/'+projectId+'/'+path).get()).data();
   if(typeof evidence?.institutionalReviewSealId!=='string'||!/^[a-f0-9]{64}$/.test(evidence.institutionalReviewSealId))throw Error();
   const [record,seal,evidenceSeal]=await Promise.all([db.doc('projects/'+projectId+'/contextObservations/'+ref.findingId).get(),db.doc('projects/'+projectId+'/contextObservationSeals/'+ref.findingId).get(),db.doc('projects/'+projectId+'/institutionalEvidenceReviewSeals/'+evidence.institutionalReviewSealId).get()]);
   current.push(assertPerfiladorContextObservation({projectId,project,reference:ref,record:record.data(),seal:seal.data(),evidence,evidenceSeal:evidenceSeal.data()}));
  }catch{excluded.push(String(ref.findingId||''));}
 }
 return {...project,approvedFindingRefs:current,contextObservationFreshness:{current:current.filter(r=>r?.schemaVersion===PERFILADOR_CONTEXT_OBSERVATION_SCHEMA).length,excludedStale:excluded.length}};
}
