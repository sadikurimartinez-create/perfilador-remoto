/** Reversible canonical-value dictionary. Repeated values share storage only;
 * no source, field, string tail or binary byte is replaced by a summary. */
const RAW_LIMIT=128*1024*1024,LOGICAL_LIMIT=512*1024*1024,MAX_NODES=500000,MAX_DEPTH=256;
const fail=():never=>{throw Error('REPORT_REVIEW_SNAPSHOT_LIMIT_EXCEEDED');};
const invalid=():never=>{throw Error('REPORT_REVIEW_SNAPSHOT_INVALID');};
const bytes=(v:unknown)=>Buffer.byteLength(JSON.stringify(v),'utf8');
type Node=any[];
const bounded=(n:number)=>{if(!Number.isSafeInteger(n)||n>LOGICAL_LIMIT)fail();return n;};
const indexKey=(key:string,length:number)=>/^(?:0|[1-9]\d*)$/.test(key)&&Number.isSafeInteger(Number(key))&&Number(key)<length;
function objectSize(entries:Array<[string,number]>,sizes:number[]){return bounded(2+Math.max(0,entries.length-1)+entries.reduce((n,[k,id])=>bounded(n+bytes(k)+1+sizes[id]),0));}
function binarySize(data:Uint8Array){let n=2+Math.max(0,data.length-1);for(let i=0;i<data.length;i++)n+=String(i).length+3+String(data[i]).length;return bounded(n);}

export function encodeInstitutionalReviewValue(value:unknown){
 const nodes:Node[]=[],sizes:number[]=[],intern=new Map<string,number>(),memo=new WeakMap<object,number>(),active=new WeakSet<object>();let encodedBytes=128;
 const add=(node:Node,size:number)=>{const key=JSON.stringify(node),prior=intern.get(key);if(prior!==undefined)return prior;encodedBytes+=Buffer.byteLength(key)+1;if(encodedBytes>RAW_LIMIT||nodes.length>=MAX_NODES)fail();const id=nodes.length;nodes.push(node);sizes.push(bounded(size));intern.set(key,id);return id;};
 function walk(v:any,depth=0):number{
  if(depth>MAX_DEPTH)fail();
  if(v&&typeof v==='object'){
   if(active.has(v))throw Error('CANONICAL_JSON_CYCLE');const old=memo.get(v);if(old!==undefined)return old;active.add(v);let id:number;
   if(v instanceof Uint8Array){const extra:Array<[string,number]>=[];for(const key in v)if(Object.hasOwn(v,key)&&!indexKey(key,v.length)&&(v as any)[key]!==undefined){if(['length','byteLength','byteOffset','buffer'].includes(key))invalid();extra.push([key,walk((v as any)[key],depth+1)]);}extra.sort(([a],[b])=>a<b?-1:a>b?1:0);let size=binarySize(v);if(extra.length)size=bounded(size+objectSize(extra,sizes)-2+(v.length?1:0));id=add(['y',Buffer.from(v.buffer,v.byteOffset,v.byteLength).toString('base64'),extra],size);}
   else if(Array.isArray(v)){const refs:number[]=[];for(let i=0;i<v.length;i++){if(!(i in v))invalid();refs.push(walk(v[i],depth+1));}id=add(['a',refs],bounded(2+Math.max(0,refs.length-1)+refs.reduce((n,r)=>bounded(n+sizes[r]),0)));}
   else{const entries=Object.keys(v).filter(k=>v[k]!==undefined).sort().map(k=>[k,walk(v[k],depth+1)] as [string,number]);id=add(['o',entries],objectSize(entries,sizes));}
   active.delete(v);memo.set(v,id);return id;
  }
  if(typeof v==='string')return add(['s',v],bytes(v));if(typeof v==='boolean')return add(['b',v],v?4:5);if(typeof v==='number'&&Number.isFinite(v))return add(['n',Object.is(v,-0)?0:v],bytes(v));if(typeof v==='bigint')invalid();return add(['z'],4);
 }
 const root=walk(value);return {encoding:'CANONICAL_VALUE_DAG_V1' as const,nodes,root,logicalBytes:sizes[root]};
}

export function decodeInstitutionalReviewValue(input:any){
 if(!input||Object.keys(input).sort().join()!=='encoding,logicalBytes,nodes,root'||input.encoding!=='CANONICAL_VALUE_DAG_V1'||!Array.isArray(input.nodes)||!input.nodes.length||input.nodes.length>MAX_NODES||!Number.isSafeInteger(input.root)||input.root<0||input.root>=input.nodes.length)invalid();
 const values:any[]=[],sizes:number[]=[],depths:number[]=[];
 for(let i=0;i<input.nodes.length;i++){
  const n=input.nodes[i];if(!Array.isArray(n))invalid();let value:any,size=0,depth=0;
  const ref=(r:any)=>{if(!Number.isSafeInteger(r)||r<0||r>=i)invalid();depth=Math.max(depth,depths[r]+1);if(depth>MAX_DEPTH)invalid();return values[r];};
  const entries=(list:any,target:any)=>{if(!Array.isArray(list))invalid();const seen=new Set<string>();for(const e of list){if(!Array.isArray(e)||e.length!==2||typeof e[0]!=='string'||seen.has(e[0]))invalid();seen.add(e[0]);Object.defineProperty(target,e[0],{value:ref(e[1]),writable:true,enumerable:true,configurable:true});}return list as Array<[string,number]>;};
  if(n[0]==='s'&&n.length===2&&typeof n[1]==='string'){value=n[1];size=bytes(value);}
  else if(n[0]==='n'&&n.length===2&&typeof n[1]==='number'&&Number.isFinite(n[1])){value=n[1];size=bytes(value);}
  else if(n[0]==='b'&&n.length===2&&typeof n[1]==='boolean'){value=n[1];size=value?4:5;}
  else if(n[0]==='z'&&n.length===1){value=null;size=4;}
  else if(n[0]==='a'&&n.length===2&&Array.isArray(n[1])){value=n[1].map(ref);size=bounded(2+Math.max(0,n[1].length-1)+n[1].reduce((sum:number,r:number)=>bounded(sum+sizes[r]),0));}
  else if(n[0]==='o'&&n.length===2){value={};size=objectSize(entries(n[1],value),sizes);}
  else if(n[0]==='y'&&n.length===3&&typeof n[1]==='string'){
   if(!Array.isArray(n[2])||n[1].length>4*Math.ceil(RAW_LIMIT/3)||n[1].length%4||!/^[A-Za-z0-9+/]*={0,2}$/.test(n[1]))invalid();const raw=Buffer.from(n[1],'base64');if(raw.toString('base64')!==n[1])invalid();value=new Uint8Array(raw);for(const e of n[2])if(!Array.isArray(e)||typeof e[0]!=='string'||indexKey(e[0],value.length)||['length','byteLength','byteOffset','buffer'].includes(e[0]))invalid();const extra=entries(n[2],value);size=binarySize(value);if(extra.length)size=bounded(size+objectSize(extra,sizes)-2+(value.length?1:0));
  }else invalid();
  values.push(value);sizes.push(bounded(size));depths.push(depth);
 }
 if(input.logicalBytes!==sizes[input.root])invalid();return values[input.root];
}
