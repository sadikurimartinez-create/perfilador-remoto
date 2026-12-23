jest.mock('server-only',()=>({}),{virtual:true});
import {buildCanonicalProjectGeography} from '@/utils/canonicalProjectGeography';
import {preparePerfiladorMultimodalSweep,parsePerfiladorMultimodalResult,PERFILADOR_GEOINT_PRODUCT} from '@/services/perfiladorMultimodalSweep';

const geography=buildCanonicalProjectGeography({projectId:'qa',geographyId:'geo',type:'INDIVIDUAL',now:1,points:[{lat:21.88,lng:-102.29}]});
async function prepare(scince='CURRENT'){
 const aliasEvidence=['scince','incidence','denue'].map((step,i)=>({alias:'R'+i,sourceId:'source-'+i,text:JSON.stringify({records:10}),step,path:step+'/referenceTotals',kind:'PERSISTED_SOURCE'}));
 return preparePerfiladorMultimodalSweep({queries:[{subject:'Acceso observado',action:'Contrastar fuentes',environment:'Lugar documentado',imageBase64:'AAAA'}],caseContext:{schema:'ORDERED_DIRECT_CONTEXT_V2',stage:'report',inputFingerprint:'a'.repeat(64),sourceStatuses:{scince,incidence:'PERSISTED',denue:'PERSISTED'},aliases:aliasEvidence.map(a=>({alias:a.alias,sourceId:a.sourceId})),aliasEvidence,payload:{}}},geography);
}
function response(){return {analysis:'Descripción territorial propuesta a partir de los insumos guardados.',sourceIds:['IMAGE_1'],observations:[],operationalJudgment:{confidence:{level:'BAJO',reason:'Las fuentes tienen distinta resolución y no incluyen observación repetida.'},alternatives:[{kind:'MAIN',explanation:'El obstáculo podría restringir el paso.',sourceIds:['IMAGE_1'],weakeningEvidence:'Una toma del mismo acceso despejado debilitaría la interpretación.'},{kind:'ALTERNATIVE',explanation:'La ocupación puede ser ocasional.',sourceIds:['IMAGE_1'],weakeningEvidence:'No existe una segunda observación fechada.'}],sensitiveAssumption:'La condición visible sigue presente; otra observación puede cambiar el juicio.',actions:[{kind:'SITUACIONAL',sourceIds:['IMAGE_1'],place:'Acceso documentado',time:'Pendiente de confirmación',responsible:'Área de movilidad propuesta',purpose:'Comprobar la continuidad del paso.',proportionality:'Observar sin atribuir infracciones.',measure:'Ficha fechada y fotografía comparable.'}]},geointProduct:{schema:PERFILADOR_GEOINT_PRODUCT,geographyId:'geo',objectiveAnswer:'La imagen permite describir el acceso visible, sin acreditar su persistencia ni un vínculo causal con los registros de incidencia.',objectiveSourceIds:['IMAGE_1'],relations:[{id:'G1',kind:'INFORMATION_GAP',statement:'Las fuentes guardadas tienen coberturas diferentes; falta una observación repetida para contrastar el mecanismo propuesto.',sourceIds:['R1','R2'],limitation:'La coincidencia territorial no acredita causalidad ni un riesgo individual.'}],checks:[],limitations:['Propuesta pendiente de revisión humana y comprobación en campo.']}};}
test('a final synthesis cannot ignore a current admitted census layer',async()=>{
 const prepared=await prepare(),draft=response();
 expect(prepared.prompt).toContain('exampleSourceIds');
 expect(()=>parsePerfiladorMultimodalResult(draft,prepared)).toThrow('MULTIMODAL_GEOINT_SCOPE_EXCEEDED');
 try{parsePerfiladorMultimodalResult(draft,prepared);}catch(error){expect((error as any).issues).toContainEqual({field:'geointProduct.relations',reason:'ADMITTED_LAYER_NOT_CONTRASTED:scince'});}
 expect(()=>parsePerfiladorMultimodalResult(draft,prepared,{intermediateDraft:true})).not.toThrow();
 draft.geointProduct.relations[0].sourceIds.push('R0');
 expect(parsePerfiladorMultimodalResult(draft,prepared).data.geointProduct).toMatchObject({reviewStatus:'PENDING_HUMAN_REVIEW',certified:false});
});
test('an unavailable layer is not required or falsely promoted to current',async()=>{
 const prepared=await prepare('UNAVAILABLE');
 expect(prepared.admittedLayers.map(l=>l.step)).toEqual(['denue','incidence']);
 expect(()=>parsePerfiladorMultimodalResult(response(),prepared)).not.toThrow();
});
test('a private draft receives review feedback for a restricted citation instead of losing its review slot',async()=>{
 const prepared=await prepare(),draft=response();draft.geointProduct.relations[0].sourceIds.push('R0');
 draft.operationalJudgment.actions[0].sourceIds=['R0'];prepared.sourceRestrictions.set('R0','PROVENANCE_ONLY_NOT_OBSERVATIONAL_DATA');
 expect(()=>parsePerfiladorMultimodalResult(draft,prepared,{intermediateDraft:true})).not.toThrow();
 expect(()=>parsePerfiladorMultimodalResult(draft,prepared)).toThrow('MULTIMODAL_OPERATIONAL_SOURCE_INVALID');
});
test('an incorporation receipt is provenance and cannot discharge the factual census cross-check',async()=>{
 // Recreate the real administrative path that previously looked like a census observation.
 const prepared=await preparePerfiladorMultimodalSweep({queries:[{subject:'Acceso observado',action:'Contrastar fuentes',environment:'Lugar documentado',imageBase64:'AAAA'}],caseContext:{schema:'ORDERED_DIRECT_CONTEXT_V2',stage:'report',inputFingerprint:'a'.repeat(64),sourceStatuses:{scince:'CURRENT'},aliases:[{alias:'R0',sourceId:'receipt'},{alias:'R1',sourceId:'census'}],aliasEvidence:[{alias:'R0',sourceId:'receipt',step:'scince',path:'iaAnalysis/scinceIncorporation/incorporatedAt',kind:'PERSISTED_SOURCE',text:'"2026-12-22T10:00:00Z"'},{alias:'R1',sourceId:'census',step:'scince',path:'iaAnalysis/scinceCanonicalSnapshot/referenceTotals',kind:'PERSISTED_SOURCE',text:'{"population":10}'}],payload:{}}},geography);
 expect(prepared.sourceRestrictions.get('R0')).toBe('PROVENANCE_ONLY_NOT_OBSERVATIONAL_DATA');
 expect(prepared.admittedLayers[0].sourceIds).toEqual(['R1']);
 const draft=response();draft.geointProduct.relations[0].sourceIds=['R0'];
 expect(()=>parsePerfiladorMultimodalResult(draft,prepared)).toThrow('MULTIMODAL_GEOINT_SCOPE_EXCEEDED');
});
