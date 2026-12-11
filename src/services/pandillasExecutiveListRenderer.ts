import 'server-only';
import {Document,Packer,Paragraph,TextRun} from 'docx';
import {jsPDF} from 'jspdf';
import {renderStructuredTable} from '@/utils/documentTableRenderer';
import {governDocx,governPdf,type DocumentEmblems} from '@/utils/unifiedReportPresentation';
import type {DocumentGovernance} from '@/utils/documentGovernance';
import {EXECUTIVE_LIST_HEADERS,executiveListCells,type ExecutiveListKind,type ExecutiveGangRow,type ExecutiveProgramRow} from '@/modules/pandillas/executivePanelLists';
export const executiveListTitle=(kind:ExecutiveListKind)=>kind==='programs'?'Programas de intervención para pandillas':'Listado de pandillas capturadas';
export async function renderExecutiveList(kind:ExecutiveListKind,rows:Array<ExecutiveProgramRow|ExecutiveGangRow>,format:'PDF'|'DOCX',governance:DocumentGovernance,logos:DocumentEmblems){
 const title=executiveListTitle(kind),headers=[...EXECUTIVE_LIST_HEADERS[kind]],cells=executiveListCells(kind,rows);
 if(format==='DOCX'){
  const document=new Document({creator:governance.authorName,title,sections:[{properties:{page:{margin:{top:700,bottom:900,left:700,right:700}}},children:[new Paragraph({children:[new TextRun({text:title,bold:true,size:26})],spacing:{after:180}}),renderStructuredTable({headers,rows:cells},{repeatHeader:true,preventRowSplit:true,columnWidths:kind==='programs'?[22,26,52]:[20,24,31,25]})]}]});
  return governDocx(new Uint8Array(await Packer.toBuffer(document)),governance,title,logos,false);
 }
 const pdf=new jsPDF({orientation:'landscape',unit:'mm',format:'a4'}),left=12,line=4.2,padding=2,bodyTop=39,bottom=187;
 const widths=kind==='programs'?[60,70,143]:[54,66,84,69];let y=bodyTop;
 const image=(data:Uint8Array,x:number)=>{const info=pdf.getImageProperties(data),scale=Math.min(18/info.width,16/info.height);pdf.addImage(data,'PNG',x,8,info.width*scale,info.height*scale);};
 const header=()=>{image(logos.sspe,12);image(logos.module,34);image(logos.ceipol,263);pdf.setFont('helvetica','bold');pdf.setFontSize(12);pdf.setTextColor('#0D2B52');pdf.text(title,58,18);pdf.setFontSize(9);let x=left;for(let i=0;i<headers.length;i++){pdf.setFillColor('#0D2B52');pdf.rect(x,28,widths[i],9,'F');pdf.setTextColor('#FFFFFF');pdf.text(headers[i],x+padding,33.8);x+=widths[i];}pdf.setTextColor('#222222');pdf.setFont('helvetica','normal');pdf.setFontSize(9);y=bodyTop;};
 header();
 for(const row of cells){const lines=row.map((value,i)=>pdf.splitTextToSize(value,widths[i]-padding*2) as string[]);let offset=0;const total=Math.max(...lines.map(a=>a.length));
  while(offset<total){let available=Math.floor((bottom-y-padding*2)/line);if(available<1){pdf.addPage();header();available=Math.floor((bottom-y-padding*2)/line);}const count=Math.min(available,total-offset),fragments=lines.map((values,i)=>offset>0&&(kind==='programs'?i<2:i===0)&&values.length<=Math.floor((bottom-bodyTop-padding*2)/line)?values:values.slice(offset,offset+count)),height=Math.max(count,...fragments.map(a=>a.length))*line+padding*2;let x=left;
   for(let i=0;i<row.length;i++){pdf.setDrawColor('#C9D4E0');pdf.rect(x,y,widths[i],height);const fragment=fragments[i];if(fragment.length)pdf.text(fragment,x+padding,y+padding+3);x+=widths[i];}
   offset+=count;y+=height;if(offset<total){pdf.addPage();header();}
  }
 }
 return governPdf(new Uint8Array(pdf.output('arraybuffer')),governance,title,logos,false);
}
