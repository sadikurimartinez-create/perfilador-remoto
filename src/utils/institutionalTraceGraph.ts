import {canonicalSemanticDigest} from './canonicalSemanticDigest';
/** Lossless value graph of the historical canonical JSON. Shared input identities
 * remain shared; equal subtrees are interned without omitting a canonical value.
 * Node signatures are exact strings, so this does not rely on hash collisions. */
type Value=null|string|number|boolean|{ref:number};
type Node={kind:'array';values:Value[]}|{kind:'object';entries:Array<[string,Value]>};
export interface InstitutionalTraceGraph {schemaVersion:'INSTITUTIONAL_TRACE_GRAPH_V2';canonicalSha256:string;root:Value;nodes:Node[];}
type CompactValue=null|string|number|boolean|[number]|[number,0];
type CompactNode=[0,CompactValue[]]|[1,number,CompactValue[]];
export interface CompactInstitutionalTraceGraph{schemaVersion:'INSTITUTIONAL_TRACE_GRAPH_V3';canonicalSha256:string;root:CompactValue;nodes:CompactNode[];keySets:string[][];strings:string[];}
/** Wire representation only: common object keys and repeated long strings occur
 * once. Arrays supplied by users are nodes, so reference tokens are unambiguous. */
export function packInstitutionalTraceGraph(graph:InstitutionalTraceGraph):CompactInstitutionalTraceGraph{
 const keySets:string[][]=[],strings:string[]=[],keysSeen=new Map<string,number>(),stringsSeen=new Map<string,number>();
 const pack=(value:Value):CompactValue=>{if(value&&typeof value==='object')return [value.ref];if(typeof value==='string'&&value.length>=12){let index=stringsSeen.get(value);if(index===undefined){index=strings.length;strings.push(value);stringsSeen.set(value,index);}return [index,0];}return value;};
 const nodes:CompactNode[]=graph.nodes.map(node=>{if(node.kind==='array')return [0,node.values.map(pack)];const keys=node.entries.map(([key])=>key),signature=JSON.stringify(keys);let index=keysSeen.get(signature);if(index===undefined){index=keySets.length;keySets.push(keys);keysSeen.set(signature,index);}return [1,index,node.entries.map(([,value])=>pack(value))];});
 return {schemaVersion:'INSTITUTIONAL_TRACE_GRAPH_V3',canonicalSha256:graph.canonicalSha256,root:pack(graph.root),nodes,keySets,strings};
}
export function encodeInstitutionalTraceGraph(input:unknown):InstitutionalTraceGraph {
 const canonicalSha256=canonicalSemanticDigest(input,true),nodes:Node[]=[],seen=new WeakMap<object,number>(),signatures=new Map<string,number>();
 function encode(value:any):Value{
  if(value&&typeof value==='object'){const old=seen.get(value);if(old!==undefined)return {ref:old};const node:Node=Array.isArray(value)?{kind:'array',values:[]}:{kind:'object',entries:[]};
   if(node.kind==='array')for(let i=0;i<value.length;i++)node.values.push(encode(value[i]));
   else for(const key of Object.keys(value).filter(key=>value[key]!==undefined).sort())node.entries.push([key,encode(value[key])]);
   const signature=JSON.stringify(node),existing=signatures.get(signature);
   if(existing!==undefined){seen.set(value,existing);return {ref:existing};}
   const index=nodes.length;nodes.push(node);signatures.set(signature,index);seen.set(value,index);return {ref:index};
  }
  if(typeof value==='bigint')throw Error('TRACE_BIGINT_INVALID');
  return typeof value==='string'||typeof value==='boolean'||typeof value==='number'&&Number.isFinite(value)?value:null;
 }
 return {schemaVersion:'INSTITUTIONAL_TRACE_GRAPH_V2',canonicalSha256,root:encode(input),nodes};
}
export function decodeInstitutionalTraceGraph(graph:InstitutionalTraceGraph|CompactInstitutionalTraceGraph):unknown{
 if(graph.schemaVersion==='INSTITUTIONAL_TRACE_GRAPH_V3')return decodeCompactTraceGraph(graph);
 if(graph.schemaVersion!=='INSTITUTIONAL_TRACE_GRAPH_V2'||!Array.isArray(graph.nodes)||graph.nodes.length>5000000)throw Error('TRACE_GRAPH_INVALID');
 const restored:any[]=graph.nodes.map(node=>node.kind==='array'?[]:Object.create(null));
 const read=(value:Value):any=>{if(value&&typeof value==='object'){if(!Number.isSafeInteger(value.ref)||value.ref<0||value.ref>=restored.length)throw Error('TRACE_REFERENCE_INVALID');return restored[value.ref];}return value;};
 graph.nodes.forEach((node,i)=>{if(node.kind==='array')for(const value of node.values)restored[i].push(read(value));else if(node.kind==='object')for(const [key,value]of node.entries){if(Object.hasOwn(restored[i],key))throw Error('TRACE_DUPLICATE_KEY');restored[i][key]=read(value);}else throw Error('TRACE_NODE_INVALID');});
 const output=read(graph.root);if(canonicalSemanticDigest(output,true)!==graph.canonicalSha256)throw Error('TRACE_GRAPH_INTEGRITY');return output;
}
function decodeCompactTraceGraph(graph:CompactInstitutionalTraceGraph):unknown{
 if(!Array.isArray(graph.nodes)||graph.nodes.length>5000000||!Array.isArray(graph.keySets)||!Array.isArray(graph.strings)||graph.strings.some(value=>typeof value!=='string'))throw Error('TRACE_GRAPH_INVALID');
 const restored:any[]=graph.nodes.map(node=>{if(!Array.isArray(node)||![0,1].includes(node[0]))throw Error('TRACE_NODE_INVALID');return node[0]===0?[]:Object.create(null);});
 const read=(value:CompactValue):any=>{if(Array.isArray(value)){const index=value[0];if(!Number.isSafeInteger(index)||index<0)throw Error('TRACE_REFERENCE_INVALID');if(value.length===1){if(index>=restored.length)throw Error('TRACE_REFERENCE_INVALID');return restored[index];}if(value.length===2&&value[1]===0&&index<graph.strings.length)return graph.strings[index];throw Error('TRACE_REFERENCE_INVALID');}if(value!==null&&!['number','string','boolean'].includes(typeof value))throw Error('TRACE_VALUE_INVALID');return value;};
 graph.nodes.forEach((node,index)=>{if(node[0]===0){if(node.length!==2||!Array.isArray(node[1]))throw Error('TRACE_NODE_INVALID');for(const value of node[1])restored[index].push(read(value));}else{if(node.length!==3||!Number.isSafeInteger(node[1])||node[1]<0||!Array.isArray(node[2]))throw Error('TRACE_NODE_INVALID');const keys=graph.keySets[node[1]];if(!Array.isArray(keys)||keys.length!==node[2].length)throw Error('TRACE_KEYS_INVALID');keys.forEach((key,i)=>{if(typeof key!=='string'||Object.hasOwn(restored[index],key))throw Error('TRACE_DUPLICATE_KEY');restored[index][key]=read(node[2][i]);});}});
 const output=read(graph.root);if(canonicalSemanticDigest(output,true)!==graph.canonicalSha256)throw Error('TRACE_GRAPH_INTEGRITY');return output;
}
