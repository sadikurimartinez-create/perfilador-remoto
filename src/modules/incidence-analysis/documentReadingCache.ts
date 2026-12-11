import 'server-only';
import {createHash} from 'crypto';
import {readPrivateMediaValue,readMediaSegments} from './mediaReadingCache';
import {AnalysisError,type AnalysisAttachment} from './model';
import type {SourceSnapshot} from './executionTypes';
import type {CloudFileManifest} from './cloudFileStorage';
import {describeTemporalSelection,intersectDataPeriod} from './temporalSelection';
import {isMiningWorkbook} from './filePolicy';
export const documentReadingKey=(attachment:AnalysisAttachment)=>'mining_document_'+createHash('sha256').update(JSON.stringify(['DOCUMENT_PAGES_V1',attachment.id,attachment.file?.sha256])).digest('hex');
export const isPagedDocument=(name:string,type='')=>/\.(pdf|docx|pptx|odt|odp|png|jpe?g|jpge|webp|gif|bmp|tiff?|heic|heif|avif|svg)$/i.test(name)||['PDF','IMAGE','PNG','JPEG','WEBP','TIFF'].includes(type);
export type DocumentInfo={version:'MINING_DOCUMENT_INFO_V1';original:CloudFileManifest;kind:'PDF'|'IMAGE'|'OFFICE';count:number;textParts:number;assets?:{name:string;page:number}[];limitations:string[]};
export async function readDocumentPreparedSource(owner:string,id:string,attachment:AnalysisAttachment,from:string,to:string):Promise<SourceSnapshot>{
 const key=documentReadingKey(attachment),info:DocumentInfo=await readPrivateMediaValue(owner,id,key);if(!info||info.version!=='MINING_DOCUMENT_INFO_V1'||info.original.sha256!==attachment.file?.sha256||!Number.isSafeInteger(info.count)||info.count<1)throw new AnalysisError('DOCUMENT_READING_PENDING',409);
 const parts=await readMediaSegments(owner,id,key,info.count),blocks:{locator:string;text:string}[]=[],limitations=[...info.limitations];let unsupported=0;
 for(let index=0;index<info.count;index++){const part=parts.get(key+'_segment_'+index);if(!part||part.originalSha256!==attachment.file.sha256||part.index!==index)throw new AnalysisError('DOCUMENT_READING_PENDING',409);if(part.status==='CONVERSION_REQUIRED'){unsupported++;limitations.push(part.reason);continue;}if(!Array.isArray(part.blocks)||part.blocks.some((b:any)=>typeof b.locator!=='string'||typeof b.text!=='string'))throw new AnalysisError('FILE_INTEGRITY_FAILED',409);blocks.push(...part.blocks);}
 const source:SourceSnapshot={id:'attachment:'+attachment.id,name:attachment.file!.name,version:attachment.file!.sha256,sha256:attachment.file!.sha256,origin:'ATTACHMENT',role:'CONTEXT',hashScope:'ORIGINAL_BYTES',rows:[],blocks,coverage:attachment.coverageFrom&&attachment.coverageTo?{from:attachment.coverageFrom,to:attachment.coverageTo,declaredBy:'USER'}:null,profile:{received:info.count,accepted:info.count-unsupported,duplicates:0,excludedByPeriod:0,missingCoordinates:0,columns:{}},limitations:[...limitations,'Lecturas asistidas por página o imagen, cotejables con el original. No establecen identidad, causalidad ni veracidad documental.'],...(unsupported?{processingStatus:'CONVERSION_REQUIRED' as const}:{})};
 if(source.coverage&&!intersectDataPeriod({from,to},source.coverage)){source.profile.excludedByPeriod=info.count;source.blocks=[];source.profile.accepted=0;}
 if(isMiningWorkbook(attachment.file!.name)){source.id+=':visuals';source.name+=' (recursos incrustados)';}
 const models=[...new Set([...parts.values()].map(p=>p.model).filter(m=>typeof m==='string'&&m))];if(models.length)source.limitations.push('Modelos registrados en la lectura visual: '+models.join(', ')+'.');
 describeTemporalSelection(source,{from,to},source.coverage,source.coverage?'DECLARED':'UNSPECIFIED');return source;
}
