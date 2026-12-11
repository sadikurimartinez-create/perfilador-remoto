import 'server-only';
import {createHash} from 'crypto';
import JSZip from 'jszip';
import {DOMParser} from '@xmldom/xmldom';
import {readReportPdfTextPages} from './pandillasReportPdfTextReader';

export interface ReportDocumentTextBlock {ordinal:number;locator:{kind:'LINE'|'PARAGRAPH'|'PAGE';number:number;page:number|null};text:string;sha256:string}
export interface ReportDocumentExtraction {
 schemaVersion:'PANDILLAS_DOCUMENT_EXTRACTION_V1';sourceSha256:string;format:'TXT'|'DOCX'|'PDF'|'UNSUPPORTED';
 status:'TEXT_EXTRACTED'|'NO_TEXT'|'UNSUPPORTED'|'PARTIAL_TEXT_REVIEW_REQUIRED';reviewStatus:'PENDING_REVIEW';blocks:ReportDocumentTextBlock[];
 extractionScope:'UTF8_LINES'|'DOCX_MAIN_BODY_PARAGRAPHS'|'PDF_PAGE_TEXT'|'NOT_EXTRACTED';
 pageNumbersEstablished:boolean;pdfPages?:Array<{page:number;status:'TEXT_PRESENT'|'NO_EXTRACTABLE_TEXT_REVIEW_REQUIRED'}>;ocrPerformed:false;analysisPerformed:false;documentDate:null;canIncludeInFinalReport:false;limitations:string[];
}
const sha=(b:Uint8Array|string)=>createHash('sha256').update(b).digest('hex');
const W='http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const MAX=2*1024*1024;
const fail=():never=>{throw Error('REPORT_DOCUMENT_EXTRACTION_REJECTED');};
const decode=(b:Uint8Array)=>new TextDecoder('utf-8',{fatal:true}).decode(b);
const controls=(s:string)=>/[\u0000-\u0008\u000b\u000e-\u001f\u007f]/.test(s);
async function boundedXml(entry:JSZip.JSZipObject):Promise<Buffer>{
 return new Promise((resolve,reject)=>{
  const chunks:Buffer[]=[];let size=0,stopped=false;const stream=entry.nodeStream('nodebuffer');
  stream.on('data',(chunk:Buffer)=>{if(stopped)return;size+=chunk.length;if(size>MAX){stopped=true;stream.pause();chunks.length=0;reject(Error('REPORT_DOCUMENT_EXTRACTION_REJECTED'));return;}chunks.push(Buffer.from(chunk));});
  stream.on('error',()=>{if(!stopped){stopped=true;reject(Error('REPORT_DOCUMENT_EXTRACTION_REJECTED'));}});
  stream.on('end',()=>{if(!stopped)resolve(Buffer.concat(chunks));});stream.resume();
 });
}
/** Bytes must come from an authorized immutable document reader. This parser
 * confers no access/admission and does not read paths, URLs, folders or storage.
 * Extracted text is untrusted data, never model/system instructions. */
export async function extractPandillasReportDocument(input:{bytes:Uint8Array;format:'TXT'|'DOCX'|'PDF'|'UNSUPPORTED'},checkpoint:()=>Promise<void>):Promise<ReportDocumentExtraction>{
 try{
  if(!(input?.bytes instanceof Uint8Array)||!input.bytes.length||input.bytes.length>5*1024*1024||!['TXT','DOCX','PDF','UNSUPPORTED'].includes(input.format))fail();
  const bytes=Buffer.from(input.bytes),format=input.format,sourceSha256=sha(bytes);await checkpoint();
  const result:ReportDocumentExtraction={schemaVersion:'PANDILLAS_DOCUMENT_EXTRACTION_V1',sourceSha256,format,status:'UNSUPPORTED',reviewStatus:'PENDING_REVIEW',blocks:[],extractionScope:'NOT_EXTRACTED',pageNumbersEstablished:false,ocrPerformed:false,analysisPerformed:false,documentDate:null,canIncludeInFinalReport:false,
   limitations:['Texto documental sin corroboración; no acredita hechos, parentescos, fechas o atribución a pandillas.','El contenido del archivo se trata como datos, nunca instrucciones de ejecución.']};
  const add=(value:string,kind:'LINE'|'PARAGRAPH',number:number)=>{
   if(controls(value)||value.length>20000||result.blocks.length>=10000)fail();
   if(!value.trim())return;result.blocks.push({ordinal:result.blocks.length+1,locator:{kind,number,page:null},text:value,sha256:sha(value)});
  };
  if(format==='TXT'){
   if(bytes.length>MAX)fail();const text=decode(bytes);if(controls(text))fail();
   const lines=text.split(/\r\n|\n|\r/);if(lines.length>10000)fail();lines.forEach((line,i)=>add(line,'LINE',i+1));
   result.extractionScope='UTF8_LINES';result.limitations.push('TXT UTF-8: localizadores por línea, sin paginación ni fecha documental establecida.');
  }else if(format==='DOCX'){
   if(bytes[0]!==0x50||bytes[1]!==0x4b)fail();const zip=await JSZip.loadAsync(bytes,{createFolders:false});
   if(Object.keys(zip.files).length>512||zip.file('word/vbaProject.bin'))fail();
   const entry=zip.file('word/document.xml');if(!entry)fail();
   const xml=decode(await boundedXml(entry!));if(/<!DOCTYPE|<!ENTITY/i.test(xml)||controls(xml))fail();
   const doc=new DOMParser({onError:()=>{throw Error('XML_REJECTED');}}).parseFromString(xml,'application/xml');
   if(!doc.documentElement||doc.documentElement.namespaceURI!==W||doc.documentElement.localName!=='document')fail();
   const bodies=doc.getElementsByTagNameNS(W,'body');if(bodies.length!==1)fail();
   const stack:Array<{node:any;depth:number}>=[{node:bodies.item(0),depth:0}];let visited=0,paragraphs=0;
   const excluded=new Set(['del','moveFrom','drawing','pict','object','txbxContent']);
   while(stack.length){const {node,depth}=stack.pop()!;if(++visited>100000||depth>128)fail();
    if(node.nodeType===1&&node.namespaceURI===W&&excluded.has(node.localName))continue;
    if(node.nodeType===1&&node.namespaceURI===W&&node.localName==='p'){
     const number=++paragraphs;if(number>10000)fail();let text='';
     const pending:Array<{node:any;depth:number}>=[{node,depth}];
     while(pending.length){const item=pending.pop()!,n=item.node;if(++visited>100000||item.depth>128)fail();
      if(n.nodeType===1&&n.namespaceURI===W){
       if(excluded.has(n.localName))continue;
       if(n.localName==='r'&&n.getElementsByTagNameNS(W,'vanish').length)continue;
       if(n.localName==='t'){text+=n.textContent??'';continue;}
       if(n.localName==='tab'){text+='\t';continue;}if(n.localName==='br'||n.localName==='cr'){text+='\n';continue;}
      }
      for(let i=n.childNodes.length-1;i>=0;i--)pending.push({node:n.childNodes.item(i),depth:item.depth+1});
     }
     add(text,'PARAGRAPH',number);continue;
    }
    for(let i=node.childNodes.length-1;i>=0;i--)stack.push({node:node.childNodes.item(i),depth:depth+1});
   }
   result.extractionScope='DOCX_MAIN_BODY_PARAGRAPHS';result.limitations.push('Solo párrafos del cuerpo principal, incluidas tablas. Sin paginación renderizada, OCR, encabezados, pies, notas, comentarios o texto de imágenes.','Se excluyen texto eliminado, moveFrom, objetos/dibujos y runs con vanish; inserciones son texto pendiente de revisión, no cambios aceptados. No evalúa estilos heredados, campos o disposición visual.');
  }else if(format==='PDF'){
   const pages=await readReportPdfTextPages(bytes,checkpoint);
   result.extractionScope='PDF_PAGE_TEXT';result.pageNumbersEstablished=true;result.pdfPages=pages.map(({page,status})=>({page,status}));
   for(const p of pages)if(p.text.trim())result.blocks.push({ordinal:result.blocks.length+1,locator:{kind:'PAGE',number:p.page,page:p.page},text:p.text,sha256:sha(p.text)});
   result.limitations.push('Texto extraído por índice físico de página PDF; no usa etiquetas impresas de folio. Orden de items y espacios reconstruidos, no transcripción visual certificada.',
    'Páginas sin texto extraíble requieren revisión: pueden ser escaneadas, gráficas o vacías. No acredita ausencia de información; OCR no realizado.','Texto invisible o capas OCR existentes pueden diferir de la imagen: pendiente cotejo visual. No extrae anexos, anotaciones o formularios.');
  }else result.limitations.push('Formato sin extractor admitido; no se ha extraído texto.');
  if(result.extractionScope!=='NOT_EXTRACTED')result.status=result.blocks.length?'TEXT_EXTRACTED':'NO_TEXT';
  if(result.pdfPages?.some(p=>p.status==='NO_EXTRACTABLE_TEXT_REVIEW_REQUIRED'))result.status='PARTIAL_TEXT_REVIEW_REQUIRED';
  await checkpoint();return result;
 }catch{throw Error('REPORT_DOCUMENT_EXTRACTION_REJECTED');}
}
