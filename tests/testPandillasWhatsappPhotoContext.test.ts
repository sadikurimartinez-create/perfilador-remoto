jest.mock('server-only',()=>({}),{virtual:true});
jest.mock('@/lib/firebaseAdmin',()=>({getInstitutionalAdminDb:jest.fn()}));
jest.mock('@/services/institutionalGangBoundary',()=>({mutateInstitutionalGang:jest.fn()}));
jest.mock('@/services/pandillasAutonomousCustody',()=>({createPandillasAutonomousCustody:jest.fn()}));
import {randomUUID} from 'node:crypto';
import {selectWaPhotoCandidates} from '../src/modules/pandillas/whatsappReviewPhotoContext';
import {createPandillasWhatsappPhotoContextService} from '../src/services/pandillasWhatsappPhotoContextService';
import {createPandillasWhatsappReviewService} from '../src/services/pandillasWhatsappReviewService';
import {validateWaChoice} from '../src/modules/pandillas/whatsappReviewPlan';
import {WA_MEMBER_PHOTO_KINDS} from '../src/modules/pandillas/whatsappReviewPhotos';
import {memberGalleryKinds} from '../src/modules/pandillas/memberGallery';
import {WA_EXTRACTION_SYSTEM,validateWaExtraction,waDigest} from '../src/services/pandillasWhatsappExtraction';
import type {WaFinding,WaReviewSource} from '../src/modules/pandillas/whatsappReview';
import {adminFixture} from './helpers/p8InstitutionalAdminFixture';

const now=new Date('2026-12-28T12:00:00Z'),groupId=randomUUID();
function message(seconds=0,images=1):WaReviewSource{return {id:randomUUID(),providerMessageId:randomUUID(),groupId,groupName:'Grupo de prueba',groupRef:'test@g.us',eventKind:'MESSAGE',text:images?'Reporte por confirmar':'Nombre de prueba',sourceSentAt:new Date(now.getTime()+seconds*1000).toISOString(),receivedAt:new Date(now.getTime()+seconds*1000+123).toISOString(),ingestedAt:now.toISOString(),rawSha256:'a'.repeat(64),media:Array.from({length:images},()=>({assetId:randomUUID(),mimeType:'image/jpeg',state:'READY',sourceSentAt:new Date(now.getTime()+seconds*1000).toISOString(),receivedAt:new Date(now.getTime()+seconds*1000+456).toISOString()}))};}
function finding(source=message(0,0)):WaFinding{const data={kind:'INTEGRANTE' as const,subject:'Nombre de prueba',gangNames:[],summary:'Reporte por confirmar',limitations:'Identidad por confirmar',fields:[],sources:[source]};return {...data,id:'b'.repeat(64),fingerprint:waDigest(data),version:1,status:'PENDING',createdAt:now.toISOString(),updatedAt:now.toISOString(),runId:'test',model:'TEST_ONLY'};}

test('same-message and multiple consecutive images on either side keep their own timestamps and provenance',()=>{
 const source=message(0,2),before=message(-1,2),after=message(2,3),far=message(301),other={...message(1),groupId:randomUUID()};
 const result=selectWaPhotoCandidates([source],[after,far,other,before]);
 expect(result).toHaveLength(7);expect(result.filter(photo=>photo.relation==='SAME')).toHaveLength(2);expect(result.filter(photo=>photo.relation==='BEFORE')).toHaveLength(2);expect(result.filter(photo=>photo.relation==='AFTER')).toHaveLength(3);
 expect(result.find(photo=>photo.assetId===before.media[0].assetId)).toMatchObject({sourceMessageId:before.id,groupId,receivedAt:before.media[0].receivedAt,sourceSentAt:before.media[0].sourceSentAt,messageText:before.text});
 expect(source.media).toHaveLength(2);
});
test('an intervening text message ends proximity; neither another group nor later ingestion bridges a gap',()=>{
 const source=message(0,0),boundary=message(1,0),photo=message(2),old={...message(-301),receivedAt:now.toISOString()},other={...message(-1),groupId:randomUUID()};
 expect(selectWaPhotoCandidates([source],[boundary,photo,old,other])).toEqual([]);
});
test('revoked, unavailable, duplicate assets and same-second ordering do not become identity assertions',()=>{
 const source=message(0,1),same=message(0,1),revoked={...message(1),eventKind:'REVOKE'},waiting=message(-1);waiting.media[0].state='AWAITING_BYTES';
 const duplicate={...message(2),media:source.media};
 const result=selectWaPhotoCandidates([source],[same,revoked,waiting,duplicate]);
 expect(result).toHaveLength(2);expect(result.find(photo=>photo.sourceMessageId===same.id)?.relation).toBe('SIMULTANEOUS');expect(result[0].relation).toBe('SAME');
});
test('dossier labels are reused exactly, including objects and distinctive marks',()=>{
 const {MEMBER_FILE,...labels}=memberGalleryKinds;expect(WA_MEMBER_PHOTO_KINDS).toEqual(labels);
});
test('long photo captions are explicitly marked as excerpts without altering their source',()=>{
 const source={...message(),text:'a'.repeat(100000)},result=selectWaPhotoCandidates([source],[]);expect(result[0].messageText).toHaveLength(4000);expect(result[0].messageTextTruncated).toBe(true);expect(source.text).toHaveLength(100000);
});
test('multiple member photo choices require an exact count, one label per asset and a server context',()=>{
 const f=finding(),photos=[message(-1),message(1)].map((s,index)=>({assetId:s.media[0].assetId,sourceMessageId:s.id,kind:(index?'MEMBER_RIGHT':'MEMBER_LEFT') as 'MEMBER_LEFT'|'MEMBER_RIGHT'}));
 const choice={fieldIds:[],mediaAssetIds:[],memberPhotoCount:2,memberPhotos:photos,photoContextId:'c'.repeat(64),target:{mode:'EXISTING' as const,memberMode:'EXISTING' as const,gangId:'gang-a'}};
 expect(()=>validateWaChoice(f,choice)).not.toThrow();
 for(const patch of [{memberPhotoCount:1},{photoContextId:'forged'},{memberPhotos:[photos[0],{...photos[0],kind:'MEMBER_FRONT'}]},{memberPhotos:[photos[0],{...photos[1],kind:'MEMBER_FILE'}]},{memberPhotos:[photos[0],{...photos[1],assetId:'arbitrary-url'}]}])expect(()=>validateWaChoice(f,{...choice,...patch} as any)).toThrow('INPUT_INVALID');
 expect(()=>validateWaChoice({...f,kind:'EVENTO'},choice)).toThrow('INPUT_INVALID');
});
test('private context is bound to actor, finding fingerprint, source, version and expiry',async()=>{
 const f=finding(),near=message(1),foreign={...message(2),groupId:randomUUID()},db=adminFixture(),operations=jest.fn(async()=>({messages:[near,foreign]}));let clock=new Date(now);
 const service=createPandillasWhatsappPhotoContextService(db.db,operations,()=>clock),context=await service.create(f,'analyst-a');
 expect(context.candidates).toHaveLength(1);expect(operations).toHaveBeenCalledWith({action:'list',actorId:'analyst-a',groupIds:[groupId]});
 const photo={assetId:near.media[0].assetId,sourceMessageId:near.id,kind:'MEMBER_LEFT' as const},choice={fieldIds:[],mediaAssetIds:[],memberPhotoCount:1,memberPhotos:[photo],photoContextId:context.contextId,target:{mode:'EXISTING' as const,memberMode:'EXISTING' as const}};
 expect(await service.selection(f,'analyst-a',choice)).toEqual(context.candidates);
 await expect(service.selection(f,'analyst-b',choice)).rejects.toThrow('CONTEXT_EXPIRED');
 await expect(service.selection({...f,version:2},'analyst-a',choice)).rejects.toThrow('CONTEXT_EXPIRED');
 await expect(service.selection({...f,fingerprint:'d'.repeat(64)},'analyst-a',choice)).rejects.toThrow('CONTEXT_EXPIRED');
 await expect(service.candidate(f,'analyst-a',context.contextId,foreign.media[0].assetId)).rejects.toThrow('ACCESS_DENIED');
 await expect(service.selection(f,'analyst-a',{...choice,memberPhotos:[{...photo,sourceMessageId:randomUUID()}]})).rejects.toThrow('ACCESS_DENIED');
 clock=new Date(now.getTime()+1800001);await expect(service.selection(f,'analyst-a',choice)).rejects.toThrow('CONTEXT_EXPIRED');
});
test('a collector outage still exposes original images with an explicit coverage warning',async()=>{
 const source=message(),f=finding(source),db=adminFixture(),service=createPandillasWhatsappPhotoContextService(db.db,async()=>{throw Error('offline');},()=>now),context=await service.create(f,'analyst');
 expect(context.candidates).toHaveLength(1);expect(context.notice).toContain('No se pudo consultar');
});
test('source edits or revocations block cached image selection and media access',async()=>{
 const f=finding(),near=message(1),db=adminFixture(),service=createPandillasWhatsappPhotoContextService(db.db,async()=>({messages:[near]}),()=>now),context=await service.create(f,'analyst');
 db.seed('pandillasWaSourceChanges/'+waDigest([near.groupId,near.providerMessageId]),{sourceId:randomUUID()});
 await expect(service.candidate(f,'analyst',context.contextId,near.media[0].assetId)).rejects.toThrow('SOURCE_CHANGED');
 expect((await service.create(f,'analyst')).candidates).toHaveLength(0);
});
test('server preview keeps photo label/source in the plan and preserves all existing member fields',async()=>{
 const source=message(0,0),f=finding(source),near=message(1),member={nombre:'Nombre de prueba',memberRecordId:'member-a',galleryIdentityKey:'d'.repeat(64),edad:34,domicilioConocido:'Domicilio original',fotografiaUrl:'original',custom:{keep:true}},gang={id:'gang-a',projectId:'project-a',nombre:'Pandilla de prueba',updatedAt:1,integrantes:[member]},db=adminFixture({['pandillasWaFindings/'+f.id]:f,'pandillas/gang-a':gang});
 const service=createPandillasWhatsappReviewService({database:()=>db.db,identity:async()=>({institutionalUserId:'analyst',username:'QA',role:'SUPER_ADMIN'}),catalog:async()=>[gang] as any,operations:async()=>({messages:[near]}),now:()=>now});
 const context=await service.relatedPhotos('qa',f.id),choice={fieldIds:[],mediaAssetIds:[],memberPhotoCount:1,memberPhotos:[{assetId:near.media[0].assetId,sourceMessageId:near.id,kind:'MEMBER_RIGHT' as const}],photoContextId:context.contextId,target:{mode:'EXISTING' as const,gangId:'gang-a',memberMode:'EXISTING' as const,memberRecordId:'member-a'}};
 const preview=await service.prepare('qa',f.id,1,choice),plan=db.get('pandillasWaReviewPlans/'+preview.planId);
 expect(plan.photoCandidates).toEqual(context.candidates);expect(plan.choice.memberPhotos).toEqual(choice.memberPhotos);expect(preview.differences.find(row=>row.fieldId==='member-photo-labels')?.after).toEqual([{...choice.memberPhotos[0],etiqueta:memberGalleryKinds.MEMBER_RIGHT}]);expect(db.get('pandillas/gang-a')).toEqual(gang);
 await expect(service.prepare('qa',f.id,1,{...choice,memberPhotos:[{...choice.memberPhotos[0],assetId:randomUUID()}]})).rejects.toThrow('ACCESS_DENIED');
});
test.each(['Riña campal','RIÑAS CAMPALES','Pelea colectiva','Trifulca','Batalla campal'])('%s can be classified as an event/confrontation without manufacturing gang names',text=>{
 const source={...message(0,0),text},raw={findings:[{kind:'EVENTO',subject:text,gangNames:[],summary:'Enfrentamiento reportado; pandillas por confirmar.',limitations:'No se conoce la afiliación ni el antagonismo.',fields:[{path:'categoria',value:'enfrentamiento',quote:text,sourceMessageId:source.id,assetId:''}]}],imageTranscripts:[]};
 const result=validateWaExtraction(raw,[source]);expect(result[0].fields[0].value).toBe('enfrentamiento');expect(result[0].gangNames).toEqual([]);
 expect(WA_EXTRACTION_SYSTEM).toContain('riñas campales');expect(WA_EXTRACTION_SYSTEM).toContain('No deduzcas antagonismo');
});
