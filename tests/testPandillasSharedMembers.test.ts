import {selectedExistingMemberDraft} from '@/modules/pandillas/pandillasMemberNameMatch';
jest.mock('server-only',()=>({}),{virtual:true});
jest.mock('@/lib/firebaseAdmin',()=>({getInstitutionalAdminDb:()=>{throw Error('LIVE_FORBIDDEN');},getInstitutionalAdminBucket:()=>{throw Error('LIVE_FORBIDDEN');}}));
jest.mock('@/lib/db',()=>({getPool:()=>{throw Error('LIVE_FORBIDDEN');}}));
import {Firestore} from 'firebase-admin/firestore';
import {mutateInstitutionalGang} from '@/services/institutionalGangBoundary';
import {createGangGalleryService} from '@/services/pandillasGangGalleryService';
import {legacyMemberFingerprint} from '@/modules/pandillas/photo-evidence/identity';
import {memberGalleryKey} from '@/modules/pandillas/memberGallery';
import {memberSaveReadbackMatches} from '@/modules/pandillas/memberSaveVerification';
import {memberMembershipNote,sharedMemberContent} from '@/modules/pandillas/sharedMemberModel';
import {buildMemberDossierView} from '@/modules/pandillas/memberDossierView';
function evidenceBucketFixture(){
 const files=new Map<string,{bytes:Buffer;metadata:any}>();
 const bucket:any={file:(path:string)=>({save:async(bytes:Buffer,settings:any)=>{if(files.has(path))throw Object.assign(Error('PRECONDITION'),{code:412});files.set(path,{bytes:Buffer.from(bytes),metadata:settings.metadata});},getMetadata:async()=>{const file=files.get(path);if(!file)throw Error('NOT_FOUND');return [{generation:'1',size:String(file.bytes.length),contentType:file.metadata.contentType,metadata:file.metadata.metadata}];},download:async()=>{const file=files.get(path);if(!file)throw Error('NOT_FOUND');return [Buffer.from(file.bytes)];}})};
 return {bucket};
}
import {createCanvas} from '@napi-rs/canvas';
import {createHash} from 'crypto';
import {resolveGangPrimaryPhotoUrls} from '@/services/institutionalPandillasPhotoBoundary';
import {photoStoragePath,primarySelectionId} from '@/modules/pandillas/photo-evidence/storagePaths';
import type {GangMember} from '@/modules/pandillas/pandillas.mapper';

const copy=(v:any):any=>v===undefined?undefined:JSON.parse(JSON.stringify(v));
const inspector=new Firestore({projectId:'synthetic-shared-member-local-only'});
/** Independent local store, with SDK write validation and read-before-write checks. */
function fixture(){
 let records=new Map<string,any>([
  ['projects/p',{estado:'ABIERTO'}],['projects/q',{estado:'ABIERTO'}],['projects/r',{estado:'ABIERTO'}],
  ['pandillas/a',{projectId:'p',nombre:'Synthetic A',updatedAt:10,integrantes:[{nombre:'Synthetic member',alias:'Fixture',rol:'Líder',estatusPandilla:'Líder',edad:'20',antecedentes:'Preserved context',fotografiaUrl:'https://example.invalid/historical',historicalBlock:{original:true}}]}],
  ['pandillas/b',{projectId:'q',nombre:'Synthetic B',updatedAt:20,integrantes:[{nombre:'Other member',alias:'Other',rol:'Integrante'}],unrelated:'preserved'}],
  ['pandillas/c',{projectId:'r',nombre:'Synthetic C',updatedAt:30,integrantes:[]}],
 ]);let failure=false;
 const ref=(path:string):any=>({path,id:path.split('/').pop(),get:async()=>snap(path,records)});
 const snap=(path:string,map:Map<string,any>):any=>({id:path.split('/').pop(),ref:ref(path),exists:map.has(path),data:()=>copy(map.get(path))});
 const query=(path:string,filters:any[]=[],maximum=Infinity):any=>({queryPath:path,filters,maximum,where:(f:string,o:string,v:any)=>query(path,[...filters,[f,o,v]],maximum),limit:(n:number)=>query(path,filters,n),get:async()=>readQuery({queryPath:path,filters,maximum},records)});
 const readQuery=(q:any,map:Map<string,any>)=>{const docs=[...map].filter(([path,value])=>path.startsWith(q.queryPath+'/')&&!path.slice(q.queryPath.length+1).includes('/')&&q.filters.every(([field,_op,expected]:any)=>value[field]===expected)).slice(0,q.maximum).map(([path])=>snap(path,map));return {docs,size:docs.length};};
 const db:any={doc:ref,collection:query,runTransaction:async(work:any)=>{
  const staged=new Map([...records].map(([k,v])=>[k,copy(v)]));let written=false;
  const get=async(r:any)=>{if(written)throw Error('READ_AFTER_WRITE');return r.queryPath?readQuery(r,staged):snap(r.path,staged);};
  const write=(r:any,data:any,mode:string)=>{written=true;if(mode==='delete'){staged.delete(r.path);return;}const batch=inspector.batch();if(mode==='update')batch.update(inspector.doc(r.path),data);else batch.set(inspector.doc(r.path),data);staged.set(r.path,mode==='update'?{...staged.get(r.path),...copy(data)}:copy(data));};
  const result=await work({get,getAll:async(...refs:any[])=>Promise.all(refs.map(get)),set:(r:any,d:any)=>write(r,d,'set'),create:(r:any,d:any)=>write(r,d,'create'),update:(r:any,d:any)=>write(r,d,'update'),delete:(r:any)=>write(r,null,'delete')});
  if(failure)throw Error('COMMIT_FAILED');records=staged;return result;
 }};
 const authorize=jest.fn(async(request:any):Promise<any>=>({allowed:true,projectId:request.projectId,action:request.action,actor:{institutionalUserId:'synthetic-analyst',username:'Fixture',role:'ADMIN'}}));
 const read=(id:string)=>copy(records.get('pandillas/'+id));
 async function save(id:string,members:any[],expected=read(id).updatedAt){await mutateInstitutionalGang('synthetic-session',{operation:'SAVE',id,projectId:read(id).projectId,data:{...read(id),integrantes:members},options:{requireExisting:true,checkVersion:true,expectedUpdatedAt:expected}},{database:()=>db,authorize});return read(id);}
 async function link(){const m=read('a').integrantes[0],proposed={...m,previousMemberFingerprint:await legacyMemberFingerprint(m),requestedGangMemberships:[{gangId:'b',rol:'Observador',expectedUpdatedAt:20},{gangId:'c',rol:'Enlace',expectedUpdatedAt:30}]};const saved=await save('a',[proposed]);return {proposed,saved};}
 return {db,read,save,link,authorize,seed:(path:string,value:any)=>records.set(path,copy(value)),entries:()=>copy([...records]),fail:()=>{failure=true;}};
}

test('links a historical member to three gangs with one identity, shared content, roles and notes',async()=>{
 const f=fixture(),original=f.read('a').integrantes[0],{proposed,saved}=await f.link(),a=saved.integrantes[0],b=f.read('b').integrantes[1],c=f.read('c').integrantes[0];
 expect(new Set([a,b,c].map(m=>m.sharedProfileId)).size).toBe(1);expect(a.sharedProfileId).toBeTruthy();expect(a.memberRecordId).toBeTruthy();
  for(const member of [a,b,c]){expect(sharedMemberContent(member)).toMatchObject(sharedMemberContent(original));expect(member.gangMemberships).toHaveLength(3);expect(memberMembershipNote(member)).toContain('Synthetic C');expect(member.requestedGangMemberships).toBeUndefined();}
 expect([a.rol,b.rol,c.rol]).toEqual(['Líder','Observador','Enlace']);expect(f.read('b')).toMatchObject({unrelated:'preserved',integrantes:[{nombre:'Other member'},{}]});
 expect(memberSaveReadbackMatches([proposed],saved.integrantes)).toBe(true);
 expect(buildMemberDossierView(b,'Synthetic B').sections.find(row=>row.title==='Registros en otras pandillas')?.fields[0].value).toContain('Synthetic A');
});

const edits:Partial<GangMember>={nombre:'Renamed fixture',alias:'New alias',edad:0,fechaNacimiento:'2000-01-01',sexo:'Otro',estadoCivil:'Registered status',curp:'SYNTHETIC-ID',domicilioConocido:'Edited street',telefono:'5550000000',antecedentes:'Edited history',señasParticulares:'Edited signs',tatuajes:'Edited tattoos',complexion:'Edited build',estatura:'170',vestimentaUsual:'Edited clothing',telefonoRedes:'Edited contact',vehiculosAsociados:'Edited vehicle',detencionesPrevias:'Edited arrests',ingresosCentrosInternamiento:'Edited admissions',consumoDrogas:'Edited substance',nivelViolencia:'Bajo',riesgoCriminogeno:'Medio',peligrosidadCalculada:0,cicatrices:'Edited scar',marcasDistintivas:'Edited mark',lugarTrabajo:'Edited workplace',actividadEconomica:'Edited activity',escuela:'Edited school',fotografiaUrl:'https://example.invalid/updated',georreferencia:{lat:21.9,lng:-102.3}};
test.each(Object.entries(edits))('editing shared field %s from another gang updates all three and retains their roles',async(key,value)=>{
 const f=fixture();await f.link();const b=f.read('b'),old=b.integrantes[1],updated={...old,[key]:value,previousMemberFingerprint:await legacyMemberFingerprint(old)};
 await f.save('b',[b.integrantes[0],updated]);
 for(const [id,index,role]of [['a',0,'Líder'],['b',1,'Observador'],['c',0,'Enlace']] as const){const member=f.read(id).integrantes[index];expect(member[key]).toEqual(value);expect(member.rol).toBe(role);expect(member.historicalBlock).toEqual({original:true});expect(member.sharedProfileVersion).toBe(2);}
});
test('explicit field clearing, priority and manual domicile data propagate',async()=>{
 const f=fixture();await f.link();const old=f.read('c').integrantes[0];
 await f.save('c',[{...old,antecedentes:'',sexo:undefined,blancoPrioritario:true,motivoBlancoPrioritario:'Synthetic reason',otraClasificacionPrioritaria:'Synthetic class',previousMemberFingerprint:await legacyMemberFingerprint(old)}]);
 expect(f.read('a').integrantes[0]).toMatchObject({antecedentes:'',blancoPrioritario:true,motivoBlancoPrioritario:'Synthetic reason'});
});
test('a role edit stays with its gang and can be captured from a linked ficha',async()=>{
 const f=fixture();await f.link();let a=f.read('a').integrantes[0];
 await f.save('a',[{...a,rol:'Integrante',estatusPandilla:'Integrante',previousMemberFingerprint:await legacyMemberFingerprint(a),requestedGangMemberships:[{gangId:'c',rol:'Nuevo rol C',expectedUpdatedAt:f.read('c').updatedAt}]}]);
 expect(f.read('a').integrantes[0].rol).toBe('Integrante');expect(f.read('b').integrantes[1].rol).toBe('Observador');expect(f.read('c').integrantes[0]).toMatchObject({rol:'Nuevo rol C',estatusPandilla:'Otro'});
 expect(f.read('b').integrantes[1].gangMemberships.map((r:any)=>r.rol)).toEqual(['Integrante','Observador','Nuevo rol C']);
});
test('saving an unchanged ficha does not create another profile or increment its version',async()=>{const f=fixture();await f.link();await f.save('a',f.read('a').integrantes);expect(f.read('a').integrantes[0].sharedProfileVersion).toBe(1);expect(f.entries().filter(([path]:any)=>path.startsWith('pandillasSharedMembers/'))).toHaveLength(1);});
test('stale editors cannot overwrite synchronized data',async()=>{const f=fixture();await f.link();const stale=f.read('a');const c=f.read('c').integrantes[0];await f.save('c',[{...c,edad:44,previousMemberFingerprint:await legacyMemberFingerprint(c)}]);await expect(f.save('a',stale.integrantes,stale.updatedAt)).rejects.toThrow('VERSION_CONFLICT');expect(f.read('a').integrantes[0].edad).toBe(44);});
test('failed commit creates no partial memberships, profiles or changed records',async()=>{const f=fixture(),before=f.entries();f.fail();await expect(f.link()).rejects.toThrow('COMMIT_FAILED');expect(f.entries()).toEqual(before);});
test('destination permissions are required and denial leaves all data untouched',async()=>{const f=fixture(),before=f.entries();f.authorize.mockImplementation(async r=>({allowed:r.projectId!=='q',projectId:r.projectId,actor:{institutionalUserId:'synthetic-analyst',username:'Fixture',role:'ADMIN'}}));await expect(f.link()).rejects.toThrow('MEMBER_LINK_DENIED');expect(f.entries()).toEqual(before);});
test.each(['stale','archived','collision','bad-role','duplicate','forged'])('rejects %s link without data loss',async mode=>{
 const f=fixture(),m=f.read('a').integrantes[0];let request:any={gangId:'b',rol:'Observador',expectedUpdatedAt:20},extra:any={};
 if(mode==='stale')request.expectedUpdatedAt=19;if(mode==='archived')f.seed('projects/q',{estado:'ARCHIVADO'});if(mode==='collision')f.seed('pandillas/b',{...f.read('b'),integrantes:[m]});if(mode==='bad-role')request.rol=' ';if(mode==='forged')extra={sharedProfileId:'forged',sharedProfileVersion:1};
 const before=f.entries();await expect(f.save('a',[{...m,...extra,previousMemberFingerprint:await legacyMemberFingerprint(m),requestedGangMemberships:mode==='duplicate'?[request,request]:[request]}])).rejects.toThrow(/MEMBER_LINK_/);expect(f.entries()).toEqual(before);
});
test('shared membership cannot be silently removed by a legacy whole-gang replacement',async()=>{const f=fixture();await f.link();const before=f.entries();await expect(f.save('a',[])).rejects.toThrow('MEMBER_LINK_REMOVAL_BLOCKED');expect(f.entries()).toEqual(before);});
test('new capture can be linked without modifying historical members',async()=>{const f=fixture(),old=f.read('a').integrantes[0];await f.save('a',[old,{nombre:'New synthetic',alias:'New',rol:'Integrante',newMemberRecord:true,requestedGangMemberships:[{gangId:'c',rol:'Enlace',expectedUpdatedAt:30}]}]);expect(f.read('a').integrantes[0]).toEqual(old);expect(f.read('c').integrantes[0].memberRecordId).toBeTruthy();});

test('a further link added from a destination retains the shared identity and every previous role',async()=>{const f=fixture();await f.link();f.seed('projects/t',{});f.seed('pandillas/d',{projectId:'t',nombre:'Synthetic D',updatedAt:40,integrantes:[]});const old=f.read('c').integrantes[0];await f.save('c',[{...old,previousMemberFingerprint:await legacyMemberFingerprint(old),requestedGangMemberships:[{gangId:'d',rol:'Consultado',expectedUpdatedAt:40}]}]);for(const [id,index]of [['a',0],['b',1],['c',0],['d',0]] as const){expect(f.read(id).integrantes[index].sharedProfileId).toBe(old.sharedProfileId);expect(f.read(id).integrantes[index].gangMemberships).toHaveLength(4);}expect(f.read('a').integrantes[0].rol).toBe('Líder');});
test('several profiles linked to one target are retained within a single transaction',async()=>{const f=fixture(),old=f.read('a').integrantes[0],request={gangId:'c',rol:'Enlace',expectedUpdatedAt:30};await f.save('a',[{...old,previousMemberFingerprint:await legacyMemberFingerprint(old),requestedGangMemberships:[request]},{nombre:'Second synthetic',alias:'Second',rol:'Otro',newMemberRecord:true,requestedGangMemberships:[request]}]);expect(f.read('c').integrantes).toHaveLength(2);expect(new Set(f.read('c').integrantes.map((m:any)=>m.sharedProfileId)).size).toBe(2);});
test('reviewed documentary identities follow edits from another gang without moving their evidence',async()=>{
 const f=fixture(),member=f.read('a').integrantes[0];
 f.seed('projects/p/pandillasMemberIdentities/identity',{id:'identity',projectId:'p',gangId:'a',legacyMemberName:member.nombre,legacyMemberFingerprint:await legacyMemberFingerprint(member),status:'ACTIVE',version:1});
 const association={id:'association',projectId:'p',gangId:'a',documentId:'doc',status:'ACTIVE',reviewedBy:'Original reviewer'};f.seed('projects/p/pandillasPhotoAssociations/association',association);
 await f.link();const first=f.entries().find(([path]:any)=>path==='projects/p/pandillasMemberIdentities/identity')[1];expect(first.legacyMemberFingerprint).toBe(await legacyMemberFingerprint(f.read('a').integrantes[0]));
 const old=f.read('c').integrantes[0];await f.save('c',[{...old,nombre:'Changed synthetic name',previousMemberFingerprint:await legacyMemberFingerprint(old)}]);
 const identity=f.entries().find(([path]:any)=>path==='projects/p/pandillasMemberIdentities/identity')[1];expect(identity).toMatchObject({gangId:'a',projectId:'p',legacyMemberName:'Changed synthetic name',version:3});expect(identity.legacyMemberFingerprint).toBe(await legacyMemberFingerprint(f.read('a').integrantes[0]));expect(f.entries().find(([path]:any)=>path==='projects/p/pandillasPhotoAssociations/association')[1]).toEqual(association);
});
test('an update denied in an already linked gang cannot partially update the source',async()=>{const f=fixture();await f.link();const before=f.entries(),old=f.read('c').integrantes[0];f.authorize.mockImplementation(async r=>({allowed:r.projectId!=='p',projectId:r.projectId,actor:{institutionalUserId:'synthetic-analyst',username:'Fixture',role:'ADMIN'}}));await expect(f.save('c',[{...old,edad:77,previousMemberFingerprint:await legacyMemberFingerprint(old)}])).rejects.toThrow('MEMBER_LINK_DENIED');expect(f.entries()).toEqual(before);});

test('existing photos, new uploads from another gang and removal use the same gallery',async()=>{
 const f=fixture(),bucket=evidenceBucketFixture(),gallery=createGangGalleryService({database:()=>f.db,bucket:()=>bucket.bucket,authorize:f.authorize}),key=await memberGalleryKey(f.read('a').integrantes[0]),bytes=createCanvas(2,2).toBuffer('image/png');
 const photo=await gallery.ingest('s',{gangId:'a',kind:'MEMBER_FRONT',memberKey:key,name:'original.png',bytes});
 await f.link();for(const id of ['a','b','c']){const rows=await gallery.list('s',id,'MEMBER_FRONT',key);expect(rows.map(row=>row.id)).toEqual([photo.id]);expect((await gallery.image('s',id,photo.id)).bytes).toEqual(bytes);expect(await gallery.fronts('s',id)).toHaveLength(1);}
 const file=await gallery.ingest('s',{gangId:'b',kind:'MEMBER_FILE',memberKey:key,name:'context.txt',bytes:Buffer.from('Synthetic shared file'),fileDetails:{contentCategory:'TEXT',context:'Synthetic documentary context'}});
 expect(await gallery.list('s','c','MEMBER_FILE',key)).toHaveLength(1);expect((await gallery.image('s','c',file.id)).bytes.toString()).toBe('Synthetic shared file');
 await gallery.remove('s','c',file.id);expect(await gallery.list('s','a','MEMBER_FILE',key)).toHaveLength(0);
});

test('reviewed original photos resolve from linked gangs and remain verified after a rename',async()=>{
 const f=fixture(),member=f.read('a').integrantes[0],bytes=createCanvas(2,2).toBuffer('image/png'),sha=createHash('sha256').update(bytes).digest('hex'),file={sha256:sha,mimeType:'image/png',size:bytes.length,width:2,height:2},original={...file,storagePath:photoStoragePath({projectId:'p',assetId:'doc',sha256:sha,ext:'png'})},derived={...file,recipeVersion:'recipe',storagePath:photoStoragePath({projectId:'p',assetId:'doc',sha256:sha,ext:'png',recipeVersion:'recipe'})};
 const actor={institutionalUserId:'synthetic-reviewer',username:'Fixture'};
 f.seed('projects/p/pandillasMemberIdentities/identity',{id:'identity',projectId:'p',gangId:'a',legacyMemberName:member.nombre,legacyMemberFingerprint:await legacyMemberFingerprint(member),status:'ACTIVE',version:1});
 f.seed('projects/p/pandillasPhotoAssociations/association',{id:'association',projectId:'p',gangId:'a',memberIdentityId:'identity',documentId:'doc',sourcePage:1,sourceImageId:'image',status:'ACTIVE',associationLevel:'EXACT',imageType:'MEMBER_PRIMARY_PHOTO',reviewedBy:actor,reviewedAt:1,version:1});
 const selection=primarySelectionId('a','identity');f.seed('projects/p/pandillasPrimarySelections/'+selection,{id:selection,projectId:'p',gangId:'a',memberIdentityId:'identity',associationId:'association',status:'PRIMARY',version:1});
 f.seed('projects/p/documents/doc',{id:'doc',projectId:'p',expedienteId:'p',photoAsset:{id:'doc',projectId:'p',sourceDocumentId:'source',sourceDocumentSha256:sha,sourcePage:1,sourceImageId:'image',original,derived,status:'ACTIVE',version:1},multimodalEvidence:{documentId:'doc',expedienteId:'p',humanValidationStatus:'APPROVED',forensicIntegrity:{rawSha256:sha,hashStatus:'REAL_FILE_HASH'}}});
 const bucket:any={file:(path:string)=>{if(path!==derived.storagePath)throw Error('WRONG_CUSTODY');return {getMetadata:async()=>[{contentType:'image/png',generation:'1',size:String(bytes.length)}],download:async()=>[bytes],getSignedUrl:async()=>['https://storage.googleapis.com/synthetic-only/image']};}};
 await f.link();
 for(const id of ['a','b','c']){const result=await resolveGangPrimaryPhotoUrls('s',{projectId:f.read(id).projectId,gangId:id},{database:()=>f.db,authorize:f.authorize,bucket:()=>bucket});const row=result.items.find(row=>row.primaryPhoto);expect({gang:id,hash:row?.primaryPhoto?.derivedSha256}).toEqual({gang:id,hash:sha});}
 const old=f.read('c').integrantes[0];await f.save('c',[{...old,nombre:'New synthetic label',previousMemberFingerprint:await legacyMemberFingerprint(old)}]);
 const result=await resolveGangPrimaryPhotoUrls('s',{projectId:'q',gangId:'b'},{database:()=>f.db,authorize:f.authorize,bucket:()=>bucket});expect(result.items.find(row=>row.primaryPhoto)?.primaryPhoto?.derivedSha256).toBe(sha);
});

test('an analyst-selected historical homonym is reused atomically, retaining its original role and all data',async()=>{
 const f=fixture(),old=f.read('a').integrantes[0],source={sourceGangId:'a',expectedSourceVersion:10,memberFingerprint:await legacyMemberFingerprint(old)},draft={...selectedExistingMemberDraft(old,source),rol:'Nuevo rol C',newMemberRecord:true};
 const saved=await f.save('c',[draft]),a=f.read('a').integrantes[0],c=saved.integrantes[0];
 expect(f.read('a').integrantes).toHaveLength(1);expect(a.sharedProfileId).toBe(c.sharedProfileId);expect(a.memberRecordId).toBe(c.memberRecordId);expect(a.rol).toBe('Líder');expect(c.rol).toBe('Nuevo rol C');expect(c.historicalBlock).toEqual({original:true});expect(c.requestedExistingMember).toBeUndefined();expect(c.newMemberRecord).toBeUndefined();expect(memberSaveReadbackMatches([draft as any],saved.integrantes)).toBe(true);
 const edited={...c,edad:41,previousMemberFingerprint:await legacyMemberFingerprint(c)};await f.save('c',[edited]);expect(f.read('a').integrantes[0].edad).toBe(41);
});
test('selecting an already shared homonym retains every previous membership and one canonical profile',async()=>{
 const f=fixture();await f.link();f.seed('projects/t',{});f.seed('pandillas/d',{projectId:'t',nombre:'Synthetic D',updatedAt:40,integrantes:[]});const old=f.read('b').integrantes[1],source={sourceGangId:'b',expectedSourceVersion:f.read('b').updatedAt,memberFingerprint:await legacyMemberFingerprint(old)};
 await f.save('d',[{...selectedExistingMemberDraft(old,source),rol:'Nuevo D',newMemberRecord:true}]);
 for(const [id,index,role]of [['a',0,'Líder'],['b',1,'Observador'],['c',0,'Enlace'],['d',0,'Nuevo D']] as const){expect(f.read(id).integrantes[index]).toMatchObject({sharedProfileId:old.sharedProfileId,sharedProfileVersion:2,rol:role});expect(f.read(id).integrantes[index].gangMemberships).toHaveLength(4);}
 expect(f.entries().filter(([path]:any)=>path.startsWith('pandillasSharedMembers/'))).toHaveLength(1);
});
test('a same-name person explicitly captured as distinct is not automatically merged',async()=>{
 const f=fixture(),old=f.read('a').integrantes[0];await f.save('c',[{nombre:old.nombre,alias:old.alias,rol:'Integrante',newMemberRecord:true}]);expect(f.read('a').integrantes[0]).toEqual(old);expect(f.read('c').integrantes[0].sharedProfileId).toBeUndefined();
});
test.each(['source-version','fingerprint','denied','already-linked','missing-role','forged-id','failed-commit'])('homonym reuse rejects %s without partial data changes',async mode=>{
 const f=fixture();if(mode==='already-linked')await f.link();const old=f.read('a').integrantes[0],source={sourceGangId:'a',expectedSourceVersion:f.read('a').updatedAt,memberFingerprint:await legacyMemberFingerprint(old)};
 const draft:any={...selectedExistingMemberDraft(old,source),rol:'Nuevo C',newMemberRecord:true};
 if(mode==='source-version')draft.requestedExistingMember.expectedSourceVersion=9;if(mode==='fingerprint')draft.requestedExistingMember.memberFingerprint='f'.repeat(64);if(mode==='missing-role')draft.rol=' ';if(mode==='forged-id')draft.memberRecordId='forged';if(mode==='failed-commit')f.fail();
 if(mode==='denied')f.authorize.mockImplementation(async r=>({allowed:r.projectId!=='p',projectId:r.projectId,actor:{institutionalUserId:'synthetic-analyst',username:'Fixture',role:'ADMIN'}}));
 const before=f.entries();await expect(f.save('c',[...f.read('c').integrantes,draft])).rejects.toThrow(/MEMBER_LINK_|COMMIT_FAILED/);expect(f.entries()).toEqual(before);
});
test('selecting a historical homonym preserves its gallery and existing reviewed identity',async()=>{
 const f=fixture(),old=f.read('a').integrantes[0],source={sourceGangId:'a',expectedSourceVersion:10,memberFingerprint:await legacyMemberFingerprint(old)},key=await memberGalleryKey(old),bucket=evidenceBucketFixture(),gallery=createGangGalleryService({database:()=>f.db,bucket:()=>bucket.bucket,authorize:f.authorize}),bytes=createCanvas(2,2).toBuffer('image/png');
 const image=await gallery.ingest('s',{gangId:'a',kind:'MEMBER_FRONT',memberKey:key,name:'synthetic.png',bytes});
 f.seed('projects/p/pandillasMemberIdentities/identity',{id:'identity',projectId:'p',gangId:'a',legacyMemberName:old.nombre,legacyMemberFingerprint:source.memberFingerprint,status:'ACTIVE',version:1});
 await f.save('c',[{...selectedExistingMemberDraft(old,source),rol:'Nuevo C',newMemberRecord:true}]);
 expect((await gallery.list('s','c','MEMBER_FRONT',key)).map(row=>row.id)).toEqual([image.id]);expect((await gallery.image('s','c',image.id)).bytes).toEqual(bytes);
 const identity=f.entries().find(([path]:any)=>path==='projects/p/pandillasMemberIdentities/identity')[1];expect(identity.legacyMemberFingerprint).toBe(await legacyMemberFingerprint(f.read('a').integrantes[0]));expect(identity.version).toBe(2);
});
