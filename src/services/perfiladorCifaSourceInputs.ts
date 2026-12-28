import 'server-only';
import {createHash} from 'node:crypto';
import {canonicalSemanticValue} from '@/utils/institutionalDocumentSemanticIntegrity';
import {orderedInputRecords,type OrderedInput} from '@/utils/perfiladorOrderedInputs';
const digest=(v:unknown)=>createHash('sha256').update(canonicalSemanticValue(v)).digest('hex');
const parse=(s:string)=>{try{return JSON.parse(s);}catch{return s;}};
const machineKey=/^(?:studyAssessment|studyRelevance|studyAnalysis|reviewsAssessment|reviewsAnalysis|reviewAnalysis|machineAnalysis|aiAnalysis|analyticalResult|objectiveFit|contextFit|spatialFit)$/i;
/** Read saved native acquisitions, including compact whole envelopes. Machine
 * annotations and quarantined rows retain their own roles and original custody. */
export async function readCurrentCifaSourceInputs(root:any,projectId:string,inputFingerprint:string,scopeFingerprint:string){
 const head=(await root.collection('cifa_flow_state').doc('latest').get()).data();if(!head)return {records:[] as OrderedInput[],status:'NOT_EXECUTED'};
 if(typeof head.runId!=='string'||!/^[a-f0-9-]{36}$/i.test(head.runId))throw Error('CIFA_SOURCE_HEAD_INVALID');
 const ref=root.collection('cifa_sweeps').doc(head.runId),run=(await ref.get()).data();if(!run||run.projectId!==projectId||run.id!==head.runId)throw Error('CIFA_SOURCE_CAPTURE_INVALID');
 if(run.inputFingerprint!==inputFingerprint||run.scopeFingerprint!==scopeFingerprint)return {records:[] as OrderedInput[],status:'STALE'};
 if(run.status!=='COMPLETED')return {records:[] as OrderedInput[],status:['ACQUIRING','ANALYZING','PLANNING'].includes(run.status)?'IN_PROGRESS':'UNAVAILABLE'};
 const pages=await ref.collection('records').get(),raw:OrderedInput[]=[],records:OrderedInput[]=[];
 for(const page of [...pages.docs].sort((a:any,b:any)=>a.id.localeCompare(b.id))){const value=page.data();if(!Array.isArray(value.records)||value.sha256&&digest(value.records)!==value.sha256)throw Error('CIFA_SOURCE_CAPTURE_INVALID');raw.push(...value.records);}
 for(const r of raw)if(typeof r?.id!=='string'||r.step!=='cifa'||typeof r.path!=='string'||typeof r.content!=='string'||!r.path.includes('/'+run.id+'/source/'))throw Error('CIFA_SOURCE_CAPTURE_INVALID');
 const group=(p:string)=>p.replace(/\/(?:admissible|excludedFromAnalyticalUse|isSimulated|nativeIsSimulated)$/,'');
 const denied=[...new Set(raw.filter(r=>/\/(?:admissible|excludedFromAnalyticalUse|isSimulated|nativeIsSimulated)$/.test(r.path)&&parse(r.content)===(r.path.endsWith('/admissible')?false:true)).map(r=>group(r.path)))];
 const isDenied=(p:string)=>denied.some(parent=>p===parent||p.startsWith(parent+'/'));
 const quarantine=(value:any,path:string)=>{records.push(...orderedInputRecords('cifa',path,value).map(r=>({...r,content:JSON.stringify({excludedFromAnalyticalUse:true,sourceStatus:'QUARANTINED',original:parse(r.content)})})));};
 const emit=(value:any,path:string,quarantined=false)=>{
  if(Array.isArray(value)){value.forEach((v,i)=>emit(v,path+'/'+i,quarantined));return;}
  if(quarantined||value?.admissible===false||value?.excludedFromAnalyticalUse===true||value?.isSimulated===true||value?.nativeIsSimulated===true){quarantine(value,path);return;}
  const clean=(v:any,at:string):any=>{
   if(Array.isArray(v))return v.map((x,i)=>clean(x,at+'/'+i));if(!v||typeof v!=='object')return v;
   if(v.admissible===false||v.excludedFromAnalyticalUse===true||v.isSimulated===true||v.nativeIsSimulated===true){quarantine(v,at);return {excludedFromAnalyticalUse:true,sourceStatus:'QUARANTINED'};}
   const output:any={};for(const [key,x]of Object.entries(v)){if(machineKey.test(key)){records.push(...orderedInputRecords('cifa',at+'/'+key,x).map(r=>({...r,kind:'MODEL_PROPOSAL' as const})));}else if(key==='quarantinedRecords'){quarantine(x,at+'/'+key);}else output[key]=clean(x,at+'/'+key);}return output;
  };
  records.push(...orderedInputRecords('cifa',path,clean(value,path)));
 };
 for(const r of raw){
  if(typeof r.id!=='string'||r.step!=='cifa'||typeof r.path!=='string'||typeof r.content!=='string'||!r.path.includes('/'+run.id+'/source/'))throw Error('CIFA_SOURCE_CAPTURE_INVALID');
  const index=Number(/\/source\/(\d+)(?:\/|$)/.exec(r.path)?.[1]),job=run.jobs?.[index],coverage=run.coverage?.find((c:any)=>c.index===index);if(!job||!coverage)throw Error('CIFA_SOURCE_CAPTURE_INVALID');
  if(job.source==='rss_regional'||!['ACQUIRED','PARTIAL'].includes(coverage.status))continue;
  const value=parse(r.content);
  if(new RegExp('/source/'+index+'(?:/cache/[^/]+|/history-final)?$').test(r.path)&&value&&typeof value==='object'&&'data' in value){emit(value.data,r.path+'/data',value.isSimulated===true||value.acquisitionMode!=='OBSERVED');continue;}
  if(!/\/data(?:\/|$)/.test(r.path))continue;
  if(r.path.split('/').some(segment=>machineKey.test(segment)))records.push({...r,kind:'MODEL_PROPOSAL'});
  else emit(value,r.path,isDenied(r.path)||/\/quarantinedRecords(?:\/|$)/.test(r.path));
 }
 for(const c of run.coverage??[])if(c.sourceKey!=='rss_regional')records.push(...orderedInputRecords('cifa','cifaCaptureScope/'+run.id+'/'+c.index,{schema:'SAVED_CIFA_SOURCE_SCOPE_V1',sourcePrefix:'run/'+run.id+'/source/'+c.index,provider:c.provider,query:c.query,status:c.status,acquiredAt:c.acquiredAt,effectiveCoverage:c.effectiveCoverage,limits:c.providerMetadata,excludedFromAnalyticalUse:true}));
 return {records,status:'SAVED_NATIVE_SOURCES'};
}
