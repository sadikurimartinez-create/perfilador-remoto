jest.mock('server-only',()=>({}),{virtual:true});
jest.mock('../src/services/perfiladorContextGeneration',()=>({generatePerfiladorContext:jest.fn()}));
jest.mock('../src/services/perfiladorMultimodalSweep',()=>({parsePerfiladorMultimodalResult:jest.fn(()=>({success:true}))}));
import {generatePerfiladorContext} from '../src/services/perfiladorContextGeneration';
import {generatePerfiladorMultimodalDraft} from '../src/services/perfiladorMultimodalGeneration';
const call=generatePerfiladorContext as jest.Mock;
beforeEach(()=>call.mockReset());
const prepared:any={images:[{}],reviewPrompt:'Contexto original',outputSchema:{}};
const result=(attempts:number,text='{"ok":true}')=>({text,model:'configured-model',provider:'VertexAI_GLOBAL',governance:{},providerAttempts:Array.from({length:attempts},()=>({httpStatus:200}))});
test('two-pass review preserves sparse image labels and never approves the draft',async()=>{
 call.mockResolvedValueOnce(result(1)).mockResolvedValueOnce(result(1,'{"reviewed":true}'));
 const image={inlineData:{data:'bytes',mimeType:'image/jpeg'}},parts=[{text:'Prompt inicial'},{text:'Imagen IMAGE_3'},image];
 const output=await generatePerfiladorMultimodalDraft(parts,prepared);
 expect(call).toHaveBeenCalledTimes(2);expect(call.mock.calls[1][0].slice(1)).toEqual(parts.slice(1));
 expect(call.mock.calls[1][1].maxModelRequests).toBe(1);expect(output.providerAttempts).toHaveLength(2);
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
