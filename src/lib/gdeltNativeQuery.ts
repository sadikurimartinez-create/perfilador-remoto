/** Match native metadata/quadgrams independently. Never concatenate adjacent
 * histogram rows to reconstruct an article or a phrase absent from the source. */
export const normalizeGdeltTerm=(text:string)=>text.normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().match(/[\p{L}\p{N}]+/gu)?.join(' ')??'';
export function compileGdeltNativeQuery(query:string,location:string){
 if(!query.trim()||query.length>500||!location.trim()||location.length>250||(query.match(/"/g)?.length??0)%2)throw Error('GDELT_NATIVE_QUERY_INVALID');
 const tokens=query.match(/"[^"]+"|\(|\)|[^\s()]+/g)??[],terms=new Set<string>();let index=0,depth=0;
 type Match=(present:Set<string>)=>boolean;
 const term=(raw:string)=>{const t=normalizeGdeltTerm(raw);if(!t||t.split(' ').length>4)throw Error('GDELT_NATIVE_PHRASE_LIMIT');terms.add(t);return t;};
 function primary():Match{const t=tokens[index++];if(!t)throw Error('GDELT_NATIVE_QUERY_INVALID');if(t==='('){if(++depth>12)throw Error('GDELT_NATIVE_QUERY_INVALID');const m=or();if(tokens[index++]!==')')throw Error('GDELT_NATIVE_QUERY_INVALID');depth--;return m;}if(t===')'||/^(AND|OR|NOT)$/i.test(t)||/^[-+]|:/.test(t))throw Error('GDELT_NATIVE_QUERY_UNSUPPORTED');const key=term(t.replace(/^"|"$/g,''));return found=>found.has(key);}
 function and():Match{const p=[primary()];while(index<tokens.length&&tokens[index]!==')'&&!/^OR$/i.test(tokens[index])){if(/^AND$/i.test(tokens[index]))index++;p.push(primary());}return found=>p.every(m=>m(found));}
 function or():Match{const p=[and()];while(/^OR$/i.test(tokens[index]??'')){index++;p.push(and());}return found=>p.some(m=>m(found));}
 if(tokens.length>100)throw Error('GDELT_NATIVE_QUERY_INVALID');const matches=or();if(index!==tokens.length)throw Error('GDELT_NATIVE_QUERY_INVALID');const anchor=term(location.split(',')[0]);
 return {terms:[...terms],anchor,match:(present:Set<string>)=>present.has(anchor)&&matches(present),scan:(text:string)=>{const n=' '+normalizeGdeltTerm(text)+' ';return [...terms].filter(t=>n.includes(' '+t+' '));}};
}
