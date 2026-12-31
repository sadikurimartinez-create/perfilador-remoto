import 'server-only';
import {randomUUID} from 'node:crypto';
import type {Transaction} from 'firebase-admin/firestore';
import {getInstitutionalAdminDb} from '@/lib/firebaseAdmin';
import {resolveInstitutionalSessionIdentity} from './institutionalSessionIdentityService';
import {hasPandillasCatalogRead,hasPandillasCatalogWrite,readWholePandillasCatalog} from './pandillasCatalogReadAccess';
import {createPandillasAutonomousCustody} from './pandillasAutonomousCustody';
import {mutateInstitutionalGang} from './institutionalGangBoundary';
import {whatsappOperations} from './whatsappOperationsClient';
import {waDigest,waSourceKey} from './pandillasWhatsappExtraction';
import {findMemberNameMatches,memberNameSimilarity,selectedExistingMemberDraft} from '@/modules/pandillas/pandillasMemberNameMatch';
import {legacyMemberFingerprint} from '@/modules/pandillas/photo-evidence/identity';
import {memberGalleryKey} from '@/modules/pandillas/memberGallery';
import type {WaMemberPhotoTarget} from '@/modules/pandillas/whatsappReviewPhotos';
import {createPandillasWhatsappPhotoContextService} from './pandillasWhatsappPhotoContextService';
import {WA_MEMBER_PHOTO_KINDS} from '@/modules/pandillas/whatsappReviewPhotos';
import {planWaFieldChanges,validateWaChoice} from '@/modules/pandillas/whatsappReviewPlan';
import type {GangEntity,GangMember} from '@/modules/pandillas/pandillas.mapper';
import type {WaFinding,WaReviewChoice,WaReviewPreview,WaFindingState} from '@/modules/pandillas/whatsappReview';

const digest=(v:unknown):v is string=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const id=(v:unknown):v is string=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(v)&&!v.startsWith('static-gang-');
const uuid=(v:unknown):v is string=>typeof v==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(v);
const clean=(v:unknown)=>JSON.parse(JSON.stringify(v));
const findingPath=(findingId:string)=>'pandillasWaFindings/'+findingId;
function inspectFinding(raw:any):WaFinding{
 if(!raw||!digest(raw.id)||!Number.isSafeInteger(raw.version)||raw.version<1||!['PENDING','DEFERRED','DISCARDED','INCORPORATED'].includes(raw.status)||!['PANDILLA','INTEGRANTE','EVENTO'].includes(raw.kind)||!Array.isArray(raw.fields)||!Array.isArray(raw.sources)||!digest(raw.fingerprint))throw Error('WA_REVIEW_SOURCE_INVALID');
 const {kind,subject,gangNames,summary,limitations,fields,sources}=raw;
 if(waDigest({kind,subject,gangNames,summary,limitations,fields,sources})!==raw.fingerprint)throw Error('WA_REVIEW_SOURCE_CHANGED');
 return raw as WaFinding;
}
type Dependencies={database:typeof getInstitutionalAdminDb;identity:typeof resolveInstitutionalSessionIdentity;catalog:typeof readWholePandillasCatalog;mutate:typeof mutateInstitutionalGang;operations:typeof whatsappOperations;now:()=>Date;uuid:()=>string};
export function createPandillasWhatsappReviewService(overrides:Partial<Dependencies>={}){
 const d:Dependencies={database:getInstitutionalAdminDb,identity:resolveInstitutionalSessionIdentity,catalog:readWholePandillasCatalog,mutate:mutateInstitutionalGang,operations:whatsappOperations,now:()=>new Date(),uuid:randomUUID,...overrides};
 const photoContexts=()=>createPandillasWhatsappPhotoContextService(d.database(),d.operations,d.now);
 async function relatedPhotos(token:unknown,findingId:string){const actor=await access(token),finding=await readFinding(findingId);if(await sourceChanged(finding))throw Error('WA_REVIEW_SOURCE_CHANGED');const context=await photoContexts().create(finding,actor.institutionalUserId);await access(token,false,actor.institutionalUserId);return context;}
 async function access(token:unknown,write=false,actorId?:string){const actor=await d.identity(token);if(!(write?hasPandillasCatalogWrite(actor):hasPandillasCatalogRead(actor))||actorId&&actor.institutionalUserId!==actorId)throw Error('WA_REVIEW_ACCESS_DENIED');return actor;}
 async function readFinding(findingId:string){if(!digest(findingId))throw Error('WA_REVIEW_INPUT_INVALID');const row=(await d.database().doc(findingPath(findingId)).get()).data();if(!row)throw Error('WA_REVIEW_NOT_FOUND');return inspectFinding(row);}
 async function sourceChanged(finding:WaFinding,tx?:Transaction){const refs=finding.sources.map(source=>d.database().doc('pandillasWaSourceChanges/'+waSourceKey(source)));const rows=tx?await Promise.all(refs.map(ref=>tx.get(ref))):refs.length?await d.database().getAll(...refs):[];return rows.some((row,index)=>row.exists&&row.data()!.sourceId!==finding.sources[index].id);}
 async function list(token:unknown,status:WaFindingState='PENDING',cursor?:string,gangId?:string){
  const actor=await access(token);if(!['PENDING','DEFERRED','DISCARDED','INCORPORATED'].includes(status)||cursor!==undefined&&!digest(cursor)||gangId!==undefined&&!id(gangId))throw Error('WA_REVIEW_INPUT_INVALID');
  let query=d.database().collection('pandillasWaFindings').where(gangId?'relatedGangIds':'status',gangId?'array-contains':'==',gangId??status).orderBy('__name__').limit(26);
  if(cursor)query=query.startAfter(cursor);
  const states=['PENDING','DEFERRED','DISCARDED','INCORPORATED'] as const;
  const [snapshot,runs,state,counts]=await Promise.all([query.get(),d.database().collection('pandillasWaRuns').orderBy('createdAt','desc').limit(8).get(),d.database().doc('pandillasWaControl/state').get(),d.database().runTransaction(async tx=>Promise.all(states.map(async status=>(await tx.get(d.database().collection('pandillasWaFindings').where('status','==',status).count())).data().count)),{readOnly:true})]);
  const progress={total:counts.reduce((n,v)=>n+v,0),reviewed:counts[1]+counts[2]+counts[3],pending:counts[0],deferred:counts[1],discarded:counts[2],incorporated:counts[3],scope:'ALL_FINDINGS' as const};
  const items=snapshot.docs.slice(0,25).map(row=>inspectFinding({...row.data(),id:row.id})).filter(row=>!gangId||row.status==='INCORPORATED');
  await access(token,false,actor.institutionalUserId);
  return {items,progress,next:snapshot.docs.length>25?snapshot.docs[24].id:null,runs:runs.docs.map(row=>{const r=row.data();return {id:row.id,trigger:r.trigger,status:r.status,createdAt:r.createdAt,updatedAt:r.updatedAt,finishedAt:r.finishedAt??null,messages:r.messages,findings:r.findings,attempts:r.attempts,errorCode:r.errorCode??null,coverage:r.coverage??null};}),lastSuccessAt:state.data()?.lastSuccessAt??null,timeZone:'America/Mexico_City',schedule:'05:00'};
 }
 async function options(token:unknown,findingId:string,gangId?:string){
  const actor=await access(token),finding=await readFinding(findingId),gangs=(await d.catalog(actor,token)) as unknown as GangEntity[];
  if(gangId!==undefined&&!id(gangId))throw Error('WA_REVIEW_INPUT_INVALID');
  const gang=gangs.find(row=>row.id===gangId),members=await Promise.all((gang?.integrantes??[]).map(async member=>({nombre:member.nombre,alias:member.alias,rol:member.rol,memberRecordId:member.memberRecordId??null,fingerprint:await legacyMemberFingerprint(member),sharedProfileId:member.sharedProfileId??null})));
  const matches=finding.kind==='INTEGRANTE'?await findMemberNameMatches(gangs,finding.subject,gangId??''):[];
  const events=finding.kind==='EVENTO'?(await d.database().collection('pandillasWaEvents').limit(100).get()).docs.map(row=>({id:row.id,title:row.data().titulo,date:row.data().fecha??null,place:row.data().lugar??''})):[];
  const custodies=finding.kind==='PANDILLA'?await createPandillasAutonomousCustody().list(token):{status:'AVAILABLE',custodies:[]};
  await access(token,false,actor.institutionalUserId);
  return {gangs:gangs.map(row=>({id:row.id!,name:row.nombre})),members,matches:matches.map(match=>({...match,photoUrl:'/api/pandillas/whatsapp-review/member-photo?'+new URLSearchParams({gangId:match.source.sourceGangId,fingerprint:match.source.memberFingerprint})})),custodies:custodies.custodies,events,sourceChanged:await sourceChanged(finding)};
 }
 async function detail(token:unknown,findingId:string){
  const actor=await access(token),finding=await readFinding(findingId);finding.sourceChanged=await sourceChanged(finding);
  if(finding.incorporation){
   finding.reviewedChanges=(await d.database().collection('pandillasWaReviewAudit/'+finding.incorporation.planId+'/changes').get()).docs.map(row=>row.data()) as WaReviewPreview['differences'];
   const plan=(await d.database().doc('pandillasWaReviewPlans/'+finding.incorporation.planId).get()).data();
   if(plan?.findingId===finding.id&&plan.fingerprint===finding.fingerprint)finding.reviewedPhotoSources=(plan.photoCandidates??[]).flatMap((photo:any)=>{const selected=plan.choice?.memberPhotos?.find((entry:any)=>entry.assetId===photo.assetId&&entry.sourceMessageId===photo.sourceMessageId);return selected?[{...photo,kind:selected.kind}]:[];});
  }
  await access(token,false,actor.institutionalUserId);return finding;
 }
 function buildData(finding:WaFinding,choice:WaReviewChoice,plan:any,gang:any,sourceGang?:any,event?:any){
  let base:any,memberIndex=-1,memberRecordId:string|undefined,eventId:string|undefined;
  const warnings=['Se conserva el reporte original. Incorporar no corrobora el hecho ni confirma culpabilidad.'];
  let sharedMemberships:string[]=[];
  if(finding.kind==='PANDILLA')base=gang??{nombre:choice.target.name??'',zonaInfluencia:'',integrantes:[]};
  else if(finding.kind==='EVENTO'){eventId=plan.eventId;base=event??{id:eventId,titulo:choice.target.name??'',descripcion:''};}
  else {
   const members: GangMember[]=gang?.integrantes??[];
   if(choice.target.memberMode==='EXISTING'){
    memberIndex=plan.memberIndex;
    if(!members[memberIndex]||members[memberIndex].memberRecordId&&choice.target.memberRecordId!==members[memberIndex].memberRecordId)throw Error('WA_REVIEW_CONFLICT');
    base=members[memberIndex];memberRecordId=base.memberRecordId;
   }else if(choice.target.memberMode==='LINK'){
    const selected=sourceGang?.integrantes?.[plan.sourceMemberIndex];if(!selected)throw Error('WA_REVIEW_CONFLICT');
    base={...selectedExistingMemberDraft(selected,{sourceGangId:sourceGang.id,expectedSourceVersion:sourceGang.updatedAt??null,memberFingerprint:choice.target.memberFingerprint!}),rol:choice.target.role,newMemberRecord:true};
    memberRecordId=selected.memberRecordId??plan.memberRecordId;
    sharedMemberships=[...new Set([...(selected.gangMemberships??[]).map((m:any)=>m.gangId),sourceGang.id,gang.id])];
   }else{memberRecordId=plan.memberRecordId;base={nombre:choice.target.name??'',alias:'',rol:choice.target.role??'No determinado',newMemberRecord:true};}
   sharedMemberships=[...new Set([...sharedMemberships,...(base.gangMemberships??[]).map((m:any)=>m.gangId),gang.id])];
   warnings.push('Confirme la identidad y la pertenencia a la pandilla seleccionada. Los roles se conservan por pandilla; los demás datos de la ficha compartida se sincronizan.');
  }
  const fields=planWaFieldChanges(finding,choice,base),after=fields.after;
  if(finding.kind==='PANDILLA'&&!after.nombre?.trim()||finding.kind==='INTEGRANTE'&&!after.nombre?.trim()&&!after.alias?.trim()||finding.kind==='EVENTO'&&!after.titulo?.trim())throw Error('WA_REVIEW_NAME_REQUIRED');
  let data:any;
  if(finding.kind==='PANDILLA')data=after;
  else if(finding.kind==='EVENTO'){
   data=choice.target.mode==='EVENT_ONLY'?after:{...gang,cronologiaEventos:[...(gang.cronologiaEventos??[]),{...after,id:eventId}]};
  }else{
   const members=[...(gang.integrantes??[])];
   if(memberIndex>=0){after.previousMemberFingerprint=plan.memberFingerprint;members[memberIndex]=after;}
   else members.push(after);
   data={...gang,integrantes:members};
  }
  if(choice.target.mode!=='EVENT_ONLY'){
   data={...data,whatsappEvidence:[...(gang?.whatsappEvidence??[]),{findingId:finding.id,kind:finding.kind,...(memberRecordId?{memberRecordId}:{}),...(eventId?{eventId}:{}),mediaAssetIds:choice.mediaAssetIds,incorporatedAt:plan.createdAt,incorporatedBy:plan.actorId}]};
   delete data.asociacionesTerritorialesNominalesPendientes;
  }
  if(choice.memberPhotos?.length)fields.differences.push({fieldId:'member-photo-labels',label:'Etiquetas y origen de las fotografías seleccionadas',before:'Se conserva la galería existente',after:choice.memberPhotos.map(photo=>({...photo,etiqueta:WA_MEMBER_PHOTO_KINDS[photo.kind]}))});
  return {data,memberRecordId,eventId,sharedMemberships,differences:fields.differences,warnings};
 }
 async function prepare(token:unknown,findingId:string,expectedVersion:number,choice:WaReviewChoice){
  const actor=await access(token,true),finding=await readFinding(findingId);validateWaChoice(finding,choice);
  if(!['PENDING','DEFERRED'].includes(finding.status)||finding.version!==expectedVersion)throw Error('WA_REVIEW_CONFLICT');
  if(await sourceChanged(finding))throw Error('WA_REVIEW_SOURCE_CHANGED');
  const photoCandidates=await photoContexts().selection(finding,actor.institutionalUserId,choice);
  const db=d.database(),planId=d.uuid(),createdAt=d.now().toISOString();
  let gang:any=null,sourceGang:any=null,event:any=null;
  const gangs=(await d.catalog(actor,token)) as unknown as GangEntity[];
  if(choice.target.mode==='EXISTING'){
   if(!id(choice.target.gangId)||!gangs.some(g=>g.id===choice.target.gangId))throw Error('WA_REVIEW_ACCESS_DENIED');
   gang={...(await db.doc('pandillas/'+choice.target.gangId).get()).data(),id:choice.target.gangId};
   if(!gang.projectId||gang.deleted||gang.estado==='ARCHIVADO'||gang.status==='ARCHIVADO')throw Error('WA_REVIEW_ACCESS_DENIED');
  }else if(choice.target.mode==='CREATE'){
   const custody=await createPandillasAutonomousCustody().list(token);
   if(!custody.custodies.some(row=>row.custodyProjectId===choice.target.custodyProjectId))throw Error('WA_REVIEW_ACCESS_DENIED');
   if(gangs.some(g=>memberNameSimilarity(finding.subject,g.nombre)>=.72)&&!choice.target.confirmDistinct)throw Error('WA_REVIEW_POSSIBLE_DUPLICATE');
  }else if(choice.target.eventId){
   if(!uuid(choice.target.eventId))throw Error('WA_REVIEW_INPUT_INVALID');
   event=(await db.doc('pandillasWaEvents/'+choice.target.eventId).get()).data();if(!event)throw Error('WA_REVIEW_CONFLICT');
  }
  const plan:any={id:planId,findingId,findingVersion:expectedVersion,fingerprint:finding.fingerprint,actorId:actor.institutionalUserId,choice:clean(choice),createdAt,expiresAt:new Date(d.now().getTime()+1800000).toISOString(),targetGangId:gang?.id??(choice.target.mode==='CREATE'?planId:''),projectId:gang?.projectId??choice.target.custodyProjectId??'',expectedUpdatedAt:gang?.updatedAt??null,eventId:choice.target.eventId??d.uuid(),expectedEventVersion:event?.version??null,memberRecordId:d.uuid()};
  if(finding.kind==='INTEGRANTE'){
   const fingerprints=await Promise.all((gang.integrantes??[]).map(legacyMemberFingerprint));
   if(choice.target.memberMode==='EXISTING'){
    plan.memberIndex=fingerprints.findIndex((fingerprint:string,index:number)=>choice.target.memberRecordId?(gang.integrantes[index].memberRecordId===choice.target.memberRecordId):fingerprint===choice.target.memberFingerprint);
    if(plan.memberIndex<0)throw Error('WA_REVIEW_CONFLICT');plan.memberFingerprint=fingerprints[plan.memberIndex];
   }else if(choice.target.memberMode==='LINK'){
    if(!id(choice.target.sourceGangId)||!digest(choice.target.memberFingerprint)||!choice.target.role?.trim()||!gangs.some(g=>g.id===choice.target.sourceGangId)||gang.id===choice.target.sourceGangId)throw Error('WA_REVIEW_INPUT_INVALID');
    sourceGang={...(await db.doc('pandillas/'+choice.target.sourceGangId).get()).data(),id:choice.target.sourceGangId};
    const prints=await Promise.all((sourceGang.integrantes??[]).map(legacyMemberFingerprint));plan.sourceMemberIndex=prints.indexOf(choice.target.memberFingerprint);
    if(plan.sourceMemberIndex<0||prints.lastIndexOf(choice.target.memberFingerprint)!==plan.sourceMemberIndex)throw Error('WA_REVIEW_CONFLICT');plan.expectedSourceUpdatedAt=sourceGang.updatedAt??null;
   }else{
    const matches=await findMemberNameMatches(gangs,finding.subject,gang.id);if(matches.length&&!choice.target.confirmDistinct)throw Error('WA_REVIEW_POSSIBLE_DUPLICATE');
   }
  }
  const built=buildData(finding,choice,plan,gang,sourceGang,event);
  if(photoCandidates.length)plan.photoCandidates=photoCandidates;
  if(choice.memberPhotoCount)built.differences.push({fieldId:'member-photographs',label:'Fotografías del integrante (carga posterior a la incorporación)',before:'Se conserva la galería existente',after:choice.memberPhotoCount+' fotografía(s) seleccionada(s). Se validarán y cargarán en la galería privada; una carga pendiente no se presenta como completada.'});
  plan.memberRecordId=built.memberRecordId??plan.memberRecordId;
  await access(token,true,actor.institutionalUserId);await db.doc('pandillasWaReviewPlans/'+planId).create(clean(plan));
  return {planId,findingId,findingVersion:expectedVersion,kind:finding.kind,gangName:gang?.nombre??(choice.target.mode==='EVENT_ONLY'?'Evento sin pandilla confirmada':built.data.nombre),targetGangId:plan.targetGangId,differences:built.differences,mediaAssetIds:choice.mediaAssetIds,sharedMemberships:built.sharedMemberships,expiresAt:plan.expiresAt,warnings:built.warnings} satisfies WaReviewPreview;
 }
 async function apply(token:unknown,planId:string){
  const actor=await access(token,true);if(!uuid(planId))throw Error('WA_REVIEW_INPUT_INVALID');
  const db=d.database(),planRef=db.doc('pandillasWaReviewPlans/'+planId),plan=(await planRef.get()).data();
  if(!plan||plan.actorId!==actor.institutionalUserId)throw Error('WA_REVIEW_ACCESS_DENIED');
  const finding=await readFinding(plan.findingId);
  if(finding.status==='INCORPORATED'){
   if(finding.incorporation?.planId!==planId||finding.incorporation.actorId!==actor.institutionalUserId)throw Error('WA_REVIEW_CONFLICT');
   return {status:'INCORPORATED',...finding.incorporation};
  }
  if(Date.parse(plan.expiresAt)<=d.now().getTime()||finding.version!==plan.findingVersion||finding.fingerprint!==plan.fingerprint||!['PENDING','DEFERRED'].includes(finding.status))throw Error('WA_REVIEW_CONFLICT');
  const choice=plan.choice as WaReviewChoice;validateWaChoice(finding,choice);
  let gang:any=null,sourceGang:any=null,event:any=null;
  if(choice.target.mode==='EXISTING'){
   gang={...(await db.doc('pandillas/'+plan.targetGangId).get()).data(),id:plan.targetGangId};
   if((gang.updatedAt??null)!==plan.expectedUpdatedAt)throw Error('WA_REVIEW_CONFLICT');
  }
  if(choice.target.memberMode==='LINK'){
   sourceGang={...(await db.doc('pandillas/'+choice.target.sourceGangId).get()).data(),id:choice.target.sourceGangId};
   if((sourceGang.updatedAt??null)!==plan.expectedSourceUpdatedAt)throw Error('WA_REVIEW_CONFLICT');
  }
  if(choice.target.mode==='EVENT_ONLY'&&choice.target.eventId)event=(await db.doc('pandillasWaEvents/'+choice.target.eventId).get()).data();
  const built=buildData(finding,choice,plan,gang,sourceGang,event),at=d.now().toISOString();
  let incorporation=clean({...(plan.targetGangId?{gangId:plan.targetGangId}:{}),...(built.memberRecordId?{memberRecordId:built.memberRecordId}:{}),...(built.eventId?{eventId:built.eventId}:{}),planId,actorId:actor.institutionalUserId,at,fields:choice.fieldIds,mediaAssetIds:choice.mediaAssetIds});
  const atomic=async(tx:Transaction,context:{gangId:string;projectId:string;actorId:string})=>{
   const [current,saved]=await Promise.all([tx.get(db.doc(findingPath(finding.id))),tx.get(planRef)]);
   if(context.actorId!==actor.institutionalUserId||context.gangId!==plan.targetGangId||context.projectId!==plan.projectId||waDigest(saved.data())!==waDigest(plan)||current.data()?.version!==plan.findingVersion||!['PENDING','DEFERRED'].includes(current.data()?.status)||current.data()?.fingerprint!==plan.fingerprint||Date.parse(plan.expiresAt)<=d.now().getTime())throw Error('WA_REVIEW_CONFLICT');
   if(await sourceChanged(finding,tx))throw Error('WA_REVIEW_SOURCE_CHANGED');
   if(plan.photoCandidates?.length)await photoContexts().changed(plan.photoCandidates,tx);
   let oldEvent:any=null;
   if(choice.target.mode==='EVENT_ONLY'){
    oldEvent=await tx.get(db.doc('pandillasWaEvents/'+plan.eventId));if((oldEvent.data()?.version??null)!==plan.expectedEventVersion)throw Error('WA_REVIEW_CONFLICT');
   }
   await access(token,true,actor.institutionalUserId);
   return (document?:Record<string,any>)=>{
    const member=finding.kind==='INTEGRANTE'&&document?.integrantes?.[choice.target.memberMode==='EXISTING'?plan.memberIndex:document.integrantes.length-1];
    const evidence=document?.whatsappEvidence?.find((row:any)=>row.findingId===finding.id);if(evidence)evidence.incorporatedAt=at;
    if(member){
     incorporation={...incorporation,memberRecordId:member.memberRecordId};
     if(evidence)evidence.memberRecordId=member.memberRecordId;
    }
    tx.update(db.doc(findingPath(finding.id)),{status:'INCORPORATED',version:finding.version+1,updatedAt:at,incorporation,relatedGangIds:[...new Set([...(plan.targetGangId?[plan.targetGangId]:[]),...built.sharedMemberships,...(member?.gangMemberships??[]).map((row:any)=>row.gangId)])]});
    tx.update(planRef,{appliedAt:at});
    tx.create(db.doc('pandillasWaReviewAudit/'+planId),{findingId:finding.id,actorId:actor.institutionalUserId,at,action:'INCORPORATED',planId,choice:clean(choice),incorporation,sourceFingerprint:finding.fingerprint});
    for(const difference of built.differences)tx.create(db.doc('pandillasWaReviewAudit/'+planId+'/changes/'+difference.fieldId),clean(difference));
    if(choice.target.mode==='EVENT_ONLY')tx.set(db.doc('pandillasWaEvents/'+plan.eventId),clean({...built.data,id:plan.eventId,version:(oldEvent.data()?.version??0)+1,createdAt:oldEvent.data()?.createdAt??at,updatedAt:at,evidenceFindingIds:[...new Set([...(oldEvent.data()?.evidenceFindingIds??[]),finding.id])]}));
   };
  };
  if(choice.target.mode==='EVENT_ONLY'){
   await db.runTransaction(async tx=>{const finalize=await atomic(tx,{gangId:plan.targetGangId,projectId:plan.projectId,actorId:actor.institutionalUserId});finalize();});
  }else{
   const mutation:typeof mutateInstitutionalGang=(session,input)=>d.mutate(session,input,{whatsappReview:atomic});
   if(choice.target.mode==='CREATE')await createPandillasAutonomousCustody({mutate:mutation}).create(token,{custodyProjectId:plan.projectId,operationId:planId,data:built.data});
   else await mutation(token,{operation:'SAVE',id:plan.targetGangId,projectId:plan.projectId,data:{...built.data,projectId:plan.projectId},options:{requireExisting:true,checkVersion:true,expectedUpdatedAt:plan.expectedUpdatedAt,operationId:planId}});
  }
  return {status:'INCORPORATED',...(await readFinding(finding.id)).incorporation};
 }
 async function decide(token:unknown,findingId:string,version:number,status:'DEFERRED'|'DISCARDED',note:string,operationId:string){
  const actor=await access(token,true);if(!digest(findingId)||!uuid(operationId)||!['DEFERRED','DISCARDED'].includes(status)||typeof note!=='string'||!note.trim()||note.length>2000)throw Error('WA_REVIEW_INPUT_INVALID');
  const db=d.database(),ref=db.doc(findingPath(findingId)),audit=db.doc('pandillasWaReviewAudit/'+operationId),at=d.now().toISOString();
  await db.runTransaction(async tx=>{
   const [row,prior]=await Promise.all([tx.get(ref),tx.get(audit)]);
   if(prior.exists){const old=prior.data()!;if(old.findingId!==findingId||old.actorId!==actor.institutionalUserId||old.action!==status||old.note!==note)throw Error('WA_REVIEW_CONFLICT');return;}
   const finding=inspectFinding(row.data());if(finding.version!==version||!['PENDING','DEFERRED'].includes(finding.status))throw Error('WA_REVIEW_CONFLICT');
   await access(token,true,actor.institutionalUserId);
   tx.update(ref,{status,version:version+1,updatedAt:at,lastReview:{actorId:actor.institutionalUserId,at,note}});tx.create(audit,{findingId,actorId:actor.institutionalUserId,action:status,at,note,sourceFingerprint:finding.fingerprint});
  });return {status};
 }
 async function memberPhotoTarget(token:unknown,findingId:string):Promise<WaMemberPhotoTarget>{
  const actor=await access(token),finding=await readFinding(findingId),inc=finding.incorporation;
  if(finding.kind!=='INTEGRANTE'||finding.status!=='INCORPORATED'||!inc?.gangId||!inc.memberRecordId)throw Error('WA_REVIEW_MEMBER_PHOTO_TARGET_UNAVAILABLE');
  const gangs=await d.catalog(actor,token) as unknown as Array<GangEntity&{deleted?:boolean}>,gang=gangs.find(g=>g.id===inc.gangId);
  if(!gang||gang.deleted)throw Error('WA_REVIEW_ACCESS_DENIED');
  const members=gang.integrantes?.filter(member=>member.memberRecordId===inc.memberRecordId)??[];
  if(members.length!==1)throw Error('WA_REVIEW_MEMBER_PHOTO_TARGET_UNAVAILABLE');
  const memberKey=await memberGalleryKey(members[0]);await access(token,false,actor.institutionalUserId);
  return {findingId,gangId:inc.gangId,memberKey,memberName:members[0].nombre||members[0].alias||'Integrante'};
 }
 async function media(token:unknown,findingId:string,assetId:string,contextId?:string){
  const actor=await access(token),finding=await readFinding(findingId);
  if(!uuid(assetId))throw Error('WA_REVIEW_ACCESS_DENIED');
  if(contextId)await photoContexts().candidate(finding,actor.institutionalUserId,contextId,assetId);
  else if(!finding.sources.some(s=>s.media.some(m=>m.assetId===assetId))){
   const plan=finding.incorporation?(await d.database().doc('pandillasWaReviewPlans/'+finding.incorporation.planId).get()).data():null;
   const candidate=plan?.findingId===finding.id&&plan.fingerprint===finding.fingerprint&&plan.choice?.memberPhotos?.some((entry:any)=>entry.assetId===assetId)?plan.photoCandidates?.find((photo:any)=>photo.assetId===assetId):null;
   if(!candidate)throw Error('WA_REVIEW_ACCESS_DENIED');await photoContexts().changed([candidate]);
  }
  const result=await d.operations({action:'media',actorId:actor.institutionalUserId,assetId}),bytes=Buffer.from(result.data,'base64');
  if(!/^image\/(jpeg|png|webp|gif)$/.test(result.mimeType)||!bytes.length||bytes.length>10485760)throw Error('WA_REVIEW_MEDIA_UNAVAILABLE');
  await access(token,false,actor.institutionalUserId);return {bytes,mimeType:result.mimeType};
 }
 return {list,detail,options,prepare,apply,decide,media,access,memberPhotoTarget,relatedPhotos};
}
