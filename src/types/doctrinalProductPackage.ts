import type { AccessClassification } from '../utils/documentGovernance';
import type { ExploitationOutput } from './intelligenceExploitation';
export const PROFILE = 'PERFILADOR_DOCTRINAL_8_12_V1' as const;
export interface Binding {
 project: string; analysis: string; version: number; tasking: string; taskingVersion: number; geography: string; geographyVersion: number;
}
export interface Identity {
 institution:string; folio:string; date:string; author:string; classification:AccessClassification; handling:number; audience:string;
}
export interface Visual {
 kind:'RECTOR'|'CONTEXT'|'FIGURE'|'C5I'|'PHOTO'|'STREET_VIEW'; caption:string; png:string; derivativeApproved:boolean;
 nodes?:string[]; contextSeparated?:boolean; comparable?:boolean;
}
export interface Section {
 title:string; reading:string; source:string; date:string; ref:string; visuals:Visual[];
 metrics:{label:string;value:string;universe:string;date:string;limit:string}[]; denue:string[];
}
export interface Edition {
 binding:Binding; identity:Identity; objective:string; output:ExploitationOutput; actions:{group:keyof ExploitationOutput['recomendaciones'];index:number}[];
 sections:Section[];
}
export interface Acceptance {
 binding:Binding; editionDigest:string; backingDigest:string; reviewer:string; acceptedAt:string; status:'ACCEPTED'|'REVOKED';
}
export interface Authority {
 actor:string; mayReadExecutive:boolean; mayReadBacking:boolean; reviewerAuthorized:boolean; current:Binding; acceptance:Acceptance|null;
}
export type ReadAuthority=(project:string,session:unknown)=>Promise<Authority>;
export const inventories=['inventarios','universos','exclusiones','evaluaciones','procedencia','catalogos','huellas','custodia'] as const;
export interface Backing {binding:Binding; sections:Record<typeof inventories[number],{ref:string;detail:string}[]>}
export interface Page {title:string; lines:string[]; visuals:Visual[]}
export interface Product {kind:'A'|'B';identity:Identity;binding:Binding;pages:Page[]}
export interface Layout {pages:number; engine:string; font:string; objectLines:number; captions:number[]; anchorPages:number[];rectorPage:number}
export interface Converted {pdf:Buffer;layout:Layout}
