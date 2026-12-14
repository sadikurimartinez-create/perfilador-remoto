jest.mock('server-only',()=>({}),{virtual:true});
jest.mock('@/lib/firebaseAdmin',()=>({getInstitutionalAdminDb:jest.fn(()=>{throw Error('LIVE_FORBIDDEN');})}));
jest.mock('@/lib/db',()=>({getPool:jest.fn(()=>{throw Error('LIVE_FORBIDDEN');})}));
import {Firestore} from 'firebase-admin/firestore';
import {runInNewContext} from 'node:vm';
import {gangEditorCapture,memberEditorCapture} from '@/modules/pandillas/pandillasEditorCapture';
import {mutateInstitutionalGang} from '@/services/institutionalGangBoundary';
import {legacyMemberFingerprint} from '@/modules/pandillas/photo-evidence/identity';
import type {GangEntity,GangMember} from '@/modules/pandillas/pandillas.mapper';
import {createManualMemberDomicile} from '@/modules/pandillas/manualMemberAddress';

const clone=<T,>(value:T):T=>JSON.parse(JSON.stringify(value));
const member:GangMember={nombre:'Synthetic member',alias:'Fixture',rol:'Integrante',edad:'20',sexo:'Masculino',estatusPandilla:'Integrante',memberRecordId:'existing-member',galleryIdentityKey:'a'.repeat(64)};
const gang:GangEntity={id:'synthetic-gang',projectId:'synthetic-custody',nombre:'Synthetic gang',zonaInfluencia:'Synthetic area',integrantes:[member],updatedAt:20,createdAt:10,createdBy:'Original',
 antagonicas:['Preserved rival'],poligono:[{lat:21.8,lng:-102.3}],grafitiInfo:{texto:'Preserved context'},resumenInteligencia:'Reviewed manual summary',
 relaciones:[],geometrias:[],cronologiaEventos:[],imagenesGrafiti:[],archivosAnexos:[]} as GangEntity;
const inspector=new Firestore({projectId:'synthetic-pandillas-local-test'});
function memory(){
 const records=new Map<string,any>([['projects/synthetic-custody',{}],['pandillas/synthetic-gang',clone(gang)]]);
 const ref=(path:string)=>({path,id:path.split('/').pop()});
 const db:any={doc:ref,collection:(path:string)=>({where:()=>({limit:()=>({queryPath:path})})}),runTransaction:async(work:any)=>{
  const staged=new Map(records);let written=false;
  await work({get:async(r:any)=>{if(written)throw Error('READ_AFTER_WRITE');if(r.queryPath)return {docs:[]};return {exists:staged.has(r.path),data:()=>clone(staged.get(r.path))};},
   set:(r:any,value:any)=>{written=true;inspector.batch().set(inspector.doc(r.path),value);staged.set(r.path,clone(value));},
   create:(r:any,value:any)=>{written=true;inspector.batch().create(inspector.doc(r.path),value);staged.set(r.path,clone(value));},
   update:(r:any,value:any)=>{written=true;inspector.batch().update(inspector.doc(r.path),value);staged.set(r.path,{...staged.get(r.path),...clone(value)});}});
  for(const [key,value]of staged)records.set(key,value);
 }};
 return {db,read:()=>records.get('pandillas/synthetic-gang')};
}
async function persist(proposed:GangEntity){
 const store=memory();
 await mutateInstitutionalGang('synthetic-session',{operation:'SAVE',projectId:gang.projectId,id:gang.id,data:proposed,options:{requireExisting:true,checkVersion:true,expectedUpdatedAt:20}},
  {database:()=>store.db,authorize:async input=>({allowed:true,actor:{institutionalUserId:'synthetic-user',username:'Fixture',role:'ADMIN'},projectId:input.projectId,action:input.action}) as any});
 return store.read() as GangEntity;
}
const memberEdits:Partial<GangMember>={nombre:'Edited name',alias:'Edited alias',rol:'Edited role',edad:'31',fechaNacimiento:'1995-01-01',sexo:'Femenino',estadoCivil:'Edited status',curp:'SYNTHETIC-CURP',domicilioConocido:'Synthetic edited street',telefono:'5550000000',
 antecedentes:'Edited history',señasParticulares:'Edited signs',detencionesPrevias:'Edited arrests',ingresosCentrosInternamiento:'Edited admissions',consumoDrogas:'Edited reported use',nivelViolencia:'Medio',riesgoCriminogeno:'Alto',cicatrices:'Edited scars',marcasDistintivas:'Edited marks',lugarTrabajo:'Edited workplace',actividadEconomica:'Edited activity',escuela:'Edited school',tatuajes:'Edited tattoos',complexion:'Edited build',estatura:'170',vestimentaUsual:'Edited clothing',telefonoRedes:'Edited contact',vehiculosAsociados:'Edited vehicle',estatusPandilla:'Exintegrante',fotografiaUrl:'https://example.invalid/existing-reference',georreferencia:{lat:21.9,lng:-102.3,status:'investigation',confidence:0}};
test.each(Object.entries(memberEdits))('member field %s survives the server write and reopening',async(key,value)=>{
 const previous=clone(member),draft=memberEditorCapture(previous,{[key]:value});
 const edited={...draft,previousMemberFingerprint:await legacyMemberFingerprint(previous)} as GangMember;
 const captured=gangEditorCapture(gang,{id:gang.id,projectId:gang.projectId,nombre:gang.nombre,zonaInfluencia:gang.zonaInfluencia,integrantes:[edited],resumenInteligencia:'Automatic replacement'} as GangEntity,null);
 const saved=await persist(captured);
 expect((saved.integrantes[0] as any)[key]).toEqual(value);expect(saved.integrantes[0].memberRecordId).toBe(member.memberRecordId);
 expect(saved).toMatchObject({antagonicas:gang.antagonicas,poligono:gang.poligono,grafitiInfo:gang.grafitiInfo,resumenInteligencia:gang.resumenInteligencia,createdAt:10,createdBy:'Original'});
});
test.each(['sexo','estatusPandilla'] as const)('an explicitly cleared %s does not revive the old value',async key=>{
 const edited={...memberEditorCapture(member,{[key]:undefined}),previousMemberFingerprint:await legacyMemberFingerprint(member)} as GangMember;
 const saved=await persist(gangEditorCapture(gang,{...gang,integrantes:[edited]},null));expect(saved.integrantes[0][key]).toBeUndefined();
});
test('a recorded zero age is retained',()=>expect(memberEditorCapture(member,{edad:0}).edad).toBe(0));
const gangEdits:Record<string,unknown>={nombre:'Edited gang',aliasConocidos:'Edited aliases',estatus:'En observación',zonaInfluencia:'Edited area',coloniasAsociadas:['Edited colony'],municipiosAsociados:['Edited municipality'],ilicitos:['Edited reported activity'],especificarOtroIlicito:'Edited other activity',drogasConsumidas:['Edited reported substance'],modusOperandi:'Edited description',simbolosIdentificacion:'Edited symbols',peligrosidad:'Medio',resumenInteligencia:'Edited reviewed summary',coordenadas:{lat:21.9,lng:-102.3},
 relaciones:[{tipo:'asociado',pandillaNombre:'Synthetic linked gang',tipoVinculo:'Synthetic link'}],geometrias:[{id:'synthetic-zone',nombre:'Edited zone',tipo:'buffer',radio:100,puntos:[{lat:21.9,lng:-102.3}]}],poligono:[{lat:21.91,lng:-102.31}],antagonicas:['Edited rival'],cronologiaEventos:[{id:'synthetic-event',fecha:'2026-01-01',titulo:'Edited event',descripcion:'Synthetic only',lugar:'Synthetic location',gravedad:'Baja',categoria:'otro'}],imagenesGrafiti:[{id:'synthetic-image',url:'https://example.invalid/existing-image',descripcion:'Edited caption',tipo:'Identidad'}],grafitiInfo:{texto:'Edited text',simbolos:'Edited symbols',patrones:'Edited pattern'},archivosAnexos:[{id:'synthetic-file',nombre:'Edited name',contexto:'Edited context'}]};
test.each(Object.entries(gangEdits))('gang section field %s survives the server write and reopening',async(key,value)=>{
 const draft={...gang,[key]:value} as GangEntity;
 const captured=gangEditorCapture(gang,draft,draft);const saved=await persist(captured);
 expect((saved as any)[key]).toEqual(value);expect(saved.integrantes).toEqual(gang.integrantes);
});
test('reservation and priority metadata survive',async()=>{
 const edited={...memberEditorCapture(member,{blancoPrioritario:true,motivoBlancoPrioritario:'Synthetic reason',otraClasificacionPrioritaria:'Synthetic class'}),previousMemberFingerprint:await legacyMemberFingerprint(member)} as GangMember;
 const saved=await persist(gangEditorCapture(gang,{...gang,informationReservation:{unverified:true,notes:'Synthetic caveat'},integrantes:[edited]},null));
 expect(saved.informationReservation).toEqual({unverified:true,notes:'Synthetic caveat'});expect(saved.integrantes[0]).toMatchObject({blancoPrioritario:true,motivoBlancoPrioritario:'Synthetic reason',otraClasificacionPrioritaria:'Synthetic class'});
});
test('capture cannot borrow metadata from another gang or custody',()=>{expect(()=>gangEditorCapture(gang,{...gang,id:'other'},null)).toThrow('EDITOR_IDENTITY_CHANGED');expect(()=>gangEditorCapture(gang,{...gang,projectId:'other'},null)).toThrow('EDITOR_IDENTITY_CHANGED');});
test('optional nested fields from a separate form realm are omitted before Firestore validation',async()=>{
 const proposed=runInNewContext('({...base,relaciones:[{tipo:"asociado",pandillaNombre:"Synthetic link",tipoVinculo:"Synthetic reason",fechaInicio:undefined,nivelSeveridad:undefined}],geometrias:[{id:"synthetic-zone",nombre:"Synthetic zone",tipo:"buffer",radio:100,puntos:[{lat:21.9,lng:-102.3,confidence:undefined}]}]})',{base:clone(gang)}) as GangEntity;
 const saved=await persist(proposed);
 expect(saved.relaciones?.[0]).toEqual({tipo:'asociado',pandillaNombre:'Synthetic link',tipoVinculo:'Synthetic reason'});
 expect(saved.geometrias?.[0].puntos[0]).toEqual({lat:21.9,lng:-102.3});
});
test('manual domicile, primary location and exact address survive reopening',async()=>{
 const address={id:'manual-primary',principal:true,...createManualMemberDomicile({municipality:'Aguascalientes',neighborhood:'Synthetic colony',street:'Synthetic street',exteriorNumber:'123'},{lat:21.9,lng:-102.3})};
 const edited={...memberEditorCapture(member,{domicilios:[address]}),previousMemberFingerprint:await legacyMemberFingerprint(member)} as GangMember;
 const saved=await persist(gangEditorCapture(gang,{...gang,integrantes:[edited]},null));
 expect(saved.integrantes[0].domicilios).toEqual([address]);expect(saved.integrantes[0].domicilioConocido).toBe(address.domicilio);expect(saved.integrantes[0].georreferencia).toEqual(address.georreferencia);
});
test('an INEGI domicile retains its reference and primary projection',async()=>{
 const address={id:'inegi-primary',principal:true,domicilio:'Synthetic referenced address',captureMode:'INEGI' as const,inegiReference:{source:'INEGI' as const,municipalityCode:'001',colonyCode:'0100100011234',localityCode:'0001',streetCode:'100'},georreferencia:{lat:21.9,lng:-102.3}};
 const edited={...memberEditorCapture(member,{domicilios:[address]}),previousMemberFingerprint:await legacyMemberFingerprint(member)} as GangMember;
 const saved=await persist(gangEditorCapture(gang,{...gang,integrantes:[edited]},null));expect(saved.integrantes[0].domicilios).toEqual([address]);expect(saved.integrantes[0].domicilioConocido).toBe(address.domicilio);
});
test('an undefined array entry remains invalid rather than silently removing a record',async()=>{
 await expect(persist({...gang,relaciones:[undefined]} as unknown as GangEntity)).rejects.toThrow();
});
