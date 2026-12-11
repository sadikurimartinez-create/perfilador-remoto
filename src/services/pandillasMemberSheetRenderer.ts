import 'server-only';
import {Document,Packer,Paragraph,TextRun,ImageRun,HeadingLevel,Footer,Header,PageNumber,AlignmentType} from 'docx';
import {jsPDF} from 'jspdf';
import {renderStructuredTable} from '@/utils/documentTableRenderer';
import {governDocx,governPdf,type DocumentEmblems} from '@/utils/unifiedReportPresentation';
import {documentVersionId,type DocumentGovernance} from '@/utils/documentGovernance';
import type {MemberSheetSource} from '@/modules/pandillas/memberSheet';
export async function renderMemberSheet(source:MemberSheetSource,format:'PDF'|'DOCX',governance:DocumentGovernance,logos:DocumentEmblems){
 const view=source.view,title='Ficha institucional de integrante: '+view.name+' ('+view.gangName+')';
 if(format==='DOCX'){
  const children:any[]=[new Paragraph({text:title,heading:HeadingLevel.HEADING_1}),new Paragraph({children:[new TextRun({text:view.name,bold:true,size:28})]}),new Paragraph({text:'Pandilla: '+view.gangName,spacing:{after:200}})];
  for(const section of view.sections){children.push(new Paragraph({text:section.title,heading:HeadingLevel.HEADING_2,keepNext:true}),renderStructuredTable({headers:['Campo','Información registrada'],rows:section.fields.map(field=>[field.label,field.value])},{columnWidths:[30,70],repeatHeader:true,preventRowSplit:false,cleanMarkdown:false}));}
  if(!source.images.length)children.push(new Paragraph('No hay imágenes incorporadas al dossier del integrante.'));
  for(const image of source.images){const scale=Math.min(460/image.width,460/image.height,1);children.push(new Paragraph({text:image.label,heading:HeadingLevel.HEADING_2,keepNext:true,pageBreakBefore:true}),new Paragraph({children:[new ImageRun({data:image.data,type:'jpg',transformation:{width:Math.round(image.width*scale),height:Math.round(image.height*scale)}})]}),new Paragraph({text:image.certified?'Evidencia certificada R4.':'Imagen incorporada al dossier. Su inclusión no equivale a certificación R4.',spacing:{after:80}}),new Paragraph({text:'Referencia: '+image.id+'\nSHA-256 del archivo de origen: '+image.sha256,spacing:{after:140}}));}
  const footer=new Footer({children:[new Paragraph({alignment:AlignmentType.CENTER,children:[new TextRun({text:documentVersionId(governance)+' | '+governance.classification+' | ',size:16}),new TextRun({children:[PageNumber.CURRENT,' / ',PageNumber.TOTAL_PAGES],size:16})]})]}),header=new Header({children:[new Paragraph({children:[new TextRun({text:'SSPE · CEIPOL · PANDILLAS — Ficha institucional de integrante',size:16,color:'164E63'})]})]});
  return governDocx(new Uint8Array(await Packer.toBuffer(new Document({creator:governance.authorName,title,styles:{default:{document:{run:{font:'Arial',size:20},paragraph:{spacing:{after:120,line:240}}}},paragraphStyles:[{id:'Heading1',name:'Heading 1',basedOn:'Normal',next:'Normal',quickFormat:true,run:{font:'Arial',size:28,bold:true,color:'142E48'},paragraph:{spacing:{before:180,after:120},keepNext:true}},{id:'Heading2',name:'Heading 2',basedOn:'Normal',next:'Normal',quickFormat:true,run:{font:'Arial',size:23,bold:true,color:'164E63'},paragraph:{spacing:{before:180,after:100},keepNext:true}}]},sections:[{properties:{page:{size:{width:12240,height:15840},margin:{top:1080,bottom:1080,left:1080,right:1080}}},headers:{default:header},footers:{default:footer},children}]}))),governance,title,logos,false);
 }
 const pdf=new jsPDF({orientation:'portrait',unit:'mm',format:'letter'}),left=18,width=180,bottom=255;let y=22;
 const page=()=>{pdf.addPage();y=22;};
 const write=(text:string,bold=false,size=10)=>{pdf.setFont('helvetica',bold?'bold':'normal');pdf.setFontSize(size);const lines=pdf.splitTextToSize(text,width) as string[];for(const line of lines){if(y+5>bottom)page();pdf.text(line,left,y);y+=size*0.45;}y+=3;};
 write(title,true,15);write(view.name,true,13);write('Pandilla: '+view.gangName);
 for(const section of view.sections){if(y+20>bottom)page();write(section.title,true,12);for(const field of section.fields){if(y+15>bottom)page();write(field.label,true);write(field.value);}}
 if(!source.images.length)write('No hay imágenes incorporadas al dossier del integrante.');
 for(const image of source.images){page();write(image.label,true,12);const scale=Math.min(width/image.width,155/image.height);pdf.addImage(image.data,'JPEG',left,y,image.width*scale,image.height*scale);y+=image.height*scale+8;write(image.certified?'Evidencia certificada R4.':'Imagen incorporada al dossier. Su inclusión no equivale a certificación R4.',false,9);write('Referencia: '+image.id,false,8);write('SHA-256 del archivo de origen: '+image.sha256,false,8);}
 return governPdf(new Uint8Array(pdf.output('arraybuffer')),governance,title,logos,false);
}
