import 'server-only';
import {createHash} from 'node:crypto';
import {PROFILE,type ReadAuthority,type Edition,type Backing} from '../types/doctrinalProductPackage';
import {accepted,digest} from './doctrinalAcceptedAnalysis';
import {projectExecutive} from '../utils/doctrinalExecutiveProjection';
import {technicalProduct} from './doctrinalTechnicalBacking';
import {renderPhysical} from './doctrinalDocumentRendering';
type Dependencies={
 authority:ReadAuthority;
 edition:(project:string,session:unknown)=>Promise<Edition>;
 backing:(project:string,session:unknown)=>Promise<Backing>;
 render?:typeof renderPhysical;
};
export async function prepareDoctrinalPackage(project:string,session:unknown,deps:Dependencies){
 const auth=()=>deps.authority(project,session);
 const initial=await auth();
 if(initial.current.project!==project||initial.mayReadExecutive!==true||initial.mayReadBacking!==true||!initial.actor?.trim())throw Error('ACCESS_DENIED');
 const e=structuredClone(await deps.edition(project,session)),token=digest(accepted(e,initial));
 async function check(){const s=await auth();if(s.actor!==initial.actor||digest(accepted(e,s))!==token)throw Error('ACCEPTANCE_CHANGED');}
 await check();const a=projectExecutive(e);if(!a)return {state:'EDITORIAL_INSUFFICIENCY' as const};
 const backing=structuredClone(await deps.backing(project,session));const b=technicalProduct(e,backing,initial.acceptance!);
 await check();const render=deps.render??renderPhysical,executive=await render(a);
 await check();if(executive.state!=='READY')return {state:'EDITORIAL_INSUFFICIENCY' as const};
 const technical=await render(b);await check();
 if(technical.state!=='READY'||technical.word.equals(executive.word)||technical.pdf.equals(executive.pdf))throw Error('INVALID_DUAL_PACKAGE');
 const files={executiveWord:executive.word,executivePdf:executive.pdf,technicalWord:technical.word,technicalPdf:technical.pdf};
 const manifest={profile:PROFILE,deliveryContract:'DUAL_DOCUMENT_V1',binding:e.binding,folio:e.identity.folio,acceptance:token,artifacts:Object.fromEntries(Object.entries(files).map(([k,v])=>[k,{size:v.length,sha256:createHash('sha256').update(v).digest('hex')}]))};
 return {state:'PREPARED' as const,manifest,files};
}

type Prepared=Extract<Awaited<ReturnType<typeof prepareDoctrinalPackage>>,{state:'PREPARED'}>;
/** Server storage adapter must compare the acceptance and version in its write transaction,
 * keep partial blobs private, and return the existing immutable manifest on retry. */
export interface DoctrinalPackageRepository {
 putIfCurrent:(session:unknown,prepared:Prepared)=>Promise<void>;
 readAuthorized:(session:unknown,binding:Edition['binding'])=>Promise<Prepared>;
}
export async function storeDoctrinalPackage(project:string,session:unknown,deps:Dependencies,repo:DoctrinalPackageRepository){
 const prepared=await prepareDoctrinalPackage(project,session,deps);
 if(prepared.state!=='PREPARED')return prepared;
 const manifest=structuredClone(prepared.manifest);
 async function active(){
  const state=await deps.authority(project,session);
  if(!state.actor||state.current.project!==project||state.mayReadExecutive!==true||state.mayReadBacking!==true||state.reviewerAuthorized!==true||digest(state.current)!==digest(manifest.binding)||digest(state.acceptance)!==manifest.acceptance)throw Error('ACCESS_DENIED');
 }
 await active();
 await repo.putIfCurrent(session,prepared);
 await active();
 const stored=await repo.readAuthorized(session,manifest.binding);
 if(digest(stored.manifest)!==digest(manifest))throw Error('STORED_MANIFEST_MISMATCH');
 for(const key of Object.keys(prepared.files) as (keyof typeof prepared.files)[]){
  const bytes=stored.files[key],expected=manifest.artifacts[key];
  if(bytes.length!==expected.size||createHash('sha256').update(bytes).digest('hex')!==expected.sha256)throw Error('STORED_BYTES_MISMATCH');
 }
 await active();
 return stored;
}
