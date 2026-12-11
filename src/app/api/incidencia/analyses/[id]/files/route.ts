import {privateDownload} from '@/modules/incidence-analysis/downloadResponse';
import { analysisOwner, analysisFailure, reply, requireSameOrigin, readBoundedBody } from '@/modules/incidence-analysis/http';
import {isDocumentAttachment,readPreparedAttachment} from '@/modules/incidence-analysis/documentCache';
import { readAnalysis, readFile, storeFile,readFileDescriptor } from '@/modules/incidence-analysis/repository';
import {mediaKind} from '@/modules/incidence-analysis/filePolicy';
import {verifiedCloudObject} from '@/modules/incidence-analysis/cloudFileStorage';
import {isPagedDocument} from '@/modules/incidence-analysis/documentReadingCache';
import {storeFileChunk} from '@/modules/incidence-analysis/chunkUploads';
import {inspectAnalysisFile} from '@/modules/incidence-analysis/fileInspection';
import { AnalysisError } from '@/modules/incidence-analysis/model';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 300;
export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const owner=await analysisOwner(),attachmentId=new URL(request.url).searchParams.get('attachmentId')||'';
    const descriptor=await readFileDescriptor(owner,id,attachmentId);
    if(new URL(request.url).searchParams.get('direct')==='1'&&descriptor.cloud){const {object}=await verifiedCloudObject(descriptor.cloud),[url]=await object.getSignedUrl({version:'v4',action:'read',expires:Date.now()+5*60*1000,responseType:'application/octet-stream',responseDisposition:'attachment; filename*=UTF-8\'\''+encodeURIComponent(descriptor.metadata.name)});return new Response(null,{status:302,headers:{Location:url,'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer'}});}
    if(new URL(request.url).searchParams.get('inspect')==='1'&&mediaKind(descriptor.metadata.name,descriptor.metadata.mime))return reply({sha256:descriptor.metadata.sha256,inspection:{format:descriptor.metadata.name.split('.').at(-1)?.toUpperCase()||'MULTIMEDIA',description:'Grabación conservada con su original verificable. Se transcribe y describe por intervalos hasta cubrir toda su duración.',suggestedRole:'CONTEXT',sheets:[],recommendedSheet:null,processingKind:'MEDIA'}});
    if(new URL(request.url).searchParams.get('inspect')==='1'&&(isPagedDocument(descriptor.metadata.name)||descriptor.metadata.mime==='application/pdf'||descriptor.metadata.mime.startsWith('image/')))return reply({sha256:descriptor.metadata.sha256,inspection:{format:descriptor.metadata.mime==='application/pdf'?'PDF':descriptor.metadata.mime.startsWith('image/')?'IMAGE':descriptor.metadata.name.split('.').at(-1)?.toUpperCase()||'IMAGE',description:'Original conservado. La lectura recorre todas las páginas o recursos visuales, con avances reanudables.',suggestedRole:'CONTEXT',sheets:[],recommendedSheet:null,processingKind:'DOCUMENT'}});
    const file = await readFile(owner,id,attachmentId);
    if(new URL(request.url).searchParams.get('inspect')==='1'){
      const inspection=await inspectAnalysisFile(file.name,file.content);
      if(!inspection.processingKind&&isDocumentAttachment(file.name)){const record=await readAnalysis(owner,id),attachment=record.input.attachments.find(a=>a.id===attachmentId);if(!attachment)throw new AnalysisError('NOT_FOUND',404);const reading=await readPreparedAttachment(owner,record.id,attachment,file.content,record.input.from||'0001-01-01',record.input.to||'9999-12-31');inspection.description='Documento '+inspection.format+' leído: '+reading.blocks.length+' bloques de texto o lectura visual preparados para este expediente.';}
      return reply({sha256:file.sha256,inspection});
    }
    return privateDownload(request,{...file,mime:'application/octet-stream'});
  } catch (e) { return analysisFailure(e); }
}
export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    requireSameOrigin(request);
    const { id } = await context.params;
    const owner = await analysisOwner();
    const bytes = await readBoundedBody(request, 3300000);
    const form = await new Response(bytes, { headers: { 'Content-Type': request.headers.get('content-type') || '' } }).formData(), file = form.get('file');
    if (!(file instanceof File)) throw new AnalysisError('FILE_REQUIRED');
    if(form.has('uploadSha256'))return reply(await storeFileChunk(owner,id,Number(form.get('revision')),String(form.get('attachmentId')),file,{sha256:String(form.get('uploadSha256')),index:Number(form.get('chunkIndex')),count:Number(form.get('chunkCount')),size:Number(form.get('totalSize')),name:String(form.get('originalName')),mime:String(form.get('originalMime')||'application/octet-stream')}));
    return reply({ analysis: await storeFile(owner, id, Number(form.get('revision')), String(form.get('attachmentId')), file) });
  } catch (e) { return analysisFailure(e); }
}
