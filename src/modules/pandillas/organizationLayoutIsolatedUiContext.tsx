'use client';
import React,{createContext,useContext} from 'react';
import type {PandillasOrganizationMountProps} from './components/PandillasOrganizationMount';
type FixtureContext={audience:'E259_ISOLATED_ONLY';mount:PandillasOrganizationMountProps};
const Context=createContext<FixtureContext|null>(null);
/** Isolated harness root only. This presentation object never authenticates HTTP. */
export function OrganizationIsolatedUiProvider({value,children}:{value:FixtureContext;children:React.ReactNode}){
 const origin=value.mount.organizationHttpOrigin;
 if(value.audience!=='E259_ISOLATED_ONLY'||!value.mount.organizationIsolatedPorts||!origin)throw Error('ISOLATED_UI_PORTS_REQUIRED');
 const url=new URL(origin);
 if(url.origin!==origin||url.protocol!=='http:'||url.hostname!=='127.0.0.1'||(typeof window!=='undefined'&&window.location.origin!==origin))throw Error('ISOLATED_UI_ORIGIN_REJECTED');
 return <Context.Provider value={value}>{children}</Context.Provider>;
}
export function useOrganizationIsolatedMount(){return useContext(Context)?.mount;}
