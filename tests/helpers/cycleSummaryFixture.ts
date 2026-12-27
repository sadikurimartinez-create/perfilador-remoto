import {cycleFixture} from './intelligenceCycleFixture';
import type {CutProject} from '../../src/utils/perfiladorInstitutionalCut';
export function cutProject(projectId='allowed'):CutProject{
 const f=cycleFixture(projectId),at='2026-12-25T12:00:00.000Z';
 return {projectId,folio:'QA-'+projectId,deliveries:[f.delivery],downloads:[{id:'release',schema:'DISSEMINATION_DOWNLOAD_V1',deliveryId:f.delivery.id,cycleId:f.cycle.id,packageId:f.delivery.packageId,mode:f.delivery.mode,at:'2026-12-21T12:00:00.000Z',artifactHash:'sha256:'+'a'.repeat(64)}],
  feedback:[{schema:'FEEDBACK_EVALUATION_V1',id:'feedback',projectId,cycleId:f.cycle.id,deliveryId:f.delivery.id,actor:'user:qa',at,answersObjective:'PARTIAL',timeliness:'ON_TIME',clarity:4,actions:[{id:'action',status:'IN_PROGRESS',reason:'Comprobación de prueba en proceso.',evidenceRefs:[]}],gaps:[{id:'gap',result:'OPEN',observation:'Verificación de prueba pendiente.',evidenceRefs:[]}],impact:null,impactResult:null,continuity:'FOLLOW_UP',lessons:'Ampliar la comprobación de campo; fuente exclusivamente de prueba.'}]};
}
/** Read-only Firestore surface with real range, order, limit and cursor semantics. */
export function summaryFixture(projects:CutProject[]){
 const values=new Map<string,any>(),reads:string[]=[];
 for(const p of projects){values.set('projects/'+p.projectId,{documentGovernance:{module:'Per',folio:p.folio}});for(const [name,rows]of [['feedback',p.feedback],['deliveries',p.deliveries],['downloads',p.downloads]] as const)rows.forEach((row,i)=>values.set(`projects/${p.projectId}/intelligence_cycle_${name}/${row.id??i}`,structuredClone(row)));}
 const snap=(path:string)=>({id:path.split('/').at(-1)!,data:()=>structuredClone(values.get(path)),exists:values.has(path)});
 function query(path:string,conditions:any[]=[],order='__name__',maximum=Infinity,after=''):any{return {
  where:(...condition:any[])=>query(path,[...conditions,condition],order,maximum,after),orderBy:(field:string)=>query(path,conditions,field,maximum,after),limit:(n:number)=>query(path,conditions,order,n,after),startAfter:(s:any)=>query(path,conditions,order,maximum,s.id),
  get:async()=>{reads.push(path);const entries=[...values.entries()].filter(([key,value])=>key.startsWith(path+'/')&&!key.slice(path.length+1).includes('/')&&conditions.every(([field,op,want])=>op==='<='?value[field]<=want:op==='=='?value[field]===want:false)).sort(([a,av],[b,bv])=>String(order==='__name__'?a:av[order]).localeCompare(String(order==='__name__'?b:bv[order]))).filter(([key])=>!after||key.split('/').at(-1)!>after).slice(0,maximum);const docs=entries.map(([p])=>snap(p));return {docs,size:docs.length,empty:!docs.length};},
  doc:(id:string)=>ref(path+'/'+id),
 };}
 const ref=(path:string):any=>({id:path.split('/').at(-1),path,collection:(name:string)=>query(path+'/'+name),get:async()=>snap(path)});
 const db:any={collection:(path:string)=>query(path),doc:ref,runTransaction:()=>{throw Error('SUMMARY_MUST_NOT_WRITE');}};
 return {db,reads,values};
}
