import 'server-only';
import {Document,Packer,Paragraph,TextRun} from 'docx';
import {jsPDF} from 'jspdf';
import {createPandillasReportDraftService} from './pandillasReportDraftService';
import {createPandillasSocioeconomicContextService} from './pandillasSocioeconomicContextService';
import {createPandillasReportExecutionContext} from './pandillasReportExecutionContext';
import {governDocx,governPdf} from '@/utils/unifiedReportPresentation';
import {serverDocumentEmblems} from './documentPresentationAssets';
import {documentVersionId,type DocumentGovernance} from '@/utils/documentGovernance';
export function createPandillasReportDownloadService(overrides:{drafts?:ReturnType<typeof createPandillasReportDraftService>;contexts?:ReturnType<typeof createPandillasSocioeconomicContextService>;access?:ReturnType<typeof createPandillasReportExecutionContext>}={}){
 const drafts=overrides.drafts??createPandillasReportDraftService(),contexts=overrides.contexts??createPandillasSocioeconomicContextService(),access=overrides.access??createPandillasReportExecutionContext();
 return {async read(token:unknown,projectId:string,version:number,format:unknown,governance?:DocumentGovernance){
  if(!['DOCX','PDF'].includes(format as string))throw Error('REPORT_DOWNLOAD_FORMAT');
  const draft=await drafts.read(token,projectId);if(!draft?.reportIdentity||draft.version!==version)throw Error('REPORT_DOWNLOAD_SAVE_REQUIRED');
  const authorization=await access.read(token,projectId,version),context=await contexts.read(token,projectId,version);
  if(!context)throw Error('REPORT_DOWNLOAD_CONTEXT_REQUIRED');
  const lines=['INFORME GEORREFERENCIADO',governance?.folio??draft.reportIdentity.folio,'BORRADOR · PENDIENTE DE REVISIÓN',
   'Objetivo del informe',draft.plan.objective||'Sin registrar','Hipótesis para contrastar',draft.plan.initialHypothesis||'Sin registrar',
   `Periodo de análisis: ${draft.plan.startDate} a ${draft.plan.endDate}`,context.renderedText,
   'Alcance del archivo: objetivo, hipótesis, periodo y contexto disponible. Los resultados de otros barridos, mapas y anexos todavía no se incorporan en esta descarga. No es un informe final certificado.'];
  let bytes:Buffer;
  if(format==='DOCX')bytes=await Packer.toBuffer(new Document({sections:[{children:lines.flatMap(line=>line.split('\n').map(text=>new Paragraph({children:[new TextRun(text)],spacing:{after:140}})))}]}));
  else{const pdf=new jsPDF({unit:'mm',format:'a4'});pdf.setFont('helvetica');pdf.setFontSize(11);let y=20;
   for(const line of lines)for(const row of pdf.splitTextToSize(line,170)){if(y>275){pdf.addPage();y=20;}pdf.text(row,20,y);y+=6;}bytes=Buffer.from(pdf.output('arraybuffer'));}
  if(governance){const logos=await serverDocumentEmblems('Pan',governance.classification),title='Borrador del informe de Pandillas';bytes=Buffer.from(format==='DOCX'?await governDocx(new Uint8Array(bytes),governance,title,logos):await governPdf(new Uint8Array(bytes),governance,title,logos,false));}
  await access.revalidate(token,projectId,version,authorization.contextFingerprint);
  const latest=await contexts.read(token,projectId,version);if(latest?.sha256!==context.sha256)throw Error('REPORT_DOWNLOAD_CONTEXT_CHANGED');
  return {bytes,mime:format==='PDF'?'application/pdf':'application/vnd.openxmlformats-officedocument.wordprocessingml.document',filename:(governance?documentVersionId(governance):draft.reportIdentity.folio.replace(/[^A-Za-z0-9-]/g,'-'))+'-borrador.'+(format==='PDF'?'pdf':'docx')};
 }};
}
