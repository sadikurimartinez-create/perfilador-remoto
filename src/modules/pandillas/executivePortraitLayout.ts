import type {jsPDF} from 'jspdf';
import {executiveMemberCaption,EXECUTIVE_PHOTO_GAP,type ExecutiveMember} from './executiveSheet';

export interface ExecutivePortraitCard {
 entry:ExecutiveMember;row:number;column:number;
 nameLines:string[];aliasLines:string[];roleLines:string[];
}
export interface ExecutivePortraitPage {
 cards:ExecutivePortraitCard[];columns:number;rows:number;
 cellWidth:number;cellHeight:number;photoHeight:number;captionHeight:number;
 font:number;lineStep:number;
}
const font=7.2,lineStep=font*25.4/72*1.15,gap=EXECUTIVE_PHOTO_GAP;
const normalize=(text:string)=>text.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,'').replace(/[\u2011\u2013\u2014]/g,'-').replace(/→/g,'-').replace(/\s+/g,' ').trim();
type Caption=Pick<ExecutivePortraitCard,'nameLines'|'aliasLines'|'roleLines'>;
/** Names and other identity captions are measured in full; never ellipsized.
 * The first panel stays compact when possible. Overflow receives portrait pages,
 * with the same font and portrait dimensions and the original member numbering. */
export function executivePortraitPages(doc:jsPDF,members:ExecutiveMember[],firstWidth=125.7,firstHeight=88,continuationWidth=259.4,continuationHeight=139):ExecutivePortraitPage[]{
 const cache=new Map<string,Caption>();
 const measure=(entry:ExecutiveMember,width:number):Caption=>{
  const key=width+':'+entry.sourceIndex;if(cache.has(key))return cache.get(key)!;
  const [name,alias,role]=executiveMemberCaption(entry);doc.setFontSize(font);
  doc.setFont('helvetica','bold');const nameLines=doc.splitTextToSize(normalize(String(entry.number).padStart(2,'0')+'. '+name),width-3) as string[];
  const roleLines=doc.splitTextToSize(normalize(role),width-3) as string[];
  doc.setFont('helvetica','normal');const aliasLines=doc.splitTextToSize(normalize(alias||'Alias y edad no registrados'),width-3) as string[];
  const result={nameLines,aliasLines,roleLines};cache.set(key,result);return result;
 };
 const layout=(entries:ExecutiveMember[],width:number,height:number,photoLimit:number,minimumPhotoHeight=20):ExecutivePortraitPage|undefined=>{
  if(!entries.length)return {cards:[],columns:1,rows:1,cellWidth:width,cellHeight:height,photoHeight:Math.min(38,photoLimit),captionHeight:0,font,lineStep};
  let best:ExecutivePortraitPage|undefined,bestScore=-Infinity;
  for(let columns=1;columns<=Math.min(entries.length,8);columns++){
   const rows=Math.ceil(entries.length/columns),cellWidth=(width-gap*(columns-1))/columns,cellHeight=(height-gap*(rows-1))/rows;
   const captions=entries.map(entry=>measure(entry,cellWidth)),captionHeight=Math.max(...captions.map(c=>c.nameLines.length+c.aliasLines.length+c.roleLines.length))*lineStep;
   const photoHeight=Math.min(photoLimit,38,cellHeight-captionHeight-6,(cellWidth-2)*4/3);
   if(photoHeight<minimumPhotoHeight-1e-6)continue;
   const score=photoHeight-(columns*rows-entries.length)*.02;if(score<=bestScore)continue;
   bestScore=score;best={columns,rows,cellWidth,cellHeight,photoHeight,captionHeight,font,lineStep,cards:entries.map((entry,index)=>({entry,row:Math.floor(index/columns),column:index%columns,...captions[index]}))};
  }
  return best;
 };
 const take=(entries:ExecutiveMember[],width:number,height:number,limit:number,minimum=20)=>{
  for(let count=entries.length;count>0;count--){const page=layout(entries.slice(0,count),width,height,limit,minimum);if(page)return page;}
  return undefined;
 };
 const first=take(members,firstWidth,firstHeight,38)??layout([],firstWidth,firstHeight,38)!,pages=[first];
 let offset=first.cards.length;const photoLimit=first.cards.length?first.photoHeight:38;
 while(offset<members.length){const page=take(members.slice(offset),continuationWidth,continuationHeight,photoLimit,photoLimit);if(!page)throw Error('EXECUTIVE_SHEET_CAPACITY');pages.push(page);offset+=page.cards.length;}
 // Keep a partially filled continuation page on the preceding page's grid.
 // A last single member must not become a full-width card with a detached name.
 for(let i=2;i<pages.length;i++){
  const previous=pages[i-1],page=pages[i];if(page.cards.length>=previous.columns*previous.rows)continue;
  const captions=page.cards.map(card=>measure(card.entry,previous.cellWidth)),captionHeight=Math.max(previous.captionHeight,...captions.map(c=>(c.nameLines.length+c.aliasLines.length+c.roleLines.length)*lineStep));
  if(previous.photoHeight+captionHeight+6>previous.cellHeight)continue;
  pages[i]={...previous,captionHeight,cards:page.cards.map((card,index)=>({entry:card.entry,row:Math.floor(index/previous.columns),column:index%previous.columns,...captions[index]}))};
 }
 return pages;
}
