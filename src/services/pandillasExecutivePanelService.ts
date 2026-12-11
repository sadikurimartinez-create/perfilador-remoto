import 'server-only';
import type {DocumentReference} from 'firebase-admin/firestore';
import {createHash,randomUUID} from 'crypto';
import {getInstitutionalAdminDb} from '@/lib/firebaseAdmin';
import {authorizeInstitutionalProjectAccess} from './institutionalProjectAccessService';
import {resolveInstitutionalSessionIdentity} from './institutionalSessionIdentityService';
import {hasPandillasCatalogRead,hasPandillasCatalogWrite} from './pandillasCatalogReadAccess';
import {InstitutionalPandillasRepository} from './institutionalPandillasRepository';
import {validateDiagnosticPrograms,programAvailable,programSelectionDay,type DiagnosticProgram} from '@/modules/pandillas/diagnosticPrograms';
import {executiveGangRows,type ExecutiveListKind} from '@/modules/pandillas/executivePanelLists';
export const EXECUTIVE_PROGRAM_CATALOG_PATH='pandillasExecutivePrograms/current';
const hash=(v:unknown)=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
const normalized=(s:string)=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLocaleLowerCase('es');
const programKey=(p:DiagnosticProgram)=>JSON.stringify([normalized(p.institution),normalized(p.name)]);
export function createExecutivePanelService(overrides:Partial<{database:typeof getInstitutionalAdminDb;identity:typeof resolveInstitutionalSessionIdentity;authorize:typeof authorizeInstitutionalProjectAccess;gangs:()=>Promise<any[]>;now:()=>string}>={}){
 const d={database:getInstitutionalAdminDb,identity:resolveInstitutionalSessionIdentity,authorize:authorizeInstitutionalProjectAccess,gangs:()=>new InstitutionalPandillasRepository().listMasterGangs(),now:()=>new Date().toISOString(),...overrides};
 async function actor(token:unknown,write=false){const a=await d.identity(token);if(!(write?hasPandillasCatalogWrite(a):hasPandillasCatalogRead(a)))throw Error('EXECUTIVE_PANEL_DENIED');return a;}
 async function current(token:unknown,initial:any,write=false){const a=await actor(token,write);if(a.institutionalUserId!==initial.institutionalUserId||a.role!==initial.role||a.username!==initial.username)throw Error('EXECUTIVE_PANEL_DENIED');}
 async function programs(token:unknown){
  const db=d.database(),ref=db.doc(EXECUTIVE_PROGRAM_CATALOG_PATH),[own,legacy]=await Promise.all([ref.get(),db.collectionGroup('pandillasProgramCatalog').select('revision').limit(201).get()]);
  if(legacy.size>200)throw Error('EXECUTIVE_PANEL_CAPACITY');
  const saved=own.data();if(saved&&(!Number.isSafeInteger(saved.revision)||saved.revision<0||!Array.isArray(saved.programs)))throw Error('EXECUTIVE_PANEL_CATALOG_INVALID');
  const all=new Map<string,DiagnosticProgram>(),originalKeys=new Map<string,string>(),sources:Array<{ref:DocumentReference;revision:number}>=[],institutions=new Map<string,string>();
  const addInstitution=(value:unknown)=>{if(typeof value==='string'&&value.trim()&&value.trim().length<=200)institutions.set(normalized(value),value.trim());};
  for(const name of saved?.institutions??[])addInstitution(name);
  // Existing project catalogues retain their READ grant; the new shared
  // catalogue is governed by the existing Pandillas catalogue role policy.
  for(const doc of [...legacy.docs].sort((a,b)=>a.ref.path.localeCompare(b.ref.path))){if(!/^projects\/[^/]+\/pandillasProgramCatalog\/current$/.test(doc.ref.path))continue;const projectId=doc.ref.path.split('/')[1],grant=await d.authorize({projectId,sessionToken:token,action:'READ'});if(!grant.allowed)continue;const full=await doc.ref.get(),data=full.data();if(!data)continue;sources.push({ref:doc.ref,revision:data.revision??0});for(const name of data.institutions??[])addInstitution(name);for(const p of validateDiagnosticPrograms(data.programs??[])){const id='legacy-'+hash([doc.ref.path,p.id]).slice(0,40);all.set(id,{...p,id});originalKeys.set(id,programKey(p));}}
  const overridden=new Set<string>(Object.values(saved?.legacyAliases??{}).filter((v):v is string=>typeof v==='string'));for(const [id,p]of all)if(overridden.has(programKey(p)))all.delete(id);
  for(const p of saved?.programs??[]){const valid=validateDiagnosticPrograms([p])[0];all.set(valid.id,valid);}
  if(all.size>1000)throw Error('EXECUTIVE_PANEL_CAPACITY');
  const visible=new Map<string,DiagnosticProgram>();
  for(const p of all.values()){const key=JSON.stringify([normalized(p.institution),normalized(p.name),normalized(p.actions)]);if(!visible.has(key)||!programAvailable(visible.get(key)!,programSelectionDay(d.now()))&&programAvailable(p,programSelectionDay(d.now()))||saved?.programs?.some((v:any)=>v.id===p.id))visible.set(key,p);}
  for(const p of all.values())addInstitution(p.institution);
  const institutionNames=[...institutions.values()].sort((a,b)=>a.localeCompare(b,'es'));
  const entries=[...visible.values()].sort((a,b)=>a.institution.localeCompare(b.institution,'es')||a.name.localeCompare(b.name,'es')||a.id.localeCompare(b.id)),rows=entries.map(p=>({id:p.id,institution:p.institution,name:p.name,objective:p.actions}));
  return {ref,sources,all,originalKeys,entries,rows,institutions:institutionNames,revision:saved?.revision??0,fingerprint:hash({revision:saved?.revision??0,rows,institutions:institutionNames})};
 }
 return {
  async eligible(token:unknown){const a=await actor(token),p=await programs(token);await current(token,a);return {programs:p.entries.filter(p=>programAvailable(p,programSelectionDay(d.now()))),fingerprint:p.fingerprint};},
  async addInstitution(token:unknown,input:any){const a=await actor(token,true);if(!input||Object.keys(input).some(k=>!['institution','revision','fingerprint','requestId'].includes(k))||typeof input.institution!=='string'||!input.institution.trim()||input.institution.trim().length>200||/[\x00-\x1f]/.test(input.institution)||!Number.isSafeInteger(input.revision)||!/^[-a-f0-9]{36}$/i.test(input.requestId??''))throw Error('EXECUTIVE_PANEL_INVALID');const p=await programs(token),name=input.institution.trim();if(p.institutions.some(n=>normalized(n)===normalized(name)))return this.read(token,'programs');await current(token,a,true);const receipt=p.ref.collection('requests').doc(hash([a.institutionalUserId,input.requestId])),requestHash=hash({institution:name});await d.database().runTransaction(async tx=>{const [saved,prior]=await Promise.all([tx.get(p.ref),tx.get(receipt)]);if(prior.exists){if(prior.data()?.requestHash!==requestHash)throw Error('EXECUTIVE_PANEL_CHANGED');return;}if(p.fingerprint!==input.fingerprint||(saved.data()?.revision??0)!==input.revision)throw Error('EXECUTIVE_PANEL_CHANGED');const institutions=[...new Set([...(saved.data()?.institutions??[]),name])];if(institutions.length>1000)throw Error('EXECUTIVE_PANEL_CAPACITY');const revision=input.revision+1,record={version:'PANDILLAS_EXECUTIVE_PROGRAM_CATALOG_V1',revision,programs:saved.data()?.programs??[],legacyAliases:saved.data()?.legacyAliases??{},institutions,updatedAt:d.now(),actorId:a.institutionalUserId};tx.set(p.ref,record);tx.create(p.ref.collection('history').doc(String(revision)),record);tx.create(receipt,{requestHash,revision,actorId:a.institutionalUserId,createdAt:record.updatedAt});});return this.read(token,'programs');},
  async read(token:unknown,kind:ExecutiveListKind){const a=await actor(token);if(kind==='programs'){const p=await programs(token);await current(token,a);return {kind,revision:p.revision,fingerprint:p.fingerprint,rows:p.rows,institutions:p.institutions,canWrite:hasPandillasCatalogWrite(a)};}
   if(kind!=='gangs')throw Error('EXECUTIVE_PANEL_INVALID');const rows=executiveGangRows((await d.gangs()).map(({custody,scope,...g})=>g));await current(token,a);return {kind,fingerprint:hash(rows),rows,canWrite:false};},
  async save(token:unknown,input:any){const a=await actor(token,true);
   if(!input||Object.keys(input).some(k=>!['id','institution','name','objective','revision','fingerprint','requestId'].includes(k))||!Number.isSafeInteger(input.revision)||input.revision<0||!/^[-a-f0-9]{36}$/i.test(input.requestId??'')||!/^[a-f0-9]{64}$/.test(input.fingerprint??''))throw Error('EXECUTIVE_PANEL_INVALID');
   const p=await programs(token),source=input.id?p.all.get(input.id):undefined;if(input.id&&!source)throw Error('EXECUTIVE_PANEL_CHANGED');
   const value=validateDiagnosticPrograms([{...(source??{id:randomUUID(),population:'',startsOn:'',endsOn:'',active:true}),institution:input.institution,name:input.name,actions:input.objective}])[0],requestHash=hash({id:input.id??null,institution:value.institution,name:value.name,objective:value.actions});
   
   value.institution=p.institutions.find(n=>normalized(n)===normalized(value.institution))??value.institution;
   await current(token,a,true);const db=d.database(),receipt=p.ref.collection('requests').doc(hash([a.institutionalUserId,input.requestId]));
   await db.runTransaction(async tx=>{const [stored,prior,...versions]=await Promise.all([tx.get(p.ref),tx.get(receipt),...p.sources.map(s=>tx.get(s.ref))]);
    if(prior.exists){if(prior.data()?.requestHash!==requestHash)throw Error('EXECUTIVE_PANEL_CHANGED');return;}
    if(p.rows.some(row=>row.id!==value.id&&normalized(row.institution)===normalized(value.institution)&&normalized(row.name)===normalized(value.name)))throw Error('EXECUTIVE_PROGRAM_EXISTS');
    if(p.fingerprint!==input.fingerprint||(stored.data()?.revision??0)!==input.revision||versions.some((s,i)=>(s.data()?.revision??0)!==p.sources[i].revision))throw Error('EXECUTIVE_PANEL_CHANGED');
    const entries:DiagnosticProgram[]=stored.data()?.programs??[],next=entries.filter(x=>x.id!==value.id);next.push(value);if(next.length>1000)throw Error('EXECUTIVE_PANEL_CAPACITY');
    const revision=input.revision+1,record={version:'PANDILLAS_EXECUTIVE_PROGRAM_CATALOG_V1',revision,programs:next,legacyAliases:{...(stored.data()?.legacyAliases??{}),...(value.id.startsWith('legacy-')?{[value.id]:p.originalKeys.get(value.id)||stored.data()?.legacyAliases?.[value.id]||programKey(source!)}:{})},institutions:[...new Set([...(stored.data()?.institutions??[]),value.institution])],updatedAt:d.now(),actorId:a.institutionalUserId};tx.set(p.ref,record);tx.create(p.ref.collection('history').doc(String(revision)),record);tx.create(receipt,{requestHash,programId:value.id,revision,actorId:a.institutionalUserId,createdAt:record.updatedAt});
   });return this.read(token,'programs');},
  async selection(token:unknown,input:any){if(!input||!['programs','gangs'].includes(input.kind)||!Array.isArray(input.ids)||!input.ids.length||input.ids.length>1000||input.ids.some((x:any)=>typeof x!=='string'||x.length>1500)||new Set(input.ids).size!==input.ids.length)throw Error('EXECUTIVE_PANEL_INVALID');const result=await this.read(token,input.kind);if(result.fingerprint!==input.fingerprint)throw Error('EXECUTIVE_PANEL_CHANGED');const ids=new Set(input.ids),rows=result.rows.filter(row=>ids.has(row.id));if(rows.length!==ids.size)throw Error('EXECUTIVE_PANEL_CHANGED');return {...result,rows};}
 };
}
