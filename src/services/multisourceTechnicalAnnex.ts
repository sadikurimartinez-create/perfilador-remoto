import 'server-only';
import type { MultisourceRegistry } from '@/types/multisourceAnalyticalAssembly';
import { contextualDigest } from '@/types/contextualSourceCuration';
import { assertBinding, contractError, digest, exact, reference, timestamp } from '@/utils/collectionCaptureContract';

export const multiUuid = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
export interface MultisourcePrivateObjects { headPrivate(key:string):Promise<{project:string;custodians:string[];sha256:string}>;readPrivate(key:string):Promise<{metadata:{project:string;custodians:string[];sha256:string};bytes:Uint8Array}>;createOnly(key:string,bytes:Uint8Array,metadata:{project:string;custodians:string[];sha256:string}):Promise<void>; }
export interface TypedPrivateStore<T> { save(value:T):Promise<void>;read(project:string,id:string):Promise<T>;custodians(project:string,id:string):Promise<string[]>; }
export function createTypedPrivateStore<T extends {project_id:string;export_id:string}>(io:MultisourcePrivateObjects, namespace:string, validate:(v:unknown)=>asserts v is T, custodians:(v:T)=>string[]):TypedPrivateStore<T> {
  const key = (project:string,id:string) => {reference(project);reference(namespace);if(!multiUuid.test(id))contractError();return namespace+'/'+project+'/'+id+'.json';};
  const metadata = (v:any,project:string) => {exact(v,['project','custodians','sha256']);if(v.project!==project||!Array.isArray(v.custodians)||v.custodians.length>8||new Set(v.custodians).size!==v.custodians.length)contractError();v.custodians.forEach(reference);digest(v.sha256);};
  return {
    async custodians(project,id){const m=await io.headPrivate(key(project,id));metadata(m,project);return [...m.custodians].sort();},
    async save(v){validate(v);const bytes=Buffer.from(JSON.stringify(v));if(bytes.length>18*1024*1024)throw Error('MULTISOURCE_CAPACITY_EXCEEDED');try{await io.createOnly(key(v.project_id,v.export_id),bytes,{project:v.project_id,custodians:custodians(v),sha256:contextualDigest(v)});}catch{const old=await this.read(v.project_id,v.export_id);if(contextualDigest(old)!==contextualDigest(v))throw Error('MULTISOURCE_IMMUTABLE_CONFLICT');}},
    async read(project,id){const blob=await io.readPrivate(key(project,id));metadata(blob.metadata,project);if(!blob.bytes.length||blob.bytes.length>18*1024*1024)throw Error('MULTISOURCE_CAPACITY_EXCEEDED');const v:unknown=JSON.parse(Buffer.from(blob.bytes).toString('utf8'));validate(v);if(v.project_id!==project||v.export_id!==id||contextualDigest(v)!==blob.metadata.sha256||contextualDigest(custodians(v))!==contextualDigest([...blob.metadata.custodians].sort()))throw Error('MULTISOURCE_BACKING_INTEGRITY');return structuredClone(v);},
  };
}
export const registryCustodians=(v:MultisourceRegistry)=>[...new Set(v.source_refs.flatMap(r=>r.custodians))].sort();
export function assertMultisourceRegistry(v:unknown):asserts v is MultisourceRegistry {
  exact(v,['schema','export_id','project_id','actor_id','created_at','binding','common_annex_ref','common_sha256','package_sha256','source_refs']);
  if(v.schema!=='MULTISOURCE_TECHNICAL_REGISTRY_V1'||!multiUuid.test(v.export_id)||v.common_annex_ref!=='analytical-annex:'+v.export_id||!/^user:[A-Za-z0-9:._-]+$/.test(v.actor_id))contractError();reference(v.project_id);timestamp(v.created_at);assertBinding(v.binding);digest(v.common_sha256);digest(v.package_sha256);
  if(!Array.isArray(v.source_refs)||v.source_refs.length>4||new Set(v.source_refs.map((r:any)=>r.kind)).size!==v.source_refs.length)contractError();
  const prefixes:Record<string,string>={C5I:'c5i-annex:',INEGI:'inegi-annex:',CONTEXTUAL:'contextual-annex:',WA5:'wa5-institutional-annex:'};
  for(const r of v.source_refs){exact(r,['kind','reference','sha256','custodians']);const prefix=prefixes[r.kind];if(!prefix||typeof r.reference!=='string'||!r.reference.startsWith(prefix)||!multiUuid.test(r.reference.slice(prefix.length)))contractError();digest(r.sha256);if(!Array.isArray(r.custodians)||r.custodians.length>8||new Set(r.custodians).size!==r.custodians.length)contractError();r.custodians.forEach(reference);}
}
export type MultisourceRegistryStore=TypedPrivateStore<MultisourceRegistry>;
export const createMultisourceRegistryStore=(io:MultisourcePrivateObjects)=>createTypedPrivateStore(io,'multisource-technical-registries',assertMultisourceRegistry,registryCustodians);
