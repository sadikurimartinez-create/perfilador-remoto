import {Document,Packer,Paragraph,Header,Footer,TextRun,ImageRun,Table,TableRow,TableCell,WidthType,Bookmark,PageNumber,HeadingLevel} from 'docx';
import sharp from 'sharp';
import {createHash} from 'node:crypto';
import {ACCESS_CLASSIFICATION_DESCRIPTIONS} from './documentGovernance';
import type {Product,Visual} from '../types/doctrinalProductPackage';
const paragraph=(text:string)=>new Paragraph({text,spacing:{after:110}});
async function illustration(v:Visual,width:number,index:number,usedImages:Set<string>){
 const image=await sharp(Buffer.from(v.png,'base64'),{limitInputPixels:16000000}).resize({width:width*2,height:520,fit:'inside',withoutEnlargement:true}).png().toBuffer({resolveWithObject:true});
 const imageId=createHash('sha256').update(image.data).digest('hex');
 if(usedImages.has(imageId))throw Error('DUPLICATE_RENDERED_IMAGE');
 usedImages.add(imageId);
 const scale=Math.min(width/image.info.width,260/image.info.height);
 const drawing=new ImageRun({type:'png',data:image.data,transformation:{width:Math.round(image.info.width*scale),height:Math.round(image.info.height*scale)}});
 return [new Paragraph({children:v.kind==='RECTOR'?[new Bookmark({id:'rectorMap',children:[drawing]})]:[drawing]}),new Paragraph({children:[new Bookmark({id:'caption'+index,children:[new TextRun(v.caption)]})],spacing:{after:100}})];
}
export async function renderWord(p:Product){
 const i=p.identity, body:(Paragraph|Table)[]=[];
 let caption=0;
 const usedImages=new Set<string>();
 for(const [index,page] of p.pages.entries()){
  body.push(new Paragraph({heading:HeadingLevel.HEADING_1,pageBreakBefore:index===1&&p.kind==='A',children:[new Bookmark({id:'section'+index,children:[new TextRun(page.title)]})]}));
  if(index===0)body.push(paragraph([i.institution,i.folio,'Versión '+p.binding.version,i.date,i.author].join(' · ')),paragraph([i.classification,'Manejo '+i.handling,i.audience,p.binding.analysis].join(' · ')),paragraph(ACCESS_CLASSIFICATION_DESCRIPTIONS[i.classification]));
  for(const [line,t] of page.lines.entries())body.push(index===0&&line===0&&p.kind==='A'?new Paragraph({children:[new Bookmark({id:'objectText',children:[new TextRun(t)]})]}):paragraph(t));
  const photos=page.visuals.filter(v=>['PHOTO','STREET_VIEW'].includes(v.kind));
  for(const v of page.visuals.filter(v=>!photos.includes(v)))body.push(...await illustration(v,560,caption++,usedImages));
  for(let k=0;k<photos.length;k+=2){
   const cells:TableCell[]=[];
   for(const v of photos.slice(k,k+2))cells.push(new TableCell({children:await illustration(v,245,caption++,usedImages)}));
   if(cells.length===1)cells.push(new TableCell({children:[paragraph('')]}));
   body.push(new Table({width:{size:100,type:WidthType.PERCENTAGE},rows:[new TableRow({cantSplit:true,children:cells})]}));
  }
 }
 const mark=await sharp(Buffer.from('<svg width="260" height="60" xmlns="http://www.w3.org/2000/svg"><text transform="translate(8,52) rotate(-10)" fill="#4b5968" font-size="28">'+i.classification+'</text></svg>')).png().toBuffer();
 const header=new Header({children:[new Paragraph({children:[new ImageRun({type:'png',data:mark,transformation:{width:110,height:25}}),new TextRun('   '+i.classification+'   |   '+i.institution)]})]});
 return Packer.toBuffer(new Document({creator:i.author,title:p.pages[0].title,styles:{default:{document:{run:{font:'Arial',size:23,color:'17324B'}}}},sections:[{headers:{default:header},footers:{default:new Footer({children:[new Paragraph({children:[new TextRun(i.folio+' · v'+p.binding.version+' · '+p.kind+'    '),new TextRun({children:[PageNumber.CURRENT]})]})]})},children:body}]}));
}
export function executiveWord(p:Product){if(p.kind!=='A')throw Error('EXECUTIVE_REQUIRED');return renderWord(p);}
