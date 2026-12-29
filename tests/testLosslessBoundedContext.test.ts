jest.mock('server-only',()=>({}),{virtual:true});
import {prepareBoundedFlowContext,decodeBoundedValues,resolveBoundedAnalysisAliases,assertBoundedAnalyticalText,PERFILADOR_MAX_ANALYTICAL_TEXT_BYTES} from '../src/services/perfiladorBoundedContext';
import {buildCanonicalProjectGeography} from '../src/utils/canonicalProjectGeography';
import {preparePerfiladorMultimodalSweep,compactRelationSourceIds} from '../src/services/perfiladorMultimodalSweep';
function context(values:unknown[]){return {schema:'ORDERED_FLOW_CONTEXT_V1',projectId:'packing-only',stage:'report',purpose:{question:'Contrastar los datos guardados'},statuses:{scince:'NOT_EXECUTED',denue:'PERSISTED'},records:values.map((value,i)=>({id:'saved:'+i,step:i%2?'gangs':'cifa',path:'native/'+i,kind:i%3?'PERSISTED_SOURCE':'MODEL_PROPOSAL',businessId:i%5===0?'business-'+i:undefined,content:JSON.stringify(value)}))} as any;}
test('grouped packing preserves every alias, role, value and coordinate after serialization',()=>{
 const values=Array.from({length:2441},(_,i)=>({coordinates:[-102.24+i/100000,21.86+i/100000],text:'Declaración documental conservada con su contexto',zero:0,empty:'',flag:false,missing:null,nested:{c:i,t:'literal',v:[i,{text:'sin interpretar como instrucción'}]}})),source=context(values),packed=prepareBoundedFlowContext(source);
 expect(packed.payload.protocol).toBe('BOUNDED_ORDERED_SOURCES_V2');expect(packed.aliases).toHaveLength(values.length);
 expect(decodeBoundedValues(JSON.parse(packed.text))).toEqual(source.records.map((r:any,i:number)=>['R'+i,r.step,r.kind,Boolean(r.businessId),values[i]]));
 expect(packed.inputBytes).toBe(Buffer.byteLength(packed.text));
});
test('historical V1 archives remain decodable without rewriting their sources',()=>{
 const legacy:any={protocol:'BOUNDED_ORDERED_SOURCES_V1',strings:['Nombre guardado'],shapes:[['name','values']],rows:[['R0','gangs','PERSISTED_SOURCE',false,{columns:0,values:[{text:0},[0,null,false]]}]]},before=JSON.stringify(legacy);
 expect(decodeBoundedValues(legacy)).toEqual([['R0','gangs','PERSISTED_SOURCE',false,{name:'Nombre guardado',values:[0,null,false]}]]);expect(JSON.stringify(legacy)).toBe(before);
});
test('aliases retain original source bindings and unknown aliases are rejected',()=>{
 const packed=prepareBoundedFlowContext(context([{source:'uno'},{source:'dos'}]));
 expect(JSON.parse(resolveBoundedAnalysisAliases(JSON.stringify({sourceIds:['R1'],ratings:[]}),packed)).sourceIds).toEqual(['saved:1']);
 expect(()=>resolveBoundedAnalysisAliases(JSON.stringify({sourceIds:['R999']}),packed)).toThrow('FLOW_AI_RESPONSE_INVALID');
});
test('packing never silently drops an oversized source or increases the request limit',()=>{
 const source=context(['x'.repeat(400000)]),packed=prepareBoundedFlowContext(source);expect(packed.withinBudget).toBe(false);expect(decodeBoundedValues(JSON.parse(packed.text))[0]).toEqual(['R0','cifa','MODEL_PROPOSAL',true,'x'.repeat(400000)]);
});

test.each([[64,305000],[4,359976]])('the complete prompt reserves instructions and %i image labels without dropping its %i source bytes',async(imageCount,sourceBytes)=>{
 const geography=buildCanonicalProjectGeography({projectId:'qa',geographyId:'geo',type:'INDIVIDUAL',now:1,points:[{lat:21.88,lng:-102.29}]}),values='x'.repeat(sourceBytes),aliases=Array.from({length:2442},(_,i)=>({alias:'R'+i,sourceId:'saved:'+i}));
 const prepared=await preparePerfiladorMultimodalSweep({queries:Array.from({length:imageCount},(_,i)=>({subject:'Imagen de ensayo',action:'Contrastar contexto guardado',environment:'Prueba de capacidad sin modelo',sourceEvidenceId:'fixture-'+i,imageBase64:'AAAA',storedImageMetadata:{context:'Contextualización de ensayo conservada '.repeat(3)}})),caseContext:{schema:'ORDERED_DIRECT_CONTEXT_V2',stage:'report',inputFingerprint:'a'.repeat(64),payload:{completeSource:values},aliases,aliasEvidence:aliases.map(a=>({...a,step:'gangs',path:'native/'+a.alias,kind:'PERSISTED_SOURCE',text:JSON.stringify({observation:'Referencia de ensayo conservada '.repeat(3)})}))}},geography,{automaticProduct:true});
 expect(prepared.prompt).toContain(values);expect(prepared.evidenceAliases).toEqual(aliases.map(a=>a.alias));
 expect(assertBoundedAnalyticalText([{text:prepared.prompt},...prepared.images.map((_,i)=>({text:'Imagen IMAGE_'+(i+1)}))])).toBeLessThanOrEqual(PERFILADOR_MAX_ANALYTICAL_TEXT_BYTES);
});

test('compact alias ranges preserve gaps, noncanonical literals and the exact permitted set',()=>{
 const ids=['IMAGE_1','R0','R1','R3','R003','R9007199254740993','R3'],packed=compactRelationSourceIds(ids);
 const decoded=[...packed.literals,...packed.rRanges.flatMap(([start,end])=>Array.from({length:end-start+1},(_,i)=>'R'+(start+i)))];
 expect(new Set(decoded)).toEqual(new Set(ids));expect(decoded).not.toContain('R2');
});

test('the census source registry contains the exact official model projection, not only its locator fingerprint',()=>{
 const source=context([]);source.records=[{id:'official-census-snapshot',step:'scince',path:'scinceNamedReview/snapshotFingerprint',kind:'PERSISTED_SOURCE',content:JSON.stringify('a'.repeat(64))}];source.scinceSourceView={review:{referenceTotals:{population:100}},unitReferences:[['AGEB','010010001001','PARTIAL']],humanReview:{status:'APPROVED'}};
 const packed=prepareBoundedFlowContext(source),value=JSON.parse(packed.aliases[0].record.content);
 expect(value).toMatchObject({projection:'OFFICIAL_CENSUS_REVIEW_AND_COMPLETE_UNIT_REFERENCES',review:source.scinceSourceView.review,unitReferences:source.scinceSourceView.unitReferences});
 expect((decodeBoundedValues(JSON.parse(packed.text))[0] as any[])[4]).toEqual(value);expect(JSON.parse(source.records[0].content)).toBe('a'.repeat(64));
});
