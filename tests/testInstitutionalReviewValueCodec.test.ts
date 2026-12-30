import {encodeInstitutionalReviewValue,decodeInstitutionalReviewValue} from '../src/utils/institutionalReviewValueCodec';
import {canonicalSemanticValue} from '../src/utils/institutionalDocumentSemanticIntegrity';
import {canonicalJsonChunks} from '../src/utils/canonicalJsonChunks';
import {createHash} from 'node:crypto';
const digest=(value:any)=>{const h=createHash('sha256');for(const b of canonicalJsonChunks(value))h.update(b);return h.digest('hex');};

test('repeated equal values from distinct objects retain every original record and tail',()=>{
 const value={sources:Array.from({length:180},(_,i)=>({id:'source-'+i,text:'Texto íntegro con acentos y 👁. '.repeat(200),values:[0,false,null,'$text',{'$literal':'original'}]})),last:'NO_OMITIR_EL_FINAL'};
 const packed=encodeInstitutionalReviewValue(value),decoded=decodeInstitutionalReviewValue(JSON.parse(JSON.stringify(packed)));
 expect(decoded).toEqual(value);expect(digest(decoded)).toBe(digest(value));expect(Buffer.byteLength(JSON.stringify(packed))).toBeLessThan(Buffer.byteLength(JSON.stringify(value))/3);
});
test('a logically repeated graph beyond 128 MiB fits without materializing or truncating its expanded JSON',()=>{
 const text='x'.repeat(32768),value={records:Array.from({length:4100},()=>({text,tail:'conservado'}))},packed=encodeInstitutionalReviewValue(value),decoded=decodeInstitutionalReviewValue(packed);
 expect(packed.logicalBytes).toBeGreaterThan(128*1024*1024);expect(Buffer.byteLength(JSON.stringify(packed))).toBeLessThan(150000);expect(decoded.records).toHaveLength(4100);expect(decoded.records[4099]).toEqual(value.records[4099]);expect(decoded.records[0]).toBe(decoded.records[4099]);
 expect(()=>encodeInstitutionalReviewValue({records:Array(17000).fill({text})})).toThrow('REPORT_REVIEW_SNAPSHOT_LIMIT_EXCEEDED');
});
test('binary views preserve only their actual bytes, their extra metadata and canonical seals',()=>{
 const source=new Uint8Array([99,0,1,255,77]),view=source.subarray(1,4);(view as any).note='Metadato íntegro';const value={visual:view},decoded=decodeInstitutionalReviewValue(encodeInstitutionalReviewValue(value));
 expect(Array.from(decoded.visual)).toEqual([0,1,255]);expect(decoded.visual.note).toBe('Metadato íntegro');expect(canonicalSemanticValue(decoded)).toBe(canonicalSemanticValue(value));
});
test('reserved-looking keys are literal data and cannot change object prototypes',()=>{
 const value=JSON.parse('{"__proto__":{"polluted":true},"nodes":["o",1],"encoding":"CANONICAL_VALUE_DAG_V1","$text":0}'),decoded=decodeInstitutionalReviewValue(encodeInstitutionalReviewValue(value));
 expect(canonicalSemanticValue(decoded)).toBe(canonicalSemanticValue(value));expect(Object.getPrototypeOf(decoded)).toBe(Object.prototype);expect(({} as any).polluted).toBeUndefined();expect(Object.hasOwn(decoded,'__proto__')).toBe(true);
});
test('forward, cyclic and forged-size references are rejected instead of trusted',()=>{
 const good=encodeInstitutionalReviewValue({source:'original'}),forward=structuredClone(good);forward.nodes[0]=['a',[0]];expect(()=>decodeInstitutionalReviewValue(forward)).toThrow();
 expect(()=>decodeInstitutionalReviewValue({...good,logicalBytes:good.logicalBytes+1})).toThrow();const cycle:any={};cycle.self=cycle;expect(()=>encodeInstitutionalReviewValue(cycle)).toThrow('CANONICAL_JSON_CYCLE');
 const bad=encodeInstitutionalReviewValue(new Uint8Array([1,2]));bad.nodes[0]=['y','@@==',[]];expect(()=>decodeInstitutionalReviewValue(bad)).toThrow();
});
