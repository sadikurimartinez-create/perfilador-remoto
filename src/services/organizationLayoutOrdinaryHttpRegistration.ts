import 'server-only';
import {createOrdinaryOrganizationHttp,type OrdinaryOrganizationHttpDependencies} from './organizationLayoutOrdinaryHttp';
let registered:ReturnType<typeof createOrdinaryOrganizationHttp>|undefined;
/** No default registration or environment lookup. Requires a later authorized server root. */
export function registerOrdinaryOrganizationHttp(deps:OrdinaryOrganizationHttpDependencies){
 if(registered)throw Error('ORDINARY_ALREADY_REGISTERED');const value=createOrdinaryOrganizationHttp(deps);registered=value;
 return ()=>{if(registered===value)registered=undefined;};
}
const unavailable=()=>new Response(JSON.stringify({error:'INSTITUTIONAL_ACTIVATION_DISABLED'}),{status:503,headers:{'Content-Type':'application/json','Cache-Control':'private, no-store','Vary':'Cookie, Origin'}});
export const dispatchOrdinaryLayout=(request:Request)=>registered?registered.layout(request):Promise.resolve(unavailable());
export const dispatchOrdinarySelection=(request:Request)=>registered?registered.selection(request):Promise.resolve(unavailable());

export const dispatchOrdinaryDocumentary=(request:Request)=>registered?.documentary?registered.documentary(request):Promise.resolve(unavailable());
