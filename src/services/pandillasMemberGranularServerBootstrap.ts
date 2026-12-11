import 'server-only';
import {createMemberGranularHttpBoundary,type MemberHttpDependencies} from './pandillasMemberGranularHttpBoundary';
import type {MemberServerCompositionDependencies} from './pandillasMemberGranularServerComposition';
import {createMemberGranularAuthorityProvider,type MemberAuthorityDependencies} from './pandillasMemberGranularAuthorityProvider';
import {createMemberGranularCanonicalPreparation,type MemberCanonicalDependencies} from './pandillasMemberGranularCanonicalPreparation';

type Actor=Awaited<ReturnType<MemberServerCompositionDependencies['identity']>>;
export type MemberServerBootstrapConfiguration={
  /** P39/P36 remain synthetic-only. This is never an institutional activation grant. */
  activation:'SYNTHETIC_TEST_ONLY';
  dependencies:MemberHttpDependencies;
  /** Explicit server source covering session and granular revocation; no role or READ fallback. */
  revocationCurrent(token:string,actor:Actor):Promise<boolean>;
};
const unavailable=()=>new Response(JSON.stringify({error:'GRANULAR_DISABLED'}),{status:503,
  headers:{'Content-Type':'application/json','Cache-Control':'private, no-store','Vary':'Cookie, Origin','X-Content-Type-Options':'nosniff'}});
const pendingInstitutionalDependencies=Object.freeze(['AUTHORIZED_LIVE_CONTRACT','AUTHENTIC_GRANT_AND_MANDATE_SOURCE',
  'SELECTIVE_REVOCATION_SOURCE','CANONICAL_MEMBER_PREPARATION','APPROVED_STORAGE_AND_OPERATING_AUTHORITY']);

/** No cookie extraction, SDK initialization or connection occurs during import/configuration. */
export function createMemberGranularServerBootstrap(config?:MemberServerBootstrapConfiguration){
  const missing:string[]=[];
  if(!config)missing.push('BOOTSTRAP_CONFIGURATION');
  if(config?.activation!=='SYNTHETIC_TEST_ONLY')missing.push('EXPLICIT_TEST_ACTIVATION');
  const d=config?.dependencies;
  if(!d||d.enabled!==true||d.environment!=='SYNTHETIC_TEST_ONLY'||typeof d.forSession!=='function'||typeof d.prepare!=='function'
    ||typeof d.now!=='function'||!Buffer.isBuffer(d.csrfKey)||d.csrfKey.length<32)missing.push('SERVER_HTTP_DEPENDENCIES');
  if(typeof config?.revocationCurrent!=='function')missing.push('REVOCATION_SOURCE');
  let handler:ReturnType<typeof createMemberGranularHttpBoundary>|undefined;
  if(!missing.length&&config&&d){
    const configured=config;
    // Per-request composition only. Retain P39's own repeated authority checks.
    const forSession=async(token:string):Promise<MemberServerCompositionDependencies>=>{
      const p=await d.forSession(token);
      if(!p||p.environment!=='SYNTHETIC_TEST_ONLY'||['readSession','identity','sessionActive','access','custody','selection','grantLedger','mandate','target','references','now']
        .some(k=>typeof(p as unknown as Record<string,unknown>)[k]!=='function')||p.backend?.mode!=='FIRESTORE_TEST_DOUBLE'
        ||p.backend.client?.projectId!=='demo-pandillas-p36'||typeof p.backend.client.doc!=='function'||typeof p.backend.client.runTransaction!=='function')throw Error('BOOTSTRAP_DEPENDENCIES_REJECTED');
      return {...p,sessionActive:async(t,actor)=>{
        if(t!==token||!actor?.institutionalUserId)return false;
        // Read current sources every time; a failure is denial, never authorization.
        try{return await p.sessionActive(t,actor)===true&&await configured.revocationCurrent(token,actor)===true;}catch{return false;}
      }};
    };
    try{handler=createMemberGranularHttpBoundary({...d,forSession});}catch{missing.push('HTTP_CONFIGURATION_REJECTED');}
  }
  return Object.freeze({
    institutionalActivation:'DISABLED' as const,
    testCompositionPrepared:!!handler,
    missingDependencies:Object.freeze(missing),
    pendingInstitutionalDependencies,
    handle:(request:Request)=>handler?handler(request):Promise.resolve(unavailable()),
  });
}
let configured:ReturnType<typeof createMemberGranularServerBootstrap>|undefined;
/** Explicit server test registration. No automatic bootstrap, environment switch or LIVE mode. */
export function registerMemberGranularServerBootstrap(config:MemberServerBootstrapConfiguration){
  if(configured)throw Error('BOOTSTRAP_ALREADY_CONFIGURED');
  const next=createMemberGranularServerBootstrap(config);
  if(!next.testCompositionPrepared)throw Error('BOOTSTRAP_CONFIGURATION_REJECTED');
  configured=next;return()=>{if(configured===next)configured=undefined;};
}
export async function dispatchBootstrappedMemberGranularHttp(request:Request){return configured?configured.handle(request):unavailable();}

/** Server-only preparation, separate from executable HTTP registration. No PREPARED result is authority. */
export function createMemberGranularPreparationBootstrap(config?:{activation:'SYNTHETIC_TEST_ONLY';authority:MemberAuthorityDependencies;canonical:Omit<MemberCanonicalDependencies,'authority'>}){
 const allowed=config?.activation==='SYNTHETIC_TEST_ONLY';
 const authority=createMemberGranularAuthorityProvider(allowed?config.authority:undefined);
 const canonical=createMemberGranularCanonicalPreparation(allowed&&config?{...config.canonical,authority}:undefined);
 return Object.freeze({institutionalActivation:'DISABLED' as const,prepare:canonical.prepare});
}
