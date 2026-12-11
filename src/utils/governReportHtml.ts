'use client';
import {documentClassificationExplanation,DOCUMENT_MODULES,documentVersionId,type DocumentGovernance} from './documentGovernance';
import {documentCoverFields,MODULE_EMBLEMS} from './unifiedReportPresentation';
export function governReportHtml(html:string,g:DocumentGovernance,title:string):string{
 const doc=new DOMParser().parseFromString(html,'text/html');
 doc.querySelectorAll('script').forEach(script=>script.remove());
 const style=doc.createElement('style');style.textContent=`.unified-document-cover{box-sizing:border-box;min-height:9in;padding:20px 0;break-after:page;page-break-after:always;font:12px Arial,sans-serif;color:#142e48;background:white}.unified-document-cover h1{font-size:27px;line-height:1.2;margin:32px 0}.unified-document-cover img{width:94px!important;height:94px!important;object-fit:contain}.unified-document-cover dt{font-size:10px;text-transform:uppercase;font-weight:bold;color:#17618a;margin-top:12px}.unified-document-cover dd{margin:5px 0 0}.unified-document-watermark{position:fixed;left:50%;top:50%;transform:translate(-50%,-50%) rotate(-45deg);font:bold 52px Arial,sans-serif;color:rgba(30,65,95,.12);white-space:nowrap;pointer-events:none;z-index:2147483646}.unified-document-code{font:10px Arial,sans-serif;color:#586b7b}@media print{.unified-document-cover,.unified-document-cover *,.unified-document-watermark{visibility:visible!important}.unified-document-cover{display:block!important;position:relative!important;break-inside:avoid}.unified-document-watermark{display:block!important}}`;
 doc.head.append(style);const cover=doc.createElement('section');cover.className='unified-document-cover';
 const logos=doc.createElement('div');logos.style.cssText='display:flex;justify-content:space-between;margin-bottom:35px';
 for(const name of ['logo-ssp.png','logo-ceipol.png',MODULE_EMBLEMS[g.module]]){const image=doc.createElement('img');image.src=new URL('/logos/'+name,window.location.origin).href;image.alt=name;logos.append(image);}
 cover.append(logos);
 for(const [tag,value]of [['h2','SECRETARÍA DE SEGURIDAD PÚBLICA'],['p','Centro de Estudios en Seguridad Pública y Política Criminal'],['h3',DOCUMENT_MODULES[g.module]],['h1',title]]){const node=doc.createElement(tag);node.textContent=value;cover.append(node);}
 const fields=doc.createElement('dl');for(const [label,value]of documentCoverFields(g)){const term=doc.createElement('dt'),definition=doc.createElement('dd');term.textContent=label;definition.textContent=value;fields.append(term,definition);}cover.append(fields);
 const explanation=doc.createElement('p');explanation.textContent=documentClassificationExplanation(g);cover.append(explanation);
 const code=doc.createElement('p');code.className='unified-document-code';code.textContent=documentVersionId(g);cover.append(code);
 const watermark=doc.createElement('div');watermark.className='unified-document-watermark';watermark.textContent=g.classification.toUpperCase();
 doc.body.prepend(cover,watermark);doc.title=documentVersionId(g)+' '+title;return '<!doctype html>'+doc.documentElement.outerHTML;
}
export async function printGovernedPage(scopeId:string,module:DocumentGovernance['module'],title='Informe institucional'){
 const popup=window.open('','_blank');if(!popup)throw Error('Permite abrir la ventana de impresión.');popup.opener=null;popup.document.body.textContent='Preparando la clasificación del informe…';window.focus();
 let governance:DocumentGovernance;
 try{const {prepareGovernedDocument}=await import('./documentGovernanceClient');governance=await prepareGovernedDocument(scopeId,module);}catch(error){popup.close();throw error;}
 popup.document.open();popup.document.write(governReportHtml(document.documentElement.outerHTML,governance,title));popup.document.close();
 await Promise.all(Array.from(popup.document.images).map(image=>image.complete?Promise.resolve():new Promise<void>(resolve=>{image.onload=()=>resolve();image.onerror=()=>resolve();})));
 popup.focus();popup.print();
}
