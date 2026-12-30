jest.mock('server-only',()=>({}),{virtual:true});
jest.mock('../src/services/perfiladorContextGeneration',()=>({generatePerfiladorContext:jest.fn()}));
jest.mock('../src/services/perfiladorMultimodalSweep',()=>({parsePerfiladorMultimodalResult:jest.fn(()=>({success:true}))}));
import {generatePerfiladorContext} from '../src/services/perfiladorContextGeneration';
import {generatePerfiladorMultimodalDraft} from '../src/services/perfiladorMultimodalGeneration';
import {parsePerfiladorMultimodalResult} from '../src/services/perfiladorMultimodalSweep';
const call=generatePerfiladorContext as jest.Mock;
beforeEach(()=>{call.mockReset();(parsePerfiladorMultimodalResult as jest.Mock).mockReset().mockReturnValue({success:true});});
const prepared:any={images:[{}],reviewPrompt:'Contexto original',outputSchema:{}};
const result=(attempts:number,text='{"ok":true}')=>({text,model:'configured-model',provider:'VertexAI_GLOBAL',governance:{},providerAttempts:Array.from({length:attempts},()=>({httpStatus:200}))});
test('two-pass review preserves sparse image labels and never approves the draft',async()=>{
 call.mockResolvedValueOnce(result(1)).mockResolvedValueOnce(result(1,'{"reviewed":true}'));
 const image={inlineData:{data:'bytes',mimeType:'image/jpeg'}},parts=[{text:'Prompt inicial'},{text:'Imagen IMAGE_3'},image];
 const output=await generatePerfiladorMultimodalDraft(parts,prepared);
 expect(call).toHaveBeenCalledTimes(2);expect(call.mock.calls[1][0].slice(1)).toEqual(parts.slice(1));
 expect(call.mock.calls[1][1].maxModelRequests).toBe(1);expect(output.providerAttempts).toHaveLength(2);
 expect(call.mock.calls[0][1].preferredModel).toBeUndefined();expect(call.mock.calls[1][1].preferredModel).toBeUndefined();
 expect(output.groundingReview).toMatchObject({status:'COMPLETED',humanReviewRequired:true});expect(output).not.toHaveProperty('certified');
});
test('a recovery consumes the second slot, without a third model call',async()=>{
 call.mockResolvedValueOnce(result(2));const output=await generatePerfiladorMultimodalDraft([{text:'Prompt'}],prepared);
 expect(call).toHaveBeenCalledTimes(1);expect(output.groundingReview.status).toBe('NOT_EXECUTED_BUDGET_USED');
});
test('failed review retains both attempts and the initial proposal for private audit',async()=>{
 call.mockResolvedValueOnce(result(1)).mockRejectedValueOnce(Object.assign(Error('GOOGLE_AI_UNAVAILABLE'),{attempts:[{httpStatus:503}]}));
 await expect(generatePerfiladorMultimodalDraft([{text:'Prompt'}],prepared)).rejects.toMatchObject({attempts:[{httpStatus:200},{httpStatus:503}],generationAudit:{initialDraft:'{"ok":true}'}});
 expect(call).toHaveBeenCalledTimes(2);
});
test('review receives concrete failed fields instead of blindly repeating an invalid draft',async()=>{
 (parsePerfiladorMultimodalResult as jest.Mock).mockImplementation((value,_prepared,options)=>{if(value.bad&&!options.intermediateDraft)throw Object.assign(Error('MULTIMODAL_GEOINT_SCOPE_EXCEEDED'),{issues:[{field:'geointProduct.objectiveAnswer',reason:'UNMEASURED_INTENSITY'}]});return {success:true};});
 call.mockResolvedValueOnce(result(1,'{"bad":true}')).mockResolvedValueOnce(result(1));
 const output=await generatePerfiladorMultimodalDraft([{text:'Prompt inicial'}],prepared);
 expect(call.mock.calls[1][0][0].text).toContain('UNMEASURED_INTENSITY');expect(call.mock.calls[1][0][0].text).toContain('geointProduct.objectiveAnswer');expect(output.providerAttempts).toHaveLength(2);
});
test('a private invalid draft cannot escape when recovery has consumed both requests',async()=>{
 (parsePerfiladorMultimodalResult as jest.Mock).mockImplementation((_v,_p,options)=>{if(!options.intermediateDraft)throw Object.assign(Error('MULTIMODAL_GEOINT_SCOPE_EXCEEDED'),{field:'geointProduct.objectiveAnswer'});return {success:true};});
 call.mockResolvedValueOnce(result(2));await expect(generatePerfiladorMultimodalDraft([{text:'Prompt'}],prepared)).rejects.toThrow('MULTIMODAL_GROUNDING_REVIEW_REQUIRED');expect(call).toHaveBeenCalledTimes(1);
});

function automaticPrepared(instructions='Reglas operativas originales'){
 return {...prepared,automaticProduct:true,sources:[{id:'IMAGE_3',provider:'USER_IMAGE'}],canonicalGeography:{geographyId:'geo'},evidenceAliases:['R0','R1'],evidenceAliasSources:[{id:'R0',reference:'native:0'},{id:'R1',reference:'native:1'}],sourceTexts:new Map([['R0','Original citado'],['R1','Original sin citar']]),sourceRestrictions:new Map(),admittedLayers:[{step:'incidence',sourceIds:['R0'],examples:['R0']}],automaticReviewBasis:{inputFingerprint:'a'.repeat(64),inputSha256:'b'.repeat(64),sourceCount:2,purpose:{text:'Objetivo guardado'},sourceStatuses:{incidence:'PERSISTED'},queries:[{imageId:'IMAGE_3'}],rows:[{alias:'R0',step:'incidence',path:'native/0',kind:'PERSISTED_SOURCE',text:'"Original citado"'},{alias:'R1',step:'incidence',path:'native/1',kind:'PERSISTED_SOURCE',text:JSON.stringify('NO_CITADO_'.repeat(50000))}],instructions}};
}
test('automatic review keeps cited originals, image attribution and both final validation gates within two requests',async()=>{
 const input=automaticPrepared(),first=result(1,'{"sourceIds":["R0"],"draft":true}'),second=result(1,'{"sourceIds":["R0"],"reviewed":true}');
 call.mockImplementationOnce(async(_parts,options)=>{options.validateText(first.text);return first;}).mockImplementationOnce(async(_parts,options)=>{options.validateText(second.text);return second;});
 const parts=[{text:'Entrada completa de la primera pasada'},{text:'Imagen IMAGE_3'},{inlineData:{data:'bytes',mimeType:'image/jpeg'}}],output=await generatePerfiladorMultimodalDraft(parts,input,{automaticProduct:true});
 expect(call).toHaveBeenCalledTimes(2);expect(call.mock.calls[1][0].slice(1)).toEqual(parts.slice(1));expect(call.mock.calls[1][0][0].text).toContain('Original citado');expect(call.mock.calls[1][0][0].text).not.toContain('NO_CITADO_');expect(call.mock.calls[1][1].maxModelRequests).toBe(1);
 const finalChecks=(parsePerfiladorMultimodalResult as jest.Mock).mock.calls.filter(([value])=>value.reviewed);expect(finalChecks).toHaveLength(2);expect(finalChecks[0][1].evidenceAliases).toEqual(['R0']);expect(finalChecks[1][1]).toBe(input);expect(output.groundingReview).toMatchObject({status:'COMPLETED',scope:'ALL_CITED_ORIGINALS_WITH_CONTEXT_AND_EACH_AVAILABLE_LAYER',humanReviewRequired:false});
});
test('an automatic product cannot escape an oversized review even when its first draft passed',async()=>{
 call.mockResolvedValueOnce(result(1,'{"sourceIds":["R0"]}'));await expect(generatePerfiladorMultimodalDraft([{text:'Entrada'}],automaticPrepared('x'.repeat(400000)),{automaticProduct:true})).rejects.toMatchObject({message:'MULTIMODAL_REVIEW_INPUT_CAPACITY',generationAudit:{initialDraft:'{"sourceIds":["R0"]}'}});expect(call).toHaveBeenCalledTimes(1);
});

test('changed sources between native passes block the second call and preserve the private first draft',async()=>{
 call.mockResolvedValueOnce(result(1,'{"sourceIds":["R0"]}'));const sourceCheckpoint=jest.fn().mockRejectedValue(Error('FLOW_INPUTS_CHANGED'));
 await expect(generatePerfiladorMultimodalDraft([{text:'Entrada completa'}],automaticPrepared(),{automaticProduct:true,sourceCheckpoint})).rejects.toMatchObject({message:'FLOW_INPUTS_CHANGED',attempts:[{httpStatus:200}],generationAudit:{initialDraft:'{"sourceIds":["R0"]}'}});
 expect(sourceCheckpoint).toHaveBeenCalledTimes(1);expect(call).toHaveBeenCalledTimes(1);
});
