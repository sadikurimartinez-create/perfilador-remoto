import {analysisOwner,analysisFailure,reply,requireSameOrigin,readAnalysisJson} from '@/modules/incidence-analysis/http';
import {readAnalysis} from '@/modules/incidence-analysis/repository';
import {processMiningDocumentStep} from '@/modules/incidence-analysis/documentProcessor';
import {AnalysisError} from '@/modules/incidence-analysis/model';
export const runtime='nodejs';export const dynamic='force-dynamic';export const maxDuration=300;
export async function POST(request:Request,context:{params:Promise<{id:string}>}){try{requireSameOrigin(request);const { id } = await context.params;const owner=await analysisOwner(),body=await readAnalysisJson(request),record=await readAnalysis(owner,id),attachment=record.input.attachments.find(a=>a.id===body.attachmentId);if(!attachment?.file)throw new AnalysisError('NOT_FOUND',404);if(attachment.file.sha256!==body.sha256)throw new AnalysisError('FILE_INTEGRITY_FAILED',409);const progress=await processMiningDocumentStep(owner,record.id,attachment);return reply({sha256:attachment.file.sha256,progress},progress.complete?200:202);}catch(error){return analysisFailure(error);}}
