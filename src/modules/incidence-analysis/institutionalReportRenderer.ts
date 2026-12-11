import 'server-only';
import {createHash} from 'crypto';
import {Document,Packer,Paragraph,TextRun,HeadingLevel,AlignmentType,Table,TableRow,TableCell,WidthType,ImageRun,Footer,Header,PageNumber,TableOfContents,FootnoteReferenceRun,Bookmark,InternalHyperlink} from 'docx';
import {jsPDF} from 'jspdf';
import {ensureMiningFonts} from './reportFonts';
import {loadReportEmblems,drawMiningCover,drawMiningPageChrome,REPORT_COLORS} from './reportBranding';
import {governDocx,governPdf} from '@/utils/unifiedReportPresentation';
import {serverDocumentEmblems} from '@/services/documentPresentationAssets';
import {createCanvas,loadImage,convertSVGTextToPath} from '@napi-rs/canvas';
import type {GeneratedArtifact} from './executionTypes';
import type {InstitutionalReport,ReportBlock} from './institutionalReportModel';
export const artifactBytes=(artifact:GeneratedArtifact)=>Buffer.from(artifact.content,artifact.encoding==='base64'?'base64':'utf8');
const text=(v:string)=>v.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,'').normalize('NFC');
export async function renderInstitutionalReports(model:InstitutionalReport):Promise<GeneratedArtifact[]>{
 if(model.governance)model={...model,registration:model.governance.folio,version:model.governance.version,issuedAt:model.governance.issuedAt,institution:{...model.institution,classification:model.governance.classification,author:model.governance.authorName}};
 ensureMiningFonts();
 const figures=new Map<string,Buffer>();
 for(const section of model.sections)for(const block of section.blocks)if(block.kind==='figure'){
  if(block.png){const bytes=Buffer.from(block.png,'base64');if(bytes.length>5000000||bytes.subarray(0,8).toString('hex')!=='89504e470d0a1a0a')throw Error('UNSAFE_REPORT_VISUAL');figures.set(block.title,bytes);continue;}
  if(!block.svg)throw Error('REPORT_VISUAL_MISSING');
  if(/<(script|foreignObject)\b|(?:href|src)\s*=\s*["'](?:https?:|file:|javascript:)/i.test(block.svg))throw Error('UNSAFE_REPORT_VISUAL');
  const image=await loadImage(convertSVGTextToPath(block.svg)),canvas=createCanvas(1600,1152),ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,1600,1152);ctx.drawImage(image,0,0,1600,1152);figures.set(block.title,canvas.toBuffer('image/png'));
 }
 const footnotes:Record<number,{children:Paragraph[]}>={};let nextFootnote=1;
 const p=(value:string,note?:string)=>{const children:(TextRun|FootnoteReferenceRun)[]=[new TextRun(text(value))];if(note){const id=nextFootnote++;children.push(new FootnoteReferenceRun(id));footnotes[id]={children:[new Paragraph({children:[new TextRun({text:text(note),size:18})]})]};}return new Paragraph({children,spacing:{after:140,line:276}});};
 const heading=(value:string)=>new Paragraph({text:text(value),heading:HeadingLevel.HEADING_1,spacing:{before:260,after:140},keepNext:true});
 const table=(headers:string[],rows:string[][])=>new Table({width:{size:100,type:WidthType.PERCENTAGE},rows:[new TableRow({tableHeader:true,cantSplit:true,children:headers.map(h=>new TableCell({shading:{fill:'E9EEF4'},children:[new Paragraph({children:[new TextRun({text:text(h),bold:true,size:18})]})]}))}),...rows.map(row=>new TableRow({cantSplit:true,children:row.map(cell=>new TableCell({children:[new Paragraph({children:[new TextRun({text:text(cell),size:18})],spacing:{after:80}})]}))}))]});
 const children:(Paragraph|Table|TableOfContents)[]=[
 new Paragraph({text:model.institution.institution,alignment:AlignmentType.CENTER,spacing:{before:600,after:360}}),
 new Paragraph({text:model.title,style:'Title',alignment:AlignmentType.CENTER,spacing:{after:420}}),
 p('Objetivo: '+model.sections.find(s=>s.title==='Objetivo y preguntas de análisis')?.blocks.filter((b):b is Extract<ReportBlock,{kind:'paragraph'}>=>b.kind==='paragraph')[0]?.text),
 p('Registro: '+model.registration),p('Versión: '+model.version),p('Fecha de elaboración: '+model.issuedAt.slice(0,10)),
 ...(model.institution.area?[p('Área responsable: '+model.institution.area)]:[]),...(model.institution.author?[p('Elaboración: '+model.institution.author)]:[]),p('Clasificación de acceso: '+model.institution.classification),
 new Paragraph({children:[new Bookmark({id:'mining_control',children:[new TextRun('Control documental')]})],heading:HeadingLevel.HEADING_1,pageBreakBefore:true}),
 table(['Campo','Registro'],[['Identificador',model.registration],['Versión',String(model.version)],...(model.institution.author?[['Elaboración',model.institution.author]]:[]),...(model.institution.reviewer?[['Revisión',model.institution.reviewer]]:[]),['Validación del resumen',model.validatedAt.slice(0,10)||'No registrada']]),
 new Paragraph({text:'Índice',spacing:{before:280,after:180},children:undefined}),
 new TableOfContents('Contenido',{hyperlink:true,headingStyleRange:'1-1',beginDirty:false,contentChildren:[{title:'Control documental',href:'mining_control'},...model.sections.map((section,index)=>({title:section.title,href:'mining_section_'+index}))].map(entry=>new Paragraph({children:[new InternalHyperlink({anchor:entry.href,children:[new TextRun({text:text(entry.title),color:'000000'})]})],spacing:{after:140}}))}),
 ];
 for(const section of model.sections){children.push(new Paragraph({children:[new Bookmark({id:'mining_section_'+model.sections.indexOf(section),children:[new TextRun(text(section.title))]})],heading:HeadingLevel.HEADING_1,pageBreakBefore:section===model.sections[0],keepNext:true,spacing:{before:260,after:140}}));for(const block of section.blocks){
  if(block.kind==='paragraph')children.push(p(block.text,block.note));
  else if(block.kind==='table'){children.push(table(block.headers,block.rows));if(block.note)children.push(p('Nota metodológica',block.note));}
  else{children.push(new Paragraph({text:block.title,heading:HeadingLevel.HEADING_2,keepNext:true}),new Paragraph({children:[new ImageRun({type:'png',data:figures.get(block.title)!,transformation:{width:672,height:484}})]}),p(block.note));}
 }}
 const doc=new Document({title:model.title,subject:model.registration,creator:model.institution.author||model.institution.institution,features:{updateFields:true},footnotes,styles:{default:{document:{run:{font:'Arial',size:22},paragraph:{spacing:{after:140,line:276}}}},paragraphStyles:[{id:'Title',name:'Title',run:{font:'Arial',size:42,bold:true,color:'000000'},paragraph:{spacing:{after:360}}},{id:'Heading1',name:'Heading 1',basedOn:'Normal',next:'Normal',quickFormat:true,run:{size:28,bold:true,color:'000000'},paragraph:{outlineLevel:0,keepNext:true}},{id:'Heading2',name:'Heading 2',basedOn:'Normal',next:'Normal',quickFormat:true,run:{size:24,bold:true,color:'000000'},paragraph:{outlineLevel:1,keepNext:true}}]},sections:[{properties:{page:{size:{width:12240,height:15840},margin:{top:1080,right:1080,bottom:1080,left:1080}}},headers:{default:new Header({children:[new Paragraph({children:[new TextRun({text:'Minería y Análisis de la Información',size:16,color:'566579'})]})]})},footers:{default:new Footer({children:[new Paragraph({alignment:AlignmentType.RIGHT,children:[new TextRun({text:model.registration+' · Página ',size:16}),new TextRun({children:[PageNumber.CURRENT],size:16})]})]})},children}]});
 let word=await Packer.toBuffer(doc);
 const emblems=await loadReportEmblems();
 const pdf=new jsPDF({unit:'pt',format:'letter',compress:true});pdf.setProperties({title:model.title,author:model.institution.author||model.institution.institution,subject:model.registration+' MINING_INSTITUTIONAL_V4'});
 const W=612,H=792,L=54,R=54,top=60,bottom=62,available=W-L-R;let y=top;
 const ensure=(height:number)=>{if(y+height>H-bottom){pdf.addPage();y=top;}};
 const print=(value:string,size=10,bold=false,color='#182539')=>{pdf.setFont('helvetica',bold?'bold':'normal');pdf.setFontSize(size);pdf.setTextColor(color);const lines=pdf.splitTextToSize(text(value),available) as string[];for(const line of lines){ensure(size*1.35);pdf.text(line,L,y+size);y+=size*1.35;}y+=7;};
 const note=(value:string)=>{ensure(32);print('Nota: '+value,8,false,'#516176');};
 const drawTable=(headers:string[],rows:string[][])=>{const n=headers.length,width=available/n;const draw=(row:string[],header:boolean)=>{pdf.setFontSize(8);pdf.setFont('helvetica',header?'bold':'normal');const lines=row.map(cell=>pdf.splitTextToSize(text(cell),width-12) as string[]),height=Math.max(23,...lines.map(a=>a.length*10+12));if(height>H-top-bottom)throw Error('REPORT_TABLE_ROW_TOO_LONG');if(y+height>H-bottom){pdf.addPage();y=top;if(!header)draw(headers,true);}for(let i=0;i<n;i++){pdf.setFillColor(header?'#E9EEF4':'#FFFFFF');pdf.setDrawColor('#CDD6E1');pdf.rect(L+i*width,y,width,height,'FD');pdf.setTextColor('#182539');pdf.setFont('helvetica',header?'bold':'normal');pdf.setFontSize(8);pdf.text(lines[i]||[''],L+i*width+6,y+14);}y+=height;};pdf.setFontSize(8);const initial=[headers,...rows.slice(0,1)].reduce((sum,row)=>sum+Math.max(23,...row.map(cell=>(pdf.splitTextToSize(text(cell),width-12) as string[]).length*10+12)),0);ensure(initial);draw(headers,true);for(const row of rows)draw(row,false);y+=10;};
 drawMiningCover(pdf,model,emblems);
 pdf.addPage();y=top;print('Control documental',16,true);drawTable(['Campo','Registro'],[['Identificador',model.registration],['Versión',String(model.version)],...(model.institution.author?[['Elaboración',model.institution.author]]:[]),...(model.institution.reviewer?[['Revisión',model.institution.reviewer]]:[]),['Validación del resumen',model.validatedAt.slice(0,10)||'No registrada']]);note('La aprobación del plan de análisis no equivale a una firma ni certificación institucional.');print('Índice',16,true);const tocPage=pdf.getNumberOfPages(),tocY=y;
 pdf.addPage();y=top;const pages:{title:string;page:number}[]=[];
 for(const section of model.sections){ensure(110);pages.push({title:section.title,page:pdf.getNumberOfPages()});print(section.title,15,true,REPORT_COLORS.navy);pdf.setDrawColor(REPORT_COLORS.line);pdf.setLineWidth(0.5);pdf.line(L,y-3,W-R,y-3);y+=6;pdf.outline.add(null,section.title,{pageNumber:pdf.getNumberOfPages()});for(const block of section.blocks){
  if(block.kind==='paragraph'){if(block.note){pdf.setFontSize(10);const lines=pdf.splitTextToSize(text(block.text),available).length;pdf.setFontSize(8);const notes=pdf.splitTextToSize(text(block.note),available).length;ensure(Math.min(600,lines*13.5+notes*10.8+21));}print(block.text);if(block.note)note(block.note);}
  else if(block.kind==='table'){drawTable(block.headers,block.rows);if(block.note)note(block.note);}
  else{ensure(420);print(block.title,11,true);pdf.addImage(figures.get(block.title)!,'PNG',L,y,available,available*0.72,undefined,'FAST');y+=available*0.72+8;note(block.note);}
 }}
 const count=pdf.getNumberOfPages();pdf.setPage(tocPage);y=tocY;for(const entry of pages){pdf.setFont('helvetica','normal');pdf.setFontSize(10);pdf.setTextColor('#182539');pdf.text(entry.title,L,y+10);pdf.text(String(entry.page),W-R,y+10,{align:'right'});pdf.link(L,y,available,17,{pageNumber:entry.page});y+=21;}
 for(let i=1;i<=count;i++){pdf.setPage(i);drawMiningPageChrome(pdf,model,emblems,i,count);}
 let bytes=Buffer.from(pdf.output('arraybuffer'));
 if(model.governance){const logos=await serverDocumentEmblems(model.governance.module,model.governance.classification);word=Buffer.from(await governDocx(new Uint8Array(word),model.governance,model.title,logos,true));bytes=Buffer.from(await governPdf(new Uint8Array(bytes),model.governance,model.title,logos,true));}
 return [{key:'institutional-word',name:'informe-institucional.docx',mime:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',encoding:'base64',content:word.toString('base64')},{key:'institutional-pdf',name:'informe-institucional.pdf',mime:'application/pdf',encoding:'base64',content:bytes.toString('base64')}];
}
export function reportDigest(artifact:GeneratedArtifact){return createHash('sha256').update(artifactBytes(artifact)).digest('hex');}
