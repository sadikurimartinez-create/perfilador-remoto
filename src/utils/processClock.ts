'use client';
export type RunningProcess={id:number;title:string;startedAt:number};
let sequence=0;
const active=new Map<number,RunningProcess>(),listeners=new Set<()=>void>();
let snapshot:RunningProcess[]=[];
const notify=()=>{snapshot=[...active.values()];for(const listener of listeners)listener();};
export function beginProcess(title:string){const id=++sequence;active.set(id,{id,title,startedAt:Date.now()});notify();let ended=false;return ()=>{if(!ended){ended=true;active.delete(id);notify();}};}
export const processClockStore={subscribe(listener:()=>void){listeners.add(listener);return ()=>{listeners.delete(listener);};},getSnapshot:()=>snapshot};
export function processRequestTitle(input:RequestInfo|URL):string|null{
 try{const raw=typeof input==='string'?input:input instanceof URL?input.href:input.url,url=new URL(raw,window.location.href);if(url.origin!==window.location.origin||url.pathname.startsWith('/_next/')||/\.(?:js|css|png|svg|jpg|woff2?)$/.test(url.pathname))return null;
 if(url.pathname.includes('/reports/download'))return 'Preparando la descarga del informe';
 if(url.pathname.includes('/reports/reuse'))return 'Comprobando el informe guardado';
 if(url.pathname.includes('/institutional/reports'))return 'Generando el informe institucional';
 if(url.pathname.includes('document-governance'))return 'Registrando clasificación y folio';
 if(/geoint|sweep|streetview/i.test(url.pathname))return 'Procesando la consulta geográfica';
 if(/context-assistance|analysis|analisis/i.test(url.pathname))return 'Procesando el análisis';
 if(url.pathname.startsWith('/api/auth/'))return 'Comprobando la sesión';
 return 'Procesando la solicitud';}catch{return null;}
}
export function installProcessFetchTracking(target:Window=window){const original=target.fetch;const tracked:typeof fetch=async function(input,init){const title=processRequestTitle(input),end=title?beginProcess(title):()=>{};try{return await original.call(target,input,init);}finally{end();}};target.fetch=tracked;return ()=>{if(target.fetch===tracked)target.fetch=original;};}
