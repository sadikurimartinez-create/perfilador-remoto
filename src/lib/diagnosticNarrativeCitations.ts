type Input={handle:string;text:string;source?:string;runId?:string;taskIndex?:number};
/** The model selects immutable citation IDs; the server supplies the literal text.
 * Segmenting does not remove any source characters or create extra observations. */
export function diagnosticNarrativeCitations(inputs:Input[]){
 const quotes=new Map<string,{handle:string;quote:string}>();
 const projected=inputs.map(({text,...binding})=>{
  const segments:Array<{citationId:string|null;text:string}>=[];
  for(let start=0;start<text.length;){
   let end=Math.min(start+600,text.length);
   if(end<text.length&&text.charCodeAt(end-1)>=0xd800&&text.charCodeAt(end-1)<=0xdbff)end--;
   const part=text.slice(start,end),quote=part.trim(),id=binding.handle+'_C'+(segments.length+1);
   const unique=!!quote&&text.indexOf(quote)===text.lastIndexOf(quote);
   if(unique)quotes.set(id,{handle:binding.handle,quote});
   segments.push({citationId:unique?id:null,text:part});start=end;
  }
  return {...binding,segments};
 });
 const resolve=(output:any)=>{
  const mapSupport=(entry:any)=>{
   if(!entry||!Array.isArray(entry.support))throw Error('POLYGON_NARRATIVE_CITATION_INVALID');
   return {...entry,support:entry.support.map((support:any)=>{
    if(!support||Object.keys(support).join()!=='citationId')throw Error('POLYGON_NARRATIVE_CITATION_INVALID');
    const source=quotes.get(support.citationId);
    if(!source)throw Error('POLYGON_NARRATIVE_CITATION_INVALID');
    return {handle:source.handle,quote:source.quote};
   })};
  };
  if(!output||!Array.isArray(output.relations)||!Array.isArray(output.insights))throw Error('POLYGON_NARRATIVE_EMPTY_OR_INVALID');
  return {...output,relations:output.relations.map(mapSupport),insights:output.insights.map(mapSupport)};
 };
 return {inputs:projected,ids:[...quotes.keys()],resolve};
}
