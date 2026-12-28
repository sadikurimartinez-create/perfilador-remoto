import 'server-only';
import {getInstitutionalAdminDb} from '@/lib/firebaseAdmin';
import {authorizeInstitutionalProjectAccess} from './institutionalProjectAccessService';
import {readInstitutionalTaskingState} from './institutionalIntelligenceTasking';
import {analyticalSiftingGate} from '@/utils/analyticalSiftingGate';
import {buildCleanAnalyticalBundle} from '@/utils/cleanAnalyticalBundle';
import {automaticProductHash} from '@/utils/perfiladorAutomaticProductDocument';
import type {OrderedInput} from '@/utils/perfiladorOrderedInputs';
type NativeRef={analysisRef:string;classification:string;audience:string};
async function native(projectId:string,session:string|undefined,reference:NativeRef){
 const {readAcceptedPerfiladorWa5V1Private}=await import('./perfiladorWa5V1Integration'),{resolveAnalyticalTechnicalAnnex}=await import('./analyticalTechnicalAnnex');
 const value=await readAcceptedPerfiladorWa5V1Private({projectId,session,...reference}),common=await resolveAnalyticalTechnicalAnnex({projectId,session:session??'',exportId:value.registry.export_id}),gate=analyticalSiftingGate(common.pipelines,common.gaps),bundle=buildCleanAnalyticalBundle(value.tasking,gate,value.registry.common_annex_ref);
 return {value,bundle,sha256:automaticProductHash({registry:value.registry,output:value.analysis.output,tasking:value.tasking.content_sha256})};
}
/** Register an already accepted native source, not a second general analysis
 * acceptance. WA-5's original evaluation, tasking and gates remain unchanged. */
export async function registerNativeWaProductSource(projectId:string,session:string|undefined,reference:NativeRef){
 if(!reference||Object.keys(reference).sort().join('|')!=='analysisRef|audience|classification'||Object.values(reference).some(v=>typeof v!=='string'||!v.trim()||v.length>600)||/[\/\x00-\x1f]/.test(reference.analysisRef))throw Error('NATIVE_WA_SOURCE_INPUT_INVALID');
 const access=await authorizeInstitutionalProjectAccess({projectId,sessionToken:session,action:'GENERATE_REPORT'});if(!access.allowed)throw Error('NATIVE_WA_SOURCE_ACCESS_DENIED');
 const verified=await native(projectId,session,reference),db=getInstitutionalAdminDb(),root=db.doc('projects/'+projectId),id=automaticProductHash({reference,sha256:verified.sha256});
 const record={schema:'PERFILADOR_NATIVE_WA_SOURCE_V1',projectId,id,reference,sha256:verified.sha256,taskingHash:verified.value.tasking.content_sha256,recordedAt:new Date().toISOString()};
 const fresh=await authorizeInstitutionalProjectAccess({projectId,sessionToken:session,action:'GENERATE_REPORT'});if(!fresh.allowed||fresh.actor.institutionalUserId!==access.actor.institutionalUserId)throw Error('NATIVE_WA_SOURCE_ACCESS_DENIED');
 await db.runTransaction(async tx=>{const tasking=await readInstitutionalTaskingState(projectId,db,r=>tx.get(r));if(tasking.status!=='CURRENT'||tasking.current?.content_sha256!==record.taskingHash)throw Error('NATIVE_WA_SOURCE_CHANGED');const ref=root.collection('automatic_native_sources').doc(id),old=await tx.get(ref);if(!old.exists)tx.create(ref,record);tx.set(root.collection('automatic_native_source_heads').doc('wa5'),{schema:record.schema,projectId,id});});
 return {status:'SOURCE_AVAILABLE',id,humanAcceptanceCreated:false,modelRequests:0};
}
export async function readNativeWaProductSource(projectId:string,session:string|undefined,db:any=getInstitutionalAdminDb()){
 const root=db.doc('projects/'+projectId),head=(await root.collection('automatic_native_source_heads').doc('wa5').get()).data();
 let reference:NativeRef|undefined,expected:string|undefined;
 if(head){if(head.projectId!==projectId||!head.id||!/^[a-f0-9]{64}$/.test(head.id))throw Error('NATIVE_WA_SOURCE_BINDING_INVALID');const r=(await root.collection('automatic_native_sources').doc(head.id).get()).data();if(r?.schema!=='PERFILADOR_NATIVE_WA_SOURCE_V1'||r.projectId!==projectId||r.id!==head.id)throw Error('NATIVE_WA_SOURCE_BINDING_INVALID');reference=r.reference;expected=r.sha256;}
 else {const legacy=(await root.collection('intelligence_cycle_state').doc('current').get()).data();if(legacy)reference=await(await import('./perfiladorIntelligenceCycleService')).readLegacyNativeWaReference(projectId,session??'')??undefined;}
 if(!reference)return {records:[] as OrderedInput[],status:'NOT_EXECUTED'};
 const verified=await native(projectId,session,reference);if(expected&&expected!==verified.sha256)throw Error('NATIVE_WA_SOURCE_CHANGED');
 const steps:Record<string,any>={FIELD:'album',SCINCE:'scince',DENUE:'denue',C5I:'incidence',PANDILLAS:'gangs'};
 const records:OrderedInput[]=verified.bundle.curated_evidence.map(e=>({id:'native-wa:'+verified.sha256+':'+e.evidence_ref,step:steps[e.source]??'cifa',path:'nativeWaSource/'+e.evidence_ref,kind:'PERSISTED_SOURCE',content:JSON.stringify({schema:'EXISTING_NATIVE_SOURCE_REFERENCE_V1',...e,nativeRegistry:verified.value.registry.export_id,originalSourceClassPreserved:true,limitations:['Se conserva la clase nativa: un reporte no equivale a hecho confirmado.','No se creó otra evaluación ni aceptación humana.']})}));
 return {records,status:'EXISTING_NATIVE_SOURCE',backing:{schema:'NATIVE_WA5_CUSTODIAL_BACKING_V1',registry:verified.value.registry,waBacking:verified.value.waBacking,sha256:verified.sha256}};
}
