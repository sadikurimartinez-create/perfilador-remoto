import type {OrganizationDocumentaryProvider} from './organizationDocumentaryEvidence';
import {createOrganizationHttpJsonClient,ORGANIZATION_LAYOUT_HTTP_PATH} from './organizationLayoutHttpClient';
import {validOrganizationSelectionReference,validOrganizationTransportRequest,type OrganizationTransportHandler} from './organizationLayoutTransport';
import type {SelectionTransport} from './usePandillasMasterSelection';
export const ORDINARY_LAYOUT_PATH='/api/pandillas/dossier/organization-layout-ordinary';
export const ORDINARY_SELECTION_PATH='/api/pandillas/dossier/organization-selection';
/** Presentation transport only. This configuration grants no READ/WRITE or activation. */
export function createOrganizationOrdinaryClient(origin:string,fetcher:typeof fetch){
 const u=new URL(origin);
 if(u.origin!==origin||u.protocol!=='https:'||u.username||u.password||['localhost','127.0.0.1','[::1]'].includes(u.hostname)||typeof fetcher!=='function')throw Error('ORDINARY_ORIGIN_REJECTED');
 const layout:OrganizationTransportHandler=createOrganizationHttpJsonClient({origin,fetch:fetcher},ORDINARY_LAYOUT_PATH,validOrganizationTransportRequest,(r,v)=>v?.operation===r.operation);
 const call=createOrganizationHttpJsonClient({origin,fetch:fetcher},ORDINARY_SELECTION_PATH,r=>!!r&&['OPEN','CHANGE','CLOSE','DIAGNOSE'].includes(r.operation),(_r,v)=>!!v&&typeof v.status==='string',['READ_DENIED','SESSION_REJECTED','CUSTODY_UNAVAILABLE','MASTER_SCOPE_STALE','SELECTION_STALE','SELECTION_CONFLICT','DEPENDENCY_UNAVAILABLE','INVALID_REQUEST']);
 const selection:SelectionTransport=input=>call(input,{signal:new AbortController().signal});
 const readDocumentary=createOrganizationHttpJsonClient({origin,fetch:fetcher},'/api/pandillas/dossier/organization-documentary',validOrganizationSelectionReference,(r,v)=>!!v&&Object.keys(v).sort().join(',')==='photos,relationSource,relationships,scope,selection'&&validOrganizationSelectionReference(v.selection)&&Object.keys(r).every(k=>r[k]===v.selection[k])&&v.relationSource==='BLOCKED'&&Array.isArray(v.relationships)&&v.relationships.length===0);
 const documentary:OrganizationDocumentaryProvider=(reference,{signal})=>readDocumentary(reference,{signal});
 return Object.freeze({layout,selection,documentary});
}
