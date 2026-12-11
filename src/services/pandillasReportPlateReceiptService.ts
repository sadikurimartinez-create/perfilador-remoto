import 'server-only';
import {createHash} from 'crypto';
import {getInstitutionalAdminDb} from '@/lib/firebaseAdmin';
import {authorizeInstitutionalProjectAccess} from './institutionalProjectAccessService';
import {readStoredReportDraft} from './pandillasReportDraftService';
import {reportContextId,reportDraftFieldsKey} from '@/modules/pandillas/pandillasReportDraftContract';
import {resolveLegacyPandillasCustody} from '@/modules/pandillas/pandillasMasterContracts';
import {createPandillasReportPlateStore,type PrivateReportPlateReference,type ReportPlateBinding} from './pandillasReportPlateStore';
type Code='REPORT_PLATES_INVALID'|'REPORT_PLATES_UNAUTHENTICATED'|'REPORT_PLATES_DENIED'|'REPORT_PLATES_CONFLICT'|'REPORT_PLATES_UNAVAILABLE';
export class ReportPlateReceiptsError extends Error{constructor(readonly code:Code){super(code);}}
const canonical=(v:any,depth=0):string=>{if(depth>40)throw Error('CONTEXT_TOO_DEEP');return Array.isArray(v)?'['+v.map(x=>canonical(x,depth+1)).join(',')+']':v&&typeof v==='object'?'{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+canonical(v[k],depth+1)).join(',')+'}':JSON.stringify(v);};
const hash=(v:unknown)=>createHash('sha256').update(canonical(v)).digest('hex');
const digest=(v:unknown)=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
/** Authenticated metadata reads. Registration is internal only and requires an
 * admitted-scope verifier; none is configured by default. No image/public URL
 * or private object locator is returned by the read method. */
export function createPandillasReportPlateReceiptService(overrides:Partial<{
 database:typeof getInstitutionalAdminDb;authorize:typeof authorizeInstitutionalProjectAccess;
 store:ReturnType<typeof createPandillasReportPlateStore>;
 verifyAdmission:(token:unknown,binding:ReportPlateBinding)=>Promise<void>;
}>={}){
 const deps={database:getInstitutionalAdminDb,authorize:authorizeInstitutionalProjectAccess,store:createPandillasReportPlateStore(),
  verifyAdmission:async(_token:unknown,_binding:ReportPlateBinding)=>{throw Error('NO_ADMISSION_RESOLVER');},...overrides};
 const fail=(code:Code='REPORT_PLATES_UNAVAILABLE'):never=>{throw new ReportPlateReceiptsError(code);};
 const active=(v:any)=>{if(!v||v.deleted!==undefined&&v.deleted!==false||v.estado==='ARCHIVADO'||v.status==='ARCHIVADO')return fail('REPORT_PLATES_DENIED');};
 async function access(token:unknown,projectId:string,action:'READ'|'WRITE',actor?:string){const r=await deps.authorize({sessionToken:token,projectId,action});
  if(!r.allowed)return fail(['PROJECT_ACCESS_UNAUTHENTICATED','PROJECT_ACCESS_IDENTITY_NOT_FOUND'].includes(r.code)?'REPORT_PLATES_UNAUTHENTICATED':r.code==='PROJECT_ACCESS_UNAVAILABLE'?'REPORT_PLATES_UNAVAILABLE':'REPORT_PLATES_DENIED');
  if(r.projectId!==projectId||!reportContextId(r.actor.institutionalUserId)||actor!==undefined&&actor!==r.actor.institutionalUserId)return fail('REPORT_PLATES_DENIED');return r.actor.institutionalUserId;
 }
 async function context(token:unknown,projectId:string,version:number,actor:string,write=false){
  await access(token,projectId,'READ',actor);if(write)await access(token,projectId,'WRITE',actor);const db=deps.database();
  const value=await db.runTransaction(async tx=>{
   active((await tx.get(db.doc(`projects/${projectId}`))).data());
   const raw=(await tx.get(db.doc(`projects/${projectId}/pandillasReportDrafts/${actor}`))).data();if(!raw)return fail('REPORT_PLATES_CONFLICT');
   const draft=readStoredReportDraft(raw,projectId,actor);if(draft.version!==version)return fail('REPORT_PLATES_CONFLICT');
   const custodians=new Set<string>(),sources=[];
   for(const id of draft.selectedGangIds){const m=(await tx.get(db.doc(`pandillas/${id}`))).data();active(m);if(m!.id!==undefined&&m!.id!==id)return fail('REPORT_PLATES_DENIED');
    const custody=resolveLegacyPandillasCustody({id,projectId:m!.projectId}).custodyProjectId;if(!reportContextId(custody))return fail('REPORT_PLATES_DENIED');custodians.add(custody);
    sources.push([id,custody,m!.nombre??null,
     Object.hasOwn(m!,'asociacionesTerritorialesNominalesPendientes')?['PRESENT',m!.asociacionesTerritorialesNominalesPendientes]:['ABSENT'],
     Object.hasOwn(m!,'zonasInfluenciaDocumentadas')?['PRESENT',m!.zonasInfluenciaDocumentadas]:['ABSENT']]);
   }
   for(const custody of custodians){active((await tx.get(db.doc(`projects/${custody}`))).data());await access(token,custody,'READ',actor);}
   return {fingerprint:hash([reportDraftFieldsKey(draft.plan,draft.selectedGangIds),sources]),selectedMaps:draft.plan.selectedMaps};
  });
  await access(token,projectId,'READ',actor);if(write)await access(token,projectId,'WRITE',actor);return value;
 }
 function validRecord(r:any,projectId:string,actor:string,version:number,fingerprint:string){
  if(!r||r.schemaVersion!=='PANDILLAS_PLATE_RECEIPT_V1'||r.projectId!==projectId||r.ownerUserId!==actor||r.draftVersion!==version
   ||r.contextFingerprint!==fingerprint||!digest(r.snapshotKey)||r.mapId!=='territory'||r.status!=='DRAFT_REQUIRES_REVIEW'||r.publicationAllowed!==false||r.canInclude!==false
   ||typeof r.generatedAt!=='string'||!Number.isFinite(Date.parse(r.generatedAt))||!digest(r.reference?.svgSha256)||!digest(r.reference?.manifestSha256)
   ||!digest(r.reference?.objectSha256)||r.reference?.schemaVersion!=='PANDILLAS_PRIVATE_PLATE_V1'||!Number.isSafeInteger(r.reference?.bytes)||r.reference.bytes<1||r.reference.bytes>2*1024*1024
   ||!/^[1-9][0-9]*$/.test(r.reference?.generation))return fail('REPORT_PLATES_CONFLICT');
 }
 const validate=(projectId:string,version:number)=>{if(!reportContextId(projectId)||!Number.isSafeInteger(version)||version<1)return fail('REPORT_PLATES_INVALID');};
 return {
  async read(token:unknown,projectId:string,version:number){validate(projectId,version);try{
   const actor=await access(token,projectId,'READ'),initial=await context(token,projectId,version,actor);
   const query=()=>deps.database().collection(`projects/${projectId}/pandillasReportPlates`).where('ownerUserId','==',actor).where('draftVersion','==',version).limit(26).get();
   const records=await query(),items=[];
   for(const row of records.docs.slice(0,25)){const r=row.data();validRecord(r,projectId,actor,version,initial.fingerprint);if(!digest(row.id)||!initial.selectedMaps.includes(r.mapId))return fail('REPORT_PLATES_CONFLICT');
    if(row.id!==hash([actor,version,r.snapshotKey,r.reference.svgSha256]))return fail('REPORT_PLATES_CONFLICT');
    let artifactReadEnabled=false;
    try{await deps.verifyAdmission(token,{projectId,actorId:actor,draftVersion:version,snapshotKey:r.snapshotKey});artifactReadEnabled=true;}catch{/* Availability hint only. The image route repeats all checks. */}
    items.push({receiptId:row.id,mapId:'territory' as const,status:'DRAFT_REQUIRES_REVIEW' as const,generatedAt:r.generatedAt,svgSha256:r.reference.svgSha256,
     manifestSha256:r.reference.manifestSha256,bytes:r.reference.bytes,artifactReadEnabled,publicationAllowed:false as const,canInclude:false as const});
   }
   if((await context(token,projectId,version,actor)).fingerprint!==initial.fingerprint)return fail('REPORT_PLATES_CONFLICT');
   const fresh=await query();if(hash(fresh.docs.map(d=>[d.id,d.data()]))!==hash(records.docs.map(d=>[d.id,d.data()])))return fail('REPORT_PLATES_CONFLICT');
   if((await context(token,projectId,version,actor)).fingerprint!==initial.fingerprint)return fail('REPORT_PLATES_CONFLICT');
   return {schemaVersion:'PANDILLAS_PLATE_RECEIPTS_V1' as const,projectId,draftVersion:version,items,moreAvailable:records.docs.length>25,
    artifactReadEnabled:items.some(i=>i.artifactReadEnabled),publicationAllowed:false as const};
  }catch(e){if(e instanceof ReportPlateReceiptsError)throw e;return fail();}},
  async readArtifact(token:unknown,projectId:string,version:number,receiptId:string,expectedActor?:string){validate(projectId,version);if(!digest(receiptId))return fail('REPORT_PLATES_INVALID');try{
   const actor=await access(token,projectId,'READ',expectedActor),initial=await context(token,projectId,version,actor),db=deps.database(),path=`projects/${projectId}/pandillasReportPlates/${receiptId}`;
   const record=(await db.doc(path).get()).data()??fail('REPORT_PLATES_CONFLICT');validRecord(record,projectId,actor,version,initial.fingerprint);
   if(receiptId!==hash([actor,version,record.snapshotKey,record.reference.svgSha256])||!initial.selectedMaps.includes(record.mapId))return fail('REPORT_PLATES_CONFLICT');
   const binding={projectId,actorId:actor,draftVersion:version,snapshotKey:record.snapshotKey};
   const checkpoint=async()=>{
    if((await context(token,projectId,version,actor)).fingerprint!==initial.fingerprint)return fail('REPORT_PLATES_CONFLICT');
    if(hash((await db.doc(path).get()).data())!==hash(record))return fail('REPORT_PLATES_CONFLICT');
    await deps.verifyAdmission(token,structuredClone(binding));
   };
   await checkpoint();const plate=await deps.store.read(binding,structuredClone(record.reference),checkpoint);
   if(plate.projectId!==projectId||plate.draftVersion!==version||plate.snapshotKey!==binding.snapshotKey||plate.mapId!=='territory'
    ||plate.status!=='DRAFT_REQUIRES_REVIEW'||plate.certified!==false||plate.publicationAllowed!==false||plate.canInclude!==false
    ||typeof plate.svg!=='string'||Buffer.byteLength(plate.svg)>2*1024*1024||plate.sha256!==record.reference.svgSha256
    ||createHash('sha256').update(plate.svg).digest('hex')!==plate.sha256)return fail('REPORT_PLATES_CONFLICT');
   await checkpoint();
   return {schemaVersion:'PANDILLAS_PLATE_ARTIFACT_V1' as const,projectId,draftVersion:version,receiptId,mimeType:'image/svg+xml' as const,
    svg:plate.svg,svgSha256:plate.sha256,manifestSha256:record.reference.manifestSha256,status:'DRAFT_REQUIRES_REVIEW' as const,certified:false as const,publicationAllowed:false as const,canInclude:false as const};
  }catch(e){if(e instanceof ReportPlateReceiptsError)throw e;return fail();}},
  /** No HTTP mutation endpoint. Called only after trusted server generation/storage. */
  async register(token:unknown,binding:ReportPlateBinding,reference:PrivateReportPlateReference){validate(binding?.projectId,binding?.draftVersion);try{
   const {projectId,draftVersion:version}=binding,actor=await access(token,projectId,'READ');if(binding.actorId!==actor)return fail('REPORT_PLATES_DENIED');
   const b=structuredClone(binding),r=structuredClone(reference),initial=await context(token,projectId,version,actor,true);
   const checkpoint=async()=>{if((await context(token,projectId,version,actor,true)).fingerprint!==initial.fingerprint)return fail('REPORT_PLATES_CONFLICT');await deps.verifyAdmission(token,structuredClone(b));};
   await checkpoint();const plate=await deps.store.read(b,r,checkpoint);if(!initial.selectedMaps.includes(plate.mapId)||plate.projectId!==projectId||plate.draftVersion!==version
    ||plate.snapshotKey!==b.snapshotKey||plate.sha256!==r.svgSha256||plate.status!=='DRAFT_REQUIRES_REVIEW'||plate.canInclude!==false||plate.publicationAllowed!==false||plate.certified!==false)return fail('REPORT_PLATES_CONFLICT');
   const id=hash([actor,version,b.snapshotKey,r.svgSha256]),record={schemaVersion:'PANDILLAS_PLATE_RECEIPT_V1',projectId,ownerUserId:actor,draftVersion:version,contextFingerprint:initial.fingerprint,
    snapshotKey:b.snapshotKey,mapId:plate.mapId,status:'DRAFT_REQUIRES_REVIEW',generatedAt:plate.generatedAt,publicationAllowed:false,canInclude:false,reference:r};
   validRecord(record,projectId,actor,version,initial.fingerprint);await checkpoint();
   const db=deps.database();await db.runTransaction(async tx=>{const ref=db.doc(`projects/${projectId}/pandillasReportPlates/${id}`),saved=(await tx.get(ref)).data();
    if(saved){if(hash(saved)!==hash(record))return fail('REPORT_PLATES_CONFLICT');return;}tx.create(ref,record);
   });
   await checkpoint();return {receiptId:id,status:'DRAFT_REQUIRES_REVIEW' as const,publicationAllowed:false as const};
  }catch(e){if(e instanceof ReportPlateReceiptsError)throw e;return fail();}},
 };
}
