jest.mock('server-only',()=>({}),{virtual:true});
jest.mock('../src/services/perfiladorMultimodalSweep',()=>({preparePerfiladorMultimodalSweep:jest.fn(),parsePerfiladorMultimodalResult:jest.fn()}));
import {prepareAutomaticPerfiladorProduct} from '../src/services/perfiladorAutomaticProductService';
import {preparePerfiladorMultimodalSweep,parsePerfiladorMultimodalResult} from '../src/services/perfiladorMultimodalSweep';
import {adminFixture} from './helpers/p8InstitutionalAdminFixture';
const id='00000000-0000-4000-8000-000000000001',root='projects/'+id;
function fixture(){
 const project={id,estado:'ABIERTO',album:[],documentGovernance:{module:'Per'},analystDraft:'conservar'},db=adminFixture({[root]:project}),files=new Map<string,Buffer>();
 const data={geographyId:'geo-qa',geointProduct:{objectiveAnswer:'Verificar el acceso documentado con los módulos disponibles.',relations:[],checks:[],limitations:['La fuente es una referencia documental; no acredita persistencia.']},operationalJudgment:{confidence:{level:'BAJO',reason:'Cobertura documental parcial.'},alternatives:[],sensitiveAssumption:'La ubicación requiere contraste.',actions:[]},sources:[{id:'R0',reference:'album:photo-qa'}]};
 (preparePerfiladorMultimodalSweep as jest.Mock).mockResolvedValue({prompt:'Contexto original completo',images:[],sources:[],outputSchema:{},automaticProduct:true});(parsePerfiladorMultimodalResult as jest.Mock).mockReturnValue({data});
 const context:any={inputFingerprint:'a'.repeat(64),sourceIds:['album:photo-qa'],payload:{allSavedSources:true},aliases:[{alias:'R0',sourceId:'album:photo-qa'}],aliasEvidence:[{alias:'R0',step:'album',path:'photos/photo-qa',kind:'PERSISTED_SOURCE',text:'contexto guardado'}]};
 const deps:any={database:()=>db.db,bucket:()=>({file:(path:string)=>({save:async(bytes:Buffer)=>{files.set(path,bytes);},getMetadata:async()=>[{size:files.get(path)!.length,generation:'1'}],download:async()=>[files.get(path)!]})}),authorize:jest.fn(async()=>({allowed:true,actor:{institutionalUserId:'test-qa'},project})),
  readiness:jest.fn(async()=>({steps:['geography','album','objective','scince','denue','multimodal','incidence','gangs','cifa','report'].map(step=>({step,pending:[],confirmed:true}))})),context:jest.fn(async(_id:string,expected?:string)=>{if(expected&&expected!==context.inputFingerprint)throw Error('FLOW_INPUTS_CHANGED');return context;}),tasking:jest.fn(async()=>({status:'CURRENT',current:{payload:{audience_destination:{unit:'Unidad de prevención'}}}})),checkImages:jest.fn(async()=>{}),readImage:jest.fn(),generate:jest.fn(async()=>({text:'{}',provider:'TEST_ONLY',model:'TEST_ONLY',providerAttempts:[{},{}],groundingReview:{status:'COMPLETED'}})),now:()=>Date.parse('2026-12-28T18:00:00Z')};
 return {project,db,files,context,deps};
}
test('completed modules generate one automatic product for PDF and Word, without a second plan or human acceptance',async()=>{
 const f=fixture(),first=await prepareAutomaticPerfiladorProduct(id,'TEST_ONLY_SESSION',f.project,f.deps),second=await prepareAutomaticPerfiladorProduct(id,'TEST_ONLY_SESSION',f.project,f.deps);
 expect(first!.state).toBe('GENERATED');expect(second!.binding).toEqual(first!.binding);expect(f.deps.generate).toHaveBeenCalledTimes(1);expect(f.deps.generate.mock.calls[0][2].automaticProduct).toBe(true);
 expect(first!.machineProcessing).toMatchObject({humanAssessmentCreated:false,humanAcceptanceCreated:false,certified:false,published:false});expect(JSON.stringify(first)).not.toContain('acceptedBy');
 expect(f.db.get(root)).toEqual(f.project);expect(f.db.entries().some(([p])=>p.includes('intelligence_cycle'))).toBe(false);
});
test('an incomplete module produces precise fields before any model or source write',async()=>{
 const f=fixture();f.deps.readiness.mockResolvedValue({steps:[{step:'objective',pending:['Guarda el objetivo del estudio.'],confirmed:false}]});
 await expect(prepareAutomaticPerfiladorProduct(id,'TEST_ONLY_SESSION',f.project,f.deps)).rejects.toMatchObject({code:'AUTOMATIC_PRODUCT_MODULES_INCOMPLETE',fields:expect.arrayContaining([{field:'report-readiness-hypothesis',code:'MODULE_INCOMPLETE',message:'Guarda el objetivo del estudio.'}])});
 expect(f.deps.generate).not.toHaveBeenCalled();expect(f.db.entries()).toEqual([[root,f.project]]);
});

test('a source preparation failure retains its original error and identifies the failing phase without writes',async()=>{
 const f=fixture(),error=Error('FLOW_CONTEXT_CAPACITY');f.deps.context.mockRejectedValue(error);
 await expect(prepareAutomaticPerfiladorProduct(id,'TEST_ONLY_SESSION',f.project,f.deps)).rejects.toMatchObject({message:'FLOW_CONTEXT_CAPACITY',automaticProductStage:'SAVED_SOURCE_CONTEXT'});
 expect(f.deps.generate).not.toHaveBeenCalled();expect(f.db.entries()).toEqual([[root,f.project]]);
});

test('a failed machine proposal is retained in a private immutable audit without entering the report or changing the case',async()=>{
 const f=fixture();f.deps.generate.mockRejectedValue(Object.assign(Error('MULTIMODAL_REVIEW_INPUT_CAPACITY'),{generationAudit:{initialDraft:'Propuesta privada no validada',feedback:[{field:'geointProduct.objectiveAnswer'}]}}));
 await expect(prepareAutomaticPerfiladorProduct(id,'TEST_ONLY_SESSION',f.project,f.deps)).rejects.toThrow('MULTIMODAL_REVIEW_INPUT_CAPACITY');
 const attempts=f.db.entries().filter(([path])=>path.includes('/generation_attempts/'));expect(attempts).toHaveLength(1);expect(attempts[0][1]).toMatchObject({status:'FAILED',inputFingerprint:'a'.repeat(64)});
 const archive=f.files.get((attempts[0][1] as any).storagePath)!;expect(JSON.parse(require('node:zlib').gunzipSync(archive).toString()).generationAudit.initialDraft).toBe('Propuesta privada no validada');expect(f.db.get(root)).toEqual(f.project);
});
test('a source change keeps the previous product and requires a new source-bound result',async()=>{
 const f=fixture(),first=await prepareAutomaticPerfiladorProduct(id,'TEST_ONLY_SESSION',f.project,f.deps);f.context.inputFingerprint='b'.repeat(64);const second=await prepareAutomaticPerfiladorProduct(id,'TEST_ONLY_SESSION',f.project,f.deps);
 expect(second!.binding.productId).not.toBe(first!.binding.productId);expect(f.files.size).toBe(2);expect(f.deps.generate).toHaveBeenCalledTimes(2);expect(f.db.get(root)).toEqual(f.project);
});
test('all current images use their original collection, including independent documentary images',async()=>{
 const f=fixture();(f.project as any).serverDocumentaryInventory=[{sourceId:'geography',kind:'IMAGE',collection:'photos',historical:false},{sourceId:'independent',kind:'IMAGE',collection:'documents',historical:false},{sourceId:'legacy',kind:'IMAGE',collection:'photos',historical:true}];f.deps.readImage.mockImplementation(async(_id:string,imageId:string,collection:string)=>({binding:{id:imageId,collection},imageBase64:'TEST_ONLY',imageMimeType:'image/jpeg',sourceMetadata:{}}));
 const value=await prepareAutomaticPerfiladorProduct(id,'TEST_ONLY_SESSION',f.project,f.deps);expect(f.deps.readImage.mock.calls).toEqual([[id,'geography','photos'],[id,'independent','documents']]);expect(value!.imageBindings).toHaveLength(2);expect((f.project as any).serverDocumentaryInventory).toHaveLength(3);
});
test('a read or historical decision does not fund a new AI request',async()=>{
 const f=fixture();expect(await prepareAutomaticPerfiladorProduct(id,'TEST_ONLY_SESSION',f.project,{...f.deps,allowGenerate:false})).toBeNull();expect(f.deps.generate).not.toHaveBeenCalled();expect(f.db.entries()).toEqual([[root,f.project]]);
});
test('an unavailable registered native source blocks processing with a precise field',async()=>{
 const f=fixture();f.context.sourceStatuses={wa5:'UNAVAILABLE'};
 await expect(prepareAutomaticPerfiladorProduct(id,'TEST_ONLY_SESSION',f.project,f.deps)).rejects.toMatchObject({fields:expect.arrayContaining([expect.objectContaining({field:'perfilador-step-cifa',code:'NATIVE_SOURCE_UNAVAILABLE'})])});expect(f.deps.generate).not.toHaveBeenCalled();expect(f.db.get(root)).toEqual(f.project);
});
test('an available dated Pandillas snapshot needs no second confirmation and carries an explicit source disclosure',async()=>{
 const f=fixture();f.context.sourceStatuses={gangs:'PERSISTED_CAPTURE_SNAPSHOT'};f.context.aliasEvidence.push({alias:'R1',step:'gangs',path:'perfiladorPandillasCross',kind:'PERSISTED_SOURCE',text:'Consulta documental guardada con recibo íntegro.'});f.context.aliases.push({alias:'R1',sourceId:'gangs:captured'});f.context.sourceIds.push('gangs:captured');f.deps.readiness.mockResolvedValue({steps:['geography','album','objective','scince','denue','multimodal','incidence','gangs','cifa','report'].map(step=>({step,pending:[],confirmed:step!=='gangs'}))});const value=await prepareAutomaticPerfiladorProduct(id,'TEST_ONLY_SESSION',f.project,f.deps);expect(value!.data.serverSourceDisclosures.join(' ')).toContain('impiden atribuirle actualidad');expect(value!.machineProcessing.humanAcceptanceCreated).toBe(false);expect(f.db.get(root)).toEqual(f.project);
});
test('concurrent requests cannot both fund the same product',async()=>{
 const f=fixture();let ready!:()=>void,finish!:(v:any)=>void;const started=new Promise<void>(r=>ready=r),result=new Promise(r=>finish=r);f.deps.generate.mockImplementation(async()=>{ready();return result;});
 const first=prepareAutomaticPerfiladorProduct(id,'TEST_ONLY_SESSION',f.project,f.deps);await started;
 await expect(prepareAutomaticPerfiladorProduct(id,'TEST_ONLY_SESSION',f.project,f.deps)).rejects.toMatchObject({code:'AUTOMATIC_PRODUCT_IN_PROGRESS'});finish({text:'{}',provider:'TEST_ONLY',model:'TEST_ONLY',providerAttempts:[{},{}],groundingReview:{status:'COMPLETED'}});await first;expect(f.deps.generate).toHaveBeenCalledTimes(1);
});
test('revocation during processing prevents storing a generated result',async()=>{
 const f=fixture();f.deps.generate.mockImplementation(async()=>{f.deps.authorize.mockResolvedValue({allowed:false});return {text:'{}',provider:'TEST_ONLY',model:'TEST_ONLY',providerAttempts:[{},{}],groundingReview:{status:'COMPLETED'}};});
 await expect(prepareAutomaticPerfiladorProduct(id,'TEST_ONLY_SESSION',f.project,f.deps)).rejects.toThrow('AUTOMATIC_PRODUCT_ACCESS_DENIED');expect(f.files.size).toBe(0);expect(f.db.get(root)).toEqual(f.project);expect(f.db.entries().filter(([p])=>p.includes('/automatic_report_products/')).every(([,v])=>v.status==='FAILED')).toBe(true);
});

test('repeated transport checks reauthorize while full sources and images are checked at phase boundaries',async()=>{
 const f=fixture();f.deps.generate.mockImplementation(async(_parts:any,_prepared:any,options:any)=>{for(let i=0;i<6;i++)await options.checkpoint();await options.sourceCheckpoint();return {text:'{}',provider:'TEST_ONLY',model:'TEST_ONLY',providerAttempts:[{},{}],groundingReview:{status:'COMPLETED'}};});
 const value=await prepareAutomaticPerfiladorProduct(id,'TEST_ONLY_SESSION',f.project,f.deps);
 expect(value!.state).toBe('GENERATED');expect(f.deps.context).toHaveBeenCalledTimes(5);expect(f.deps.checkImages).toHaveBeenCalledTimes(4);expect(f.deps.authorize).toHaveBeenCalledTimes(11);expect(f.db.get(root)).toEqual(f.project);
});
test('a source change at the boundary between drafts prevents a generated product',async()=>{
 const f=fixture();f.deps.generate.mockImplementation(async(_parts:any,_prepared:any,options:any)=>{f.deps.context.mockRejectedValue(Error('FLOW_INPUTS_CHANGED'));await options.sourceCheckpoint();throw Error('UNREACHABLE');});
 await expect(prepareAutomaticPerfiladorProduct(id,'TEST_ONLY_SESSION',f.project,f.deps)).rejects.toThrow('FLOW_INPUTS_CHANGED');expect(f.files.size).toBe(0);expect(f.db.get(root)).toEqual(f.project);
});
test('revocation in a transport callback stops the same native request without storing a product',async()=>{
 const f=fixture();f.deps.generate.mockImplementation(async(_parts:any,_prepared:any,options:any)=>{f.deps.authorize.mockResolvedValue({allowed:false});await options.checkpoint();throw Error('UNREACHABLE');});
 await expect(prepareAutomaticPerfiladorProduct(id,'TEST_ONLY_SESSION',f.project,f.deps)).rejects.toThrow('AUTOMATIC_PRODUCT_ACCESS_DENIED');expect(f.files.size).toBe(0);expect(f.db.get(root)).toEqual(f.project);
});

test('a deadline failure retains a precise timeout category without becoming a generated product',async()=>{
 const f=fixture();f.deps.generate.mockRejectedValue(new DOMException('The operation timed out.','TimeoutError'));
 await expect(prepareAutomaticPerfiladorProduct(id,'TEST_ONLY_SESSION',f.project,f.deps)).rejects.toMatchObject({name:'TimeoutError'});
 const heads=f.db.entries().filter(([path])=>path.includes('/automatic_report_products/'));expect(heads).toHaveLength(1);expect(heads[0][1]).toMatchObject({status:'FAILED',errorCode:'AUTOMATIC_PRODUCT_TIMEOUT'});expect(f.files.size).toBe(0);expect(f.db.get(root)).toEqual(f.project);
});
