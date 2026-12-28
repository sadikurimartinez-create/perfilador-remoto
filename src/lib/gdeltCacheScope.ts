import {compileGdeltNativeQuery,gdeltQueryImplies,type GdeltQueryNode} from './gdeltNativeQuery';
export type CacheInterval={from:string;to:string};
export const GDELT_CACHE_PROTOCOL={GKG:'GKG_NATIVE_METADATA_SAFE_V1',NGRAMS:'WEB_NGRAMS_DOCUMENT_COOCCURRENCE_V2'} as const;
const millis=(s:string)=>{const n=Date.parse(s);if(!Number.isFinite(n))throw Error('GDELT_CACHE_DATE_INVALID');return n;};
export function mergeCacheIntervals(values:CacheInterval[],clip?:CacheInterval):CacheInterval[]{
  const ranges=values.map(v=>({from:Math.max(millis(v.from),clip?millis(clip.from):-Infinity),to:Math.min(millis(v.to),clip?millis(clip.to):Infinity)}))
    .filter(v=>v.from<v.to).sort((a,b)=>a.from-b.from||a.to-b.to),out:Array<{from:number;to:number}>=[];
  for(const r of ranges){const last=out.at(-1);if(last&&r.from<=last.to)last.to=Math.max(last.to,r.to);else out.push({...r});}
  return out.map(v=>({from:new Date(v.from).toISOString(),to:new Date(v.to).toISOString()}));
}
export function missingCacheIntervals(requested:CacheInterval,covered:CacheInterval[]):CacheInterval[]{
  let cursor=millis(requested.from);const end=millis(requested.to),out:CacheInterval[]=[];
  if(cursor>end)throw Error('GDELT_CACHE_DATE_INVALID');
  for(const r of mergeCacheIntervals(covered,requested)){const from=millis(r.from);if(cursor<from)out.push({from:new Date(cursor).toISOString(),to:r.from});cursor=Math.max(cursor,millis(r.to));}
  if(cursor<end)out.push({from:new Date(cursor).toISOString(),to:requested.to});return out;
}
/** A bounded positive-query expansion proves reuse of previously captured
 * alternatives. Exceeding the bound is a conservative cache miss. */
function clauses(node:GdeltQueryNode,max=32):GdeltQueryNode[]|null {
  const expand=(n:GdeltQueryNode):string[][]|null=>{
    if('term'in n)return [[n.term]];
    if(n.op==='OR'){const all:string[][]=[];for(const c of n.children){const v=expand(c);if(!v||all.length+v.length>max)return null;all.push(...v);}return all;}
    let out:string[][]=[[]];for(const c of n.children){const v=expand(c);if(!v||out.length*v.length>max)return null;out=out.flatMap(a=>v.map(b=>[...new Set([...a,...b])].sort()));}return out;
  };
  const value=expand(node);return value?.map(terms=>terms.length===1?{term:terms[0]}:{op:'AND',children:terms.map(term=>({term}))})??null;
}
export type CacheScopeSnapshot={expression:GdeltQueryNode;terms:string[];interval:CacheInterval;recordCount:number};
const termList=(node:GdeltQueryNode):string[]=>'term'in node?[node.term]:node.children.flatMap(termList);
function intersect(a:CacheInterval[],b:CacheInterval[]){const out:CacheInterval[]=[];for(const x of a)for(const y of b){const from=Math.max(millis(x.from),millis(y.from)),to=Math.min(millis(x.to),millis(y.to));if(from<to)out.push({from:new Date(from).toISOString(),to:new Date(to).toISOString()});}return mergeCacheIntervals(out);}
export function coveredBySourceCache(query:string,location:string,requested:CacheInterval,captured:CacheScopeSnapshot[],kind:'GKG'|'NGRAMS'){
  const scope=compileGdeltNativeQuery(query,location),parts=clauses(scope.expression)??[scope.expression];
  let coverage=[requested];
  for(const part of parts){const terms=termList(part),eligible=captured.filter(c=>gdeltQueryImplies(part,c.expression)&&
    (kind==='GKG'||c.recordCount===0||terms.every(t=>c.terms.includes(t))));
    coverage=intersect(coverage,mergeCacheIntervals(eligible.map(c=>c.interval),requested));
  }
  return mergeCacheIntervals(coverage,requested);
}
export function groupGdeltCollectionQueries(queries:string[],current:string,location:string){
  const unique=[...new Map(queries.map(q=>[compileGdeltNativeQuery(q,location).canonical,q])).values()];
  const union=unique.map(q=>'('+q+')').join(' OR ');
  try{compileGdeltNativeQuery(union,location);return unique.length>1?union:unique[0]??current;}catch{return current;}
}
