import {getDocument} from 'pdfjs-dist/legacy/build/pdf.mjs';
export interface PdfTextPage {page:number;text:string;status:'TEXT_PRESENT'|'NO_EXTRACTABLE_TEXT_REVIEW_REQUIRED'}
/** Internal Node reader of already authorized bytes. No URL, password prompt,
 * OCR, annotations, attachments, scripting, rendering or model invocation. */
export async function readReportPdfTextPages(bytes:Uint8Array,checkpoint:()=>Promise<void>):Promise<PdfTextPage[]>{
 if(bytes.length>5*1024*1024||Buffer.from(bytes.subarray(0,5)).toString('ascii')!=='%PDF-')throw Error('REPORT_PDF_REJECTED');
 const data=new Uint8Array(bytes);await checkpoint();const task=getDocument({data,enableXfa:false,useWasm:false,disableFontFace:true,useSystemFonts:false,
  useWorkerFetch:false,disableRange:true,disableStream:true,disableAutoFetch:true,stopAtErrors:true,isImageDecoderSupported:false,isOffscreenCanvasSupported:false,verbosity:0});
 const deadline=Date.now()+45000;
 async function bounded<T>(promise:Promise<T>):Promise<T>{
  const ms=Math.min(15000,deadline-Date.now());if(ms<=0)throw Error('REPORT_PDF_REJECTED');let timer:ReturnType<typeof setTimeout>|undefined;
  try{return await Promise.race([promise,new Promise<never>((_,reject)=>{timer=setTimeout(()=>reject(Error('REPORT_PDF_REJECTED')),ms);})]);}finally{if(timer)clearTimeout(timer);}
 }
 try{
  const doc=await bounded(task.promise);if(!Number.isSafeInteger(doc.numPages)||doc.numPages<1||doc.numPages>100)throw Error();
  const pages:PdfTextPage[]=[];let totalBytes=0,items=0;
  for(let page=1;page<=doc.numPages;page++){
   await checkpoint();const proxy=await bounded(doc.getPage(page)),reader=proxy.streamTextContent({includeMarkedContent:false,disableNormalization:true}).getReader();let text='';
   try{while(true){const chunk=await bounded(reader.read());if(chunk.done)break;
    for(const item of chunk.value.items){if(++items>100000)throw Error();if(!('str'in item))continue;
     if(typeof item.str!=='string'||/[\u0000-\u0008\u000b-\u001f\u007f]/.test(item.str))throw Error();
     text+=item.str+(item.hasEOL?'\n':' ');if(text.length>20000)throw Error();
    }
   }}finally{try{await reader.cancel();}catch{}proxy.cleanup();}
   text=text.trimEnd();totalBytes+=Buffer.byteLength(text,'utf8');if(totalBytes>2*1024*1024)throw Error();
   pages.push({page,text,status:text.trim()?'TEXT_PRESENT':'NO_EXTRACTABLE_TEXT_REVIEW_REQUIRED'});await checkpoint();
  }
  return pages;
 }catch{throw Error('REPORT_PDF_REJECTED');}finally{await task.destroy().catch(()=>{});}
}
