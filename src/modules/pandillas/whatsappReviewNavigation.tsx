'use client';
import {createContext,useContext} from 'react';
import type {WaFindingState} from './whatsappReview';

export type WaReviewDestination={findingId?:string;gangId?:string;status?:WaFindingState};
export type WaReviewNavigation=WaReviewDestination&{requestId:number};
export type OpenWaReview=(destination:WaReviewDestination,trigger:HTMLElement)=>void;
const Navigation=createContext<OpenWaReview|null>(null);
export const PandillasWhatsappNavigationProvider=Navigation.Provider;
export const usePandillasWhatsappNavigation=()=>useContext(Navigation);
