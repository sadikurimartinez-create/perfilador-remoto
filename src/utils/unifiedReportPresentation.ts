import {compactCensusFigure} from './institutionalDecisionSummary';
import {renderStructuredTable} from './documentTableRenderer';
import JSZip from 'jszip';
import {Document,Packer,Paragraph,TextRun,ImageRun,AlignmentType,PageBreak} from 'docx';
import {jsPDF} from 'jspdf';
import {PDFDocument,StandardFonts,rgb,degrees} from 'pdf-lib';
import {assertDocumentGovernance,DOCUMENT_MODULES,documentClassificationExplanation,documentVersionId,documentVersionLabel,type DocumentGovernance} from './documentGovernance';
export type DocumentEmblems={sspe:Uint8Array;ceipol:Uint8Array;module:Uint8Array;watermark?:Uint8Array};
export const MODULE_EMBLEMS={Min:'mineria.png',Per:'perfilador.png',Pan:'pandillas.png',Inu:'inundaciones.png',Geo:'geoint-8x.png'} as const;
const escape=(value:string)=>value.replace(/[<>&"']/g,c=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&apos;'}[c]!));
export const documentCoverFields=(g:DocumentGovernance)=>[
 ['Folio del expediente',g.folio],['Versión',documentVersionLabel(g.version)],['Fecha de emisión',new Intl.DateTimeFormat('es-MX',{timeZone:'America/Mexico_City',day:'2-digit',month:'2-digit',year:'numeric'}).format(new Date(g.issuedAt))],
 ['Módulo',DOCUMENT_MODULES[g.module]],['Emitió',g.authorName.trim()],['Clasificación de acceso',g.classification],
 ...((g as any).handlingCode?[["Código de manejo",String((g as any).handlingCode)],["Audiencia",String((g as any).handlingAudience||'Uso autorizado')]]:[]),
];
export async function loadBrowserDocumentEmblems(module:DocumentGovernance['module'],classification?:DocumentGovernance['classification']):Promise<DocumentEmblems>{
 const values=await Promise.all(['logo-ssp.png','logo-ceipol.png',MODULE_EMBLEMS[module]].map(async name=>{const r=await fetch('/logos/'+name);if(!r.ok)throw Error('DOCUMENT_EMBLEM_UNAVAILABLE');return new Uint8Array(await r.arrayBuffer());}));
 let watermark:Uint8Array|undefined;
 if(classification){const canvas=document.createElement('canvas');canvas.width=1600;canvas.height=1600;const ctx=canvas.getContext('2d');if(!ctx)throw Error('DOCUMENT_WATERMARK_UNAVAILABLE');ctx.translate(800,800);ctx.rotate(-Math.PI/4);ctx.fillStyle='rgba(43,74,102,.12)';ctx.font='bold 145px Arial';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(classification.toUpperCase(),0,0,1450);const blob=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(value=>value?resolve(value):reject(Error('DOCUMENT_WATERMARK_UNAVAILABLE')),'image/png'));watermark=new Uint8Array(await blob.arrayBuffer());}
 return {sspe:values[0],ceipol:values[1],module:values[2],...(watermark?{watermark}:{})};
}
async function commonCoverDocx(g:DocumentGovernance,title:string,logos:DocumentEmblems){
 const para=(value:string,size:number,bold=false,color='142E48')=>new Paragraph({spacing:{after:140},children:[new TextRun({text:value,font:'Arial',size,bold,color})]});
 const cover=new Document({creator:g.authorName,title,sections:[{properties:{page:{size:{width:12240,height:15840},margin:{top:1080,bottom:1080,left:1080,right:1080}}},children:[
  new Paragraph({alignment:AlignmentType.CENTER,spacing:{after:500},children:[logos.sspe,logos.ceipol,logos.module].flatMap((data,i)=>[...(i?[new TextRun('                 ')]:[]),new ImageRun({type:'png',data,transformation:{width:100,height:100}})])}),
  para('SECRETARÍA DE SEGURIDAD PÚBLICA',24,true),para('Centro de Estudios en Seguridad Pública y Política Criminal',22,false,'586B7B'),
  para(DOCUMENT_MODULES[g.module].toUpperCase(),20,true,'17618A'),para(title,title.length>150?28:title.length>90?32:40,true),
  ...documentCoverFields(g).flatMap(([label,value])=>[para(label.toUpperCase(),16,true,'17618A'),para(value,21,label==='Clasificación de acceso')]),
  para(documentClassificationExplanation(g),18,false,'586B7B'),
  new Paragraph({children:[new PageBreak()]})]}]});
 return JSZip.loadAsync(await Packer.toArrayBuffer(cover));
}
/** Single compact institutional cover, consumed by the existing Word/PDF pipeline. */
export function compactInstitutionalCover(g:DocumentGovernance,title:string,logos:DocumentEmblems,cover?:import('./scinceReportCover').ScinceReportCover,map?:{data:ArrayBuffer|Uint8Array;type?:any}){
 const para=(text:string,size=18,bold=false)=>new Paragraph({alignment:AlignmentType.CENTER,spacing:{after:60},children:[new TextRun({text,font:'Arial',size,bold,color:'142E48'})]});
 const fields=documentCoverFields(g).map(([label,value],index)=>[index===0?"Número de expediente":label,value]),rows=[];for(let i=0;i<fields.length;i+=2)rows.push([fields[i][0]+': '+fields[i][1],fields[i+1][0]+': '+fields[i+1][1]]);
 const output:any[]=[new Paragraph({alignment:AlignmentType.CENTER,spacing:{after:100},children:[logos.sspe,logos.ceipol,logos.module].flatMap((data,i)=>[...(i?[new TextRun('              ')]:[]),new ImageRun({type:'png',data,transformation:{width:64,height:64}})])}),para('SECRETARÍA DE SEGURIDAD PÚBLICA',22,true),para('Centro de Estudios en Seguridad Pública y Política Criminal',18),para(title,26,true),renderStructuredTable({headers:['IDENTIDAD DEL EXPEDIENTE','EMISIÓN Y ACCESO'],rows},{columnWidths:[50,50]}),para(documentClassificationExplanation(g),16)];
 if(cover?.status==='READY'&&map){output.push(para('ÁREA CONTEXTUAL DE CONSULTA',18,true),new Paragraph({alignment:AlignmentType.CENTER,spacing:{after:40},children:[new ImageRun({type:map.type||'png',data:map.data,transformation:{width:300,height:225},altText:{title:'scince-cover-territorial-map',name:'scince-cover-territorial-map',description:'Geografía canónica y área contextual SCINCE'}} as any)]}));const counts=[];for(let i=0;i<cover.indicators.length;i+=2)counts.push([cover.indicators[i].label.replace(' · horquilla 2020',' (2020)'),compactCensusFigure(cover.indicators[i].displayValue),cover.indicators[i+1]?.label||'',compactCensusFigure(cover.indicators[i+1]?.displayValue||'')]);output.push(renderStructuredTable({headers:['Indicador','Referencia 2020','Indicador','Referencia 2020'],rows:counts},{columnWidths:[30,20,30,20]}),para('INEGI · Censo 2020. Referencias del entorno; pueden incluir población fuera del área. Cuadros, gráficos y estimación de crecimiento en el capítulo 4.',15));}
 return output;
}
function appendPackageRelationship(xml:string,entry:string):string {
 if(xml.includes('</Relationships>'))return xml.replace('</Relationships>',entry+'</Relationships>');
 if(/<Relationships\b[^>]*\/>/.test(xml))return xml.replace(/<Relationships\b([^>]*?)\/>/,(_,attributes)=>'<Relationships'+attributes+'>'+entry+'</Relationships>');
 throw Error('DOCUMENT_RELATIONSHIP_PART_INVALID');
}

/** Adds a common cover and a native, repeating Word watermark. Preserves
 * all original body, footnotes, relationships, visual assets and sections. */
export async function governDocx(bytes:Uint8Array,g:DocumentGovernance,title:string,logos:DocumentEmblems,replaceCover=false,stampOnly=false):Promise<Uint8Array>{
 assertDocumentGovernance(g);
 const zip=await JSZip.loadAsync(bytes),cover=await commonCoverDocx(g,title,logos),fixed=new Date('2000-01-02T12:00:00Z');
 let original=await zip.file('word/document.xml')!.async('string'),rels=await zip.file('word/_rels/document.xml.rels')!.async('string');
 if(original.includes('UNIFIED_DOCUMENT_COVER_V1'))throw Error('DOCUMENT_ALREADY_GOVERNED');
 const coverXml=await cover.file('word/document.xml')!.async('string');
 let body=coverXml.match(/<w:body>([\s\S]*?)<w:sectPr\b/)?.[1];if(!body)throw Error('DOCUMENT_COVER_INVALID');
 const coverRels=await cover.file('word/_rels/document.xml.rels')!.async('string');
 for(const match of coverRels.matchAll(/<Relationship\b([^>]+)\/>/g)){
  const id=/\bId="([^"]+)"/.exec(match[1])?.[1],target=/\bTarget="([^"]+)"/.exec(match[1])?.[1];
  if(!id||!target||!target.startsWith('media/'))continue;
  const newId='rGov_'+id,name='media/gov_'+target.slice(6),data=await cover.file('word/'+target)!.async('uint8array');
  zip.file('word/'+name,data,{date:fixed});body=body.replaceAll('r:embed="'+id+'"','r:embed="'+newId+'"');
  rels=rels.replace('</Relationships>',`<Relationship Id="${newId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="${name}"/></Relationships>`);
 }
 if(stampOnly){for(const [,value]of documentCoverFields(g))if(!original.includes(escape(value.trim())))throw Error('DOCUMENT_EXISTING_COVER_IDENTITY_MISSING');if(g.classificationReview&&!original.includes(escape(documentClassificationExplanation(g))))throw Error('DOCUMENT_EXISTING_COVER_REASON_MISSING');body='';}
 if(replaceCover&&!stampOnly){
  const bodyStart=original.indexOf('<w:body>')+8,content=original.slice(bodyStart);
  const paragraphBreak=/<w:p\b[^>]*>(?:(?!<\/w:p>)[\s\S])*?<w:pageBreakBefore\b/.exec(content);
  const inlineBreak=/<w:p\b[^>]*>(?:(?!<\/w:p>)[\s\S])*?<w:br\b[^>]*w:type="page"(?:(?!<\/w:p>)[\s\S])*?<\/w:p>/.exec(content);
  const cut=Math.min(paragraphBreak?.index??Infinity,inlineBreak?inlineBreak.index+inlineBreak[0].length:Infinity);
  if(!Number.isFinite(cut))throw Error('DOCUMENT_COVER_BOUNDARY_MISSING');
  let remainder=original.slice(bodyStart+cut);
  if(paragraphBreak?.index===cut)remainder=remainder.replace(/<w:pageBreakBefore\b[^>]*\/>/,'');
  original=original.slice(0,bodyStart)+remainder;
 }
 original=original.replace('<w:body>','<w:body><!--UNIFIED_DOCUMENT_COVER_V1-->'+body);
 if(!logos.watermark)throw Error('DOCUMENT_WATERMARK_UNAVAILABLE');
 zip.file('word/media/unified-access-watermark.png',logos.watermark,{date:fixed});
 const watermark=`<w:p><w:pPr><w:spacing w:before="0" w:after="0"/></w:pPr><w:r><w:drawing><wp:anchor distT="0" distB="0" distL="0" distR="0" simplePos="0" relativeHeight="0" behindDoc="0" locked="1" layoutInCell="1" allowOverlap="1"><wp:simplePos x="0" y="0"/><wp:positionH relativeFrom="page"><wp:align>center</wp:align></wp:positionH><wp:positionV relativeFrom="page"><wp:align>center</wp:align></wp:positionV><wp:extent cx="6667500" cy="6667500"/><wp:effectExtent l="0" t="0" r="0" b="0"/><wp:wrapNone/><wp:docPr id="900001" name="Clasificación de acceso" descr="${escape(g.classification)}"/><wp:cNvGraphicFramePr/><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="900001" name="Clasificación de acceso"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="rGovAccessImage"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="6667500" cy="6667500"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:anchor></w:drawing></w:r></w:p>`;
 const headers=Object.keys(zip.files).filter(name=>/^word\/header\d+\.xml$/.test(name));
 let types=await zip.file('[Content_Types].xml')!.async('string');
 // Every section, including distinct first/even pages, needs a repeating header.
 const fallbackName='headerUnifiedAccess.xml',fallbackId='rGovAccessHeader';
 const namespaces={r:'http://schemas.openxmlformats.org/officeDocument/2006/relationships',wp:'http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing',a:'http://schemas.openxmlformats.org/drawingml/2006/main',pic:'http://schemas.openxmlformats.org/drawingml/2006/picture'};
 zip.file('word/'+fallbackName,`<?xml version="1.0" encoding="UTF-8"?><w:hdr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" ${Object.entries(namespaces).map(([prefix,uri])=>`xmlns:${prefix}="${uri}"`).join(' ')}>${watermark}</w:hdr>`,{date:fixed});
 rels=rels.replace('</Relationships>',`<Relationship Id="${fallbackId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/header" Target="${fallbackName}"/></Relationships>`);
 for(const name of headers){let xml=await zip.file(name)!.async('string');for(const [prefix,uri]of Object.entries(namespaces))if(!xml.includes(`xmlns:${prefix}=`))xml=xml.replace('<w:hdr',`<w:hdr xmlns:${prefix}="${uri}"`);xml=xml.replace('</w:hdr>',watermark+'</w:hdr>');zip.file(name,xml,{date:fixed});}
 for(const name of [...headers,'word/'+fallbackName]){const relationshipPath='word/_rels/'+name.slice(5)+'.rels';let relationships=zip.file(relationshipPath)?await zip.file(relationshipPath)!.async('string'):'<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"></Relationships>';relationships=appendPackageRelationship(relationships,'<Relationship Id="rGovAccessImage" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/unified-access-watermark.png"/>');zip.file(relationshipPath,relationships,{date:fixed});}
 // Word places header drawings behind opaque cover tables. A page-anchored
 // body drawing keeps the classification visible on the first cover too.
 const bodyWatermark=watermark.replace('<w:p>','<w:p '+Object.entries(namespaces).map(([prefix,uri])=>'xmlns:'+prefix+'="'+uri+'"').join(' ')+'>').replaceAll('name="Clasificación de acceso"','name="UNIFIED_COVER_ACCESS_WATERMARK"').replace('<wp:docPr','<wp:docPr title="unified-cover-access-watermark"').replace('relativeHeight="0"','relativeHeight="251658240"').replaceAll('id="900001"','id="900002"').replaceAll('rGovAccessImage','rGovBodyAccessImage').replace('<w:spacing w:before="0" w:after="0"/>','<w:spacing w:before="0" w:after="0" w:line="1" w:lineRule="exact"/>');
 for(const [prefix,uri]of Object.entries(namespaces))if(!original.includes('xmlns:'+prefix+'='))original=original.replace('<w:document','<w:document xmlns:'+prefix+'="'+uri+'"');
 original=original.replace('<w:body>','<w:body>'+bodyWatermark);
 rels=appendPackageRelationship(rels,'<Relationship Id="rGovBodyAccessImage" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/unified-access-watermark.png"/>');
 let firstSection=true;
 original=original.replace(/<w:sectPr\b([^>]*)>([\s\S]*?)<\/w:sectPr>/g,(_,attributes,content)=>{
  if(firstSection){content=content.replace(/<w:headerReference\b[^>]*w:type="first"[^>]*\/>/g,'');if(!/<w:titlePg\b/.test(content))content+='<w:titlePg/>';firstSection=false;}
  let refs='';for(const type of ['default','first','even'])if(!new RegExp(`<w:headerReference[^>]*w:type="${type}"`).test(content))refs+=`<w:headerReference w:type="${type}" r:id="${fallbackId}"/>`;
  return `<w:sectPr${attributes}>${refs}${content}</w:sectPr>`;
 });
 types=types.replace('</Types>',`<Override PartName="/word/${fallbackName}" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml"/></Types>`);
 if(!/Extension="png"/.test(types))types=types.replace('</Types>','<Default Extension="png" ContentType="image/png"/></Types>');
 zip.file('word/document.xml',original,{date:fixed});zip.file('word/_rels/document.xml.rels',rels,{date:fixed});zip.file('[Content_Types].xml',types,{date:fixed});
 return zip.generateAsync({type:'uint8array',compression:'DEFLATE'});
}
function coverPdf(g:DocumentGovernance,title:string,logos:DocumentEmblems):Uint8Array{
 const pdf=new jsPDF({unit:'pt',format:'letter',compress:true});pdf.setCreationDate(new Date(g.issuedAt));pdf.setFileId(Array.from(new TextEncoder().encode(documentVersionId(g))).map(byte=>byte.toString(16).padStart(2,'0')).join('').padEnd(32,'0').slice(0,32));
 pdf.setFillColor('#142E48');pdf.rect(0,0,612,14,'F');
 [logos.sspe,logos.ceipol,logos.module].forEach((bytes,i)=>pdf.addImage(bytes,'PNG',58+i*198,48,94,94));
 const print=(value:string,y:number,size:number,bold=false,color='#142E48')=>{pdf.setFont('helvetica',bold?'bold':'normal');pdf.setFontSize(size);pdf.setTextColor(color);const lines=pdf.splitTextToSize(value,504);pdf.text(lines,54,y);return y+lines.length*size*1.2;};
 print('SECRETARÍA DE SEGURIDAD PÚBLICA',182,11,true);print('Centro de Estudios en Seguridad Pública y Política Criminal',204,11,false,'#586B7B');
 print(DOCUMENT_MODULES[g.module].toUpperCase(),252,9,true,'#17618A');
 const fields=documentCoverFields(g);
 const fieldHeight=fields.reduce((sum,[label,value])=>{pdf.setFont('helvetica',label==='Clasificación de acceso'?'bold':'normal');pdf.setFontSize(10);return sum+15+(pdf.splitTextToSize(value,504) as string[]).length*12+13;},0);
 pdf.setFont('helvetica','normal');pdf.setFontSize(8.5);const explanationHeight=(pdf.splitTextToSize(documentClassificationExplanation(g),504) as string[]).length*10.2+2;
 let size=27;while(size>12){pdf.setFont('helvetica','bold');pdf.setFontSize(size);const count=(pdf.splitTextToSize(title,504) as string[]).length;if(count<=3&&290+count*size*1.2+25+fieldHeight+explanationHeight<=718)break;size--;}
 let y=print(title,290,size,true)+25;
 for(const [label,value] of fields){y=print(label.toUpperCase(),y,7.5,true,'#17618A')+6;y=print(value,y,10,label==='Clasificación de acceso')+13;}
 print(documentClassificationExplanation(g),y+2,8.5,false,'#586B7B');
 return new Uint8Array(pdf.output('arraybuffer'));
}
/** Replaces only the dedicated first cover, then stamps vector text on every
 * page. Body pages, charts, tables and links remain original PDF objects. */
export async function governPdf(bytes:Uint8Array,g:DocumentGovernance,title:string,logos:DocumentEmblems,replaceCover=true,stampOnly=false):Promise<Uint8Array>{
 assertDocumentGovernance(g);const pdf=await PDFDocument.load(bytes),cover=await PDFDocument.load(coverPdf(g,title,logos));
 if(!stampOnly){if(replaceCover)pdf.removePage(0);const [page]=await pdf.copyPages(cover,[0]);pdf.insertPage(0,page);}
 const font=await pdf.embedFont(StandardFonts.HelveticaBold),label=g.classification.toUpperCase();
 for(const page of pdf.getPages()){
  const {width,height}=page.getSize(),fontSize=Math.min(54,(width*.78)/font.widthOfTextAtSize(label,1)),textWidth=font.widthOfTextAtSize(label,fontSize);
  page.drawText(label,{x:width/2-textWidth*.35,y:height/2-textWidth*.35,size:fontSize,font,color:rgb(.17,.29,.4),opacity:.12,rotate:degrees(45)});
  page.drawRectangle({x:40,y:16,width:width-80,height:28,color:rgb(1,1,1)});
  page.drawText(documentVersionId(g),{x:54,y:25,size:8,font,color:rgb(.25,.34,.42)});
  if((g as any).handlingCode)page.drawText('Manejo '+String((g as any).handlingCode),{x:width/2-25,y:25,size:8,font,color:rgb(.25,.34,.42)});
  const number=`${pdf.getPages().indexOf(page)+1} / ${pdf.getPageCount()}`;page.drawText(number,{x:width-54-font.widthOfTextAtSize(number,8),y:25,size:8,font,color:rgb(.25,.34,.42)});
 }
 pdf.setTitle(title);pdf.setSubject(`${documentVersionId(g)} | ${g.classification}`);pdf.setAuthor(g.authorName);pdf.setModificationDate(new Date(g.issuedAt));
 return pdf.save({useObjectStreams:true});
}
