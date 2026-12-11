/** Pixel dimensions for Word: preserve ratio and keep the complete bitmap in its slot. */
export function fitDocumentImage(width:number|undefined,height:number|undefined,maxWidth:number,maxHeight:number){
 if(!Number.isFinite(width)||!Number.isFinite(height)||!width||!height||width<=0||height<=0)return {width:maxWidth,height:maxHeight};
 const scale=Math.min(maxWidth/width,maxHeight/height,1);
 return {width:Math.max(1,Math.round(width*scale)),height:Math.max(1,Math.round(height*scale))};
}
