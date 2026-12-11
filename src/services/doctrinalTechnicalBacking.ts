import 'server-only';
import {digest} from './doctrinalAcceptedAnalysis';
import {inventories,type Acceptance,type Backing,type Edition,type Product} from '../types/doctrinalProductPackage';
export function technicalProduct(e:Edition,b:Backing,a:Acceptance):Product{
 if(digest(b.binding)!==digest(e.binding)||digest(b)!==a.backingDigest)throw Error('BACKING_MISMATCH');
 const refs=new Set<string>();
 const pages=inventories.map(title=>{
  const rows=b.sections[title]; if(!Array.isArray(rows))throw Error('INCOMPLETE_BACKING');
  const lines=rows.map(r=>{if(!r.ref?.trim()||!r.detail?.trim())throw Error('INVALID_RECORD');refs.add(r.ref);return r.ref+' · '+r.detail;});
  return {title,lines:lines.length?lines:['Sin registros en este inventario.'],visuals:[]};
 });
 if(e.sections.some(s=>!refs.has(s.ref)))throw Error('UNRESOLVED_REFERENCE');
 return {kind:'B',binding:b.binding,identity:e.identity,pages};
}
