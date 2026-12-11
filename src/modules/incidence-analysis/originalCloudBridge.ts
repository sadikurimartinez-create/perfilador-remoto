import 'server-only';
import {randomUUID} from 'crypto';
import {getInstitutionalAdminBucket} from '@/lib/firebaseAdmin';
import {readFile,readFileDescriptor} from './repository';
import {verifiedCloudObject,type CloudFileManifest} from './cloudFileStorage';
import {AnalysisError,type AnalysisAttachment} from './model';
export async function ensureCloudOriginal(owner:string,id:string,attachment:AnalysisAttachment):Promise<CloudFileManifest>{
 const descriptor=await readFileDescriptor(owner,id,attachment.id);if(descriptor.cloud){await verifiedCloudObject(descriptor.cloud);return descriptor.cloud;}
 const file=await readFile(owner,id,attachment.id),bucket=getInstitutionalAdminBucket(),objectPath='mining/'+id+'/originals/'+attachment.id+'/'+randomUUID(),object=bucket.file(objectPath);await object.save(file.content,{resumable:false,validation:'crc32c',preconditionOpts:{ifGenerationMatch:0},metadata:{contentType:'application/octet-stream',cacheControl:'private, no-store',contentDisposition:'attachment',metadata:{sha256:file.sha256}}});const [metadata]=await object.getMetadata();if(Number(metadata.size)!==file.content.length||! /^(?:[1-9]\d*)$/.test(String(metadata.generation)))throw new AnalysisError('FILE_INTEGRITY_FAILED',409);return {version:'MINING_GCS_FILE_V1',path:objectPath,generation:String(metadata.generation),size:file.content.length,mime:descriptor.metadata.mime,sha256:file.sha256};
}
