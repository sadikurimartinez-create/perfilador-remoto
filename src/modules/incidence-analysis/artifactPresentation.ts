import {AnalysisError} from './model';
type ArtifactInfo={key:string;name:string;mime:string;bytes:number;sha256:string};
export function projectPresentationArtifacts(artifacts:ArtifactInfo[],bindings:unknown):ArtifactInfo[]{
 if(bindings===null||bindings===undefined)return artifacts;
 if(typeof bindings!=='object'||Array.isArray(bindings))throw new AnalysisError('PRODUCT_INTEGRITY_FAILED',409);
 const entries=Object.entries(bindings as Record<string,unknown>),used=new Set<string>();
 if(!entries.length)return artifacts;
 const current=entries.map(([key,value])=>{
  if(!/^[-a-z0-9]{1,40}$/.test(key)||typeof value!=='string'||!/^[-a-z0-9]{1,80}$/.test(value))throw new AnalysisError('PRODUCT_INTEGRITY_FAILED',409);
  const artifact=artifacts.find(a=>a.key===value);if(!artifact)throw new AnalysisError('PRODUCT_INTEGRITY_FAILED',409);
  used.add(value);return {...artifact,key};
 });
 const aliases=new Set(entries.map(([key])=>key));
 return [...current,...artifacts.filter(a=>!used.has(a.key)).map(a=>({...a,key:aliases.has(a.key)?'history-'+a.key:a.key,name:'Anterior-'+a.name}))];
}
