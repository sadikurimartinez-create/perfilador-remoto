import 'server-only';
import {approvedHistoryReferences,readClassificationHistoryImage,assertClassificationHistoryCurrent,type ClassificationHistoryBinding} from './documentClassificationHistoryImage';
export type ClassificationImageBinding=StoredSweepImageBinding|ClassificationHistoryBinding;
import {createHash} from 'crypto';
import {resolveAuthorizedInstitutionalReportSource} from './institutionalReportSourceService';
import {resolveScinceDocumentPublication} from './scinceDocumentPublicationService';
import {buildInstitutionalGenerationModels} from '@/utils/institutionalGenerationModels';
import {buildExecutiveGeointTechnicalAnnexModel} from '@/utils/executiveGeointTechnicalAnnexModel';
import {enrichInstitutionalPayloadWithCrimeIncidenceVisuals} from '@/utils/crimeIncidenceInstitutionalPayloadBridge';
import {canonicalSemanticValue} from '@/utils/institutionalDocumentSemanticIntegrity';
import {readStoredSweepImage,assertStoredSweepImagesCurrent,type StoredSweepImageBinding} from './perfiladorStoredSweepImage';

export const CLASSIFICATION_TEXT_LIMIT=400000;
export const CLASSIFICATION_IMAGE_LIMIT=60;
export const CLASSIFICATION_IMAGE_BYTES_LIMIT=12000000;
const sha=(value:string)=>createHash('sha256').update(value).digest('hex');
/** Issuance changes administrative identity, not the material being classified.
 * Nested source labels and every other actual case input remain bound. */
export function classificationSourceFingerprint(project:Record<string,any>,actorId:string){
 const copy={...project};
 for(const field of ['documentGovernance','numeroExpediente','numeroExpedienteSequence','perfiladorIniciales','numeroExpedienteAsignadoAt','numeroExpedienteVersion','classification','clasificacion'])delete copy[field];
 return sha(canonicalSemanticValue({actorId,project:copy}));
}
/** Exact repeated text is referenced through a dictionary; no record or tail
 * is dropped and no extra model batches are generated. */
export function encodeClassificationDocument(value:unknown){
 const texts:string[]=[],index=new Map<string,number>();
 function walk(v:any):any{
  if(typeof v==='string'&&/^(data:image\/|blob:|gs:\/\/|https:\/\/firebasestorage\.googleapis\.com\/)/i.test(v))return {storedVisualReferenceSha256:sha(v)};
  if(typeof v==='string'&&v.length>=80){let id=index.get(v);if(id===undefined){id=texts.length;index.set(v,id);texts.push(v);}return {$text:id};}
  if(Array.isArray(v))return v.map(walk);
  if(v&&typeof v==='object'){const entries=Object.entries(v).filter(([,item])=>item!==undefined).map(([key,item])=>[key,walk(item)]);return Object.hasOwn(v,'$text')||Object.hasOwn(v,'$literal')?{$literal:entries}:Object.fromEntries(entries);}
  return v;
 }
 const document=walk(value),text=JSON.stringify({encoding:'EXACT_TEXT_DICTIONARY_V1',texts,document});
 if(Buffer.byteLength(text,'utf8')>CLASSIFICATION_TEXT_LIMIT)throw Error('CLASSIFICATION_DOCUMENT_CAPACITY');
 return text;
}
export async function readClassificationSource(projectId:string,sessionToken:unknown,prepareAutomaticProduct=true){return resolveAuthorizedInstitutionalReportSource({projectId,sessionToken,prepareAutomaticProduct});}
export async function buildClassificationBasis(source:Awaited<ReturnType<typeof readClassificationSource>>,sessionToken:unknown,generatedAt:string){
 const projectId=source.projectId,project={...source.project};delete project.documentGovernance;delete project.classification;delete project.clasificacion;
 const payload=await enrichInstitutionalPayloadWithCrimeIncidenceVisuals({...project,classification:'PENDIENTE DE REVISIÓN HUMANA',projectId,expedienteId:projectId,personaPerfiladora:project.createdBy||source.actor.displayName});
 const models=await buildInstitutionalGenerationModels(payload,project.nombre||project.name||'Expediente',project.numeroExpediente,source.actor,generatedAt,
  (id,geography)=>resolveScinceDocumentPublication({projectId:id,reportGeography:geography,sessionToken}));
 const annex=buildExecutiveGeointTechnicalAnnexModel(models.institutionalReportInput,models.executiveModel,models.visualComposition,models.documentModel,{nombreExpediente:project.nombre||project.name,personaPerfiladora:project.createdBy||source.actor.displayName,fecha:generatedAt});
 const report=models.documentModel,sourceIds=[...report.sections.map(s=>'report:'+s.sectionId),...annex.sections.map(s=>'annex:'+s.sectionId)];
 const text=encodeClassificationDocument({scope:'Complete executive document and technical annex before issuance; previous cover classification is excluded.',report:{sections:report.sections,visualPlacements:report.visualPlacements,annexReferences:report.annexReferences},annex:{sections:annex.sections,technicalMetadataBinding:{scope:'PRIVATE_AUDIT_GRAPH_NOT_PRINTED',sha256:sha(canonicalSemanticValue(annex.technicalMetadata)),modelName:annex.technicalMetadata.modelName,modelVersion:annex.technicalMetadata.modelVersion}}});
 const imageParts:Array<{text:string}|{inlineData:{mimeType:string;data:string}}>=[],imageBindings:ClassificationImageBinding[]=[],limitations:string[]=[],seen=new Set<string>();let imageBytes=0;
 const photos=Array.isArray(source.project.photoEvidence)?source.project.photoEvidence:[];
 const candidates=photos.filter((p:any)=>p&&!p.deleted&&!p.lifecycleDeletionPending);
 for(const photo of candidates){
  const collection=photo.sourceDocumentId?'documents':'photos',id=photo.sourceDocumentId||photo.sourceEvidenceId||photo.evidenceId||photo.id,key=collection+'/'+id;
  if(typeof id!=='string'||seen.has(key))continue;seen.add(key);if(seen.size>CLASSIFICATION_IMAGE_LIMIT)throw Error('CLASSIFICATION_IMAGE_CAPACITY');
  try{
   const image=await readStoredSweepImage(projectId,id,collection);imageBytes+=Buffer.byteLength(image.imageBase64,'base64');
   if(imageBytes>CLASSIFICATION_IMAGE_BYTES_LIMIT)throw Error('CLASSIFICATION_IMAGE_CAPACITY');
   const reference='image:'+key;sourceIds.push(reference);imageBindings.push(image.binding);imageParts.push({text:reference+' · Derivado visual de análisis; original conservado.'},{inlineData:{mimeType:image.imageMimeType,data:image.imageBase64}});
  }catch(error){if(error instanceof Error&&error.message==='CLASSIFICATION_IMAGE_CAPACITY')throw error;limitations.push('No se pudo examinar visualmente '+key+'; su contexto documental se incluyó. La revisión visual no es completa.');}
 }
 for(const reference of approvedHistoryReferences(source.project,projectId)){
  if(imageBindings.some(b=>reference.includes(encodeURIComponent(b.storagePath))))continue;
  const key='history:'+sha(reference);if(seen.has(key))continue;seen.add(key);if(seen.size>CLASSIFICATION_IMAGE_LIMIT)throw Error('CLASSIFICATION_IMAGE_CAPACITY');
  try{const image=await readClassificationHistoryImage(source.project,projectId,reference);imageBytes+=Buffer.byteLength(image.imageBase64,'base64');if(imageBytes>CLASSIFICATION_IMAGE_BYTES_LIMIT)throw Error('CLASSIFICATION_IMAGE_CAPACITY');sourceIds.push(key);imageBindings.push(image.binding);imageParts.push({text:key+' · Captura histórica aprobada; derivado visual de análisis.'},{inlineData:{mimeType:'image/jpeg',data:image.imageBase64}});}catch(error){if(error instanceof Error&&error.message==='CLASSIFICATION_IMAGE_CAPACITY')throw error;limitations.push('No se pudo examinar una captura histórica aprobada ('+key+'); su contexto documental se incluyó. La revisión visual no es completa.');}
 }
 return {projectId,actorId:source.actor.uid.slice(5),inputFingerprint:classificationSourceFingerprint(source.project,source.actor.uid.slice(5)),generatedAt,sourceIds,text,imageParts,imageBindings,limitations:[...new Set(limitations)],coverage:{documentBytes:Buffer.byteLength(text,'utf8'),reportSections:report.sections.length,annexSections:annex.sections.length,imagesRequested:seen.size,imagesExamined:imageBindings.length,imageBytes,logicalModelCalls:1 as const,maximumModelRequests:2 as const,externalSearches:0 as const}};
}
export async function assertClassificationBasisCurrent(projectId:string,sessionToken:unknown,actorId:string,inputFingerprint:string,imageBindings:ClassificationImageBinding[]){
 // A freshness check must never start another analysis when the saved inputs
 // changed. Reuse only their matching product; otherwise reject the old basis.
 const source=await readClassificationSource(projectId,sessionToken,false);
 if(source.actor.uid!=='user:'+actorId)throw Error('CLASSIFICATION_ACCESS_CHANGED');
 if(classificationSourceFingerprint(source.project,actorId)!==inputFingerprint)throw Error('CLASSIFICATION_INPUT_CHANGED');
 await assertStoredSweepImagesCurrent(projectId,imageBindings.filter((b):b is StoredSweepImageBinding=>!('kind'in b)));
 await assertClassificationHistoryCurrent(source.project,projectId,imageBindings.filter((b):b is ClassificationHistoryBinding=>'kind'in b));
 return source;
}
