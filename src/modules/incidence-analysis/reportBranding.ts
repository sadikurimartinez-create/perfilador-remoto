import 'server-only';
import {readFileSync} from 'fs';
import path from 'path';
import {createCanvas,loadImage} from '@napi-rs/canvas';
import type {jsPDF} from 'jspdf';
import type {InstitutionalReport} from './institutionalReportModel';

export const REPORT_COLORS={navy:'#142E48',blue:'#17618A',cyan:'#46ADD0',ink:'#203247',muted:'#586B7B',line:'#CFDCE5',pale:'#F0F5F8'};
export type ReportEmblem={bytes:Buffer;width:number;height:number};
let emblems:Promise<ReportEmblem[]>|undefined;
/** Local, original institutional assets. No network request or generated insignia. */
export function loadReportEmblems():Promise<ReportEmblem[]>{
 if(!emblems)emblems=Promise.all(['logo-ssp.png','logo-ceipol.png','mineria.png'].map(async name=>{
  const image=await loadImage(readFileSync(path.join(process.cwd(),'public/logos',name)));
  const scale=Math.min(1,600/Math.max(image.width,image.height)),width=Math.round(image.width*scale),height=Math.round(image.height*scale);
  const canvas=createCanvas(width,height);canvas.getContext('2d').drawImage(image,0,0,width,height);
  return {bytes:canvas.toBuffer('image/png'),width,height};
 })).catch(error=>{emblems=undefined;throw error;});
 return emblems;
}
function emblem(pdf:jsPDF,image:ReportEmblem,x:number,y:number,box:number,index:number){
 const scale=box/Math.max(image.width,image.height),w=image.width*scale,h=image.height*scale;
 pdf.addImage(image.bytes,'PNG',x+(box-w)/2,y+(box-h)/2,w,h,'mining-institutional-emblem-'+index,'FAST');
}
function label(pdf:jsPDF,value:string,x:number,y:number,size=9,color=REPORT_COLORS.muted,bold=false){
 pdf.setFont('helvetica',bold?'bold':'normal');pdf.setFontSize(size);pdf.setTextColor(color);pdf.text(value,x,y);
}
export function drawMiningCover(pdf:jsPDF,model:InstitutionalReport,images:ReportEmblem[]){
 const C=REPORT_COLORS,W=612;
 pdf.setFillColor(C.navy);pdf.rect(0,0,W,14,'F');pdf.setFillColor(C.cyan);pdf.rect(54,14,78,3,'F');
 images.forEach((image,i)=>emblem(pdf,image,58+i*198,48,94,i));
 label(pdf,'SECRETARÍA DE SEGURIDAD PÚBLICA',54,182,11,C.navy,true);
 pdf.setFont('helvetica','normal');pdf.setFontSize(11);pdf.setTextColor(C.muted);
 const institution=pdf.splitTextToSize(model.institution.institution,504) as string[];
 pdf.text(institution,54,204,{lineHeightFactor:1.4});
 const ruleY=Math.max(235,204+(institution.length-1)*15.4+20),titleY=ruleY+75;
 pdf.setDrawColor(C.line);pdf.setLineWidth(0.7);pdf.line(54,ruleY,558,ruleY);
 label(pdf,'MINERÍA Y ANÁLISIS DE LA INFORMACIÓN',54,ruleY+30,9,C.blue,true);
 const rows:[string,string][]=[['REGISTRO DEL EXPEDIENTE',model.registration],['VERSIÓN Y FECHA',String(model.version)+'  /  '+model.issuedAt.slice(0,10)],...(model.institution.area?[['ÁREA RESPONSABLE',model.institution.area] as [string,string]]:[]),...(model.institution.author?[['ELABORACIÓN',model.institution.author] as [string,string]]:[]),['CLASIFICACIÓN DE ACCESO',model.institution.classification]];
 const measured=rows.map(([key,value])=>({key,lines:pdf.setFontSize(10).splitTextToSize(value,466) as string[]}));
 const cardHeight=measured.reduce((sum,row)=>sum+24+row.lines.length*12,0)+18;
 pdf.setFont('helvetica','bold');pdf.setTextColor(C.navy);
 let titleSize=29,title:string[]=[],titleBottom=titleY;
 do{pdf.setFontSize(titleSize);title=pdf.splitTextToSize(model.title,494) as string[];titleBottom=titleY+(title.length-1)*titleSize*1.16;if(titleBottom+25+cardHeight<=718||titleSize<=14)break;titleSize--;}while(true);
 pdf.text(title,54,titleY,{lineHeightFactor:1.16});
 const yPreferred=Math.max(436,titleBottom+42);
 let y=Math.max(titleBottom+25,Math.min(yPreferred,718-cardHeight));
 pdf.setFillColor(C.pale);pdf.rect(54,y,504,cardHeight,'F');pdf.setFillColor(C.blue);pdf.rect(54,y,3,cardHeight,'F');
 y+=22;
 for(const row of measured){label(pdf,row.key,70,y,7.5,C.blue,true);y+=16;pdf.setFont('helvetica','normal');pdf.setFontSize(10);pdf.setTextColor(C.ink);pdf.text(row.lines,70,y,{lineHeightFactor:1.2});y+=(row.lines.length-1)*12+20;}
}
export function drawMiningPageChrome(pdf:jsPDF,model:InstitutionalReport,images:ReportEmblem[],page:number,count:number){
 const C=REPORT_COLORS;
 if(page>1){
  label(pdf,'SECRETARÍA DE SEGURIDAD PÚBLICA  |  CEIPOL',54,25,7.5,C.navy,true);
  label(pdf,'Minería y Análisis de la Información',54,39,8,C.muted);
  images.forEach((image,i)=>emblem(pdf,image,449+i*39,14,31,i));
  pdf.setDrawColor(C.line);pdf.setLineWidth(0.6);pdf.line(54,51,558,51);
 }
 pdf.setDrawColor(C.line);pdf.setLineWidth(0.6);pdf.line(54,744,558,744);
 label(pdf,model.registration,54,760,6.8,C.muted);
 pdf.setFont('helvetica','normal');pdf.setFontSize(7);pdf.setTextColor(C.muted);pdf.text('Página '+page+' de '+count,558,760,{align:'right'});
}
