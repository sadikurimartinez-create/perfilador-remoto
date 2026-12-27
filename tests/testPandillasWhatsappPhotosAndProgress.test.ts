jest.mock('server-only',()=>({}),{virtual:true});
jest.mock('@/lib/firebaseAdmin',()=>({getInstitutionalAdminDb:jest.fn()}));
jest.mock('@/services/institutionalGangBoundary',()=>({mutateInstitutionalGang:jest.fn()}));
jest.mock('@/services/pandillasAutonomousCustody',()=>({createPandillasAutonomousCustody:jest.fn()}));
import {createPandillasWhatsappReviewService} from '../src/services/pandillasWhatsappReviewService';
import {waDigest} from '../src/services/pandillasWhatsappExtraction';
import {adminFixture} from './helpers/p8InstitutionalAdminFixture';
import {uploadWaMemberPhotos,validateWaMemberPhotoFiles,type WaMemberPhotoFile} from '../src/modules/pandillas/whatsappReviewPhotos';
import {validateWaChoice} from '../src/modules/pandillas/whatsappReviewPlan';
import type {WaFinding} from '../src/modules/pandillas/whatsappReview';

function finding(index=0,status:WaFinding['status']='PENDING'):WaFinding{
 const data={kind:'INTEGRANTE' as const,subject:'Persona de prueba',gangNames:[],summary:'Reporte por corroborar',limitations:'Identidad no confirmada',fields:[],sources:[]};
 return {...data,id:index.toString(16).padStart(64,'0'),version:1,status,createdAt:'2026-12-26T12:00:00Z',updatedAt:'2026-12-26T12:00:00Z',runId:'qa',model:'TEST_ONLY',fingerprint:waDigest(data)};
}
function fixture(rows:WaFinding[],members:any[]=[]){
 const f=adminFixture(Object.fromEntries(rows.map(r=>['pandillasWaFindings/'+r.id,r]))),identity=jest.fn(async()=>({institutionalUserId:'analyst',username:'QA',role:'SUPER_ADMIN' as const}));
 const catalog=jest.fn(async()=>[{id:'gang-a',nombre:'Pandilla de prueba',projectId:'project-a',integrantes:members}]);
 return {...f,identity,catalog,service:createPandillasWhatsappReviewService({database:()=>f.db,identity,catalog:catalog as any})};
}
test('progress counts all states beyond the displayed page without changing any finding',async()=>{
 const rows=Array.from({length:33},(_,i)=>finding(i));rows.push(finding(34,'DEFERRED'),finding(35,'DISCARDED'),finding(36,'INCORPORATED'));
 const f=fixture(rows),before=f.entries(),result=await f.service.list('qa');
 expect(result.items).toHaveLength(25);expect(result.next).not.toBeNull();expect(result.progress).toEqual({total:36,reviewed:3,pending:33,deferred:1,discarded:1,incorporated:1,scope:'ALL_FINDINGS'});expect(f.entries()).toEqual(before);
 const deferred=await f.service.list('qa','DEFERRED');expect(deferred.items).toHaveLength(1);expect(deferred.progress).toEqual(result.progress);
});
test('all three decisions leave the pending queue and remain available under their status',async()=>{
 const f=fixture([finding(1),finding(2),finding(3,'INCORPORATED')]);
 await f.service.decide('qa',finding(1).id,1,'DEFERRED','Se requiere corroboración documental.','11111111-1111-4111-8111-111111111111');
 await f.service.decide('qa',finding(2).id,1,'DISCARDED','La noticia no corresponde al ámbito.','22222222-2222-4222-8222-222222222222');
 expect((await f.service.list('qa')).items).toEqual([]);
 for(const status of ['DEFERRED','DISCARDED','INCORPORATED'] as const)expect((await f.service.list('qa',status)).items).toHaveLength(1);
 expect((await f.service.list('qa')).progress).toMatchObject({total:3,reviewed:3,pending:0});
});
test('photo destination uses the saved stable identity, and rejects pending, missing or ambiguous members',async()=>{
 const row=finding(1,'INCORPORATED');row.incorporation={gangId:'gang-a',memberRecordId:'member-a',planId:'qa',actorId:'analyst',at:row.updatedAt,fields:[],mediaAssetIds:[]};
 const member={nombre:'Persona de prueba',memberRecordId:'member-a',galleryIdentityKey:'c'.repeat(64)},f=fixture([row],[member]);
 expect(await f.service.memberPhotoTarget('qa',row.id)).toEqual({findingId:row.id,gangId:'gang-a',memberName:member.nombre,memberKey:member.galleryIdentityKey});
 f.catalog.mockResolvedValueOnce([{id:'gang-a',nombre:'QA',projectId:'project-a',integrantes:[member,member]}]);await expect(f.service.memberPhotoTarget('qa',row.id)).rejects.toThrow('TARGET_UNAVAILABLE');
 const pending=fixture([finding(1)],[member]);await expect(pending.service.memberPhotoTarget('qa',row.id)).rejects.toThrow('TARGET_UNAVAILABLE');
 f.catalog.mockResolvedValueOnce([]);await expect(f.service.memberPhotoTarget('qa',row.id)).rejects.toThrow('ACCESS_DENIED');
});
test('photo-only preview remains a manual member operation and cannot authorize fields on another kind',()=>{
 const choice={fieldIds:[],mediaAssetIds:[],memberPhotoCount:2,target:{mode:'EXISTING' as const,memberMode:'NEW' as const,gangId:'gang-a',name:'Nombre confirmado'}};
 expect(()=>validateWaChoice(finding(),choice)).not.toThrow();
 for(const count of [-1,81,1.5,'2'])expect(()=>validateWaChoice(finding(),{...choice,memberPhotoCount:count as any})).toThrow();
 expect(()=>validateWaChoice({...finding(),kind:'PANDILLA'},choice)).toThrow();expect(()=>validateWaChoice(finding(),{...choice,memberPhotoCount:0})).toThrow();
});
const photos=():WaMemberPhotoFile[]=>['MEMBER_FRONT','MEMBER_LEFT','MEMBER_RIGHT'].map((kind,i)=>({id:'photo-'+i,kind:kind as any,file:new File(['synthetic-image'],'photo-'+i+'.png',{type:'image/png'})}));
const target={findingId:'a'.repeat(64),gangId:'gang-a',memberKey:'c'.repeat(64),memberName:'Persona de prueba'};
test('partial gallery failure retains only unconfirmed files; retry does not repeat the member incorporation',async()=>{
 const files=photos(),saved:string[]=[],fetcher=jest.fn().mockResolvedValueOnce(new Response(JSON.stringify({image:{id:'e'.repeat(64),kind:'MEMBER_FRONT'}}),{status:200})).mockResolvedValueOnce(new Response(JSON.stringify({error:'GALLERY_DENIED'}),{status:409}));
 await expect(uploadWaMemberPhotos(target,files,p=>saved.push(p.id),fetcher)).rejects.toThrow('photo-1.png');expect(saved).toEqual(['photo-0']);expect(fetcher).toHaveBeenCalledTimes(2);
 const meta=JSON.parse(decodeURIComponent(fetcher.mock.calls[0][1].headers['x-gang-image']));expect(meta).toMatchObject({gangId:'gang-a',memberKey:target.memberKey,kind:'MEMBER_FRONT'});expect(fetcher.mock.calls[0][1].body).toBe(files[0].file);
 const retry=jest.fn(async(_url:any,init:any)=>new Response(JSON.stringify({image:{id:'e'.repeat(64),kind:JSON.parse(decodeURIComponent(init.headers['x-gang-image'])).kind}}),{status:200}));await uploadWaMemberPhotos(target,files.filter(f=>!saved.includes(f.id)),p=>saved.push(p.id),retry);expect(saved).toHaveLength(3);expect(retry).toHaveBeenCalledTimes(2);
});
test('invalid photo metadata never reaches a network upload',async()=>{
 const fetcher=jest.fn();await expect(uploadWaMemberPhotos({...target,memberKey:'bad'},photos(),jest.fn(),fetcher)).rejects.toThrow('destino');expect(fetcher).not.toHaveBeenCalled();
 expect(()=>validateWaMemberPhotoFiles([{...photos()[0],file:new File(['x'],'file.pdf',{type:'application/pdf'})}])).toThrow('JPG');expect(()=>validateWaMemberPhotoFiles(Array.from({length:11},()=>photos()[0]))).toThrow();
});
test('a redirected login page or incomplete HTTP 200 never confirms a photograph',async()=>{
 const saved=jest.fn();for(const body of ['<html>Login</html>','{}'])await expect(uploadWaMemberPhotos(target,photos(),saved,jest.fn(async()=>new Response(body,{status:200})))).rejects.toThrow('No se confirmó');expect(saved).not.toHaveBeenCalled();
});
