/** ADR-PERF-02 §6: export provenance, never reusable credentials. Original
 * storage records and acquisition URLs are not mutated by this projection. */
export function redactInstitutionalExport(value:unknown):unknown{
 const seen=new WeakMap<object,unknown>();
 const credential=/^(?:token|access[_-]?token|refresh[_-]?token|id[_-]?token|api[_-]?key|apikey|password|client[_-]?secret|private[_-]?key|authorization|cookie|set-cookie)$/i;
 const text=(s:string)=>s
  .replace(/([?&](?:amp;)?(?:token|access_token|refresh_token|api_key|apikey|key|X-Goog-Signature|X-Goog-Credential|X-Goog-Security-Token|X-Amz-Signature|X-Amz-Credential|X-Amz-Security-Token)=)(?:\[credencial reservada\]|[^&\s#"'<>]+)/gi,'$1[credencial reservada]')
  .replace(/\b(Bearer|Basic)\s+[A-Za-z0-9+/_=.-]+/gi,'$1 [credencial reservada]')
  .replace(/https?:\/\/[^\s/@]+:[^\s/@]+@/gi,'https://[credencial reservada]@')
  .replace(/-----BEGIN (?:RSA |EC )?PRIVATE KEY-----[\s\S]*?-----END (?:RSA |EC )?PRIVATE KEY-----/g,'[credencial reservada]');
 const visit=(v:any):any=>{
  if(typeof v==='string')return text(v);
  if(!v||typeof v!=='object'||ArrayBuffer.isView(v)||v instanceof ArrayBuffer)return v;
  const previous=seen.get(v);if(previous)return previous;
  const out:any=Array.isArray(v)?[]:Object.create(null);seen.set(v,out);
  for(const key of Object.keys(v))out[key]=credential.test(key)&&v[key]!=null?'[credencial reservada]':visit(v[key]);
  return out;
 };
 return visit(value);
}
