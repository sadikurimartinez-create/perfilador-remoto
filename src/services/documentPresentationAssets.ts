import {ensureMiningFonts} from '@/modules/incidence-analysis/reportFonts';
import 'server-only';
import {readFileSync} from 'fs';
import path from 'path';
import {MODULE_EMBLEMS,type DocumentEmblems} from '@/utils/unifiedReportPresentation';
import type {DocumentModule,AccessClassification} from '@/utils/documentGovernance';
import {createCanvas,loadImage} from '@napi-rs/canvas';
const cache=new Map<string,Promise<Uint8Array>>();
export async function serverDocumentEmblems(module:DocumentModule,classification?:AccessClassification):Promise<DocumentEmblems>{
 const read=(name:string)=>{if(!cache.has(name))cache.set(name,(async()=>{const image=await loadImage(readFileSync(path.join(process.cwd(),'public/logos',name)));const scale=Math.min(1,450/Math.max(image.width,image.height)),canvas=createCanvas(Math.round(image.width*scale),Math.round(image.height*scale));canvas.getContext('2d').drawImage(image,0,0,canvas.width,canvas.height);return new Uint8Array(canvas.toBuffer('image/png'));})().catch(error=>{cache.delete(name);throw error;}));return cache.get(name)!;};
 const [sspe,ceipol,emblem]=await Promise.all([read('logo-ssp.png'),read('logo-ceipol.png'),read(MODULE_EMBLEMS[module])]);
 let watermark:Uint8Array|undefined;
 if(classification){ensureMiningFonts();const canvas=createCanvas(1600,1600),ctx=canvas.getContext('2d');ctx.translate(800,800);ctx.rotate(-Math.PI/4);ctx.fillStyle='rgba(43,74,102,.12)';ctx.font='bold 145px Arial';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(classification.toUpperCase(),0,0,1450);watermark=new Uint8Array(canvas.toBuffer('image/png'));}
 return {sspe,ceipol,module:emblem,...(watermark?{watermark}:{})};
}
