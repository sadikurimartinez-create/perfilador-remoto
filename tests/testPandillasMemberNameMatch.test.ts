import {capturedGangRole} from '@/modules/pandillas/sharedMemberModel';
jest.mock('server-only',()=>({}),{virtual:true});
jest.mock('@/lib/firebaseAdmin',()=>({getInstitutionalAdminDb:()=>{throw Error('LIVE_FORBIDDEN');},getInstitutionalAdminBucket:()=>{throw Error('LIVE_FORBIDDEN');}}));
import {findMemberNameMatches,memberNameSimilarity,selectedExistingMemberDraft} from '@/modules/pandillas/pandillasMemberNameMatch';
import {createMemberMatchReadService} from '@/services/pandillasMemberMatchReadService';
import {legacyMemberFingerprint} from '@/modules/pandillas/photo-evidence/identity';
import type {GangEntity} from '@/modules/pandillas/pandillas.mapper';
const gangs:GangEntity[]=[{id:'a',projectId:'p',nombre:'Synthetic A',updatedAt:10,integrantes:[{nombre:'José Antonio Pérez Martínez',alias:'Pepe',rol:'Líder',edad:30}]},{id:'b',projectId:'q',nombre:'Synthetic B',updatedAt:20,integrantes:[]},{id:'c',projectId:'r',nombre:'Synthetic C',updatedAt:30,integrantes:[{nombre:'Jose Antonio Perez Martines',alias:'Similar',rol:'Enlace'}]}] as GangEntity[];

test.each(['jose antonio perez martinez','José Antonio Pérez','Perez Martinez Jose Antonio','jose antonio peres martines','Jose Ant'])('retrieves approximate name %s without asserting identity',async name=>{
 const rows=await findMemberNameMatches(gangs,name,'b');expect(rows.some(row=>row.source.sourceGangId==='a')).toBe(true);expect(rows.every(row=>row.alreadyInCurrentGang===false)).toBe(true);
});
test('unrelated and too-short names do not match; alias is a possible match',async()=>{expect(await findMemberNameMatches(gangs,'XYZ Anonymous','b')).toEqual([]);expect(memberNameSimilarity('Jo','Jose')).toBe(0);expect((await findMemberNameMatches(gangs,'Pepe','b'))[0].nombre).toContain('José');});
test('an existing shared identity is grouped once with all recorded roles',async()=>{
 const member={...gangs[0].integrantes[0],sharedProfileId:'shared-profile'};const catalog=[{...gangs[0],integrantes:[member]},{...gangs[1],integrantes:[{...member,rol:'Observador'}]}];
 const rows=await findMemberNameMatches(catalog,'Jose Perez','b');expect(rows).toHaveLength(1);expect(rows[0].memberships.map(row=>row.rol)).toEqual(['Líder','Observador']);expect(rows[0].alreadyInCurrentGang).toBe(true);
});
test('different homonyms remain separate suggestions and search never mutates their records',async()=>{const before=JSON.stringify(gangs),rows=await findMemberNameMatches(gangs,'Jose Antonio Perez','b');expect(rows).toHaveLength(2);expect(new Set(rows.map(row=>row.key)).size).toBe(2);expect(JSON.stringify(gangs)).toBe(before);});
test('read service searches only its authorized catalog and retrieves a versioned selection',async()=>{
 const list=jest.fn(async()=>gangs),photo=jest.fn(async()=>'/api/pandillas/gallery-image?synthetic-only'),service=createMemberMatchReadService({list,photo});
 const result=await service.read('s',{action:'SEARCH',currentGangId:'b',name:'Jose Perez'}),source=result.matches!.find(row=>row.source.sourceGangId==='a')!.source;
 const selected=await service.read('s',{action:'SOURCE',source});expect(selected.member?.nombre).toContain('José');
 expect(await service.read('s',{action:'PHOTO',source})).toEqual({url:'/api/pandillas/gallery-image?synthetic-only'});expect(photo).toHaveBeenCalledWith('s',gangs[0],gangs[0].integrantes[0]);
 await expect(service.read('s',{action:'SOURCE',source:{...source,sourceGangId:'outside'}})).rejects.toThrow('MEMBER_MATCH_DENIED');
 await expect(service.read('s',{action:'SEARCH',name:'Jose',currentGangId:'outside'})).rejects.toThrow('MEMBER_MATCH_DENIED');
});
test('changed source version or fingerprint cannot be selected',async()=>{const source={sourceGangId:'a',expectedSourceVersion:10,memberFingerprint:await legacyMemberFingerprint(gangs[0].integrantes[0])},service=createMemberMatchReadService({list:async()=>gangs});for(const changed of [{...source,expectedSourceVersion:9},{...source,memberFingerprint:'f'.repeat(64)}])await expect(service.read('s',{action:'SOURCE',source:changed})).rejects.toThrow('MEMBER_MATCH_CHANGED');});
test.each([{action:'SEARCH',currentGangId:'b',name:'x'},{action:'SEARCH',currentGangId:'b',name:'a'.repeat(121)},{action:'SEARCH',currentGangId:'b',name:'Jose',arbitrary:true},{action:'SOURCE',source:{}}])('malformed request is rejected before catalog read: %p',async input=>{const list=jest.fn(async()=>gangs);await expect(createMemberMatchReadService({list}).read('s',input)).rejects.toThrow('MEMBER_MATCH_INVALID');expect(list).not.toHaveBeenCalled();});
test('selection copies data into a draft but never carries client-controlled identity or source role',async()=>{const source={sourceGangId:'a',expectedSourceVersion:10,memberFingerprint:await legacyMemberFingerprint(gangs[0].integrantes[0])},member={...gangs[0].integrantes[0],sharedProfileId:'server-only',memberRecordId:'server-only',galleryIdentityKey:'a'.repeat(64),sharedProfileVersion:3};const draft=selectedExistingMemberDraft(member,source);expect(draft).toMatchObject({nombre:member.nombre,edad:30,rol:'',estatusPandilla:'Otro',requestedExistingMember:source});expect(draft.sharedProfileId).toBeUndefined();expect(draft.memberRecordId).toBeUndefined();expect(draft.galleryIdentityKey).toBeUndefined();});

test.each([[{estatusPandilla:'Líder'},'Líder'],[{estatusPandilla:'Otro',rol:'Enlace'},'Enlace'],[{rol:'Rol histórico'},'Rol histórico'],[{},'']])('fixed hierarchy or custom role can be validated without a hidden field: %p',(member,expected)=>{expect(capturedGangRole(member as any)).toBe(expected);});

test('personal edits retain a historical role distinct from its hierarchy label',()=>{const baseline:any={nombre:'Synthetic',alias:'',rol:'Función histórica',estatusPandilla:'Líder'};expect(capturedGangRole({...baseline,edad:40},baseline)).toBe('Función histórica');});
test('an explicitly changed hierarchy captures its new role',()=>{const baseline:any={nombre:'Synthetic',alias:'',rol:'Función histórica',estatusPandilla:'Otro'};expect(capturedGangRole({...baseline,estatusPandilla:'Líder'},baseline)).toBe('Líder');});

test('source and photo resolution reject a record without a valid custody',async()=>{const member=gangs[0].integrantes[0],source={sourceGangId:'a',expectedSourceVersion:10,memberFingerprint:await legacyMemberFingerprint(member)},photo=jest.fn(async()=>null),service=createMemberMatchReadService({list:async()=>[{...gangs[0],projectId:undefined}],photo});await expect(service.read('s',{action:'PHOTO',source})).rejects.toThrow('MEMBER_MATCH_DENIED');expect(photo).not.toHaveBeenCalled();});
