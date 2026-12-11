import 'server-only';
import {createHash} from 'crypto';
import {getPool} from '@/lib/db';
import {AnalysisError,type AnalysisAttachment} from './model';
import {extractAnalysisAttachment} from './extraction';
import type {SourceSnapshot} from './executionTypes';
import {sealPrivateReading,openPrivateReading} from './privateReadingSeal';
const sha=(v:Uint8Array|string)=>createHash('sha256').update(v).digest('hex');
export const isDocumentAttachment=(name:string)=>/\.(txt|md|pdf|docx|pptx|png|jpe?g|jpge|webp)$/i.test(name);
/** Caller must first read the original through the owner/analysis boundary.
 * Caches are immutable, private to the same expediente and never admitted to the shared corpus. */
export async function readPreparedAttachment(owner:string,analysisId:string,attachment:AnalysisAttachment,bytes:Buffer,from:string,to:string):Promise<SourceSnapshot>{
 if(!attachment.file||sha(bytes)!==attachment.file.sha256)throw new AnalysisError('FILE_INTEGRITY_FAILED',409);
 if(!isDocumentAttachment(attachment.file.name))return extractAnalysisAttachment(attachment,bytes,from,to);
 const key='mining_reading_'+sha(JSON.stringify(['DOCUMENT_READING_V3_SEALED',attachment.id,attachment.file.sha256,attachment.role||'CONTEXT',attachment.coverageFrom||'',attachment.coverageTo||'',from,to]));
 const pool=getPool(),cached=await pool.query('SELECT f.content,f.sha256 FROM public.incidence_analysis_files f JOIN public.incidence_analysis_processes p ON p.id=f.analysis_id WHERE f.analysis_id=$1 AND f.attachment_id=$2 AND f.mime=$3 AND p.owner_id=$4',[analysisId,key,'application/x-mining-private-reading+json',owner]);
 for(const row of cached.rows){if(sha(row.content)!==row.sha256)throw new AnalysisError('FILE_INTEGRITY_FAILED',409);let value:any=openPrivateReading(owner,analysisId,key,row.content);if(value===null)continue;
 if(value?.storageVersion==='MINING_PRIVATE_READING_PARTS_V1'){
  if(!Array.isArray(value.parts)||!value.parts.length||value.parts.length>128||!value.parts.every((p:any,i:number)=>p.id===key+'_part_'+i&&typeof p.sha256==='string'&&/^[a-f0-9]{64}$/.test(p.sha256)&&Number.isSafeInteger(p.size)&&p.size>0&&p.size<=2*1024*1024))throw new AnalysisError('FILE_INTEGRITY_FAILED',409);
  const parts=await pool.query('SELECT f.attachment_id,f.content,f.sha256 FROM public.incidence_analysis_files f JOIN public.incidence_analysis_processes p ON p.id=f.analysis_id WHERE f.analysis_id=$1 AND f.attachment_id=ANY($2::text[]) AND f.mime=$3 AND p.owner_id=$4',[analysisId,value.parts.map((p:any)=>p.id),'application/x-mining-private-reading+part',owner]);
  const all=value.parts.map((p:any)=>{const found=parts.rows.find(r=>r.attachment_id===p.id&&r.sha256===p.sha256);if(!found||found.content.length!==p.size||sha(found.content)!==p.sha256)throw new AnalysisError('FILE_INTEGRITY_FAILED',409);return found.content as Buffer;});
  const content=Buffer.concat(all);if(sha(content)!==value.sha256)throw new AnalysisError('FILE_INTEGRITY_FAILED',409);try{value=JSON.parse(content.toString('utf8'));}catch{throw new AnalysisError('FILE_INTEGRITY_FAILED',409);}
 }
 if(value.id!=='attachment:'+attachment.id||value.sha256!==attachment.file.sha256||value.origin!=='ATTACHMENT'||value.role!==(attachment.role||'CONTEXT'))throw new AnalysisError('FILE_INTEGRITY_FAILED',409);return value;}
 const source=await extractAnalysisAttachment(attachment,bytes,from,to);let content=Buffer.from(JSON.stringify(source));
 if(content.length>2*1024*1024){const parts=[];for(let offset=0,index=0;offset<content.length;offset+=2*1024*1024,index++){const part=content.subarray(offset,offset+2*1024*1024),id=key+'_part_'+index,sha256=sha(part);await pool.query('INSERT INTO public.incidence_analysis_files(analysis_id,attachment_id,name,mime,sha256,content) SELECT p.id,$2,$3,$4,$5,$6 FROM public.incidence_analysis_processes p WHERE p.id=$1 AND p.owner_id=$7 ON CONFLICT(analysis_id,attachment_id,sha256) DO NOTHING',[analysisId,id,'PRIVATE_DOCUMENT_READING_PART','application/x-mining-private-reading+part',sha256,part,owner]);parts.push({id,sha256,size:part.length});}content=Buffer.from(JSON.stringify({storageVersion:'MINING_PRIVATE_READING_PARTS_V1',sha256:sha(content),parts}));}
 const sealed=sealPrivateReading(owner,analysisId,key,JSON.parse(content.toString('utf8')));
 await pool.query('INSERT INTO public.incidence_analysis_files(analysis_id,attachment_id,name,mime,sha256,content) SELECT p.id,$2,$3,$4,$5,$6 FROM public.incidence_analysis_processes p WHERE p.id=$1 AND p.owner_id=$7 ON CONFLICT(analysis_id,attachment_id,sha256) DO NOTHING',[analysisId,key,'PRIVATE_DOCUMENT_READING','application/x-mining-private-reading+json',sha(sealed),sealed,owner]);
 return source;
}
