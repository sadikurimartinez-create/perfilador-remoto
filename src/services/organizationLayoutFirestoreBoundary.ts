/** Inactive injected transactional bridge. No SDK, database clients or defaults.
 * The source must supply genuine snapshot isolation, conflict retries, create
 * preconditions and indivisible commits. These remain unverified in production.
 */
import {createOrganizationLayoutFirestoreHost,type LayoutFirestorePort,type LayoutFirestoreConfiguration,type LayoutFirestoreSnapshot}
 from '../modules/pandillas/organizationLayoutFirestoreAdapter';
import {createOrganizationLayoutFirestoreSdkCodec,type OrganizationSdkTimestampReader}
 from '../modules/pandillas/organizationLayoutFirestoreSdkCodec';
import {isOrganizationDesignId,type OrganizationPersistenceContext,type OrganizationTimestamp}
 from '../modules/pandillas/organizationLayoutPersistenceContract';

export interface OrganizationFirestoreBoundaryDependencies{
 source:LayoutFirestorePort;
 timestamps:OrganizationSdkTimestampReader & {create:(value:OrganizationTimestamp)=>unknown};
}
export class OrganizationFirestoreBoundaryRejection extends Error{
 constructor(readonly code:'DEPENDENCY_UNAVAILABLE'|'TIMESTAMP_INVALID'|'DESIGN_BINDING_INCONSISTENT'|'READ_DENIED'){super(code);}
}
const fail=(code:ConstructorParameters<typeof OrganizationFirestoreBoundaryRejection>[0]):never=>{throw new OrganizationFirestoreBoundaryRejection(code);};
const timeFields=new Set(['createdAt','updatedAt','committedAt','recordedAt']);
function plain(value:unknown):value is Record<string,unknown>{
 return !!value&&typeof value==='object'&&Object.getPrototypeOf(value)===Object.prototype;
}
function record(value:unknown):Record<string,unknown>{
 if(!plain(value))return fail('DESIGN_BINDING_INCONSISTENT');
 for(const key of Reflect.ownKeys(value)){const d=Object.getOwnPropertyDescriptor(value,key)!;
  if(typeof key!=='string'||!d.enumerable||!('value' in d))return fail('DESIGN_BINDING_INCONSISTENT');}
 return value;
}
export function createOrganizationLayoutFirestoreBoundary(deps:OrganizationFirestoreBoundaryDependencies){
 if(!deps||typeof deps.source?.doc!=='function'||typeof deps.source?.runTransaction!=='function'
  ||typeof deps.timestamps?.create!=='function'||typeof deps.timestamps?.isTimestamp!=='function'||typeof deps.timestamps?.components!=='function')fail('DEPENDENCY_UNAVAILABLE');
 const codec=createOrganizationLayoutFirestoreSdkCodec(deps.timestamps);
 function encode(value:unknown):unknown{
  const raw=record(value),result:Record<string,unknown>={};
  for(const [key,item] of Object.entries(raw)){
   let converted=item;
   if(timeFields.has(key)){
    const t=record(item);
    if(Object.keys(t).sort().join(',')!=='nanoseconds,seconds'||!Number.isSafeInteger(t.seconds)||(t.seconds as number)<0
     ||!Number.isInteger(t.nanoseconds)||(t.nanoseconds as number)<0||(t.nanoseconds as number)>999999999)fail('TIMESTAMP_INVALID');
    const components={seconds:t.seconds as number,nanoseconds:t.nanoseconds as number};
    converted=deps.timestamps.create(components);
    if(!deps.timestamps.isTimestamp(converted))fail('TIMESTAMP_INVALID');
    const actual=deps.timestamps.components(converted);
    if(actual.seconds!==components.seconds||actual.nanoseconds!==components.nanoseconds)fail('TIMESTAMP_INVALID');
   }
   Object.defineProperty(result,key,{value:converted,enumerable:true,writable:true,configurable:true});
  }return result;
 }
 // READ host consumes raw SDK snapshots and performs its existing canonical bootstrap.
 const firestore:LayoutFirestorePort={doc:path=>deps.source.doc(path),async runTransaction(work,options){
  if(options.readOnly!==true)return fail('READ_DENIED');
  return deps.source.runTransaction(async raw=>{let active=true;
   try{return await work({get:async ref=>{if(!active)fail('DEPENDENCY_UNAVAILABLE');return raw.get(ref);},create:()=>fail('READ_DENIED'),set:()=>fail('READ_DENIED')});}
   finally{active=false;}
  },{readOnly:true});
 }};
 function transaction(configuration:LayoutFirestoreConfiguration){
  const bindingPath=`projects/${configuration.scope.custodyProjectId}/pandillasOrganizationLayoutBindings/${configuration.scope.gangId}`;
  const port:LayoutFirestorePort={doc:path=>deps.source.doc(path),runTransaction:async(work,options)=>deps.source.runTransaction(async raw=>{
   const decoded=new Map<string,LayoutFirestoreSnapshot>();let context:OrganizationPersistenceContext|undefined;
   const absent=(snapshot:LayoutFirestoreSnapshot):LayoutFirestoreSnapshot=>({id:snapshot.id,exists:false,data:()=>undefined});
   async function bootstrap(){
    if(decoded.has(bindingPath))return;
    const b=await raw.get(deps.source.doc(bindingPath));
    if(!b.exists){decoded.set(bindingPath,absent(b));return;}
    const binding=record(b.data());if(!isOrganizationDesignId(binding.designId))fail('DESIGN_BINDING_INCONSISTENT');
    const principalPath=`projects/${configuration.scope.custodyProjectId}/pandillasOrganizationLayouts/${binding.designId}`;
    const p=await raw.get(deps.source.doc(principalPath));if(!p.exists)fail('DESIGN_BINDING_INCONSISTENT');
    const principal=record(p.data());
    if(typeof principal.revision!=='number'||!Number.isSafeInteger(principal.revision)||principal.revision<1)fail('DESIGN_BINDING_INCONSISTENT');
    const verifiedContext:OrganizationPersistenceContext={...configuration.context,designId:binding.designId as string,currentRevision:principal.revision as number};
    context=verifiedContext;
    const bd=codec.decodeSnapshot(bindingPath,b,verifiedContext),pd=codec.decodeSnapshot(principalPath,p,verifiedContext);
    decoded.set(bindingPath,{id:b.id,exists:true,data:()=>bd});decoded.set(principalPath,{id:p.id,exists:true,data:()=>pd});
   }
   return work({get:async ref=>{
    await bootstrap();if(decoded.has(ref.path))return decoded.get(ref.path)!;
    const snapshot=await raw.get(ref);
    if(!snapshot.exists)return absent(snapshot);
    if(!context)return fail('DESIGN_BINDING_INCONSISTENT');
    const value=codec.decodeSnapshot(ref.path,snapshot,context);
    const projected={id:snapshot.id,exists:true,data:()=>value};decoded.set(ref.path,projected);return projected;
   },create:(ref,value)=>raw.create(ref,encode(value)),set:(ref,value)=>raw.set(ref,encode(value))});
  },options)};
  return createOrganizationLayoutFirestoreHost(port,configuration);
 }
 return {firestore,timestamps:deps.timestamps,transaction,productionStatus:'BLOCKED_BY_INFRASTRUCTURE_UNVERIFIED_TRANSACTION_SOURCE' as const};
}
