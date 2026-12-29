jest.mock('server-only',()=>({}),{virtual:true});
import {prepareAutomaticSourceReview} from '../src/services/perfiladorAutomaticReviewContext';
function fixture(){
 const rows=[{alias:'R0',step:'incidence',path:'events/a/count',kind:'PERSISTED_SOURCE',text:'3'},{alias:'R1',step:'incidence',path:'events/a/period',kind:'PERSISTED_SOURCE',text:'"Periodo original"'},{alias:'R2',step:'cifa',path:'rssArticles/a/text',kind:'PERSISTED_SOURCE',text:'"Original citado íntegro"'},{alias:'R3',step:'cifa',path:'rssArticles/a/sourceReference',kind:'PERSISTED_SOURCE',text:'"Referencia original"'},{alias:'R4',step:'denue',path:'denue/a/name',kind:'PERSISTED_SOURCE',text:'"Establecimiento de ensayo"'},{alias:'R5',step:'denue',path:'denue/a/metadata',kind:'PERSISTED_SOURCE',text:'"Sólo procedencia"'},{alias:'R6',step:'cifa',path:'unreferenced/b',kind:'MODEL_PROPOSAL',text:JSON.stringify('CONTEXTO_NO_CITADO_'.repeat(25000))}];
 return {images:[{}],sources:[{id:'IMAGE_3',provider:'USER_IMAGE'}],canonicalGeography:{geographyId:'geo'},reviewPrompt:'x'.repeat(400000),evidenceAliases:rows.map(r=>r.alias),evidenceAliasSources:rows.map(r=>({id:r.alias,reference:'saved:'+r.alias})),sourceTexts:new Map([...rows.map(r=>[r.alias,r.text] as [string,string]),['IMAGE_3','metadatos originales']]),sourceRestrictions:new Map([['R5','PROVENANCE_ONLY_NOT_OBSERVATIONAL_DATA']]),admittedLayers:[{step:'incidence',sourceIds:['R0'],examples:['R0']},{step:'cifa',sourceIds:['R2'],examples:['R2']},{step:'denue',sourceIds:['R4'],examples:['R4']}],automaticReviewBasis:{inputFingerprint:'a'.repeat(64),inputSha256:'b'.repeat(64),sourceCount:rows.length,purpose:{text:'Objetivo guardado'},sourceStatuses:{incidence:'PERSISTED'},queries:[{imageId:'IMAGE_3'}],rows,instructions:'Conserva incertidumbre y doctrina invisible.'}} as any;
}
test('every proposed citation, its context and every available layer retain their exact original values',()=>{
 const prepared=fixture(),before=JSON.stringify(prepared.automaticReviewBasis),draft=JSON.stringify({sourceIds:['IMAGE_3'],geointProduct:{objectiveSourceIds:['R0'],relations:[{sourceIds:['R2']} ]}}),review=prepareAutomaticSourceReview(prepared,draft);
 expect(review.audit.requiredReferenceIds).toEqual(expect.arrayContaining(['R0','R2','R4']));expect(review.audit.selectedReferenceIds).toEqual(expect.arrayContaining(['R1','R3','R5']));expect(review.prepared.sourceTexts.get('R2')).toBe(prepared.sourceTexts.get('R2'));
 expect(review.prepared.sourceRestrictions.get('R5')).toBe('PROVENANCE_ONLY_NOT_OBSERVATIONAL_DATA');expect(review.prepared.sourceTexts.has('R6')).toBe(false);expect(review.prompt).not.toContain('CONTEXTO_NO_CITADO_');expect(review.prompt).toContain('Original citado íntegro');expect(review.prompt).toContain('Periodo original');expect(JSON.stringify(prepared.automaticReviewBasis)).toBe(before);
 expect(Buffer.byteLength(review.prompt)).toBeLessThan(393216);expect(review.audit.originalSourceCount).toBe(7);
});
test('an invented citation or a missing layer reference cannot be silently removed from review',()=>{
 const prepared=fixture();expect(()=>prepareAutomaticSourceReview(prepared,JSON.stringify({sourceIds:['R999']}))).toThrow('MULTIMODAL_REVIEW_REFERENCE_UNAVAILABLE');prepared.admittedLayers[0].examples=['R998'];expect(()=>prepareAutomaticSourceReview(prepared,'{}')).toThrow('MULTIMODAL_REVIEW_REFERENCE_UNAVAILABLE');
});
test('automatic review requires a source-bound server basis',()=>{
 const prepared=fixture();prepared.automaticReviewBasis=null;expect(()=>prepareAutomaticSourceReview(prepared,'{}')).toThrow('MULTIMODAL_REVIEW_CONTEXT_UNVERIFIED');
});

test('an already cited layer does not add unrelated bulky examples or advertise absent review references',()=>{
 const prepared=fixture();prepared.automaticReviewBasis.rows.push({alias:'R7',step:'incidence',path:'unrelated/later-record',kind:'PERSISTED_SOURCE',text:JSON.stringify('UNCITED_ORIGINAL_'.repeat(30000))});prepared.evidenceAliases.push('R7');prepared.evidenceAliasSources.push({id:'R7',reference:'saved:R7'});prepared.sourceTexts.set('R7','UNCITED_ORIGINAL');prepared.admittedLayers[0].sourceIds.push('R7');prepared.admittedLayers[0].examples.push('R7');
 prepared.automaticReviewBasis.instructions+='\n'+JSON.stringify(prepared.admittedLayers.map((layer:any)=>({step:layer.step,exampleSourceIds:layer.examples})));
 const review=prepareAutomaticSourceReview(prepared,JSON.stringify({geointProduct:{objectiveSourceIds:['R0']}}));
 expect(review.audit.requiredReferenceIds).toEqual(expect.arrayContaining(['R0','R2','R4']));expect(review.audit.selectedReferenceIds).not.toContain('R7');expect(review.prompt).not.toContain('R7');expect(review.prompt).not.toContain('UNCITED_ORIGINAL_');expect(prepared.automaticReviewBasis.rows.some((row:any)=>row.alias==='R7')).toBe(true);
});
