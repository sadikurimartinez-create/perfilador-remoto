import 'server-only';
import {createHash} from 'crypto';
import type {OrderedFlowContext} from './perfiladorOrderedContext';
import type {OrderedInput} from '@/utils/perfiladorOrderedInputs';
import {PERFILADOR_MAX_MODEL_REQUESTS,PERFILADOR_MAX_ANALYTICAL_TEXT_BYTES,PERFILADOR_BOUNDED_INPUT_PROTOCOL} from '@/utils/perfiladorBudgetPolicy';
export {PERFILADOR_MAX_MODEL_REQUESTS,PERFILADOR_MAX_ANALYTICAL_TEXT_BYTES,PERFILADOR_BOUNDED_INPUT_PROTOCOL} from '@/utils/perfiladorBudgetPolicy';
type Alias={id:string;record:OrderedInput};
const parseContent=(value:string)=>{try{return JSON.parse(value);}catch{return value;}};
/** Lossless row/column packing of the selected analytical values. Repeated
 * strings are interned, never truncated. Source originals stay in the case.
 * Census vectors use the official review/reference-total result, with explicit
 * release, unit and content bindings instead of repeated raw census cells. */
export function prepareBoundedFlowContext(context:OrderedFlowContext){
 const sourceView=context.scinceSourceView;
 const censusRow=sourceView?context.records.find(r=>r.path.startsWith('scinceNamedReview')&&r.path.endsWith('snapshotFingerprint'))??context.records.find(r=>r.path.startsWith('scinceNamedReview')):undefined;
 const records=censusRow?context.records.filter(r=>!['scinceSnapshot','scinceNamedReview'].some(path=>r.step==='scince'&&(r.path===path||r.path.startsWith(path+'/')))):context.records;
 const aliases:Alias[]=records.map((record,index)=>({id:'R'+index,record}));
 // The validator and source registry must see the exact official projection
 // sent to the model, not merely the fingerprint used to locate its snapshot.
 if(censusRow)aliases.push({id:'R'+aliases.length,record:{...censusRow,content:JSON.stringify({projection:'OFFICIAL_CENSUS_REVIEW_AND_COMPLETE_UNIT_REFERENCES',...sourceView})}});
 const analytical=aliases.map(({id,record})=>[id,record.step,record.kind,Boolean(record.businessId),parseContent(record.content)]);
 const frequency=new Map<string,number>();const count=(v:any):void=>{if(typeof v==='string'&&v.length>=12)frequency.set(v,(frequency.get(v)||0)+1);else if(Array.isArray(v))v.forEach(count);else if(v&&typeof v==='object')Object.values(v).forEach(count);};count(analytical);
 const strings:string[]=[],stringIds=new Map<string,number>(),shapes:string[][]=[],shapeIds=new Map<string,number>();
 const encode=(v:any):any=>{
  if(typeof v==='string'&&(frequency.get(v)||0)>1){let index=stringIds.get(v);if(index===undefined){index=strings.length;stringIds.set(v,index);strings.push(v);}return {t:index};}
  if(Array.isArray(v))return v.map(encode);
  if(v&&typeof v==='object'){const keys=Object.keys(v).sort(),key=JSON.stringify(keys);let index=shapeIds.get(key);if(index===undefined){index=shapes.length;shapeIds.set(key,index);shapes.push(keys);}return {c:index,v:keys.map(k=>encode(v[k]))};}
  return v;
 };
 // Group repeated row metadata instead of spending the context budget on it.
 // Every source alias and value remains present, including every coordinate.
 const groups:Array<[string,string,boolean,Array<[number,unknown]>]>=[],groupIds=new Map<string,number>();
 analytical.forEach(([id,step,role,business,value])=>{const key=JSON.stringify([step,role,business]);let group=groupIds.get(key);if(group===undefined){group=groups.length;groupIds.set(key,group);groups.push([step as string,role as string,business as boolean,[]]);}groups[group][3].push([Number(String(id).slice(1)),encode(value)]);});
 const payload={protocol:PERFILADOR_BOUNDED_INPUT_PROTOCOL,legend:{groups:['step','role','business','rows'],rows:['sourceNumber','value'],source:'sourceNumber n identifies alias Rn; original order is n',text:'{t:n} references strings[n]',object:'{c:n,v:[...]} uses shapes[n] as object keys'},purpose:context.purpose,sourceStatuses:context.statuses,strings,shapes,groups,sourceRecordCount:context.records.length,analyticalRows:aliases.length,censusProjection:!!censusRow};
 const text=JSON.stringify(payload),inputBytes=Buffer.byteLength(text,'utf8'),inputSha256=createHash('sha256').update(text).digest('hex');
 return {payload,text,inputBytes,inputSha256,aliases,originalRecords:context.records.length,analyticalRows:aliases.length,businessCount:aliases.filter(a=>a.record.businessId).length,withinBudget:inputBytes<=PERFILADOR_MAX_ANALYTICAL_TEXT_BYTES};
}
export function assertBoundedAnalyticalText(parts:unknown[]){const bytes=parts.reduce<number>((sum,part)=>sum+(typeof (part as any)?.text==='string'?Buffer.byteLength((part as any).text,'utf8'):0),0);if(bytes>PERFILADOR_MAX_ANALYTICAL_TEXT_BYTES)throw Object.assign(Error('FLOW_CONTEXT_CAPACITY'),{inputBytes:bytes,maximumInputBytes:PERFILADOR_MAX_ANALYTICAL_TEXT_BYTES});return bytes;}
export function decodeBoundedValues(p:{protocol:string;strings:string[];shapes:string[][];rows?:unknown;groups?:Array<[string,string,boolean,Array<[number,unknown]>]>}):unknown[]{
 const legacy=p.protocol==='BOUNDED_ORDERED_SOURCES_V1';
 const decode=(v:any):any=>Array.isArray(v)?v.map(decode):v&&typeof v==='object'?(Object.hasOwn(v,legacy?'text':'t')?p.strings[v[legacy?'text':'t']]:Object.fromEntries(p.shapes[v[legacy?'columns':'c']].map((key,i)=>[key,decode(v[legacy?'values':'v'][i])]))):v;
 if(legacy)return decode(p.rows);
 if(p.protocol!=='BOUNDED_ORDERED_SOURCES_V2'||!Array.isArray(p.groups))throw Error('FLOW_CONTEXT_PROTOCOL_INVALID');
 return p.groups.flatMap(([step,role,business,rows])=>rows.map(([n,value])=>['R'+n,step,role,business,decode(value)])).sort((a,b)=>Number(String(a[0]).slice(1))-Number(String(b[0]).slice(1)));
}
/** Map only identifiers actually sent to the model back to the canonical case.
 * Every returned identifier still passes the existing source/rating validator. */
export function resolveBoundedAnalysisAliases(text:string,prepared:ReturnType<typeof prepareBoundedFlowContext>){
 const value=JSON.parse(text),byAlias=new Map(prepared.aliases.map(a=>[a.id,a.record]));
 const sources=(ids:unknown)=>{if(!Array.isArray(ids))throw Error('FLOW_AI_RESPONSE_INVALID');return ids.map(id=>{if(typeof id!=='string'||!byAlias.has(id))throw Error('FLOW_AI_RESPONSE_INVALID');return byAlias.get(id)!.id;});};
 value.sourceIds=sources(value.sourceIds);
 if(Array.isArray(value.ratings))value.ratings=value.ratings.map((r:any)=>{const record=byAlias.get(r?.businessId);if(!record?.businessId)throw Error('FLOW_DENUE_RATING_INVALID');return {...r,businessId:record.businessId,sourceIds:sources(r.sourceIds)};});
 return JSON.stringify(value);
}
