/** Explicit process-local registration; no SDK, credentials, routes or defaults. */
import type {IsolatedOrganizationHttpDependencies} from './organizationLayoutHttpBoundary';
type Registration={destinations:IsolatedOrganizationHttpDependencies['destinations'];layout:(request:Request)=>Promise<Response>;selection:(request:Request)=>Promise<Response>};
let registered:Registration|undefined;
export function registerExplicitIsolatedOrganizationHttp(value:Registration){
 const d=value.destinations;
 if(!d||d.sqlHost!=='127.0.0.1'||d.sqlPort!==5432||d.sqlDatabase!=='Perfil_Remoto_E25_9_Test'||d.sqlUser!=='e259_test_selection_client'||d.firestoreHost!=='127.0.0.1:8085'||d.firestoreProject!=='demo-e25-9'||typeof value.layout!=='function'||typeof value.selection!=='function'||registered)throw Error('ISOLATED_REGISTRATION_REJECTED');
 registered=Object.freeze({...value,destinations:Object.freeze({...d})});
 return ()=>{if(registered?.layout===value.layout)registered=undefined;};
}
const unavailable=()=>new Response(JSON.stringify({error:'ISOLATED_BOOTSTRAP_REQUIRED'}),{status:503,headers:{'Content-Type':'application/json','Cache-Control':'private, no-store','Vary':'Cookie, Origin'}});
export async function dispatchExplicitIsolatedOrganizationHttp(request:Request){return registered?registered.layout(request):unavailable();}
export async function dispatchExplicitIsolatedSelection(request:Request){return registered?registered.selection(request):unavailable();}
