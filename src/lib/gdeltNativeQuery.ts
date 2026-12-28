/** Match native metadata/quadgrams independently. Never concatenate adjacent
 * histogram rows to reconstruct an article or a phrase absent from the source. */
export const normalizeGdeltTerm=(text:string)=>text.normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().match(/[\p{L}\p{N}]+/gu)?.join(' ')??'';
export type GdeltQueryNode={term:string}|{op:'AND'|'OR';children:GdeltQueryNode[]};
function branch(op:'AND'|'OR',children:GdeltQueryNode[]):GdeltQueryNode{
 const flat=children.flatMap(c=>'op'in c&&c.op===op?c.children:[c]);
 const unique=[...new Map(flat.map(c=>[JSON.stringify(c),c])).entries()].sort(([a],[b])=>a<b?-1:a>b?1:0).map(([,v])=>v);
 return unique.length===1?unique[0]:{op,children:unique};
}
/** Sufficient structural implication for cache reuse. Unproved cases miss the
 * cache; they never acquire the broader source's completeness by assumption. */
export function gdeltQueryImplies(requested:GdeltQueryNode,captured:GdeltQueryNode):boolean{
 if(JSON.stringify(requested)===JSON.stringify(captured))return true;
 if('op'in captured&&captured.op==='AND')return captured.children.every(c=>gdeltQueryImplies(requested,c));
 if('op'in requested&&requested.op==='OR')return requested.children.every(c=>gdeltQueryImplies(c,captured));
 if('op'in captured&&captured.op==='OR')return captured.children.some(c=>gdeltQueryImplies(requested,c));
 if('op'in requested&&requested.op==='AND')return requested.children.some(c=>gdeltQueryImplies(c,captured));
 return false;
}
export function compileGdeltNativeQuery(query:string,location:string){
 if(!query.trim()||query.length>500||!location.trim()||location.length>250||(query.match(/"/g)?.length??0)%2)throw Error('GDELT_NATIVE_QUERY_INVALID');
 const tokens=query.match(/"[^"]+"|\(|\)|[^\s()]+/g)??[],terms=new Set<string>();let index=0,depth=0;
 type Match={node:GdeltQueryNode;test:(present:Set<string>)=>boolean;sql:(lookup:(term:string)=>string)=>string};
 const term=(raw:string)=>{const t=normalizeGdeltTerm(raw);if(!t||t.split(' ').length>4)throw Error('GDELT_NATIVE_PHRASE_LIMIT');terms.add(t);return t;};
 function primary():Match{const t=tokens[index++];if(!t)throw Error('GDELT_NATIVE_QUERY_INVALID');if(t==='('){if(++depth>12)throw Error('GDELT_NATIVE_QUERY_INVALID');const m=or();if(tokens[index++]!==')')throw Error('GDELT_NATIVE_QUERY_INVALID');depth--;return m;}if(t===')'||/^(AND|OR|NOT)$/i.test(t)||/^[-+]|:/.test(t))throw Error('GDELT_NATIVE_QUERY_UNSUPPORTED');const key=term(t.replace(/^"|"$/g,''));return {node:{term:key},test:found=>found.has(key),sql:lookup=>lookup(key)};}
 function and():Match{const p=[primary()];while(index<tokens.length&&tokens[index]!==')'&&!/^OR$/i.test(tokens[index])){if(/^AND$/i.test(tokens[index]))index++;p.push(primary());}return {node:branch('AND',p.map(m=>m.node)),test:found=>p.every(m=>m.test(found)),sql:lookup=>'('+p.map(m=>m.sql(lookup)).join(' AND ')+')'};}
 function or():Match{const p=[and()];while(/^OR$/i.test(tokens[index]??'')){index++;p.push(and());}return {node:branch('OR',p.map(m=>m.node)),test:found=>p.some(m=>m.test(found)),sql:lookup=>'('+p.map(m=>m.sql(lookup)).join(' OR ')+')'};}
 if(tokens.length>100)throw Error('GDELT_NATIVE_QUERY_INVALID');const matches=or();if(index!==tokens.length)throw Error('GDELT_NATIVE_QUERY_INVALID');const anchor=term(location.split(',')[0]);
 const expression=branch('AND',[{term:anchor},matches.node]);
 return {terms:[...terms],anchor,expression,canonical:JSON.stringify(expression),match:(present:Set<string>)=>present.has(anchor)&&matches.test(present),sql:(lookup:(term:string)=>string)=>'('+lookup(anchor)+' AND '+matches.sql(lookup)+')',scan:(text:string)=>{const n=' '+normalizeGdeltTerm(text)+' ';return [...terms].filter(t=>n.includes(' '+t+' '));}};
}
