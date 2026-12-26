import 'server-only';
import sharp from 'sharp';
import {createHash} from 'crypto';
import {getInstitutionalAdminBucket,getInstitutionalAdminDb} from '@/lib/firebaseAdmin';
import {isPandillasEvidence} from '@/utils/perfiladorEvidenceScope';
import {validAuthorizationId} from './institutionalAuthorizationProjectionService';
import {flowHash} from './perfiladorOrderedContext';
export interface StoredSweepImageBinding {projectId:string;collection:'photos'|'documents'|'intelligence_cycle_evidence';id:string;storagePath:string;generation:string;sourceSha256:string;analysisSha256:string;recordFingerprint:string;transform:'ANALYSIS_JPEG_1024_V1'}
const hash=(bytes:Buffer)=>createHash('sha256').update(bytes).digest('hex');
function sourcePath(record:any,projectId:string,bucketName:string){
 let path=record.storagePath;
 const storedUrl=record.url||record.previewUrl||record.downloadUrl;if(!path&&typeof storedUrl==='string'){const url=new URL(storedUrl);if(url.protocol==='https:'&&url.hostname==='firebasestorage.googleapis.com'&&!url.port){const prefix='/v0/b/'+bucketName+'/o/';if(url.pathname.startsWith(prefix))path=decodeURIComponent(url.pathname.slice(prefix.length));}}
 if(typeof path!=='string'||!path.startsWith('projects/'+projectId+'/')||path.includes('\\')||/[\x00-\x1f]/.test(path)||path.split('/').some(p=>!p||p==='.'||p==='..'))throw Error('MULTIMODAL_STORED_IMAGE_SCOPE_INVALID');return path;
}
function assertRecord(record:any,projectId:string){if(!record||record.deleted||record.lifecycleDeletionPending||record.replacedByInitialPhotoId||['REJECTED','CORRECTION_REQUESTED','REJECTED_FINDING','RETURNED_FOR_REANALYSIS'].includes(record.evidenceReview?.status)||isPandillasEvidence(record)||record.projectId&&record.projectId!==projectId||record.expedienteId&&record.expedienteId!==projectId)throw Error('MULTIMODAL_STORED_IMAGE_UNAVAILABLE');}
function recordFingerprint(record:any,path:string){return flowHash({path,id:record.id??null,context:record.context??null,comentario:record.comentario??null,captureDate:record.captureDate??null,lat:record.lat??null,lng:record.lng??null,gpsLat:record.gpsLat??null,gpsLng:record.gpsLng??null,gpsSource:record.gpsSource??null,referenceLocation:record.referenceLocation??null,rawSha256:record.multimodalEvidence?.forensicIntegrity?.rawSha256??record.sha256??null,description:record.description??null,review:record.evidenceReview??record.multimodalEvidence?.humanValidationStatus??null});}
/** Caller authorizes the case. Read only: originals are preserved; analysis bytes are a labelled derivative. */
export async function readStoredSweepImage(projectId:string,id:string,collection:unknown){
 if(!validAuthorizationId(id)||!['photos','documents','intelligence_cycle_evidence'].includes(String(collection)))throw Error('MULTIMODAL_IMAGE_REFERENCE_INVALID');
 const resource=collection as 'photos'|'documents'|'intelligence_cycle_evidence',db=getInstitutionalAdminDb(),bucket=getInstitutionalAdminBucket(),snap=await db.doc('projects/'+projectId+'/'+resource+'/'+id).get(),record=snap.data();assertRecord(record,projectId);
 const storagePath=sourcePath(record,projectId,bucket.name),file=bucket.file(storagePath),[metadata]=await file.getMetadata(),size=Number(metadata.size),generation=String(metadata.generation);
 if(!Number.isSafeInteger(size)||size<1||size>30000000||!/^[1-9]\d*$/.test(generation)||!/^image\/(jpeg|png|webp|heic|heif)$/.test(metadata.contentType??''))throw Error('MULTIMODAL_IMAGE_FORMAT_UNSUPPORTED');
 const [bytes]=await bucket.file(storagePath,{generation}).download({validation:'crc32c'});if(bytes.length!==size)throw Error('MULTIMODAL_IMAGE_INTEGRITY_INVALID');const sourceSha256=hash(bytes),expected=(record?.multimodalEvidence?.forensicIntegrity?.rawSha256??record?.sha256)?.replace(/^sha256:/,'');if(expected&&expected!==sourceSha256)throw Error('MULTIMODAL_IMAGE_INTEGRITY_INVALID');
 const derivative=await sharp(bytes,{limitInputPixels:40000000,failOn:'error'}).rotate().resize({width:1024,height:1024,fit:'inside',withoutEnlargement:true}).jpeg({quality:78}).toBuffer();
 if(derivative.length>1800000)throw Error('MULTIMODAL_ANALYSIS_IMAGE_TOO_LARGE');
 const binding:StoredSweepImageBinding={projectId,collection:resource,id,storagePath,generation,sourceSha256,analysisSha256:hash(derivative),recordFingerprint:recordFingerprint(record,storagePath),transform:'ANALYSIS_JPEG_1024_V1'};
 const lat=record?.lat??record?.gpsLat??record?.referenceLocation?.lat,lng=record?.lng??record?.gpsLng??record?.referenceLocation?.lng;
 const coordinates=typeof lat==='number'&&typeof lng==='number'&&Number.isFinite(lat)&&Number.isFinite(lng)&&Math.abs(lat)<=90&&Math.abs(lng)<=180?{lat,lng}:null;
 return {imageBase64:derivative.toString('base64'),imageMimeType:'image/jpeg',binding,sourceMetadata:{sourceEvidenceId:id,context:record?.comentario||record?.context||'',coordinates,geolocationSource:record?.gpsSource??record?.referenceLocation?.source??'UNAVAILABLE',captureDate:record?.captureDate??null,review:record?.evidenceReview??null}};
}
export async function assertStoredSweepImagesCurrent(projectId:string,bindings:StoredSweepImageBinding[]){
 const db=getInstitutionalAdminDb(),bucket=getInstitutionalAdminBucket();for(const binding of bindings){if(binding.projectId!==projectId||!validAuthorizationId(binding.id)||!['photos','documents','intelligence_cycle_evidence'].includes(binding.collection))throw Error('MULTIMODAL_IMAGE_REFERENCE_INVALID');const record=(await db.doc('projects/'+projectId+'/'+binding.collection+'/'+binding.id).get()).data();assertRecord(record,projectId);const path=sourcePath(record,projectId,bucket.name);if(path!==binding.storagePath||recordFingerprint(record,path)!==binding.recordFingerprint)throw Error('MULTIMODAL_IMAGE_CHANGED');const [metadata]=await bucket.file(path).getMetadata();if(String(metadata.generation)!==binding.generation)throw Error('MULTIMODAL_IMAGE_CHANGED');}
}
