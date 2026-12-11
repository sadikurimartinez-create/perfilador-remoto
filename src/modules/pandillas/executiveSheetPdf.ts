import {executivePortraitPages,type ExecutivePortraitPage} from './executivePortraitLayout';
import {jsPDF} from 'jspdf';
import type {GangEntity} from './pandillas.mapper';
import type {ExecutiveProgramSuggestion} from './executivePrograms';
import {executiveMembers,executiveMemberText,executiveGangText,EXECUTIVE_PHOTO_GAP,EXECUTIVE_SHEET_LAYOUT as L,type ExecutiveText} from './executiveSheet';
export interface SheetRaster {data:string;width:number;height:number}
export interface ExecutiveSheetAssets {photos:(SheetRaster|null)[];map:SheetRaster|null;mapNotes:string[];ssp?:SheetRaster|null;ceipol?:SheetRaster|null;programs?:ExecutiveProgramSuggestion[]}
const ink='#18354f',gold='#a08043',muted='#526477',border='#c7d0d9';
const clean=(s:string)=>s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,'').replace(/[\u2011\u2013\u2014]/g,'-').replace(/→/g,'-');
interface Line {text:string;bold:boolean}
/** Preserve overflow for continuation pages instead of silently discarding it. */
export function fitExecutiveText(doc:jsPDF,rows:readonly ExecutiveText[],height:number=L.bottomHeight){
 for(const size of [8.5,8,7.5]){
  const lines:Line[]=[];doc.setFontSize(size);const lineHeight=size*25.4/72*1.22;
  for(const row of rows){doc.setFont('helvetica',row.bold?'bold':'normal');for(const text of doc.splitTextToSize(clean(row.text),L.column-2) as string[])lines.push({text,bold:!!row.bold});lines.push({text:'',bold:false});}
  while(lines.length&&!lines[lines.length-1].text)lines.pop();
  const capacity=Math.max(1,Math.floor((height-2)/lineHeight));
  if(lines.length<=capacity)return {lines,size,lineHeight,condensed:false,overflow:[] as Line[]};
  if(size===7.5)return {lines:[...lines.slice(0,capacity-1),{text:'Continúa en la página de detalle.',bold:true}],overflow:lines.slice(capacity-1),size,lineHeight,condensed:true};
 }
 throw Error('EXECUTIVE_SHEET_TEXT_LAYOUT');
}
function image(doc:jsPDF,r:SheetRaster,x:number,y:number,w:number,h:number,cover=false){
 const ratio=(cover?Math.max:Math.min)(w/r.width,h/r.height),rw=r.width*ratio,rh=r.height*ratio;
 if(cover){doc.saveGraphicsState();doc.rect(x,y,w,h,null);doc.clip();doc.discardPath();}
 doc.addImage(r.data,r.data.startsWith('data:image/png')?'PNG':'JPEG',x+(w-rw)/2,y+(h-rh)/2,rw,rh,undefined,'FAST');
 if(cover)doc.restoreGraphicsState();
}
function caption(doc:jsPDF,value:string,width:number,maxLines:number){const lines=doc.splitTextToSize(clean(value),width) as string[];if(lines.length<=maxLines)return lines;return [...lines.slice(0,maxLines-1),lines[maxLines-1].replace(/.{0,3}$/,'')+'...'];}
function drawPortraits(doc:jsPDF,assets:ExecutiveSheetAssets,page:ExecutivePortraitPage,left:number,top:number){
 const gap=EXECUTIVE_PHOTO_GAP,cw=page.cellWidth,ch=page.cellHeight,photoH=page.photoHeight,photoW=photoH*.75;
 for(const card of page.cards){const x=left+card.column*(cw+gap),y=top+card.row*(ch+gap),entry=card.entry,highlight=entry.leader||entry.priority;
  doc.setFillColor('#f3f5f7');doc.setDrawColor(highlight?gold:border);doc.setLineWidth(highlight?.55:.2);doc.rect(x,y,cw,ch,'FD');
  const px=x+(cw-photoW)/2,py=y+Math.max(1,(ch-photoH-page.captionHeight-2.6)/2),photo=assets.photos[entry.sourceIndex];
  doc.setFillColor('#e5ebf0');doc.rect(px,py,photoW,photoH,'F');
  if(photo)image(doc,photo,px,py,photoW,photoH,true);else{doc.setTextColor(muted);doc.setFont('helvetica','normal');doc.setFontSize(6);doc.text(caption(doc,'Foto no disponible',Math.max(3,photoW-1),2),px+photoW/2,py+photoH/2,{align:'center',lineHeightFactor:1});}
  const ty=py+photoH+2.6;doc.setFontSize(page.font);doc.setTextColor(ink);doc.setFont('helvetica','bold');doc.text(card.nameLines,x+1.5,ty,{lineHeightFactor:1.15});
  doc.setFont('helvetica','normal');doc.setTextColor(muted);doc.text(card.aliasLines,x+1.5,ty+card.nameLines.length*page.lineStep,{lineHeightFactor:1.15});
  doc.setFont('helvetica','bold');doc.setTextColor(highlight?'#805d20':ink);doc.text(card.roleLines,x+1.5,ty+(card.nameLines.length+card.aliasLines.length)*page.lineStep,{lineHeightFactor:1.15});
 }
}
export function createExecutiveSheetPdf(gang:GangEntity,assets:ExecutiveSheetAssets,generatedAt=new Date()){
 if(!assets.programs||assets.programs.length!==5||new Set(assets.programs.map(program=>program.id)).size!==5)throw Error('EXECUTIVE_PROGRAMS_INVALID');
 const doc=new jsPDF({orientation:'landscape',unit:'mm',format:'letter',compress:true});
 doc.setProperties({title:'Ficha Ejecutiva - '+gang.nombre,subject:'Ficha indicativa con detalle cuando el contenido lo requiere',author:'SSPE · CEIPOL',creator:'EIGO'});
 const continuation:Line[]=[];
 const members=executiveMembers(gang),portraitPages=executivePortraitPages(doc,members),firstPortraitPage=portraitPages[0],stamp=generatedAt.toLocaleString('es-MX',{timeZone:'America/Mexico_City',hour12:false});
 doc.setFillColor(ink);doc.rect(0,0,L.width,3,'F');
 if(assets.ssp)image(doc,assets.ssp,10,7,18,17);if(assets.ceipol)image(doc,assets.ceipol,251,7,18,17);
 doc.setTextColor(ink);doc.setFont('helvetica','bold');doc.setFontSize(10);doc.text('SSPE | CEIPOL · FICHA EJECUTIVA',33,11);
 doc.setFontSize(15);doc.text(caption(doc,gang.nombre,210,2),33,18,{lineHeightFactor:1.05});
 doc.setFont('helvetica','normal');doc.setFontSize(7);doc.setTextColor(muted);doc.text('Consulta: '+stamp+' (Ciudad de México) · '+members.length+' integrantes · Síntesis indicativa',10,29);
 if(gang.informationReservation?.unverified){doc.setTextColor('#8a4b16');doc.setFont('helvetica','bold');doc.text('INFORMACIÓN NO VALIDADA · USAR CON RESERVAS',269,29,{align:'right'});}
 doc.setDrawColor(border);doc.setLineWidth(.25);doc.line(10,32,269.4,32);
 const heading=(title:string,x:number,y:number)=>{doc.setTextColor(ink);doc.setFont('helvetica','bold');doc.setFontSize(9);doc.text(title,x,y);doc.setDrawColor(gold);doc.setLineWidth(.5);doc.line(x,y+2,x+L.column,y+2);};
 heading('01  INTEGRANTES',10,38);heading('02  UBICACIÓN Y REFERENCIAS TERRITORIALES',143.7,38);
 if(!members.length){doc.setTextColor(muted);doc.setFontSize(10);doc.text('Sin integrantes registrados.',16,81);}
 else if(!firstPortraitPage.cards.length){doc.setTextColor(muted);doc.setFontSize(9);doc.text('Directorio completo en las páginas de integrantes.',12,81);}
 drawPortraits(doc,assets,firstPortraitPage,10,L.top);
 doc.setTextColor(muted);doc.setFont('helvetica','normal');doc.setFontSize(6.5);doc.text(portraitPages.length>1?firstPortraitPage.cards.length+' de '+members.length+' integrantes · directorio completo en páginas de continuación.':'Todos los integrantes · fotografías uniformes · nombres completos.',10,134);
 const compact=!!assets.programs;
 if(compact&&assets.programs!.length!==5)throw Error('EXECUTIVE_PROGRAMS_INVALID');
 const mapHeight=compact?55:78.56;
 if(assets.map)doc.addImage(assets.map.data,'PNG',143.7,42,L.column,mapHeight,undefined,'FAST');else{doc.setFillColor('#f0f3f6');doc.rect(143.7,42,L.column,mapHeight,'F');doc.setTextColor(muted);doc.setFontSize(9);doc.text(['Mapa no disponible.','Sin referencias geográficas utilizables.'],149,68);}
 // Explicit legend stays outside the map and clear of the governance footer.
 const legendY=compact?99:122;
 const legend=[['R','#7c3aed','Centro de reunión y radio de 250 m'],['Z','#b45309','Centro de influencia y radio de 250 m'],['•',ink,'Centro común; líneas hacia R y Z si coinciden']];
 doc.setFontSize(6.7);doc.setFont('helvetica','normal');
 for(const [i,[letter,color,label]]of legend.entries()){const y=legendY+i*4;doc.setDrawColor(border);doc.rect(143.7,y-2.8,L.column,4);doc.setTextColor(color);doc.setFont('helvetica','bold');doc.text(letter,146,y);doc.setFont('helvetica','normal');doc.setTextColor(ink);doc.text(label,153,y);}
 doc.setFontSize(6);doc.setTextColor(muted);doc.text('Azul: colonia de referencia. Áreas sombreadas: radios, sin atribución de control.',143.7,legendY+12);
 heading(compact?'03  SÍNTESIS DE INTEGRANTES Y PANDILLA':'03  INFORMACIÓN RELEVANTE DE INTEGRANTES',10,142);
 if(!compact)heading('04  SÍNTESIS DE LA PANDILLA',143.7,142);
 const textBlocks=compact?[[10,[...executiveGangText(gang,true),...executiveMemberText(gang,true)]] as const]:[[10,executiveMemberText(gang,true)] as const,[143.7,executiveGangText(gang,true)] as const];
 for(const [column,rows] of textBlocks){const block=fitExecutiveText(doc,rows,38);let y=L.bottom+2.5;doc.setFontSize(block.size);doc.setTextColor(ink);for(const line of block.lines){doc.setFont('helvetica',line.bold?'bold':'normal');if(line.text)doc.text(line.text,column,y);y+=block.lineHeight;}if(block.overflow.length)continuation.push({text:compact?'Síntesis de integrantes y pandilla (continuación)':column===10?'Información de integrantes (continuación)':'Síntesis de la pandilla (continuación)',bold:true},...block.overflow,{text:'',bold:false});}
 if(compact){heading('04  PROGRAMAS SUGERIDOS',143.7,118);let ready=false;
  for(const size of [9,8.5,8,7.5]){doc.setFontSize(size);const step=size*25.4/72*1.18;
   const entries=assets.programs!.map((p,i)=>{doc.setFont('helvetica','bold');const name=doc.splitTextToSize(clean(`${i+1}. ${p.name}`),L.column-2) as string[];doc.setFont('helvetica','normal');const authority=doc.splitTextToSize(clean('Autoridad: '+p.institution),L.column-2) as string[];return {name,authority};});
   if(entries.reduce((h,p)=>h+(p.name.length+p.authority.length)*step+1.3,0)>60)continue;
   let y=124;doc.setTextColor(ink);for(const p of entries){doc.setFont('helvetica','bold');doc.text(p.name,143.7,y,{lineHeightFactor:1.18});y+=p.name.length*step;doc.setFont('helvetica','normal');doc.text(p.authority,143.7,y,{lineHeightFactor:1.18});y+=p.authority.length*step+1.3;}ready=true;break;
  }if(!ready){doc.setFontSize(8);doc.setTextColor(ink);doc.text('Programas y autoridades en la página de detalle.',143.7,126);continuation.push({text:'Programas sugeridos',bold:true});for(const [i,p]of assets.programs!.entries()){doc.setFontSize(7.5);for(const text of doc.splitTextToSize(clean(`${i+1}. ${p.name}. Autoridad: ${p.institution}`),L.column-2) as string[])continuation.push({text,bold:false});}}
  doc.setFont('helvetica','normal');doc.setFontSize(6.5);doc.setTextColor(muted);doc.text('Sugerencias sujetas a valoración, requisitos y disponibilidad.',143.7,187);
 }
 const footer=()=>{doc.setDrawColor(border);doc.line(10,190,269.4,190);doc.setFont('helvetica','normal');doc.setFontSize(6.6);doc.setTextColor(muted);doc.text('Ficha meramente indicativa. Consulte el dossier para conocer los datos y notas completos.',10,194);doc.text('Las clasificaciones no acreditan culpabilidad ni control territorial.',10,198);doc.text('Carta horizontal',269.4,198,{align:'right'});};
 footer();
 for(const [index,page] of portraitPages.slice(1).entries()){
  doc.addPage('letter','landscape');doc.setFillColor(ink);doc.rect(0,0,L.width,3,'F');doc.setTextColor(ink);doc.setFont('helvetica','bold');doc.setFontSize(12);doc.text(caption(doc,'Ficha Ejecutiva · '+gang.nombre,259,2),10,15);doc.setFontSize(9);doc.text('INTEGRANTES · CONTINUACIÓN '+(index+1),10,32);
  drawPortraits(doc,assets,page,10,43);footer();
 }
 if(assets.map&&assets.mapNotes.length){continuation.push({text:'Referencias y notas del mapa',bold:true});doc.setFont('helvetica','normal');doc.setFontSize(7.5);for(const note of assets.mapNotes)for(const text of doc.splitTextToSize(clean(note),L.column-2) as string[])continuation.push({text,bold:false});}
 // The institutional stamp covers the bottom 15.6 mm: all body text stays above it.
 const step=7.5*25.4/72*1.22,capacity=Math.floor((184-43)/step);
 while(continuation.length){doc.addPage('letter','landscape');doc.setFillColor(ink);doc.rect(0,0,L.width,3,'F');doc.setTextColor(ink);doc.setFont('helvetica','bold');doc.setFontSize(12);doc.text(caption(doc,'Ficha Ejecutiva · '+gang.nombre,259,2),10,15);doc.setFontSize(9);doc.text('DETALLE · CONTINUACIÓN DE LA FICHA',10,32);for(const x of [10,143.7]){let y=43;for(const line of continuation.splice(0,capacity)){doc.setFont('helvetica',line.bold?'bold':'normal');doc.setFontSize(7.5);doc.setTextColor(ink);if(line.text)doc.text(line.text,x,y);y+=step;}}footer();}
 return doc;
}
