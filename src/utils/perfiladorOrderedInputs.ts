import {precedingPerfiladorSteps,type PerfiladorFlowStep} from './perfiladorWorkflow';

export interface OrderedInput {id:string;step:PerfiladorFlowStep;path:string;content:string;kind:'PERSISTED_SOURCE'|'MODEL_PROPOSAL';businessId?:string}
const excluded=new Set(['url','previewUrl','downloadUrl','signedUrl','storagePath','imageReference','thumbnail','base64','imageBase64','dataUrl','token','password','credentials','privateKey']);
/** Lossless for the selected analytical fields. Large fields are continued, never silently truncated. */
export function orderedInputRecords(step:PerfiladorFlowStep,path:string,value:unknown):OrderedInput[]{
 const output:OrderedInput[]=[];
 const sanitized=(item:any):any=>Array.isArray(item)?item.map(sanitized):item&&typeof item==='object'?Object.fromEntries(Object.keys(item).sort().filter(key=>!excluded.has(key)&&!/^(?:token|apiKey|api_key|accessToken|access_token|refreshToken|refresh_token|nextPageToken|attributionToken|authorization|password|secret|credentials|privateKey|private_key)$/i.test(key)&&item[key]!==undefined).map(key=>[key,sanitized(item[key])])):item;
 const walk=(item:any,at:string)=>{
  if(item===undefined)return;
  if(item&&typeof item==='object'){const content=JSON.stringify(item);if(content.length<=6000){output.push({id:step+':'+at+':0',step,path:at,content,kind:'PERSISTED_SOURCE'});return;}}
  if(Array.isArray(item)){item.forEach((v,i)=>walk(v,at+'/'+i));return;}
  if(item&&typeof item==='object'){for(const key of Object.keys(item).sort())walk(item[key],at+'/'+key);return;}
  const text=String(item);for(let n=0;n<Math.max(1,text.length);n+=6000)output.push({id:step+':'+at+':'+n,step,path:at,content:text.slice(n,n+6000),kind:'PERSISTED_SOURCE'});
 };
 walk(sanitized(value),path);return output;
}
export function orderedBatches(records:OrderedInput[],maxCharacters=22000):OrderedInput[][]{
 const batches:OrderedInput[][]=[];let batch:OrderedInput[]=[],size=0;
 for(const record of records){const length=JSON.stringify(record).length;if(length>maxCharacters)throw Error('FLOW_INPUT_RECORD_CAPACITY');if(batch.length&&size+length>maxCharacters){batches.push(batch);batch=[];size=0;}batch.push(record);size+=length;}
 if(batch.length)batches.push(batch);return batches;
}
export function permittedInputStep(stage:PerfiladorFlowStep,source:PerfiladorFlowStep){return source!=='map'&&(source===stage||precedingPerfiladorSteps(stage).includes(source));}
export function caseFindingFlowStep(record:any):PerfiladorFlowStep{
 if(record?.provenance?.schema==='PERFILADOR_MINIMUM_REFERENCE_BINDING_V1')return 'report';
 const source=[record?.sourceStep,record?.flowStep,record?.engine,record?.provider,record?.providerId,record?.source,record?.sourceModule,record?.sourceType].filter(v=>typeof v==='string').join(' ').toLowerCase();
 if(/cifa|rss|web_search/.test(source))return 'cifa';if(/pandilla|gangs/.test(source))return 'gangs';if(/incidenc/.test(source))return 'incidence';if(/multimodal/.test(source))return 'multimodal';if(/denue/.test(source))return 'denue';if(/scince/.test(source))return 'scince';if(/osint/.test(source))return 'cifa';return 'album';
}
export const DENUE_PERTINENCE_METHOD='DENUE_OBJECTIVE_PERTINENCE_V1';
export function orderedReportTextChunks(text:string){const chunks:string[]=[];for(let offset=0;offset<text.length;offset+=10000)chunks.push(text.slice(offset,offset+10000));return chunks;}
export interface BusinessRating {businessId:string;objectiveFit:number;contextFit:number;spatialFit:number;reason:string;sourceIds:string[];percent:number}
/** Bound the response before generation; the complete input archive is independent
 * of the short citation list printed with the synthesis. Identifiers are still
 * checked against the actual aliases and sources after generation. */
export function orderedContextResponseSchema(){return {type:'OBJECT',properties:{summary:{type:'STRING',minLength:10,maxLength:6000},limitations:{type:'ARRAY',maxItems:15,items:{type:'STRING',maxLength:600}},sourceIds:{type:'ARRAY',minItems:1,maxItems:200,items:{type:'STRING'}}},required:['summary','limitations','sourceIds']};}
export function orderedAnalysisResponseSchema(businessCount:number){
 if(!Number.isSafeInteger(businessCount)||businessCount<0)throw Error('FLOW_DENUE_COVERAGE_INVALID');
 const count=Math.min(10,businessCount),sources={type:'ARRAY',minItems:1,maxItems:count?20:200,items:{type:'STRING'}};
 // A repeated rating has deliberately small citation bounds and simple scalar
 // types. Large nested bounds exceed Google's serving-schema state budget.
 // The parser below independently enforces every score, length and source ID.
 const score=count?{type:'INTEGER'}:{type:'INTEGER',minimum:0,maximum:4};
 return {type:'OBJECT',properties:{summary:count?{type:'STRING'}:{type:'STRING',minLength:10,maxLength:6000},limitations:{type:'ARRAY',maxItems:15,items:count?{type:'STRING'}:{type:'STRING',maxLength:600}},sourceIds:sources,ratings:{type:'ARRAY',minItems:count,maxItems:count,items:{type:'OBJECT',properties:{businessId:{type:'STRING'},objectiveFit:score,contextFit:score,spatialFit:score,reason:{type:'STRING'},sourceIds:{...sources,maxItems:5}},required:['businessId','objectiveFit','contextFit','spatialFit','reason','sourceIds']}}},required:['summary','limitations','sourceIds','ratings']};
}
export function parseOrderedAnalysis(text:string,records:OrderedInput[],knownIds:ReadonlySet<string>,options:{topCandidatesOnly?:boolean}={}){
 const value=JSON.parse(text);
 if(!value||typeof value.summary!=='string'||value.summary.trim().length<10||value.summary.length>6000||!Array.isArray(value.limitations)||value.limitations.length>15||value.limitations.some((s:any)=>typeof s!=='string'||s.length>600)||!Array.isArray(value.sourceIds)||value.sourceIds.length>200||value.sourceIds.some((id:any)=>typeof id!=='string'||!knownIds.has(id))||records.length&&!value.sourceIds.length)throw Error('FLOW_AI_RESPONSE_INVALID');
 const businessIds=records.flatMap(r=>r.businessId?[r.businessId]:[]),ratings:BusinessRating[]=[];
 if(businessIds.length){if(!Array.isArray(value.ratings)||value.ratings.length!==(options.topCandidatesOnly?Math.min(10,businessIds.length):businessIds.length))throw Error('FLOW_DENUE_COVERAGE_INVALID');const seen=new Set<string>();
  for(const r of value.ratings){if(!businessIds.includes(r.businessId)||seen.has(r.businessId)||['objectiveFit','contextFit','spatialFit'].some(k=>!Number.isInteger(r[k])||r[k]<0||r[k]>4)||typeof r.reason!=='string'||r.reason.trim().length<10||r.reason.length>1000||!Array.isArray(r.sourceIds)||!r.sourceIds.length||r.sourceIds.some((id:any)=>!knownIds.has(id))||!r.sourceIds.includes(records.find(x=>x.businessId===r.businessId)!.id))throw Error('FLOW_DENUE_RATING_INVALID');
   seen.add(r.businessId);ratings.push({businessId:r.businessId,objectiveFit:r.objectiveFit,contextFit:r.contextFit,spatialFit:r.spatialFit,reason:r.reason.trim(),sourceIds:r.sourceIds,percent:Math.round((r.objectiveFit*50+r.contextFit*30+r.spatialFit*20)/4)});
  }
 }
 return {summary:value.summary.trim(),limitations:value.limitations as string[],sourceIds:value.sourceIds as string[],ratings};
}
/** Activity is the official catalog field; business names never classify a school or bar. */
export function denueActivityCategory(activity:unknown):'SCHOOL'|'BAR'|null{
 if(typeof activity!=='string')return null;const value=activity.normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase();
 if(/^611\d{3}$/.test(value)||/^escuelas\s/.test(value))return 'SCHOOL';
 if(value==='722412'||/^bares,? cantinas y similares$/.test(value))return 'BAR';return null;
}
