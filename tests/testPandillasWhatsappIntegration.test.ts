jest.mock('server-only',()=>({}),{virtual:true});
jest.setTimeout(60000);
jest.mock('@/lib/firebaseAdmin',()=>({getInstitutionalAdminDb:jest.fn()}));
jest.mock('@/services/institutionalSessionIdentityService',()=>({resolveInstitutionalSessionIdentity:jest.fn()}));
jest.mock('@/services/institutionalProjectAccessService',()=>({authorizeInstitutionalProjectAccess:jest.fn()}));
jest.mock('@/lib/db',()=>({getInstitutionalAccessPool:()=>({query:async()=>({rows:[{project_id:'project-p'}]})})}));
import {Firestore} from '@google-cloud/firestore';
import {randomUUID} from 'node:crypto';
import {getInstitutionalAdminDb} from '../src/lib/firebaseAdmin';
import {resolveInstitutionalSessionIdentity} from '../src/services/institutionalSessionIdentityService';
import {authorizeInstitutionalProjectAccess} from '../src/services/institutionalProjectAccessService';
import {createPandillasWhatsappReviewService} from '../src/services/pandillasWhatsappReviewService';
import {createPandillasWhatsappWorker} from '../src/services/pandillasWhatsappWorker';
import {mutateInstitutionalGang} from '../src/services/institutionalGangBoundary';
import {projectSharedMember} from '../src/services/pandillasSharedMemberService';
import {sharedMemberContent} from '../src/modules/pandillas/sharedMemberModel';
import {validateMemberCapture} from '../src/modules/pandillas/memberCaptureValidation';
import {waDigest,waSourceKey} from '../src/services/pandillasWhatsappExtraction';
import type {WaFinding,WaReviewSource} from '../src/modules/pandillas/whatsappReview';

const emulator=process.env.PANDILLAS_WA_TEST_EMULATOR;
if(emulator!==undefined&&emulator!=='127.0.0.1:8795')throw Error('ISOLATED_WA_TEST_EMULATOR_REQUIRED');
const integration=emulator?describe:describe.skip;
integration('Pandillas WhatsApp on isolated Firestore with real transactions',()=>{
 let db:Firestore,clock:Date;
 const actor=(token:unknown)=>({institutionalUserId:token==='second'?'analyst-b':'analyst-a',username:token==='second'?'analyst-b':'analyst-a',role:'USER' as const});
 const source=():WaReviewSource=>({id:randomUUID(),providerMessageId:randomUUID(),groupId:randomUUID(),groupName:'Grupo sintético',groupRef:'12345@g.us',eventKind:'MESSAGE',sourceSentAt:'2026-12-16T10:00:01.000Z',receivedAt:'2026-12-16T10:00:05.123Z',ingestedAt:'2026-12-16T10:00:07.456Z',rawSha256:'a'.repeat(64),text:'Persona Prueba tiene 31 años. Riña en Calle Uno. Pandilla Ejemplo.',media:[]});
 async function seed(kind:'PANDILLA'|'INTEGRANTE'|'EVENTO'='INTEGRANTE'){
  const s=source(),fields=kind==='INTEGRANTE'?[{id:'age',path:'edad',value:'31',quote:'31 años',sourceMessageId:s.id}]:kind==='EVENTO'?[{id:'title',path:'titulo',value:'Riña',quote:'Riña',sourceMessageId:s.id}]:[{id:'name',path:'nombre',value:'Pandilla Ejemplo',quote:'Pandilla Ejemplo',sourceMessageId:s.id}];
  const content={kind,subject:kind==='INTEGRANTE'?'Persona Prueba':kind==='EVENTO'?'Riña':'Pandilla Ejemplo',gangNames:[],summary:'Reporte sintético para revisión.',limitations:'Sin corroboración.',fields,sources:[s]};
  const finding:WaFinding={...content,id:waDigest(content),version:1,status:'PENDING',createdAt:clock.toISOString(),updatedAt:clock.toISOString(),runId:'synthetic',model:'offline',fingerprint:waDigest(content)};
  await db.doc('pandillasWaFindings/'+finding.id).create(finding);return finding;
 }
 const service=(extra:any={})=>createPandillasWhatsappReviewService({database:()=>db,now:()=>clock,...extra});
 beforeAll(async()=>{
  process.env.FIRESTORE_EMULATOR_HOST=emulator;process.env.PANDILLAS_CATALOG_OPERATOR_ROLES='["USER","ADMIN","SUPER_ADMIN"]';
  db=new Firestore({projectId:'demo-wa-review',host:emulator,ssl:false});
  (getInstitutionalAdminDb as jest.Mock).mockReturnValue(db);
  (resolveInstitutionalSessionIdentity as jest.Mock).mockImplementation(async token=>actor(token));
  (authorizeInstitutionalProjectAccess as jest.Mock).mockImplementation(async request=>({allowed:true,actor:actor(request.sessionToken),projectId:request.projectId,action:request.action,authorizationBasis:'EXPLICIT_ACTIVE_ACTION_GRANT',policyVersion:'EXPLICIT_ACTION_GRANT_V1'}));
 },30000);
 beforeEach(async()=>{
  clock=new Date('2026-12-16T11:00:00Z');
  await fetch('http://127.0.0.1:8795/emulator/v1/projects/demo-wa-review/databases/(default)/documents',{method:'DELETE'});
  await db.doc('projects/project-p').set({nombre:'Custodia de pruebas',deleted:false,estado:'ABIERTO'});
  await db.doc('pandillas/gang-a').set({projectId:'project-p',nombre:'Pandilla Uno',zonaInfluencia:'Zona original',integrantes:[],updatedAt:10,createdAt:1,custom:{keep:true},cronologiaEventos:[{id:'old',titulo:'Evento anterior',descripcion:'Conservar'}]});
 });
 afterAll(async()=>{await db?.terminate();delete process.env.FIRESTORE_EMULATOR_HOST;delete process.env.PANDILLAS_CATALOG_OPERATOR_ROLES;},30000);
 test('preview/defer/discard never mutate a canonical gang; decisions retain the source',async()=>{
  const f=await seed('EVENTO'),before=(await db.doc('pandillas/gang-a').get()).data();
  await service().prepare('first',f.id,1,{fieldIds:['title'],mediaAssetIds:[],target:{mode:'EXISTING',gangId:'gang-a'}});
  expect((await db.doc('pandillas/gang-a').get()).data()).toEqual(before);
  await service().decide('first',f.id,1,'DEFERRED','Falta confirmar el lugar.',randomUUID());
  await service().decide('second',f.id,2,'DISCARDED','Es otro hecho.',randomUUID());
  expect((await db.doc('pandillas/gang-a').get()).data()).toEqual(before);expect((await db.doc('pandillasWaFindings/'+f.id).get()).data()!.sources).toEqual(f.sources);
 });
 test('two analysts cannot incorporate the same event twice; retries reuse one receipt',async()=>{
  const f=await seed('EVENTO'),choice={fieldIds:['title'],mediaAssetIds:[],target:{mode:'EXISTING' as const,gangId:'gang-a'}};
  const p1=await service().prepare('first',f.id,1,choice),p2=await service().prepare('second',f.id,1,choice);
  const results=await Promise.allSettled([service().apply('first',p1.planId),service().apply('second',p2.planId)]);
  expect(results.filter(r=>r.status==='fulfilled')).toHaveLength(1);
  const winner=results[0].status==='fulfilled'?['first',p1.planId]:['second',p2.planId];await service().apply(winner[0],winner[1]);
  const gang=(await db.doc('pandillas/gang-a').get()).data()!;expect(gang.cronologiaEventos).toHaveLength(2);expect(gang.custom).toEqual({keep:true});expect((await db.collection('pandillasWaReviewAudit').get()).size).toBe(1);
 });
 test('a concurrent human edit is not overwritten by a prepared proposal',async()=>{
  const f=await seed('EVENTO'),preview=await service().prepare('first',f.id,1,{fieldIds:['title'],mediaAssetIds:[],target:{mode:'EXISTING',gangId:'gang-a'}});
  await db.doc('pandillas/gang-a').update({updatedAt:11,zonaInfluencia:'Edición de otro analista'});
  await expect(service().apply('first',preview.planId)).rejects.toThrow('WA_REVIEW_CONFLICT');expect((await db.doc('pandillas/gang-a').get()).data()!.zonaInfluencia).toBe('Edición de otro analista');expect((await db.doc('pandillasWaFindings/'+f.id).get()).data()!.status).toBe('PENDING');
 });
 test('failure during canonical commit rolls back the approval and every gang change',async()=>{
  const f=await seed('EVENTO'),s=service({mutate:async(token:any,input:any,overrides:any)=>mutateInstitutionalGang(token,input,{...overrides,whatsappReview:async(tx:any,context:any)=>{const commit=await overrides.whatsappReview(tx,context);return (document:any)=>{commit(document);throw Error('SYNTHETIC_COMMIT_ABORT');};}})});
  const preview=await s.prepare('first',f.id,1,{fieldIds:['title'],mediaAssetIds:[],target:{mode:'EXISTING',gangId:'gang-a'}});await expect(s.apply('first',preview.planId)).rejects.toThrow('SYNTHETIC_COMMIT_ABORT');
  expect((await db.doc('pandillasWaFindings/'+f.id).get()).data()!.status).toBe('PENDING');expect((await db.doc('pandillas/gang-a').get()).data()!.cronologiaEventos).toHaveLength(1);expect((await db.collection('pandillasWaReviewAudit').get()).size).toBe(0);
 });
 test('a standalone event does not manufacture a gang affiliation',async()=>{
  const f=await seed('EVENTO'),preview=await service().prepare('first',f.id,1,{fieldIds:['title'],mediaAssetIds:[],target:{mode:'EVENT_ONLY'}}),result=await service().apply('first',preview.planId);
  expect(result.gangId).toBeUndefined();expect((await db.collection('pandillasWaEvents').get()).size).toBe(1);expect((await db.doc('pandillas/gang-a').get()).data()!.cronologiaEventos).toHaveLength(1);
 });
 test('shared-member approval updates all linked profiles while preserving photos, roles and historical data',async()=>{
  const member=validateMemberCapture({nombre:'Persona Prueba',alias:'Ejemplo',rol:'Líder',edad:30,memberRecordId:'member-one',galleryIdentityKey:'b'.repeat(64),fotografiaUrl:'data:image/png;base64,c3ludGhldGlj',lugarTrabajo:'Dato anterior',domicilios:[{id:'original',domicilio:'Calle Vieja 10',principal:true,georreferencia:{lat:21.88,lng:-102.29}}]});
  const record:any={schema:'PANDILLAS_SHARED_MEMBER_V1',version:1,profile:sharedMemberContent(member),memberships:[{gangId:'gang-a',gangName:'Pandilla Uno',projectId:'project-p',rol:'Líder'},{gangId:'gang-b',gangName:'Pandilla Dos',projectId:'project-p',rol:'Vigilante'}],galleryGangId:'gang-a',createdAt:1,updatedAt:2,updatedBy:'fixture'};
  await db.doc('pandillasSharedMembers/shared-one').set(record);await db.doc('pandillas/gang-a').update({integrantes:[projectSharedMember('shared-one',record,'gang-a')]});await db.doc('pandillas/gang-b').set({nombre:'Pandilla Dos',projectId:'project-p',zonaInfluencia:'',updatedAt:10,integrantes:[projectSharedMember('shared-one',record,'gang-b')]});
  const f=await seed();f.sources[0].text+=' Domicilio Calle Nueva 20.';f.fields.push({id:'address',path:'domicilioConocido',value:'Calle Nueva 20',quote:'Calle Nueva 20',sourceMessageId:f.sources[0].id});f.fingerprint=waDigest({kind:f.kind,subject:f.subject,gangNames:f.gangNames,summary:f.summary,limitations:f.limitations,fields:f.fields,sources:f.sources});await db.doc('pandillasWaFindings/'+f.id).set(f);
  const preview=await service().prepare('first',f.id,1,{fieldIds:['age','address'],mediaAssetIds:[],replacements:['age'],target:{mode:'EXISTING',gangId:'gang-a',memberMode:'EXISTING',memberRecordId:'member-one'}});await service().apply('first',preview.planId);
  const a=(await db.doc('pandillas/gang-a').get()).data()!.integrantes[0],b=(await db.doc('pandillas/gang-b').get()).data()!.integrantes[0];
  expect(a.edad).toBe(31);expect(b.edad).toBe(31);expect(a.rol).toBe('Líder');expect(b.rol).toBe('Vigilante');expect(b.fotografiaUrl).toBe(member.fotografiaUrl);expect(b.lugarTrabajo).toBe('Dato anterior');expect(b.domicilios).toHaveLength(2);expect(b.domicilioConocido).toBe('Calle Vieja 10');expect(b.georreferencia).toEqual(member.georreferencia);expect((await service().list('first','INCORPORATED',undefined,'gang-b')).items).toHaveLength(1);
 });
 test('a new member receives the canonical identity, and its evidence references that exact identity',async()=>{
  const f=await seed();f.fields.push({id:'name',path:'nombre',value:'Persona Prueba',quote:'Persona Prueba',sourceMessageId:f.sources[0].id});f.fingerprint=waDigest({kind:f.kind,subject:f.subject,gangNames:f.gangNames,summary:f.summary,limitations:f.limitations,fields:f.fields,sources:f.sources});await db.doc('pandillasWaFindings/'+f.id).set(f);
  const preview=await service().prepare('first',f.id,1,{fieldIds:['name','age'],mediaAssetIds:[],target:{mode:'EXISTING',gangId:'gang-a',memberMode:'NEW'}});const result=await service().apply('first',preview.planId),gang=(await db.doc('pandillas/gang-a').get()).data()!;
  expect(gang.integrantes[0].memberRecordId).toBe(result.memberRecordId);expect(gang.whatsappEvidence[0].memberRecordId).toBe(result.memberRecordId);expect(gang.integrantes[0].edad).toBe(31);
 });
 test('source edits or revocation block stale proposal incorporation without deleting the original',async()=>{
  const f=await seed('EVENTO'),preview=await service().prepare('first',f.id,1,{fieldIds:['title'],mediaAssetIds:[],target:{mode:'EVENT_ONLY'}});
  await db.doc('pandillasWaSourceChanges/'+waSourceKey(f.sources[0])).set({sourceId:randomUUID(),eventKind:'REVOKE',ingestedAt:clock.toISOString()});await expect(service().apply('first',preview.planId)).rejects.toThrow('WA_REVIEW_SOURCE_CHANGED');expect((await db.doc('pandillasWaFindings/'+f.id).get()).data()!.sources).toEqual(f.sources);
 });
 test('new-gang incorporation uses the existing authorized custody and is atomic with its approval',async()=>{
  const f=await seed('PANDILLA'),preview=await service().prepare('first',f.id,1,{fieldIds:['name'],mediaAssetIds:[],target:{mode:'CREATE',custodyProjectId:'project-p'}}),result=await service().apply('first',preview.planId);
  const gang=(await db.doc('pandillas/'+result.gangId).get()).data()!;expect(gang.nombre).toBe('Pandilla Ejemplo');expect(gang.integrantes).toHaveLength(0);expect(gang.pandillasCustody.custodyProjectId).toBe('project-p');expect((await db.doc('pandillasWaFindings/'+f.id).get()).data()!.status).toBe('INCORPORATED');
 });
 test('linking a legacy homonym uses one shared identity, preserving the source role and photo',async()=>{
  const legacy={nombre:'Persona Prueba',alias:'Ejemplo',rol:'Líder',edad:30,fotografiaUrl:'data:image/png;base64,c3ludGhldGlj'};
  await db.doc('pandillas/gang-b').set({nombre:'Pandilla Dos',projectId:'project-p',zonaInfluencia:'',updatedAt:10,integrantes:[legacy]});
  const f=await seed(),fingerprint=await (await import('../src/modules/pandillas/photo-evidence/identity')).legacyMemberFingerprint(legacy);
  const preview=await service().prepare('first',f.id,1,{fieldIds:['age'],mediaAssetIds:[],replacements:['age'],target:{mode:'EXISTING',gangId:'gang-a',memberMode:'LINK',sourceGangId:'gang-b',memberFingerprint:fingerprint,role:'Vigilante'}}),result=await service().apply('first',preview.planId);
  const a=(await db.doc('pandillas/gang-a').get()).data()!.integrantes[0],b=(await db.doc('pandillas/gang-b').get()).data()!.integrantes[0];
  expect(a.sharedProfileId).toBe(b.sharedProfileId);expect(a.memberRecordId).toBe(result.memberRecordId);expect(a.edad).toBe(31);expect(b.edad).toBe(31);expect(a.rol).toBe('Vigilante');expect(b.rol).toBe('Líder');expect(a.fotografiaUrl).toBe(legacy.fotografiaUrl);
 });
 test('daily job starts exactly once after 05:00 and never writes canonical gangs',async()=>{
  clock=new Date('2026-12-16T10:59:59Z');const operations=jest.fn(async(input:any)=>input.action==='list'?{session:{connected:true}}:{records:[],pending:0,from:'2026-12-15T11:00:00Z',through:clock.toISOString()});
  const worker=createPandillasWhatsappWorker({database:()=>db,now:()=>clock,operations});expect((await worker.tick(randomUUID())).status).toBe('IDLE');expect((await db.collection('pandillasWaRuns').get()).size).toBe(0);
  clock=new Date('2026-12-16T11:00:00Z');expect((await worker.tick(randomUUID())).status).toBe('SUCCEEDED');await worker.tick(randomUUID());expect((await db.collection('pandillasWaRuns').get()).size).toBe(1);expect((await db.doc('pandillas/gang-a').get()).data()!.integrantes).toHaveLength(0);
 });
 test('historic archived photo-only messages remain candidates outside the recent bridge window and survive incorporation',async()=>{
  const f=await seed(),anchor=f.sources[0],photoSource={...source(),groupId:anchor.groupId,sourceSentAt:'2026-12-16T10:00:02.000Z',text:'Imagen reportada; confirmar con el analista.',media:[{assetId:randomUUID(),mimeType:'image/jpeg',state:'READY',sourceSentAt:'2026-12-16T10:00:02.000Z',receivedAt:'2026-12-16T10:00:08.987Z'}]};
  await db.doc('pandillasWaMessageContext/'+anchor.groupId+'/messages/'+photoSource.id).create(photoSource);
  const boundary={...source(),groupId:anchor.groupId,sourceSentAt:'2026-12-16T10:00:03.000Z',text:'Otro asunto',media:[]};
  await db.doc('pandillasWaMessageContext/'+anchor.groupId+'/messages/'+boundary.id).create(boundary);
  const unrelated={...photoSource,id:randomUUID(),sourceSentAt:'2026-12-16T10:00:04.000Z',media:[{...photoSource.media[0],assetId:randomUUID()}]};
  await db.doc('pandillasWaMessageContext/'+anchor.groupId+'/messages/'+unrelated.id).create(unrelated);
  const review=service({operations:async()=>({messages:[]})}),context=await review.relatedPhotos('first',f.id);
  expect(context.candidates).toHaveLength(1);expect(context.candidates[0]).toMatchObject({sourceMessageId:photoSource.id,receivedAt:photoSource.media[0].receivedAt,relation:'AFTER'});
  const choice={fieldIds:['age'],mediaAssetIds:[],memberPhotoCount:1,memberPhotos:[{assetId:photoSource.media[0].assetId,sourceMessageId:photoSource.id,kind:'MEMBER_LEFT' as const}],photoContextId:context.contextId,target:{mode:'EXISTING' as const,gangId:'gang-a',memberMode:'NEW' as const,name:'Persona Prueba'}};
  const preview=await review.prepare('first',f.id,1,choice);await review.apply('first',preview.planId);
  const saved=(await db.doc('pandillas/gang-a').get()).data()!;expect(saved.integrantes[0].nombre).toBe('Persona Prueba');expect(saved.integrantes[0].edad).toBe(31);expect(saved.custom).toEqual({keep:true});
  const audit=(await db.doc('pandillasWaReviewAudit/'+preview.planId).get()).data()!;expect(audit.choice.memberPhotos).toEqual(choice.memberPhotos);
  const changes=await db.doc('pandillasWaReviewAudit/'+preview.planId+'/changes/member-photo-labels').get();expect(changes.data()!.after[0].etiqueta).toBe('Perfil izquierdo');
  expect((await db.doc('pandillasWaFindings/'+f.id).get()).data()!.sources).toEqual(f.sources);
 });
 test('a photo source revoked after preview prevents incorporation and keeps the canonical record intact',async()=>{
  const f=await seed(),s={...source(),groupId:f.sources[0].groupId,sourceSentAt:'2026-12-16T10:00:02.000Z',media:[{assetId:randomUUID(),mimeType:'image/jpeg',state:'READY',sourceSentAt:'2026-12-16T10:00:02.000Z',receivedAt:'2026-12-16T10:00:08.987Z'}]},review=service({operations:async()=>({messages:[s]})}),context=await review.relatedPhotos('first',f.id);
  const preview=await review.prepare('first',f.id,1,{fieldIds:['age'],mediaAssetIds:[],memberPhotoCount:1,memberPhotos:[{assetId:s.media[0].assetId,sourceMessageId:s.id,kind:'MEMBER_FRONT'}],photoContextId:context.contextId,target:{mode:'EXISTING',gangId:'gang-a',memberMode:'NEW',name:'Persona Prueba'}});
  await db.doc('pandillasWaSourceChanges/'+waSourceKey(s)).set({sourceId:randomUUID(),eventKind:'REVOKE'});
  await expect(review.apply('first',preview.planId)).rejects.toThrow('SOURCE_CHANGED');expect((await db.doc('pandillas/gang-a').get()).data()!.integrantes).toEqual([]);expect((await db.doc('pandillasWaFindings/'+f.id).get()).data()!.status).toBe('PENDING');
 });
 test('ack failure retries the durable receipt without repeating AI or duplicating findings',async()=>{
  const s=source();let acked=false,fail=true;
  const operations=jest.fn(async(input:any)=>{if(input.action==='list')return {session:{connected:true}};if(input.action==='pandillas-feed')return {records:acked?[]:[s],pending:acked?0:1,from:'2026-12-15T11:00:00Z',through:clock.toISOString()};if(input.action==='pandillas-feed-ack'){if(fail){fail=false;throw Error('WA_OPERATIONS_UNAVAILABLE');}acked=true;return {ok:true};}throw Error('UNEXPECTED');});
  const extract=jest.fn(async()=>({model:'synthetic',findings:[{kind:'EVENTO' as const,subject:'Riña',gangNames:[],summary:'Reporte sintético',limitations:'No corroborado',fields:[{id:'title',path:'titulo',value:'Riña',quote:'Riña',sourceMessageId:s.id}],sources:[s]}]}));
  const duplicateExtract=jest.fn(async()=>{const result=await extract();return {...result,findings:[...result.findings,...result.findings]};});
  const worker=createPandillasWhatsappWorker({database:()=>db,operations,extract:duplicateExtract,now:()=>clock});expect((await worker.tick(randomUUID())).status).toBe('RETRY');expect((await db.collection('pandillasWaFindings').get()).size).toBe(1);
  clock=new Date(clock.getTime()+61000);expect((await worker.tick(randomUUID())).status).toBe('SUCCEEDED');expect(extract).toHaveBeenCalledTimes(1);expect((await db.collection('pandillasWaFindings').get()).size).toBe(1);expect((await db.doc('pandillasWaRuns/daily-2026-12-16').get()).data()!.messages).toBe(1);expect((await db.doc('pandillasWaRuns/daily-2026-12-16').get()).data()!.findings).toBe(1);
  expect((await db.doc('pandillasWaMessageContext/'+s.groupId+'/messages/'+s.id).get()).data()).toEqual(s);
 });
 test('worker replay and disconnected capture cannot masquerade as successful coverage',async()=>{
  let online=false;
  const worker=createPandillasWhatsappWorker({database:()=>db,now:()=>clock,operations:async input=>input.action==='list'?{session:{connected:online,errorCode:online?null:'WHATSAPP_PAIRING_REQUIRED'}}:{records:[],pending:0,from:'2026-12-15T11:00:00Z',through:clock.toISOString()}}),nonce=randomUUID();
  expect((await worker.tick(nonce)).status).toBe('RETRY');await expect(worker.tick(nonce)).rejects.toThrow('WA_REVIEW_REPLAY');expect((await db.collection('pandillasWaSources').get()).size).toBe(0);expect((await db.doc('pandillasWaControl/state').get()).data()!.lastSuccessAt).toBeUndefined();
  for(let i=0;i<5;i++){clock=new Date(clock.getTime()+901000);expect((await worker.tick(randomUUID())).status).toBe('RETRY');}
  online=true;await worker.enqueue('analyst-a',randomUUID());expect((await worker.tick(randomUUID())).status).toBe('SUCCEEDED');
 });
},);
