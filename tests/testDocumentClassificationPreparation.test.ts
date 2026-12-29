jest.mock('server-only',()=>({}),{virtual:true});
const mockGenerate=jest.fn(),mockBasis=jest.fn(),mockCurrent=jest.fn(),mockSource=jest.fn(),mockAccess=jest.fn();let mockDb:any;
jest.mock('../src/services/institutionalProjectAccessService',()=>({authorizeInstitutionalProjectAccess:(...args:any[])=>mockAccess(...args)}));
jest.mock('../src/lib/firebaseAdmin',()=>({getInstitutionalAdminDb:()=>mockDb}));
jest.mock('../src/services/perfiladorContextGeneration',()=>({generatePerfiladorContext:(...args:any[])=>mockGenerate(...args)}));
jest.mock('../src/services/perfiladorAiGovernance',()=>({policySourcesSha256:'synthetic-policy',PERFILADOR_AI_SYSTEM_INSTRUCTION:'Synthetic instruction'}));
jest.mock('../src/services/documentClassificationBasis',()=>({readClassificationSource:(...args:any[])=>mockSource(...args),classificationSourceFingerprint:()=> 'f'.repeat(64),buildClassificationBasis:(...args:any[])=>mockBasis(...args),assertClassificationBasisCurrent:(...args:any[])=>mockCurrent(...args)}));
import {proposeDocumentClassification,CLASSIFICATION_POLICY_SHA256} from '../src/services/documentClassificationService';
const input={projectId:'fixture',module:'Per' as const,sessionToken:'synthetic'};
const basis={text:'Synthetic complete document',sourceIds:['report:cover'],imageBindings:[],imageParts:[],limitations:[],coverage:{reportSections:1,annexSections:1}};
let records:Map<string,any>;
const run=()=>[...records.entries()].find(([key])=>key.startsWith('document_classification_runs/'))!;
beforeEach(()=>{records=new Map();const reference=(path:string):any=>({path,get:async()=>({exists:records.has(path),data:()=>records.get(path)}),create:async(value:any)=>{if(records.has(path))throw Error('ALREADY_EXISTS');records.set(path,structuredClone(value));}});
 mockDb={doc:reference,collection:(name:string)=>({where:(field:string,_op:string,value:any)=>({limit:(limit:number)=>({get:async()=>{const docs=[...records.entries()].filter(([path,data])=>path.startsWith(name+'/')&&data[field]===value).slice(0,limit).map(([,data])=>({data:()=>data}));return {docs,size:docs.length};}})})}),runTransaction:async(fn:any)=>fn({get:(ref:any)=>ref.get(),create:(ref:any,value:any)=>ref.create(value),update:(ref:any,value:any)=>records.set(ref.path,{...records.get(ref.path),...structuredClone(value)})})};
 mockGenerate.mockReset().mockResolvedValue({text:JSON.stringify({classification:'Confidencial',reason:'Contiene información personal para circulación institucional controlada.',sourceIds:['report:cover'],limitations:[]}),model:'synthetic',provider:'synthetic',governance:{},providerAttempts:[]});mockSource.mockReset().mockResolvedValue({projectId:'fixture',project:{name:'Synthetic case'},actor:{uid:'user:analyst'}});mockBasis.mockReset().mockResolvedValue(basis);mockCurrent.mockReset().mockResolvedValue(undefined);mockAccess.mockReset().mockResolvedValue({allowed:true,projectId:'fixture',actor:{institutionalUserId:'analyst'}});
});
test('repeated preparation failures consume zero AI attempts; a later successful preparation can proceed',async()=>{mockBasis.mockRejectedValue(Error('REPORT_MODELS_DOCUMENT_MODEL_FAILED'));for(let i=0;i<5;i++)await expect(proposeDocumentClassification(input)).rejects.toThrow('REPORT_MODELS_DOCUMENT_MODEL_FAILED');expect(run()[1]).toMatchObject({attempts:0,preparationAttempts:5,failurePhase:'PREPARATION'});expect(mockGenerate).not.toHaveBeenCalled();mockBasis.mockResolvedValue(basis);expect((await proposeDocumentClassification(input)).status).toBe('COMPLETED');expect(run()[1].attempts).toBe(1);expect(mockGenerate).toHaveBeenCalledTimes(1);expect([...records.values()].filter(row=>row.action==='CLASSIFICATION_MODEL_REQUEST_STARTED')).toHaveLength(1);});
test('a legacy preparation counter is reconciled without deleting audit records',async()=>{mockBasis.mockRejectedValueOnce(Error('REPORT_MODELS_DOCUMENT_MODEL_FAILED'));await expect(proposeDocumentClassification(input)).rejects.toThrow();const [path,row]=run(),oldKeys=[...records.keys()];records.set(path,{...row,budgetVersion:undefined,attempts:5,failurePhase:undefined,phase:undefined});expect((await proposeDocumentClassification(input)).status).toBe('COMPLETED');expect(run()[1].attempts).toBe(1);for(const key of oldKeys)expect(records.has(key)).toBe(true);});
test('real provider failures retain the retry budget and completed proposals remain cached',async()=>{mockGenerate.mockRejectedValue(Error('GOOGLE_AI_UNAVAILABLE'));for(let i=0;i<3;i++)await expect(proposeDocumentClassification({...input,retry:true})).rejects.toThrow('GOOGLE_AI_UNAVAILABLE');expect(run()[1].attempts).toBe(3);await expect(proposeDocumentClassification({...input,retry:true})).rejects.toThrow('CLASSIFICATION_RETRY_BUDGET');expect(mockGenerate).toHaveBeenCalledTimes(3);});
test('legacy prepared model requests are not refunded as document preparation failures',async()=>{mockBasis.mockRejectedValueOnce(Error('REPORT_MODELS_DOCUMENT_MODEL_FAILED'));await expect(proposeDocumentClassification(input)).rejects.toThrow();const [path,row]=run();records.set(path,{...row,budgetVersion:undefined,attempts:5,failurePhase:undefined});for(let i=0;i<3;i++)records.set('document_classification_inputs/legacy-'+i,{projectId:input.projectId,module:input.module,actorId:'analyst',inputFingerprint:row.inputFingerprint,policySha256:CLASSIFICATION_POLICY_SHA256,createdAt:new Date().toISOString()});await expect(proposeDocumentClassification({...input,retry:true})).rejects.toThrow('CLASSIFICATION_RETRY_BUDGET');expect(mockGenerate).not.toHaveBeenCalled();});
test('an in-flight preparation admits one model request and repeated completed reads use the stored proposal',async()=>{let release!:(value:any)=>void;mockBasis.mockReturnValueOnce(new Promise(resolve=>{release=resolve;}));const first=proposeDocumentClassification(input);while(!release)await new Promise(resolve=>setTimeout(resolve,1));expect((await proposeDocumentClassification({...input,retry:true})).status).toBe('PROCESSING');expect(mockBasis).toHaveBeenCalledTimes(1);release(basis);expect((await first).status).toBe('COMPLETED');expect((await proposeDocumentClassification({...input,retry:true})).cacheUsed).toBe(true);expect(mockGenerate).toHaveBeenCalledTimes(1);});

test('transport callbacks reauthorize without rebuilding the complete document graph',async()=>{
 const result=await mockGenerate.getMockImplementation()!();mockGenerate.mockImplementation(async(_parts,options)=>{expect(options.maxModelRequests).toBe(2);for(let i=0;i<6;i++)await options.checkpoint();return result;});
 expect((await proposeDocumentClassification(input)).status).toBe('COMPLETED');
 expect(mockSource).toHaveBeenCalledTimes(1);expect(mockBasis).toHaveBeenCalledTimes(1);expect(mockCurrent).toHaveBeenCalledTimes(3);expect(mockAccess).toHaveBeenCalledTimes(7);
 expect([...records.keys()].some(path=>path.startsWith('document_classification_decisions/'))).toBe(false);
});
test('revocation before model admission consumes no model request',async()=>{
 mockAccess.mockResolvedValue({allowed:false});await expect(proposeDocumentClassification(input)).rejects.toThrow('CLASSIFICATION_ACCESS_CHANGED');
 expect(mockGenerate).not.toHaveBeenCalled();expect(run()[1]).toMatchObject({status:'FAILED',failurePhase:'PREPARATION',attempts:0});
});
test('transport callbacks reject an actor or project change during the model request',async()=>{
 mockGenerate.mockImplementation(async(_parts,options)=>{mockAccess.mockResolvedValue({allowed:true,projectId:'another',actor:{institutionalUserId:'another'}});await options.checkpoint();throw Error('UNREACHABLE');});
 await expect(proposeDocumentClassification(input)).rejects.toThrow('CLASSIFICATION_ACCESS_CHANGED');expect(run()[1]).toMatchObject({status:'FAILED',failurePhase:'MODEL',attempts:1});
 expect([...records.keys()].some(path=>path.startsWith('document_classification_attempts/'))).toBe(false);
});
test.each(['CLASSIFICATION_INPUT_CHANGED','CLASSIFICATION_IMAGE_CHANGED'])('a %s after the native response blocks completion and preserves the private result',async code=>{
 mockCurrent.mockResolvedValueOnce(undefined).mockRejectedValue(Error(code));await expect(proposeDocumentClassification(input)).rejects.toThrow(code);
 expect(run()[1]).toMatchObject({status:'FAILED',failurePhase:'MODEL',failureCode:code});expect([...records.keys()].filter(path=>path.startsWith('document_classification_attempts/'))).toHaveLength(1);
 await expect(proposeDocumentClassification({...input,retry:true})).rejects.toThrow(code);expect(mockGenerate).toHaveBeenCalledTimes(1);
 expect([...records.keys()].some(path=>path.startsWith('document_classification_decisions/'))).toBe(false);
});
test('client cancellation is checked by the bounded transport callbacks',async()=>{
 const controller=new AbortController();mockGenerate.mockImplementation(async(_parts,options)=>{controller.abort();await options.checkpoint();throw Error('UNREACHABLE');});
 await expect(proposeDocumentClassification({...input,signal:controller.signal})).rejects.toMatchObject({name:'AbortError'});expect(run()[1].status).toBe('FAILED');
});
