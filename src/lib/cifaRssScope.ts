import {normalizeRssText} from './rssAcquisition';

/** A bounded local lexical filter; it does not geocode a publication. */
export function buildCifaRssScope(location:unknown,query:string){
  if(typeof location!=='string'||!location.trim())throw Error('RSS_EXPLICIT_LOCATION_REQUIRED');
  const name=location.trim(),specific=name.split(',')[0].trim();
  if(!normalizeRssText(specific))throw Error('RSS_EXPLICIT_LOCATION_REQUIRED');
  const alias=specific.replace(/^(?:colonia|fraccionamiento|fracc\.?|barrio|unidad habitacional|condominio)\s+/i,'').trim();
  const locationTerms=[...new Set([name,specific,alias].filter(Boolean))];
  if(!query.trim()||query.length>1000||(query.match(/"/g)?.length??0)%2!==0)throw Error('RSS_QUERY_INVALID');
  const tokens=query.match(/"[^"]+"|\(|\)|[^\s()]+/g)??[];
  if(tokens.length>100)throw Error('RSS_QUERY_INVALID');
  const literalTerms:string[]=[];
  let index=0,depth=0;
  type Match=(text:string)=>boolean;
  function primary():Match{
    const token=tokens[index++];
    if(!token)throw Error('RSS_QUERY_INVALID');
    if(token==='('){if(++depth>12)throw Error('RSS_QUERY_INVALID');const child=or();if(tokens[index++]!==')')throw Error('RSS_QUERY_INVALID');depth--;return child;}
    if(token===')'||/^(?:AND|OR|NOT)$/i.test(token)||/^[-+]|:/.test(token))throw Error('RSS_QUERY_UNSUPPORTED');
    const term=normalizeRssText(token.replace(/^"|"$/g,''));
    if(!term)throw Error('RSS_QUERY_INVALID');
    literalTerms.push(term);
    return text=>text.includes(' '+term+' ');
  }
  function and():Match{
    const parts=[primary()];
    while(index<tokens.length&&tokens[index]!==')'&&!/^OR$/i.test(tokens[index])){
      if(/^AND$/i.test(tokens[index]))index++;
      parts.push(primary());
    }
    return text=>parts.every(part=>part(text));
  }
  function or():Match{
    const parts=[and()];while(index<tokens.length&&/^OR$/i.test(tokens[index])){index++;parts.push(and());}
    return text=>parts.some(part=>part(text));
  }
  const match=or();if(index!==tokens.length)throw Error('RSS_QUERY_INVALID');
  return {locationTerms,searchSeed:literalTerms.find(t=>t.split(' ').length>1)??normalizeRssText(specific),matchesQuery:(text:string)=>match(' '+normalizeRssText(text)+' '),query};
}
