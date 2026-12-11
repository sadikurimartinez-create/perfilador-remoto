import 'server-only';
import {createHash} from 'crypto';
import {getPool} from '@/lib/db';
import {AnalysisError} from './model';
import {readAnalysis,storeFile,attachCloudFile} from './repository';
import {MINING_MAX_FILE_BYTES,validMiningFileName,publicMiningMime} from './filePolicy';
import {streamUploadPartsToCloud} from './cloudFileStorage';
export const MINING_FILE_LIMIT=MINING_MAX_FILE_BYTES;
export const MINING_CHUNK_SIZE=2*1024*1024;
export async function storeFileChunk(owner:string,id:string,revision:number,attachmentId:string,file:File,meta:{sha256:string;index:number;count:number;size:number;name:string;mime:string}){
 const record=await readAnalysis(owner,id);
 meta={...meta,mime:publicMiningMime(meta.mime)};
 if(record.revision!==revision)throw new AnalysisError('REVISION_CONFLICT',409);
 if(!record.input.attachments.some(a=>a.id===attachmentId))throw new AnalysisError('NOT_FOUND',404);
 if(!/^[a-f0-9]{64}$/.test(meta.sha256)||!Number.isInteger(meta.index)||!Number.isInteger(meta.count)||meta.index<0||meta.count<1||meta.count>Math.ceil(MINING_FILE_LIMIT/MINING_CHUNK_SIZE)||meta.index>=meta.count||!Number.isSafeInteger(meta.size)||meta.size<1||meta.size>MINING_FILE_LIMIT||Math.ceil(meta.size/MINING_CHUNK_SIZE)!==meta.count||file.size!==Math.min(MINING_CHUNK_SIZE,meta.size-meta.index*MINING_CHUNK_SIZE)||!validMiningFileName(meta.name)||meta.mime.length>300)throw new AnalysisError('INVALID_UPLOAD_PART');
 const bytes=Buffer.from(await file.arrayBuffer()),hash=createHash('sha256').update(bytes).digest('hex');
 const key=(index:number)=>'mining_upload_'+attachmentId+'_'+meta.sha256.slice(0,18)+'_'+index;
 await getPool().query('INSERT INTO public.incidence_analysis_files(analysis_id,attachment_id,name,mime,sha256,content) VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT(analysis_id,attachment_id,sha256) DO NOTHING',[id,key(meta.index),'MINING_UPLOAD_CHUNK:'+meta.sha256+':'+meta.index+':'+meta.count,'application/x-mining-upload-chunk',hash,bytes]);
 const parts=(await getPool().query('SELECT attachment_id,octet_length(content) AS size,sha256 FROM public.incidence_analysis_files WHERE analysis_id=$1 AND attachment_id=ANY($2::text[]) AND mime=$3',[id,Array.from({length:meta.count},(_,i)=>key(i)),'application/x-mining-upload-chunk'])).rows;
 if(parts.length<meta.count)return {complete:false,received:parts.length};
 if(parts.length!==meta.count)throw new AnalysisError('UPLOAD_INTEGRITY_FAILED',409);
 if(meta.size>24*1024*1024){const ordered=Array.from({length:meta.count},(_,i)=>{const part=parts.find(p=>p.attachment_id===key(i));if(!part||Number(part.size)!==Math.min(MINING_CHUNK_SIZE,meta.size-i*MINING_CHUNK_SIZE))throw new AnalysisError('UPLOAD_INTEGRITY_FAILED',409);return {id:part.attachment_id,size:Number(part.size),sha256:part.sha256};});const cloud=await streamUploadPartsToCloud(id,attachmentId,ordered,meta);return {complete:true,received:meta.count,analysis:await attachCloudFile(owner,id,revision,attachmentId,meta.name,cloud)};}
 const contentParts=(await getPool().query('SELECT attachment_id,content,sha256 FROM public.incidence_analysis_files WHERE analysis_id=$1 AND attachment_id=ANY($2::text[]) AND mime=$3',[id,Array.from({length:meta.count},(_,i)=>key(i)),'application/x-mining-upload-chunk'])).rows;
 const ordered=Array.from({length:meta.count},(_,i)=>contentParts.find(p=>p.attachment_id===key(i)));
 if(ordered.some(p=>!p||createHash('sha256').update(p.content).digest('hex')!==p.sha256))throw new AnalysisError('UPLOAD_INTEGRITY_FAILED',409);
 const complete=Buffer.concat(ordered.map(p=>p!.content));
 if(complete.length!==meta.size||createHash('sha256').update(complete).digest('hex')!==meta.sha256)throw new AnalysisError('UPLOAD_INTEGRITY_FAILED',409);
 const analysis=await storeFile(owner,id,revision,attachmentId,new File([complete],meta.name,{type:meta.mime||'application/octet-stream'}));
 return {complete:true,received:meta.count,analysis};
}
