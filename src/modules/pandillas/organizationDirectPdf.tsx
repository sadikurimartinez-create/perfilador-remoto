'use client';
import React from 'react';
import {createRoot} from 'react-dom/client';
import {flushSync} from 'react-dom';
import {GraphPage,validatedManualPositions,type OrganizationRecoveryInput} from './components/TacticalOrganizationPdf';
import {pagesFor} from './organizationCanonicalPagination';
import type {OrganizationLayoutPosition} from './organizationLayoutContract';
import type {PreparedOrganizationDocument} from './organizationDocumentaryEvidence';
export interface DirectOrganizationPdfOptions {
 document:PreparedOrganizationDocument;
 context:Omit<OrganizationRecoveryInput,'layout'>;
 positions:OrganizationLayoutPosition[];
 signal:AbortSignal;isCurrent:()=>boolean;
 /** Optional explicit synthetic binary source in disconnected tests; never grants authorization. */
 readPhoto?:(url:string,mimeType:string,signal:AbortSignal)=>Promise<Uint8Array>;
}
async function readPhoto(url:string,mimeType:string,signal:AbortSignal){
 const u=new URL(url);if(u.protocol!=='https:'||u.username||u.password||!(u.hostname==='storage.googleapis.com'||u.hostname.endsWith('.storage.googleapis.com')))throw Error('PDF_PHOTO_DESTINATION_REJECTED');
 const response=await fetch(url,{signal,credentials:'omit',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer'});
 if(!response.ok||response.headers.get('content-type')?.split(';')[0]!==mimeType)throw Error('PDF_PHOTO_UNAVAILABLE');
 const reader=response.body?.getReader();if(!reader)throw Error('PDF_PHOTO_UNAVAILABLE');const parts:Uint8Array[]=[];let size=0;
 while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>10*1024*1024){await reader.cancel();throw Error('PDF_PHOTO_SIZE_REJECTED');}parts.push(value);}
 const bytes=new Uint8Array(size);let offset=0;for(const part of parts){bytes.set(part,offset);offset+=part.length;}return bytes;
}
/** Capture the existing canonical GraphPage, with authorized, hash-verified photos only.
 * No print dialog, SDK, persistence, relationships inference or institutional acceptance. */
export async function generateDirectOrganizationPdf(input:DirectOrganizationPdfOptions):Promise<Uint8Array>{
 const valid=()=>{if(input.signal.aborted||!input.isCurrent())throw Error('PDF_CANCELLED');if(!Number.isFinite(input.document.expiresAt)||input.document.expiresAt<=Date.now())throw Error('PDF_EVIDENCE_EXPIRED');};valid();
 const values=validatedManualPositions(input.document.snapshot,input.context,input.positions);if(!values)throw Error('PDF_GEOMETRY_REJECTED');
 if(input.document.relationSource!=='BLOCKED'||input.document.snapshot.relationships?.length)throw Error('PDF_RELATION_SOURCE_REJECTED');
 const snapshot={...input.document.snapshot,members:input.document.snapshot.members.map(m=>({...m,primaryUrl:undefined,fotografiaUrl:undefined,documentaryPhotoState:input.document.photoStates[m.id!]})),documentaryExport:true};
 const pages=pagesFor(snapshot.members),map=new Map(values.map(v=>[v.memberIdentityId,v]));
 const [{default:capture},{jsPDF}]=await Promise.all([import('html2canvas'),import('jspdf')]);valid();
 const pdf=new jsPDF({orientation:'landscape',unit:'pt',format:'letter',compress:true});pdf.setProperties({title:'Organigrama documental - generacion tecnica',subject:'Aceptacion institucional pendiente; fuente de relaciones bloqueada',creator:'Perfilador - exportacion tecnica'});
 const host=document.createElement('div');Object.assign(host.style,{position:'fixed',left:'0',top:'0',zIndex:'-1',width:'930px',pointerEvents:'none',fontFamily:'Arial,Helvetica,sans-serif',color:'#172235'});host.setAttribute('aria-hidden','true');document.body.appendChild(host);const root=createRoot(host);
 try{
  for(const page of pages){valid();flushSync(()=>root.render(<GraphPage page={page} snapshot={snapshot} pageCount={pages.length} positions={map}/>));
   const section=host.querySelector('section')!;if(!section||section.querySelectorAll('article').length!==page.nodes.length)throw Error('PDF_PAGE_INTEGRITY_REJECTED');
   section.querySelectorAll<HTMLElement>('[data-documentary-portrait] span').forEach(e=>Object.assign(e.style,{fontSize:'7px',padding:'2px',boxSizing:'border-box',maxWidth:'100%',overflowWrap:'anywhere'}));
   section.querySelectorAll<HTMLElement>('footer').forEach(e=>Object.assign(e.style,{fontSize:'8px',padding:'4px 12px',gap:'2px'}));
   for(const node of page.nodes){valid();const photo=input.document.photos[node.member.id!];if(!photo)continue;
    if(input.document.photoStates[node.member.id!]!=='PRIMARY_R4'||!Number.isSafeInteger(photo.selectionVersion)||Number(photo.selectionVersion)<1)throw Error('PDF_PHOTO_NOT_PRIMARY');
    const bytes=await (input.readPhoto??readPhoto)(photo.derivedUrl,photo.mimeType,input.signal);valid();
    if(!bytes.length||bytes.length>10*1024*1024)throw Error('PDF_PHOTO_SIZE_REJECTED');
    const digest=[...new Uint8Array(await crypto.subtle.digest('SHA-256',new Uint8Array(bytes)))].map(b=>b.toString(16).padStart(2,'0')).join('');if(digest!==photo.derivedSha256)throw Error('PDF_PHOTO_HASH_REJECTED');
    const article=Array.from(section.querySelectorAll<HTMLElement>('article')).find(e=>e.dataset.memberIdentity===node.member.id);const frame=article?.querySelector<HTMLElement>('[data-documentary-portrait]');if(!frame)throw Error('PDF_PHOTO_BINDING_REJECTED');
    const image=document.createElement('img');image.alt='PRIMARY R4 autorizado y vigente';
    let encoded='';for(let i=0;i<bytes.length;i+=8192)encoded+=String.fromCharCode(...bytes.subarray(i,i+8192));image.src='data:'+photo.mimeType+';base64,'+btoa(encoded);await image.decode();valid();if(image.naturalWidth!==photo.width||image.naturalHeight!==photo.height)throw Error('PDF_PHOTO_DIMENSIONS_REJECTED');
    const ratio=Math.min(frame.clientWidth/image.naturalWidth,frame.clientHeight/image.naturalHeight);Object.assign(image.style,{width:image.naturalWidth*ratio+'px',height:image.naturalHeight*ratio+'px',objectFit:'contain'});frame.replaceChildren(image);
   }
   await document.fonts.ready;valid();
   if([section,...Array.from(section.querySelectorAll<HTMLElement>('header,header *,footer,footer *,article,article *'))].some(e=>e.scrollHeight>e.clientHeight+1||e.scrollWidth>e.clientWidth+1))throw Error('PDF_TEXT_OVERFLOW');
   const canvas=await capture(section as HTMLElement,{foreignObjectRendering:true,scale:2,backgroundColor:'#ffffff',logging:false,allowTaint:false,useCORS:false,width:930,height:718});valid();
   if(canvas.width!==1860||canvas.height!==1436)throw Error('PDF_CANVAS_REJECTED');if(page.number)pdf.addPage('letter','landscape');
   const width=Math.min(768,588*930/718),height=width*718/930;pdf.addImage(canvas.toDataURL('image/png'),'PNG',(792-width)/2,(612-height)/2,width,height);
  }
  const provenance=Object.entries(input.document.photos);
  for(let first=0;first<provenance.length;first+=6){valid();const rows=provenance.slice(first,first+6);
   flushSync(()=>root.render(<section style={{boxSizing:'border-box',width:930,height:718,background:'#fff',padding:24,display:'flex',flexDirection:'column',gap:14,color:'#172235'}}>
    <h2 style={{margin:0,fontSize:22}}>PROCEDENCIA FOTOGRÁFICA · ANEXO {first/6+1}</h2>
    <p style={{margin:0,fontSize:12}}>Generación técnica; aceptación institucional pendiente. Sólo PRIMARY R4 vigente y bytes verificados al exportar. Fuente de relaciones no acreditada.</p>
    <div style={{fontSize:11,lineHeight:'15px',display:'flex',flexDirection:'column',gap:14}}>{rows.map(([id,photo])=><div key={id} style={{border:'1px solid #b0c5d5',padding:10,overflowWrap:'anywhere'}}>
      <strong>Tarjeta {snapshot.members.findIndex(m=>m.id===id)+1} · Identidad {id} · PRIMARY R4</strong>
      <div>Documento: {photo.assetId} · versión {photo.documentVersion}</div>
      <div>Asociación: {photo.associationId} · versión {photo.associationVersion} · selección PRIMARY versión {photo.selectionVersion}</div>
      <div>SHA-256 de la imagen derivada: {photo.derivedSha256}</div>
     </div>)}</div>
    <p style={{fontSize:11,marginTop:'auto'}}>Capacidad fotográfica con vencimiento {new Date(input.document.expiresAt).toISOString()} verificada al generar; no garantiza autorización futura. No se incluyen URL, cookies ni tokens. El anexo no concede permisos ni certifica el documento.</p>
   </section>));const section=host.querySelector('section') as HTMLElement;
   if(section.scrollHeight>section.clientHeight+1||section.scrollWidth>section.clientWidth+1)throw Error('PDF_PROVENANCE_OVERFLOW');
   const canvas=await capture(section,{scale:2,backgroundColor:'#ffffff',logging:false,allowTaint:false,useCORS:false,width:930,height:718});valid();
   if(canvas.width!==1860||canvas.height!==1436)throw Error('PDF_CANVAS_REJECTED');pdf.addPage('letter','landscape');const width=Math.min(768,588*930/718),height=width*718/930;pdf.addImage(canvas.toDataURL('image/png'),'PNG',(792-width)/2,(612-height)/2,width,height);
  }
  valid();const result=new Uint8Array(pdf.output('arraybuffer'));if(new TextDecoder().decode(result.subarray(0,5))!=='%PDF-'||!new TextDecoder().decode(result.slice(-1024)).includes('%%EOF'))throw Error('PDF_SIGNATURE_REJECTED');return result;
 }finally{root.unmount();host.remove();}
}
export async function downloadDirectOrganizationPdf(input:DirectOrganizationPdfOptions){
 const bytes=await generateDirectOrganizationPdf(input);if(input.signal.aborted||!input.isCurrent()||input.document.expiresAt<=Date.now())throw Error('PDF_CANCELLED');
 const {governBrowserReport,downloadGovernedReport}=await import('@/utils/governBrowserReport');const result=await governBrowserReport(new Blob([new Uint8Array(bytes)],{type:'application/pdf'}),input.document.snapshot.layoutScope?.custodyProjectId||'','Organigrama documental','Pan');if(input.signal.aborted||!input.isCurrent())throw Error('PDF_CANCELLED');downloadGovernedReport(result);
}
