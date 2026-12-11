import {renderPolygonDiagnosticHtml} from './polygonDiagnosticReport';
import type {PolygonDiagnostic} from './polygonDiagnostic';
import {buildPolygonDiagnosticWord,type DiagnosticWordBlock} from './polygonDiagnosticWord';

async function fetchImageData(url:string){
 const parsed=new URL(url,window.location.origin);
 if(parsed.origin!==window.location.origin||!['/api/proxy-image','/api/pandillas/gallery-image','/api/pandillas/dossier-image','/api/pandillas/dossier-legacy-image'].includes(parsed.pathname))throw Error('DIAGNOSTIC_IMAGE_SOURCE_INVALID');
 const response=await fetch(parsed,{credentials:'same-origin',cache:'no-store',signal:AbortSignal.timeout(15000)});
 if(!response.ok||!/^image\/(png|jpeg|webp)/.test(response.headers.get('content-type')??''))throw Error('DIAGNOSTIC_IMAGE_UNAVAILABLE');
 const blob=await response.blob();if(blob.size>8*1024*1024)throw Error('DIAGNOSTIC_IMAGE_UNAVAILABLE');
 return await new Promise<string>((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result));reader.onerror=reject;reader.readAsDataURL(blob);});
}
function exportImageReader(){
 const cache=new Map<string,Promise<string>>();
 return (url:string)=>{let result=cache.get(url);if(!result){result=(async()=>{for(let attempt=0;;attempt++){try{return await fetchImageData(url);}catch(error){if(attempt>=2)throw error;await new Promise(resolve=>setTimeout(resolve,350*(attempt+1)));}}})();cache.set(url,result);}return result;};
}
const satellite=(url:string)=>/provider=google-static-map/.test(url)&&/maptype=satellite/.test(url);
async function rasterize(source:string,width:number,height:number){
 const image=new Image();image.src=source;await image.decode();
 const canvas=document.createElement('canvas');canvas.width=width*2;canvas.height=height*2;
 const context=canvas.getContext('2d');if(!context)throw Error('DIAGNOSTIC_IMAGE_UNAVAILABLE');
 context.fillStyle='white';context.fillRect(0,0,canvas.width,canvas.height);context.drawImage(image,0,0,canvas.width,canvas.height);
 const blob=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error('DIAGNOSTIC_IMAGE_UNAVAILABLE')),'image/png'));
 return new Uint8Array(await blob.arrayBuffer());
}
export async function preparePolygonDiagnosticPrint(report:PolygonDiagnostic){
 const {prepareGovernedDocument}=await import('@/utils/documentGovernanceClient'),governance=await prepareGovernedDocument(report.projectId,'Pan');
 if(report.identity)report={...report,identity:{...report.identity,folio:governance.folio,initials:governance.initials,sequence:governance.sequence,createdAt:governance.createdAt}};
 if(report.analysis?.mode==='DESCRIPTIVE'||report.analysis?.result.model==='descriptive-rules-v1'||!report.analysis?.result.diagnosticNarrative?.insights.length)throw Error('DIAGNOSTIC_REQUIRED_ANALYSIS_MISSING');
 const imageData=exportImageReader();
 const doc=new DOMParser().parseFromString(renderPolygonDiagnosticHtml(report),'text/html');
 for(const image of Array.from(doc.querySelectorAll('img,svg image'))){
  const attribute=image.tagName.toLowerCase()==='img'?'src':'href';
  try{image.setAttribute(attribute,await imageData(image.getAttribute(attribute)??''));}
  catch{if(satellite(image.getAttribute(attribute)??''))throw Error('DIAGNOSTIC_SATELLITE_UNAVAILABLE');const note=doc.createElement('p');note.textContent='Imagen del proveedor no disponible al exportar; revise la referencia y los datos tabulados.';image.closest('figure')?.appendChild(note);image.remove();}
 }
 const {governReportHtml}=await import('@/utils/governReportHtml');return governReportHtml('<!doctype html>'+doc.documentElement.outerHTML,governance,report.name);
}
export async function exportPolygonDiagnosticWord(report:PolygonDiagnostic,governance?:import('@/utils/documentGovernance').DocumentGovernance){
 if(report.identity&&governance)report={...report,identity:{...report.identity,folio:governance.folio,initials:governance.initials,sequence:governance.sequence,createdAt:governance.createdAt}};
 if(report.analysis?.mode==='DESCRIPTIVE'||report.analysis?.result.model==='descriptive-rules-v1'||!report.analysis?.result.diagnosticNarrative?.insights.length)throw Error('DIAGNOSTIC_REQUIRED_ANALYSIS_MISSING');
 const imageData=exportImageReader();
 const doc=new DOMParser().parseFromString(renderPolygonDiagnosticHtml(report),'text/html'),blocks:DiagnosticWordBlock[]=[];
 const textOf=(element:Element)=>{const copy=element.cloneNode(true) as Element;for(const link of Array.from(copy.querySelectorAll('a[href]')))if(link.textContent?.trim()!==link.getAttribute('href'))link.textContent=(link.textContent??'')+' ('+(link.getAttribute('href')??'')+')';return copy.textContent?.trim()??'';};
 const walk=async(element:Element):Promise<void>=>{
  const tag=element.tagName.toLowerCase();
  if(tag==='nav'&&element.classList.contains('report-index')){blocks.push({kind:'toc',entries:Array.from(element.querySelectorAll('a[href^="#"]')).map(a=>({id:a.getAttribute('href')!.slice(1),title:a.textContent?.trim()??''}))});return;}
  if(tag==='article'&&element.classList.contains('member-card')){
   const photos:Array<{bytes:Uint8Array;width:number;height:number;caption:string}>=[];const texts=Array.from(element.children).filter(child=>child.tagName.toLowerCase()==='p').map(textOf);
   for(const img of Array.from(element.querySelectorAll('img'))){try{const source=await imageData(img.getAttribute('src')??''),image=new Image();image.src=source;await image.decode();const scale=Math.min(160/image.naturalWidth,180/image.naturalHeight),width=image.naturalWidth*scale,height=image.naturalHeight*scale;photos.push({bytes:await rasterize(source,width,height),width,height,caption:img.closest('figure')?.querySelector('figcaption')?.textContent?.trim()??''});}catch{texts.push('Fotografía no disponible al exportar; consultar la galería del expediente.');}}
   if(blocks.at(-1)?.kind!=='pageBreak')blocks.push({kind:'pageBreak'});blocks.push({kind:'memberCard',title:element.querySelector('h4')?.textContent?.trim()??'Ficha de integrante',texts,images:photos});blocks.push({kind:'pageBreak'});return;
  }
  if(tag==='svg'){
   const packed=element.getAttribute('data-chart');if(packed){try{const chart=JSON.parse(packed);if(typeof chart.title==='string'&&Array.isArray(chart.labels)&&Array.isArray(chart.values)&&chart.labels.length===chart.values.length&&chart.values.every((n:unknown)=>typeof n==='number'&&Number.isFinite(n)&&n>=0)){blocks.push({kind:'chart',title:chart.title,labels:chart.labels,values:chart.values});return;}}catch{}}

   const requiredMap=!!element.querySelector('image');
   for(const image of Array.from(element.querySelectorAll('image'))){try{image.setAttribute('href',await imageData(image.getAttribute('href')??''));}catch{throw Error('DIAGNOSTIC_SATELLITE_UNAVAILABLE');}}
   const box=element.getAttribute('viewBox')?.split(/\s+/).map(Number)??[0,0,640,480],width=Math.min(560,680*box[2]/box[3]),height=width*box[3]/box[2];
   const source='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(new XMLSerializer().serializeToString(element));
   try{blocks.push({kind:'image',bytes:await rasterize(source,width,height),width,height});}catch{if(requiredMap)throw Error('DIAGNOSTIC_SATELLITE_UNAVAILABLE');blocks.push({kind:'text',text:'No fue posible representar la figura en Word. Consulte los datos tabulados y la vista del informe.'});}return;
  }
  if(tag==='img'){
   try{const source=await imageData(element.getAttribute('src')??''),image=new Image();image.src=source;await image.decode();const scale=Math.min(400/image.naturalWidth,340/image.naturalHeight),width=image.naturalWidth*scale,height=image.naturalHeight*scale;blocks.push({kind:'image',bytes:await rasterize(source,width,height),width,height});}catch{blocks.push({kind:'text',text:'Imagen no disponible al exportar. Se conserva su descripción para que el analista revise la fuente.'});}return;
  }
  if(tag==='table'){blocks.push({kind:'table',rows:Array.from(element.querySelectorAll('tr')).map(row=>Array.from(row.children).map(textOf))});return;}
  if(/^h[1-4]$/.test(tag)){blocks.push({kind:'text',text:textOf(element),heading:Number(tag[1]) as 1|2|3|4,...element.id?{bookmark:element.id}:{}});return;}
  if(['p','li','figcaption'].includes(tag)){blocks.push({kind:'text',text:textOf(element)});return;}
  for(const child of Array.from(element.children))await walk(child);
  if(tag==='header')blocks.push({kind:'pageBreak'});
 };
 await walk(doc.querySelector('main')!);
 return buildPolygonDiagnosticWord(report.name,blocks);
}
