import 'server-only';
import {createHash} from 'node:crypto';
import {ACCESS_CLASSIFICATIONS} from '../utils/documentGovernance';
import type {Authority,Binding,Edition} from '../types/doctrinalProductPackage';
function canonical(value:unknown):unknown {
 if(Array.isArray(value))return value.map(canonical);
 if(value && typeof value==='object')return Object.fromEntries(Object.entries(value).sort(([a],[b])=>a<b?-1:a>b?1:0).map(([k,v])=>[k,canonical(v)]));
 return value;
}
export const digest=(value:unknown)=>createHash('sha256').update(JSON.stringify(canonical(value))).digest('hex');
export function validBinding(b:Binding){
 return [b.project,b.analysis,b.tasking,b.geography].every(s=>typeof s==='string'&&s.trim())&&[b.version,b.taskingVersion,b.geographyVersion].every(n=>Number.isSafeInteger(n)&&n>0);
}
export function accepted(edition:Edition,state:Authority,now=Date.now()){
 const a=state.acceptance, i=edition.identity;
 if(!state.actor?.trim()||state.mayReadExecutive!==true||state.mayReadBacking!==true||state.reviewerAuthorized!==true||!a?.reviewer?.trim()||a.status!=='ACCEPTED')throw Error('ACCEPTANCE_REQUIRED');
 if(!validBinding(edition.binding)||digest(edition.binding)!==digest(state.current)||digest(state.current)!==digest(a.binding)||a.editionDigest!==digest(edition))throw Error('STALE_ACCEPTANCE');
 const at=Date.parse(a.acceptedAt);
 if(!Number.isFinite(at)||at>now||!/^\d{4}-\d\d-\d\dT/.test(a.acceptedAt)||!a.backingDigest?.match(/^[a-f0-9]{64}$/))throw Error('INVALID_ACCEPTANCE');
 if(!ACCESS_CLASSIFICATIONS.includes(i.classification)||!Number.isInteger(i.handling)||i.handling<1||i.handling>5||![i.institution,i.author,i.audience,i.folio].every(s=>s?.trim())||!/^\d{4}-\d\d-\d\d$/.test(i.date)||new Date(i.date).toISOString().slice(0,10)!==i.date)throw Error('IDENTITY_REQUIRED');
 if(edition.output.schema!=='EXPLOITATION_OUTPUT_V1'||edition.output.review_status!=='PENDING'||edition.output.nivel_confianza.level==='ALTO')throw Error('OUTPUT_UNSUPPORTED');
 return a;
}
