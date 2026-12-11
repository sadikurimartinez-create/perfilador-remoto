import type {Layout,Product} from '../types/doctrinalProductPackage';
export function validateLayout(p:Product,l:Layout,pdfPages:number){
 if(!l.engine?.trim()||!l.font?.trim()||!Number.isInteger(l.pages)||l.pages<1||l.pages!==pdfPages)throw Error('PHYSICAL_PARITY');
 if(p.kind==='B')return 'READY';
 if(l.pages>12)throw Error('EDITORIAL_OVERFLOW');
 if(l.pages<8)return 'EDITORIAL_INSUFFICIENCY';
 if(!Number.isInteger(l.objectLines)||l.objectLines<1||l.objectLines>6||l.anchorPages.length!==p.pages.length||l.anchorPages[0]!==1)throw Error('OPENING_LAYOUT');
 const map=p.pages.findIndex(s=>s.visuals.some(v=>v.kind==='RECTOR'));
 if(![2,3].includes(l.anchorPages[map])||![2,3].includes(l.rectorPage))throw Error('MAP_LAYOUT');
 if(l.captions.length!==p.pages.flatMap(s=>s.visuals).length||l.captions.some(n=>!Number.isInteger(n)||n<1||n>4))throw Error('CAPTION_LAYOUT');
 return 'READY';
}
