import 'server-only';
import {createHash,randomUUID} from 'crypto';
import {Readable} from 'stream';
import {pipeline} from 'stream/promises';
import {getInstitutionalAdminBucket} from '@/lib/firebaseAdmin';
import {getPool} from '@/lib/db';
import {AnalysisError} from './model';
import {MINING_MAX_FILE_BYTES} from './filePolicy';
export const CLOUD_FILE_MIME='application/x-mining-gcs-file-manifest+json';
export type CloudFileManifest={version:'MINING_GCS_FILE_V1';size:number;mime:string;sha256:string;path:string;generation:string};
export function parseCloudFileManifest(content:Buffer,analysisId:string,attachmentId:string,sha256:string):CloudFileManifest{
 let value:CloudFileManifest;try{value=JSON.parse(content.toString('utf8'));}catch{throw new AnalysisError('FILE_INTEGRITY_FAILED',409);}
 const prefix='mining/'+analysisId+'/originals/'+attachmentId+'/';
 if(!value||value.version!=='MINING_GCS_FILE_V1'||value.sha256!==sha256||!Number.isSafeInteger(value.size)||value.size<1||value.size>MINING_MAX_FILE_BYTES||typeof value.mime!=='string'||value.mime.length>300||typeof value.path!=='string'||!value.path.startsWith(prefix)||!/^[a-f0-9-]{36}$/.test(value.path.slice(prefix.length))||! /^(?:[1-9]\d*)$/.test(value.generation))throw new AnalysisError('FILE_INTEGRITY_FAILED',409);return value;
}
/** Parts are fetched in small groups and streamed; a large original never becomes one Node Buffer. */
export async function streamUploadPartsToCloud(analysisId:string,attachmentId:string,parts:{id:string;sha256:string;size:number}[],meta:{size:number;mime:string;sha256:string}){
 const bucket=getInstitutionalAdminBucket(),path='mining/'+analysisId+'/originals/'+attachmentId+'/'+randomUUID(),object=bucket.file(path),hash=createHash('sha256');let size=0;
 async function* content(){for(let index=0;index<parts.length;index+=8){const batch=parts.slice(index,index+8),result=await getPool().query('SELECT attachment_id,sha256,content FROM public.incidence_analysis_files WHERE analysis_id=$1 AND attachment_id=ANY($2::text[]) AND mime=$3',[analysisId,batch.map(p=>p.id),'application/x-mining-upload-chunk']);for(const part of batch){const row=result.rows.find(r=>r.attachment_id===part.id&&r.sha256===part.sha256);if(!row||row.content.length!==part.size||createHash('sha256').update(row.content).digest('hex')!==part.sha256)throw new AnalysisError('UPLOAD_INTEGRITY_FAILED',409);size+=row.content.length;hash.update(row.content);yield row.content;}}}
 await pipeline(Readable.from(content()),object.createWriteStream({resumable:false,validation:'crc32c',preconditionOpts:{ifGenerationMatch:0},metadata:{contentType:'application/octet-stream',cacheControl:'private, no-store',contentDisposition:'attachment',metadata:{sha256:meta.sha256}}}));
 if(size!==meta.size||hash.digest('hex')!==meta.sha256)throw new AnalysisError('UPLOAD_INTEGRITY_FAILED',409);
 const [stored]=await object.getMetadata();if(Number(stored.size)!==size||! /^(?:[1-9]\d*)$/.test(String(stored.generation)))throw new AnalysisError('UPLOAD_INTEGRITY_FAILED',409);
 return {version:'MINING_GCS_FILE_V1',size,mime:meta.mime,sha256:meta.sha256,path,generation:String(stored.generation)} as CloudFileManifest;
}
export async function verifiedCloudObject(manifest:CloudFileManifest){const bucket=getInstitutionalAdminBucket(),object=bucket.file(manifest.path,{generation:manifest.generation}),[metadata]=await object.getMetadata();if(String(metadata.generation)!==manifest.generation||Number(metadata.size)!==manifest.size||metadata.metadata?.sha256!==manifest.sha256)throw new AnalysisError('FILE_INTEGRITY_FAILED',409);return {object,bucketName:bucket.name};}
