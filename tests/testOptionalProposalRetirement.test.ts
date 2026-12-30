jest.mock('server-only',()=>({}),{virtual:true});
import {retireUnsupportedOptionalProposals} from '../src/services/perfiladorOptionalProposalRetirement';
const candidate=()=>({analysis:'Narrativa original',observations:['Observación conservada','Inferencia rechazada'],geointProduct:{objectiveAnswer:'Objetivo original',relations:[{id:'G1',statement:'Inferencia rechazada'},{id:'G2',statement:'Relación conservada'}],checks:[{relationIds:['G1','G2'],action:'Comprobación conjunta'},{relationIds:['G2'],action:'Comprobación conservada'}]},operationalJudgment:{sensitiveAssumption:'Supuesto original',alternatives:[{kind:'MAIN',explanation:'Explicación original'},{kind:'ALTERNATIVE',explanation:'Explicación rival original'}],actions:[{purpose:'Acción original'}]},sources:[{id:'R0',reference:'Original conservado'}]});
const error=(...fields:string[])=>({message:'MULTIMODAL_GEOINT_SCOPE_EXCEEDED',issues:fields.map(field=>({field,reason:'STATIC_PHOTO_HAS_NO_BEHAVIOURAL_MEASUREMENT'}))});
test('optional retirement preserves every other field and retires dependent checks without rewiring them',()=>{
 const original=candidate(),raw=JSON.stringify(original),result=retireUnsupportedOptionalProposals(raw,error('geointProduct.relations.0.statement','observations.1'))!;
 const clean=JSON.parse(result.text);expect(clean.geointProduct.relations).toEqual([original.geointProduct.relations[1]]);expect(clean.geointProduct.checks).toEqual([original.geointProduct.checks[1]]);expect(clean.observations).toEqual([original.observations[0]]);expect(clean.operationalJudgment).toEqual(original.operationalJudgment);expect(clean.geointProduct.objectiveAnswer).toBe(original.geointProduct.objectiveAnswer);expect(clean.sources).toEqual(original.sources);expect(JSON.stringify(original)).toBe(raw);
});
test.each(['geointProduct.objectiveAnswer','geointProduct.objectiveSourceIds','operationalJudgment.sensitiveAssumption','operationalJudgment.alternatives.0.explanation','operationalJudgment.actions.0.purpose','sourceNarrative','geointProduct.relations'])('required or aggregate failure %s cannot be replaced or silently removed',field=>{
 expect(retireUnsupportedOptionalProposals(JSON.stringify(candidate()),error('geointProduct.relations.0.statement',field))).toBeNull();
});
test('structural, unknown-index and last-relation failures remain blocked',()=>{
 const raw=JSON.stringify(candidate());expect(retireUnsupportedOptionalProposals(raw,{message:'MULTIMODAL_GEOINT_PRODUCT_INVALID',issues:[]})).toBeNull();expect(retireUnsupportedOptionalProposals(raw,error('geointProduct.relations.999.statement'))).toBeNull();expect(retireUnsupportedOptionalProposals(raw,error('geointProduct.relations.0.statement','geointProduct.relations.1.statement'))).toBeNull();
});
