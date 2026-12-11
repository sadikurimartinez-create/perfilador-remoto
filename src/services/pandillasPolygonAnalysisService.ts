import 'server-only';
import {DiagnosticAiUnavailableError} from '@/lib/diagnosticAiTransport';
import {createHash,randomUUID} from 'crypto';
import {getInstitutionalAdminDb} from '@/lib/firebaseAdmin';
import {authorizeInstitutionalProjectAccess} from './institutionalProjectAccessService';
import {createPolygonDiagnosticService,encodeDiagnosticEvidence,decodeDiagnosticEvidence} from './pandillasPolygonDiagnosticService';
import {createPolygonSupplementService} from './pandillasPolygonSupplementService';
import {canAccessPolygonDiagnostic} from './polygonDiagnosticOwnership';
import {analyzeDiagnosticNarrative} from './pandillasDiagnosticNarrativeAnalysis';
import {diagnosticAnalysisInputs,type DiagnosticAnalysis} from '@/modules/pandillas/polygonDiagnosticAnalysis';
import {diagnosticId} from '@/modules/pandillas/polygonDiagnostic';
const ANALYSIS_LEASE_MS=310000;
// Firestore map field order is not part of a diagnostic's identity.
const stable=(value:unknown)=>JSON.stringify(value,(_key,item)=>item&&typeof item==='object'&&!Array.isArray(item)?Object.fromEntries(Object.keys(item).sort().map(key=>[key,item[key]])):item);
export function createPolygonAnalysisService(overrides:Partial<{database:typeof getInstitutionalAdminDb;authorize:typeof authorizeInstitutionalProjectAccess;base:ReturnType<typeof createPolygonDiagnosticService>;supplements:ReturnType<typeof createPolygonSupplementService>;analyze:typeof analyzeDiagnosticNarrative;now:()=>string;id:()=>string}>={}){
 const d={database:getInstitutionalAdminDb,authorize:authorizeInstitutionalProjectAccess,base:createPolygonDiagnosticService(),supplements:createPolygonSupplementService(),analyze:analyzeDiagnosticNarrative,now:()=>new Date().toISOString(),id:randomUUID,...overrides};
 async function scope(token:unknown,projectId:string,id:string,write:boolean){
  if(!diagnosticId(projectId)||!diagnosticId(id))throw Error('POLYGON_DIAGNOSTIC_INVALID');
  const ref=d.database().doc(`projects/${projectId}/pandillasPolygonDiagnostics/${id}`);const [report,bundle,parentDoc]=await Promise.all([d.base.read(token,projectId,id),d.supplements.read(token,projectId,id),ref.get()]);const parent=parentDoc.data();
  let actor:any;
  for(const action of (write?['READ','WRITE','GENERATE_REPORT']:['READ']) as Array<'READ'|'WRITE'|'GENERATE_REPORT'>){const a=await d.authorize({sessionToken:token,projectId,action});if(!a.allowed||a.projectId!==projectId||actor&&JSON.stringify(actor)!==JSON.stringify(a.actor))throw Error('POLYGON_DIAGNOSTIC_DENIED');actor=a.actor;}
  if(!canAccessPolygonDiagnostic(actor,parent?.ownerUserId)||parent?.status!=='READY'||!parent.snapshot?.sha256)throw Error('POLYGON_DIAGNOSTIC_DENIED');
  const fingerprint=createHash('sha256').update(stable(['DIAGNOSTIC_NARRATIVE_REQUIRED_AI_V6',parent.snapshot.sha256,bundle.fingerprint,report.programSelection??null])).digest('hex');return {report,bundle,ref,owner:parent.ownerUserId,actor,fingerprint};
 }
 function receiptStatus(row:any){const elapsed=row?.startedAt?Date.parse(d.now())-Date.parse(row.startedAt):NaN;const expired=row?.status==='RUNNING'&&(!Number.isFinite(elapsed)||elapsed>ANALYSIS_LEASE_MS);return {state:expired?'UNCONFIRMED':row?.status??'NOT_STARTED',failureCode:expired?'POLYGON_ANALYSIS_EXPIRED':row?.failureCode??null,startedAt:row?.startedAt??null,...(row?.failureDetails?{failureDetails:row.failureDetails}:{})};}
 // Read the result and its state from the same stored receipt. A generation can finish between two database reads.
 async function receipt(token:unknown,p:string,id:string){const s=await scope(token,p,id,false),stored=(await s.ref.collection('analyses').doc(s.fingerprint).get()).data();
  if(!stored||stored.status!=='READY')return {analysis:null,status:receiptStatus(stored)};
  if(stored.ownerUserId!==s.owner||stored.sourceFingerprint!==s.fingerprint)throw Error('POLYGON_DIAGNOSTIC_INTEGRITY');
  const result=decodeDiagnosticEvidence(stored.snapshot) as DiagnosticAnalysis;
  if(result.mode==='DESCRIPTIVE'||result.result.model==='descriptive-rules-v1')return {analysis:null,status:{state:'UNCONFIRMED',failureCode:'POLYGON_NARRATIVE_REQUIRED_AI',startedAt:stored.startedAt??null}};
  if(!result.result.diagnosticNarrative?.insights?.length)throw Error('POLYGON_DIAGNOSTIC_INTEGRITY');
  const after=await scope(token,p,id,false);if(after.fingerprint!==s.fingerprint||after.owner!==s.owner||JSON.stringify(after.actor)!==JSON.stringify(s.actor))throw Error('POLYGON_DIAGNOSTIC_DENIED');
  return {analysis:result,status:receiptStatus(stored)};
 }
 async function read(token:unknown,p:string,id:string){return (await receipt(token,p,id)).analysis;}
 async function status(token:unknown,p:string,id:string){const s=await scope(token,p,id,false),row=(await s.ref.collection('analyses').doc(s.fingerprint).get()).data();return receiptStatus(row);}
 return {read,status,receipt,async execute(token:unknown,p:string,id:string){const s=await scope(token,p,id,true),ref=s.ref.collection('analyses').doc(s.fingerprint),runId=d.id();
  const prior=(await ref.get()).data();if(prior?.status==='READY')return read(token,p,id);if(prior?.status==='RUNNING'){const elapsed=Date.parse(d.now())-Date.parse(prior.startedAt);if((!Number.isFinite(elapsed)||elapsed>ANALYSIS_LEASE_MS)){await d.database().runTransaction(async tx=>{const row=(await tx.get(ref)).data();if(row?.status==='RUNNING'&&row.runId===prior.runId)tx.update(ref,{status:'UNCONFIRMED',failureCode:'POLYGON_ANALYSIS_EXPIRED'});});prior.status='UNCONFIRMED';}else throw Error('POLYGON_ANALYSIS_RUNNING');}if(prior&&prior.status!=='UNCONFIRMED')throw Error('POLYGON_DIAGNOSTIC_UNCONFIRMED');
  const request=diagnosticAnalysisInputs(s.report,s.bundle,runId);
  const checkpoint=async()=>{const current=await scope(token,p,id,true);if(current.fingerprint!==s.fingerprint||current.owner!==s.owner||JSON.stringify(current.actor)!==JSON.stringify(s.actor))throw Error('POLYGON_DIAGNOSTIC_DENIED');};
  await checkpoint();await d.database().runTransaction(async tx=>{const current=(await tx.get(ref)).data();if(current&&(current.status!=='UNCONFIRMED'||current.runId!==prior?.runId))throw Error('POLYGON_DIAGNOSTIC_CONFLICT');
   if(current)tx.create(ref.collection('attempts').doc(current.runId),current);
   tx.set(ref,{status:'RUNNING',ownerUserId:s.owner,sourceFingerprint:s.fingerprint,runId,actorId:s.actor.institutionalUserId,startedAt:d.now()});});
  try{const result=await d.analyze(request,checkpoint);if(!result.diagnosticNarrative?.insights?.length||result.model==='descriptive-rules-v1')throw Error('POLYGON_NARRATIVE_EMPTY');await checkpoint();const value:DiagnosticAnalysis={version:'POLYGON_DIAGNOSTIC_ANALYSIS_V1',createdAt:d.now(),sourceFingerprint:s.fingerprint,actorId:s.actor.institutionalUserId,mode:'AI_GENERATED',result};
   await d.database().runTransaction(async tx=>{const current=(await tx.get(ref)).data();if(current?.runId!==runId||current.status!=='RUNNING')throw Error('POLYGON_DIAGNOSTIC_CONFLICT');tx.update(ref,{status:'READY',snapshot:encodeDiagnosticEvidence(value)});});await checkpoint();return value;
  }catch(error){try{await d.database().runTransaction(async tx=>{const current=(await tx.get(ref)).data();if(current?.runId===runId&&current.status==='RUNNING')tx.update(ref,{status:'UNCONFIRMED',...(error instanceof DiagnosticAiUnavailableError?{failureDetails:error.attempts}:{}),failureCode:error instanceof Error&&/^(POLYGON_NARRATIVE|GOOGLE_WEB|REPORT_CROSS_SOURCE|POLYGON_ANALYSIS_INPUT|POLYGON_DIAGNOSTIC)[A-Z0-9_]*$/.test(error.message)?error.message:error instanceof SyntaxError?'POLYGON_NARRATIVE_INVALID_JSON':error instanceof Error&&['AbortError','TimeoutError'].includes(error.name)?'POLYGON_NARRATIVE_TIMEOUT':'POLYGON_ANALYSIS_FAILED'});});}catch{}throw error;}
 }};
}
