jest.mock('dexie',()=>{
 const databases=new Map();
 class Table{rows=new Map();schema:any;constructor(key:string){this.schema={primKey:{keyPath:key}};}async put(row:any){this.rows.set(row[this.schema.primKey.keyPath],structuredClone(row));}async get(key:any){return this.rows.get(key);}async delete(key:any){this.rows.delete(key);}async bulkDelete(keys:any[]){keys.forEach(key=>this.rows.delete(key));}async toArray(){return [...this.rows.values()];}filter(predicate:any){return {delete:async()=>{let count=0;for(const[key,row]of this.rows)if(predicate(row)){this.rows.delete(key);count++;}return count;}};}where(){return {equals:([actor,project]:string[])=>({sortBy:async()=>[...this.rows.values()].filter((row:any)=>row.actorId===actor&&row.projectId===project),count:async()=>[...this.rows.values()].filter((row:any)=>row.actorId===actor&&row.projectId===project).length})};}}
 class Dexie{constructor(name:string){databases.set(name,this);}version(){return {stores:(spec:any)=>{for(const[name,index]of Object.entries(spec))if(!(this as any)[name])(this as any)[name]=new Table(String(index).split(',')[0].replace('++',''));return this;}};}}
 return {__esModule:true,default:Dexie,__databases:databases};
});
import {createHash,webcrypto} from 'node:crypto';
import {reconcilePerfiladorDataEpoch} from '../src/services/perfiladorDataEpochClient';
import {PERFILADOR_DATA_EPOCH_KEY,PANDILLAS_CUSTODY_ID,currentCaseDraft,validatePerfiladorDataEpoch} from '../src/utils/perfiladorDataEpoch';
import {readFieldProjectDraft,saveFieldProjectDraft} from '../src/services/fieldProjectDraftStore';
import {queueEvidence,listQueuedEvidence,readCabinetBridge,readCabinetCreationDraft} from '../src/services/projectEvidenceQueue';
const stores=()=>jest.requireMock('dexie').__databases as Map<string,any>;
const epoch='reset-fixture-v1',retired='retired-case',retiredHash=createHash('sha256').update(retired).digest('hex');
const response=()=>({schema:'PERFILADOR_DATA_RESET_V1',epoch,active:false,retiredProjectHashes:[retiredHash]});
const fetcher=()=>jest.fn(async()=>new Response(JSON.stringify(response()),{status:200}));
beforeEach(()=>{for(const db of stores().values())for(const table of Object.values(db) as any[])if(table?.rows)table.rows.clear();const storage:any={};Object.defineProperties(storage,{getItem:{value:(key:string)=>storage[key]??null},setItem:{value:(key:string,value:string)=>{storage[key]=String(value);}},removeItem:{value:(key:string)=>{delete storage[key];}}});Object.defineProperty(global,'localStorage',{value:storage,configurable:true});Object.defineProperty(global,'window',{value:{localStorage:storage},configurable:true});Object.defineProperty(global,'crypto',{value:webcrypto,configurable:true});});
afterEach(()=>{delete (global as any).window;delete (global as any).localStorage;});
test('a new epoch removes previous case caches and drafts but preserves users, master custody and unrelated browser data',async()=>{
 const local=stores().get('PerfiladorRemotoDB'),field=stores().get('EigoFieldCaptureDrafts'),queue=stores().get('EigoProjectEvidenceQueue');
 for(const table of [local.projects,local.photos,local.analyses,local.osint_events,local.osint_snapshots]){const key=table.schema.primKey.keyPath;await table.put({[key]:key==='projectId'?retired:'old',projectId:retired});await table.put({[key]:key==='projectId'?PANDILLAS_CUSTODY_ID:'master',projectId:PANDILLAS_CUSTODY_ID});}
 await local.users.put({id:1,username:'preserve-account'});await field.drafts.put({actorId:'actor',projectId:retired});await queue.items.put({id:'queued',projectId:retired});await queue.bridges.put({key:'bridge',projectId:retired});await queue.cabinetDrafts.put({actorId:'actor',projectId:null});
 localStorage.setItem('perfilador.currentUser','existing-session');localStorage.setItem('perfilador-appearance','light');localStorage.setItem('eigo_wa_project_sweep_v1_'+retired,'old-content');localStorage.setItem('eigo_wa_monitored_groups_v1','preserve-groups');localStorage.setItem('incidence-draft','preserve-incidence');
 const request=fetcher();await reconcilePerfiladorDataEpoch(request);expect(request).toHaveBeenCalledWith('/api/perfilador/data-epoch',{credentials:'same-origin',cache:'no-store'});
 for(const table of [local.projects,local.photos,local.analyses,local.osint_events,local.osint_snapshots])expect(await table.toArray()).toHaveLength(1);
 expect(await local.users.get(1)).toMatchObject({username:'preserve-account'});expect(await readFieldProjectDraft('actor')).toBeUndefined();expect(await queue.items.toArray()).toEqual([]);expect(await queue.bridges.toArray()).toEqual([]);expect(await queue.cabinetDrafts.toArray()).toEqual([]);
 expect(localStorage.getItem('perfilador.currentUser')).toBe('existing-session');expect(localStorage.getItem('perfilador-appearance')).toBe('light');expect(localStorage.getItem('incidence-draft')).toBe('preserve-incidence');expect(localStorage.getItem('eigo_wa_monitored_groups_v1')).toBe('preserve-groups');expect(localStorage.getItem('eigo_wa_project_sweep_v1_'+retired)).toBeNull();expect(localStorage.getItem(PERFILADOR_DATA_EPOCH_KEY)).toBe(epoch);
});
test('new captures survive later checks; old tabs cannot restore unversioned drafts or retired case caches',async()=>{
 await reconcilePerfiladorDataEpoch(fetcher());const field=stores().get('EigoFieldCaptureDrafts'),queue=stores().get('EigoProjectEvidenceQueue'),local=stores().get('PerfiladorRemotoDB');
 const draft={actorId:'new-actor',projectId:'new-case',name:'Fresh',photos:[],geography:{points:[]},updatedAt:1} as any;await saveFieldProjectDraft(draft);await queueEvidence({id:'fresh',actorId:'new-actor',projectId:'new-case',createdAt:1} as any);
 await field.drafts.put({actorId:'old-tab',projectId:null});await queue.items.put({id:'old-tab',actorId:'old-tab',projectId:retired});await queue.bridges.put({key:'old-tab:'+retired,projectId:retired});await queue.cabinetDrafts.put({actorId:'old-tab',projectId:null});await local.projects.put({id:retired});await local.projects.put({id:'new-case'});
 expect(await readFieldProjectDraft('old-tab')).toBeUndefined();expect(await listQueuedEvidence('old-tab',retired)).toEqual([]);expect(await readCabinetBridge('old-tab',retired)).toBeUndefined();expect(await readCabinetCreationDraft('old-tab')).toBeUndefined();
 await reconcilePerfiladorDataEpoch(fetcher());expect((await readFieldProjectDraft('new-actor'))?.name).toBe('Fresh');expect(await listQueuedEvidence('new-actor','new-case')).toHaveLength(1);expect(await local.projects.get(retired)).toBeUndefined();expect(await local.projects.get('new-case')).toBeDefined();expect(await queue.items.get('old-tab')).toBeUndefined();
});
test('failed cleanup never advances the epoch and preserves retryability',async()=>{
 const field=stores().get('EigoFieldCaptureDrafts'),spy=jest.spyOn(field.drafts,'filter').mockImplementationOnce(()=>({delete:async()=>{throw Error('DEVICE_FULL');}}));
 await expect(reconcilePerfiladorDataEpoch(fetcher())).rejects.toThrow('DEVICE_FULL');expect(localStorage.getItem(PERFILADOR_DATA_EPOCH_KEY)).toBeNull();spy.mockRestore();await reconcilePerfiladorDataEpoch(fetcher());expect(localStorage.getItem(PERFILADOR_DATA_EPOCH_KEY)).toBe(epoch);
});
test('unavailable or malformed reset metadata cannot clear data or mark cleanup complete',async()=>{
 const local=stores().get('PerfiladorRemotoDB');await local.projects.put({id:'keep'});for(const request of [jest.fn(async()=>new Response('{}',{status:503})),jest.fn(async()=>new Response(JSON.stringify({...response(),retiredProjectHashes:['not-a-hash']})))])await expect(reconcilePerfiladorDataEpoch(request)).rejects.toThrow();expect(await local.projects.get('keep')).toBeDefined();expect(localStorage.getItem(PERFILADOR_DATA_EPOCH_KEY)).toBeNull();expect(()=>validatePerfiladorDataEpoch({})).toThrow();
});
test('before any reset the legacy draft flow remains available; technical Pandillas custody is never invalidated',()=>{
 const draft={projectId:'old',dataEpoch:undefined};expect(currentCaseDraft(draft)).toBe(draft);localStorage.setItem(PERFILADOR_DATA_EPOCH_KEY,epoch);expect(currentCaseDraft(draft)).toBeUndefined();const custody={projectId:PANDILLAS_CUSTODY_ID};expect(currentCaseDraft(custody)).toBe(custody);
});
