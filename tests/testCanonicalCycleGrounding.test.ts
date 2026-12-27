jest.mock('server-only',()=>({}),{virtual:true});
import {cycleFixture,at} from './helpers/intelligenceCycleFixture';
import {documentaryEvidenceCards,buildAnalyticalBridge,cycleHash} from '../src/utils/perfiladorAnalyticalBridge';
import {validateCleanJudgment} from '../src/utils/intelligenceJudgmentValidation';
import {assertCanonicalCycleGrounding} from '../src/utils/canonicalCycleGrounding';
import {parseCanonicalCyclePrivateDraft} from '../src/utils/canonicalCyclePrivateDraft';
function fixture(){
 const f=cycleFixture(),records=[...f.records,...[['denue','Establecimientos registrados',17],['incidence','Reportes agregados',29],['cifa','Noticias por corroborar',2]].map(([step,label,value])=>({id:step+'-qa',step,path:step+'/fixture',kind:'PERSISTED_SOURCE',content:JSON.stringify({label,value,scope:'Ámbito contextual de prueba'})}))];
 const cards=documentaryEvidenceCards(records as any,'Área contextual QA'),tasking=structuredClone(f.tasking);tasking.payload.collection_plan=['FIELD','SCINCE','DENUE','C5I','OSINT'].map(source=>({...f.tasking.payload.collection_plan[0],source:source as any}));
 const fingerprint=cycleHash(records),evaluation={...f.evaluation,inputFingerprint:fingerprint,choices:{...f.evaluation.choices,cardIds:cards.map(c=>c.id)}};
 const bridge=buildAnalyticalBridge(f.cycle.projectId,tasking,cards,[evaluation],fingerprint,at),output=structuredClone(f.output),ref=(source:string)=>bridge.bundle.curated_evidence.find(e=>e.source===source)!.evidence_ref;
 output.brechas_verificacion=bridge.bundle.intelligence_gaps.slice(0,2).map(g=>({...f.output.brechas_verificacion[0],gap_code:g.code,source:g.source}));
 return {bridge,output,ref};
}
test('five admitted layers cannot be silently reduced to a field-only conclusion',()=>{
 const f=fixture();expect(()=>validateCleanJudgment(f.output,f.bridge.bundle)).not.toThrow();
 expect(()=>assertCanonicalCycleGrounding(f.output,f.bridge.bundle)).toThrow('SCINCE, DENUE, C5I, OSINT');
});
test('citing each layer separately does not replace an explicit cross-layer premise',()=>{
 const f=fixture();f.output.premisas_e_inferencias=['FIELD','SCINCE','DENUE','C5I','OSINT'].map(source=>({...f.output.premisas_e_inferencias[0],evidence_refs:[f.ref(source)]}));
 expect(()=>assertCanonicalCycleGrounding(f.output,f.bridge.bundle)).toThrow('contraste explícito');
});
function crossed(){const f=fixture(),base=f.output.premisas_e_inferencias[0];f.output.premisas_e_inferencias=[{...base,evidence_refs:[f.ref('FIELD'),f.ref('SCINCE')],text:'La observación puntual se contrasta con 120 habitantes de referencia censal, con universos distintos.'},{...base,evidence_refs:[f.ref('DENUE'),f.ref('C5I'),f.ref('OSINT')],text:'El contexto contiene 17 establecimientos, 29 reportes agregados y 2 noticias; la coincidencia no demuestra causalidad.'}];return f;}
test('grounded comparisons may state limits instead of inventing corroboration',()=>{
 const f=crossed();expect(()=>validateCleanJudgment(f.output,f.bridge.bundle)).not.toThrow();
 expect(assertCanonicalCycleGrounding(f.output,f.bridge.bundle)).toMatchObject({numericScope:'CITED_REFERENCES',crossSourcePremises:2,usedSources:['C5I','DENUE','FIELD','OSINT','SCINCE']});
});
test('a census figure cannot be reassigned to DENUE just because it exists elsewhere in the bundle',()=>{
 const f=crossed();f.output.premisas_e_inferencias.push({...f.output.premisas_e_inferencias[0],evidence_refs:[f.ref('DENUE')],text:'DENUE registra 120 establecimientos.'});
 expect(()=>assertCanonicalCycleGrounding(f.output,f.bridge.bundle)).toThrow('Premisa 3: las cifras 120');
});
test('the executive numeric claim must be developed in grounded premises; proposed targets stay separate',()=>{
 const f=crossed();f.output.dictamen_ejecutivo='Se requieren 999 verificaciones.';expect(()=>assertCanonicalCycleGrounding(f.output,f.bridge.bundle)).toThrow('dictamen');
 f.output.dictamen_ejecutivo='Priorizar la verificación del cruce.';f.output.recomendaciones.situacional[0].metrica='Propuesta: realizar 999 verificaciones; no son observaciones realizadas.';expect(()=>assertCanonicalCycleGrounding(f.output,f.bridge.bundle)).not.toThrow();
});

test('the concise executive can use a native figure from the sources cited in its premises',()=>{
 const f=crossed(),source=f.bridge.bundle.curated_evidence.find(e=>e.source==='SCINCE')!;
 source.summary+=' Año de referencia 2020; viviendas registradas: 54.';
 f.output.dictamen_ejecutivo='El contexto censal 2020 registra 54 viviendas; requiere verificación actual.';
 expect(()=>assertCanonicalCycleGrounding(f.output,f.bridge.bundle)).not.toThrow();
});
test('single-layer limited analysis stays valid and preserves the source input',()=>{const f=cycleFixture(),before=structuredClone(f.bridge.bundle);expect(()=>assertCanonicalCycleGrounding(f.output,f.bridge.bundle)).not.toThrow();expect(f.bridge.bundle).toEqual(before);});

test('an unsupported lens reaches private review but cannot pass final admission',()=>{
 const f=cycleFixture();f.output.premisas_e_inferencias[0].lens='CONVERGENCIA_TEMPORAL';
 expect(parseCanonicalCyclePrivateDraft(JSON.stringify(f.output))).toEqual(f.output);
 expect(()=>validateCleanJudgment(f.output,f.bridge.bundle)).toThrow('LENS_WITHOUT_PREMISES');
});
test('private review still rejects wrong shape, enum, credentials and uncontrolled arrays',()=>{
 const f=cycleFixture();
 for(const value of [{...f.output,unexpected:'x'},{...f.output,status:'CERTIFIED'},{...f.output,dictamen_ejecutivo:'api_key=PRIVATE_VALUE'},{...f.output,supuestos_clave:Array(101).fill(f.output.supuestos_clave[0])}])expect(()=>parseCanonicalCyclePrivateDraft(JSON.stringify(value))).toThrow();
});
