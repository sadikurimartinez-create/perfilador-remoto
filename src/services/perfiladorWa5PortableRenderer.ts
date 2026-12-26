import 'server-only';
import {createHash} from 'node:crypto';
import {AlignmentType,Document,Footer,Header,HeadingLevel,ImageRun,PageNumber,Packer,Paragraph,TextRun} from 'docx';
import {jsPDF} from 'jspdf';
import {PDFDocument} from 'pdf-lib';
import type {Product,Visual} from '@/types/doctrinalProductPackage';
import {sanitizeInstitutionalWaText} from '@/utils/multisourceAnalyticalSafety';
import {assertInvisibleDoctrine} from '@/prompts/doctrinaInvisible';
import {assertAnalyticalSafe} from '@/utils/cleanAnalyticalBundle';

const safeA=(text:string)=>{
  if(sanitizeInstitutionalWaText(text,4)!==text||/\b[a-f0-9]{64}\b|doc_b|original_text|[A-Za-z]:[\\/]|(?:src|scripts|artifacts)\//i.test(text))throw Error('WA5_V1_EXECUTIVE_PRIVATE_CONTENT');
};
const imageBytes=(v:Visual)=>{
  if(!v.derivativeApproved||!/^iVBORw0KGgo[A-Za-z0-9+/=]*$/.test(v.png)||v.png.length>8_000_000)throw Error('WA5_V1_VISUAL_INVALID');
  return Buffer.from(v.png,'base64');
};

/** Portable PDF has exactly one physical page per approved model page. Word has explicit
 * breaks and conservative bounded content; native Word pagination remains a separate gate. */
export async function renderWa5PortableProduct(product:Product,options:{shortProfile?:'BRIEFING'|'SANITIZED'}={}){
  const short=options.shortProfile;
  if(short&&(product.pages.length<1||product.pages.length>(short==='BRIEFING'?1:2)))throw Error('SHORT_DELIVERY_PAGE_LIMIT');
  if(!short&&product.kind==='A'&&(product.pages.length<8||product.pages.length>12))return {state:'EDITORIAL_INSUFFICIENCY' as const,word:Buffer.alloc(0),pdf:Buffer.alloc(0),layout:{pages:0,engine:'jsPDF portable',font:'Helvetica',objectLines:0,captions:[],anchorPages:[],rectorPage:0}};
  if(!product.pages.length||product.pages.length>120)throw Error('WA5_V1_PAGE_LIMIT');
  const pdf=new jsPDF({unit:'pt',format:'letter',compress:true});
  if(short){pdf.setCreationDate(new Date(product.identity.date+'T12:00:00Z'));pdf.setFileId(createHash('sha256').update(JSON.stringify({product,short})).digest('hex').slice(0,32));}
  pdf.setProperties({title:product.kind==='A'?'Informe ejecutivo operativo':'Respaldo técnico',subject:product.identity.folio,author:product.identity.institution});
  const pages=product.kind==='A'?product.pages:product.pages.flatMap(page=>{
    const parts:{title:string;lines:string[];visuals:Visual[]}[]=[];let lines:string[]=[];let count=0;
    const flush=()=>{if(lines.length){parts.push({title:parts.length?`${page.title} · continuación`:page.title,lines,visuals:[]});lines=[];count=0;}};
    for(const original of page.lines){const wrapped=pdf.splitTextToSize(original,510) as string[];
      for(let i=0;i<wrapped.length;i+=35){const chunk=wrapped.slice(i,i+35);
        if(count+chunk.length>35)flush();lines.push(chunk.join(' '));count+=chunk.length;}}
    flush();return parts;
  });
  if(!pages.length||pages.length>120)throw Error('WA5_V1_PAGE_LIMIT');
  const wordChildren:Paragraph[]=[];
  let objectLines=0,rectorPage=0;const captions:number[]=[];
  for(const [index,page] of pages.entries()){
    if(index)pdf.addPage('letter','portrait');
    const physical=index+1;
    const visible=[page.title,...page.lines,...page.visuals.map(v=>v.caption)];
    if(product.kind==='A'&&!short)visible.forEach(safeA);
    if(short)visible.forEach(text=>{assertInvisibleDoctrine(text);assertAnalyticalSafe(text);});
    if(!page.title.trim()||!page.lines.some(line=>line.trim()))throw Error('WA5_V1_EMPTY_PAGE');
    pdf.setFont('helvetica','bold');pdf.setFontSize(8);pdf.text(`${product.identity.classification} · ${product.identity.institution} · ${product.identity.folio} · v${product.binding.version}${short?' · Manejo '+product.identity.handling:''}`,46,34);
    pdf.setFontSize(14);pdf.text(page.title,46,64,{maxWidth:520});
    let y=85;
    const heading=new Paragraph({pageBreakBefore:index>0,text:page.title,heading:HeadingLevel.HEADING_1});wordChildren.push(heading);
    if(!index)wordChildren.push(new Paragraph({text:`${product.identity.institution} · ${product.identity.folio} · ${product.identity.date} · ${product.identity.author} · ${product.identity.classification} · Manejo ${product.identity.handling} · ${product.identity.audience}`}));
    for(const [lineIndex,line] of page.lines.entries()){
      const clean=line.trim();if(!clean)continue;
      pdf.setFont('helvetica','normal');pdf.setFontSize(9.5);
      const wrapped=pdf.splitTextToSize(clean,510) as string[];
      if(!index&&!lineIndex)objectLines=wrapped.length;
      if(wrapped.length>32||y+wrapped.length*13>710)throw Error('WA5_V1_PAGE_OVERFLOW');
      for(const part of wrapped){pdf.text(part,46,y);y+=13;}
      y+=5;wordChildren.push(new Paragraph({text:clean,spacing:{after:80}}));
    }
    for(const visual of page.visuals){
      const bytes=imageBytes(visual);
      if(visual.kind==='RECTOR')rectorPage=physical;
      const caption=pdf.splitTextToSize(visual.caption,510) as string[];captions.push(caption.length);
      if(caption.length>4||y+190+caption.length*12>710)throw Error('WA5_V1_PAGE_OVERFLOW');
      pdf.addImage(bytes,'PNG',46,y,Math.min(480,visual.kind==='RECTOR'?480:300),170);y+=178;
      for(const part of caption){pdf.text(part,46,y);y+=12;}
      wordChildren.push(new Paragraph({children:[new ImageRun({data:bytes,type:'png',transformation:{width:visual.kind==='RECTOR'?440:280,height:155}})]}));
      wordChildren.push(new Paragraph({text:visual.caption,spacing:{after:80}}));
    }
    pdf.setFontSize(8);pdf.text(`Página ${physical} de ${pages.length}`,510,760);
  }
  if(!short&&product.kind==='A'&&(![2,3].includes(rectorPage)||objectLines<1||objectLines>6))throw Error('WA5_V1_EDITORIAL_CONTRACT');
  const header=new Header({children:[new Paragraph({text:`${product.identity.classification} · ${product.identity.institution}`,alignment:AlignmentType.RIGHT})]});
  const footer=new Footer({children:[new Paragraph({children:[new TextRun(`${product.identity.folio} · v${product.binding.version} · ${product.kind} · `),new TextRun({children:[PageNumber.CURRENT]})]})]});
  const word=await Packer.toBuffer(new Document({creator:product.identity.author,title:product.pages[0].title,sections:[{headers:{default:header},footers:{default:footer},children:wordChildren}]}));
  const pdfBytes=Buffer.from(pdf.output('arraybuffer'));
  const parsed=await PDFDocument.load(pdfBytes,{ignoreEncryption:false});
  if(parsed.getPageCount()!==pages.length)throw Error('WA5_V1_PDF_PAGE_PARITY');
  return {state:'READY' as const,word,pdf:pdfBytes,layout:{pages:parsed.getPageCount(),engine:'jsPDF portable',font:'Helvetica',objectLines,captions,anchorPages:pages.map((_,i)=>i+1),rectorPage}};
}
