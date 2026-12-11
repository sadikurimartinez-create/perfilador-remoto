'use client';
import React,{createContext,useContext} from 'react';
import {createOrganizationOrdinaryClient} from './organizationLayoutOrdinaryClient';
const Context=createContext<ReturnType<typeof createOrganizationOrdinaryClient>|null>(null);
/** Explicit presentation root only; server gates remain mandatory. Not mounted by default. */
export function OrganizationOrdinaryUiProvider({origin,children}:{origin:string;children:React.ReactNode}){
 if(typeof window!=='undefined'&&window.location.origin!==origin)throw Error('ORDINARY_ORIGIN_REJECTED');
 const value=React.useMemo(()=>createOrganizationOrdinaryClient(origin,globalThis.fetch.bind(globalThis)),[origin]);
 return <Context.Provider value={value}>{children}</Context.Provider>;
}
export function useOrganizationOrdinaryClient(){return useContext(Context);}
