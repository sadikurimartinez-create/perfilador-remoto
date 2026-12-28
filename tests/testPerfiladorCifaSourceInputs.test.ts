jest.mock('server-only',()=>({}),{virtual:true});
import {readCurrentCifaSourceInputs} from '../src/services/perfiladorCifaSourceInputs';
import {orderedInputRecords} from '../src/utils/perfiladorOrderedInputs';
import {adminFixture} from './helpers/p8InstitutionalAdminFixture';
const projectId='00000000-0000-4000-8000-000000000001',runId='00000000-0000-4000-8000-000000000002',base='projects/'+projectId,path='run/'+runId+'/source/0';
function fixture(value:any){const raw=orderedInputRecords('cifa',path,value),db=adminFixture({[base+'/cifa_flow_state/latest']:{runId},[base+'/cifa_sweeps/'+runId]:{projectId,id:runId,status:'COMPLETED',inputFingerprint:'inputs',scopeFingerprint:'scope',jobs:[{source:'google_places'}],coverage:[{index:0,sourceKey:'google_places',status:'ACQUIRED',provider:'Google Places'}]},[base+'/cifa_sweeps/'+runId+'/records/0000']:{records:raw}});return {db,read:()=>readCurrentCifaSourceInputs(db.db.doc(base),projectId,'inputs','scope')};}
test('native compact envelopes preserve observations and reviews, separating prior machine interpretations',async()=>{
 const f=fixture({acquisitionMode:'OBSERVED',data:[{name:'Comercio documentado',reviews:[{text:'La iluminación exterior no funciona.',studyAssessment:{reason:'Interpretación anterior de IA'}}],studyRelevance:'Propuesta anterior'}]}),before=f.db.entries(),value=await f.read();
 expect(value.status).toBe('SAVED_NATIVE_SOURCES');expect(value.records.filter(r=>r.kind==='PERSISTED_SOURCE').map(r=>r.content).join(' ')).toContain('La iluminación exterior no funciona.');expect(value.records.filter(r=>r.kind==='PERSISTED_SOURCE').map(r=>r.content).join(' ')).not.toContain('Interpretación anterior de IA');expect(value.records.filter(r=>r.kind==='MODEL_PROPOSAL')).toHaveLength(2);expect(f.db.entries()).toEqual(before);
});
test('excluded nested reviews and simulated acquisitions retain custody but cannot supply factual support',async()=>{
 const f=fixture({acquisitionMode:'OBSERVED',data:{reviews:[{text:'Descartado',admissible:false}],quarantinedRecords:[{text:'No utilizar'}]}}),value=await f.read();
 for(const row of value.records.filter(r=>/Descartado|No utilizar/.test(r.content)))expect(JSON.parse(row.content).excludedFromAnalyticalUse).toBe(true);
 const simulated=await fixture({acquisitionMode:'SIMULATED',data:[{text:'Simulación'}]}).read();expect(simulated.records.filter(r=>r.content.includes('Simulación')).every(r=>JSON.parse(r.content).excludedFromAnalyticalUse===true)).toBe(true);
});
test('split rows apply exclusion to every descendant and identify machine proposal descendants',async()=>{
 const f=fixture(null);f.db.seed(base+'/cifa_sweeps/'+runId+'/records/0000',{records:[{id:'a',step:'cifa',path:path+'/data/0/reviews/0/admissible',content:'false',kind:'PERSISTED_SOURCE'},{id:'b',step:'cifa',path:path+'/data/0/reviews/0/text',content:'Comentario excluido',kind:'PERSISTED_SOURCE'},{id:'c',step:'cifa',path:path+'/data/0/studyAssessment/reason',content:'Propuesta',kind:'PERSISTED_SOURCE'}]});const value=await f.read();expect(JSON.parse(value.records.find(r=>r.content.includes('Comentario excluido'))!.content).excludedFromAnalyticalUse).toBe(true);expect(value.records.find(r=>r.content==='Propuesta')!.kind).toBe('MODEL_PROPOSAL');
});
test('stale captures are not reused and malformed custody is rejected before analysis',async()=>{
 const f=fixture({acquisitionMode:'OBSERVED',data:[]});expect((await readCurrentCifaSourceInputs(f.db.db.doc(base),projectId,'changed','scope')).status).toBe('STALE');f.db.seed(base+'/cifa_sweeps/'+runId+'/records/0000',{records:[{path:null}]});await expect(f.read()).rejects.toThrow('CIFA_SOURCE_CAPTURE_INVALID');
});
test('cached historical envelopes and long quarantined rows preserve their source role',async()=>{
 const f=fixture(null),records=[...orderedInputRecords('cifa',path+'/cache/1',{acquisitionMode:'OBSERVED',data:[{text:'Noticia del acervo'}]}),...orderedInputRecords('cifa',path+'/data/0',{admissible:false,text:'Contenido excluido '.repeat(800)})];f.db.seed(base+'/cifa_sweeps/'+runId+'/records/0000',{records});const value=await f.read();expect(value.records.some(r=>r.content.includes('Noticia del acervo'))).toBe(true);expect(value.records.filter(r=>r.content.includes('Contenido excluido')).every(r=>JSON.parse(r.content).excludedFromAnalyticalUse===true)).toBe(true);
});
