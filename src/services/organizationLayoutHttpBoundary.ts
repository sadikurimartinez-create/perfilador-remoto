/** Local HTTP security wrapper. No routes registered, SDK, pool or default authority. */
import {createOrganizationHttpSecurity} from './organizationLayoutHttpSecurity';
import {validOrganizationTransportRequest,type OrganizationTransportHandler} from '../modules/pandillas/organizationLayoutTransport';
import {validateOrganizationLoadResult,validateOrganizationSaveResult} from '../modules/pandillas/organizationLayoutPersistenceContract';
import {validateOrganizationInitialContext} from '../modules/pandillas/organizationLayoutInitialContext';
export interface IsolatedOrganizationHttpDependencies {
 origin:string;csrfKey:Buffer;now:()=>number;
 destinations:{sqlHost:'127.0.0.1';sqlPort:5432;sqlDatabase:'Perfil_Remoto_E25_9_Test';sqlUser:'e259_test_selection_client';firestoreHost:'127.0.0.1:8085';firestoreProject:'demo-e25-9'};
 /** Must verify the actual HttpOnly ceipol_session server cookie, never body authority. */
 readVerifiedSession:(request:Request)=>Promise<string|null>;
 /** Bind readSession to this verified token and reuse createOrganizationLayoutServerComposition. */
 handlerForSession:(session:string)=>OrganizationTransportHandler;
}
export function createIsolatedOrganizationHttpBoundary(deps:IsolatedOrganizationHttpDependencies){
 const expected={sqlHost:'127.0.0.1',sqlPort:5432,sqlDatabase:'Perfil_Remoto_E25_9_Test',sqlUser:'e259_test_selection_client',firestoreHost:'127.0.0.1:8085',firestoreProject:'demo-e25-9'};
 const origin=new URL(deps.origin);
 if(origin.origin!==deps.origin||origin.protocol!=='http:'||origin.hostname!=='127.0.0.1'||origin.username||origin.password
  ||!Buffer.isBuffer(deps.csrfKey)||deps.csrfKey.length<32||typeof deps.now!=='function'||typeof deps.readVerifiedSession!=='function'||typeof deps.handlerForSession!=='function'
  ||!deps.destinations||Object.keys(deps.destinations).sort().join(',')!==Object.keys(expected).sort().join(',')
  ||Object.entries(expected).some(([key,value])=>deps.destinations[key as keyof typeof expected]!==value))throw Error('ISOLATED_HTTP_DEPENDENCIES_REJECTED');
 return createOrganizationHttpSecurity({...deps,path:'/api/pandillas/dossier/organization-layout',limit:256*1024,
  validRequest:validOrganizationTransportRequest,
  invoke:(session,body,signal)=>deps.handlerForSession(session)(body,{signal}),
  validResponse:(body:any,result:any)=>{
   if(!result||result.operation!==body.operation)return false;
   if(result.operation==='LOAD'&&result.delivery.outcome.ok)return validateOrganizationLoadResult(result.delivery.outcome.result,result.delivery.validationContext).valid
    &&(result.delivery.initialContext===undefined||validateOrganizationInitialContext(result.delivery.initialContext).valid);
   return result.operation!=='SAVE'||!result.outcome.ok||validateOrganizationSaveResult(result.outcome.result).valid;
  }});
}
