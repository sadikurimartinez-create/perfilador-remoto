jest.mock('server-only',()=>({}),{virtual:true});
import {buildPlacesReviewBatches,validatePlacesReviewAssessments,validatePlacesReviewAnalysis,validatePlacesReviewRelevance,analyzePlacesReviews,type PlacesStudyCriteria} from '../src/lib/placesReviewAnalysis';
import type {PlacesAnalysisResult} from '../src/lib/googlePlaces';
import {buildPlacesStudyCriteria} from '../src/services/placesStudyCriteria';
const criteria:PlacesStudyCriteria={instruction:'Evaluar continuidad peatonal y condiciones de iluminación.',objectiveId:'analysis-objective-v1',objectiveVersion:1,from:'2026-12-01',to:'2026-12-31',supportingInputs:[{id:'field-1',source:'FIELD',text:'El analista declara obstrucción en la acera; la toma es diurna.'}]};
function fixture(n=2):PlacesAnalysisResult{return{escuelas:[],expendiosAlcohol:[],chatarrerasOTalleres:[],otros:[{placeId:'place-1',nombre:'Sintético',direccion:'QA',lat:21,lng:-102,categoria:'otro',fuente:'GOOGLE_PLACES',reviews:Array.from({length:n},(_,i)=>({placeId:'place-1',reviewId:'review-'+i,text:i?'Excelente atención comercial.':'Hay poca luz en el acceso.',publishedAt:'2026-12-20T04:05:06Z',sourceReference:'source-'+i}))}]};}
const output=()=>({themes:[{theme:'Acceso pendiente de comprobar',reviewHandles:['R1']}],limitations:['Son opiniones, no mediciones.'],assessments:[{reviewHandle:'R1',relevance:'RELATED',objectiveConnection:'Referencia sobre iluminación del acceso.',relations:[{contextHandle:'C1',relation:'PENDING_CHECK',explanation:'Ambas referencias tratan accesibilidad.',limitation:'Una foto diurna no acredita iluminación nocturna.'}],crossGap:null},{reviewHandle:'R2',relevance:'NOT_RELATED',objectiveConnection:'La atención comercial no responde al objeto.',relations:[],crossGap:null}]});
function classified(){return {assessments:output().assessments.map((a,i)=>({...a,evidenceExcerpt:i?null:'Hay poca luz en el acceso.',objectiveAspect:i?null:'condiciones de iluminación'}))};}
test('each comment keeps its business and a referenced, limited cross; irrelevant comments remain retained',()=>{
 const data=fixture(),before=JSON.stringify(data),context=buildPlacesReviewBatches(data)[0],rows=validatePlacesReviewAssessments(context,output(),criteria);
 expect(rows).toMatchObject([{reviewId:'review-0',placeId:'place-1',relevance:'RELATED',temporalStatus:'IN_REQUESTED_WINDOW',relations:[{referenceId:'field-1',source:'FIELD',relation:'PENDING_CHECK'}],reviewStatus:'PENDING_REVIEW'},{reviewId:'review-1',relevance:'NOT_RELATED'}]);expect(JSON.stringify(data)).toBe(before);
});
test('omitting a comment, inventing a context reference, or forcing corroboration is rejected',()=>{
 const context=buildPlacesReviewBatches(fixture())[0];
 const missing=output();missing.assessments.pop();expect(()=>validatePlacesReviewAssessments(context,missing,criteria)).toThrow('COVERAGE');
 const invented=output();invented.assessments[0].relations[0].contextHandle='C99';expect(()=>validatePlacesReviewAssessments(context,invented,criteria)).toThrow('CONTEXT_REFERENCE');
 const forced=output();forced.assessments[0].relations[0].relation='CORROBORATED';expect(()=>validatePlacesReviewAssessments(context,forced,criteria)).toThrow('CONTEXT_REFERENCE');
});
test('a related comment without another source must declare the gap',()=>{
 const context=buildPlacesReviewBatches(fixture())[0],o=output();o.assessments[0].relations=[];
 expect(()=>validatePlacesReviewAssessments(context,o,criteria)).toThrow('CROSS_GAP');(o.assessments[0] as any).crossGap='Falta una observación nocturna.';expect(()=>validatePlacesReviewAssessments(context,o,criteria)).not.toThrow();
});
test('every comment is batched, including more than forty short comments',()=>{const contexts=buildPlacesReviewBatches(fixture(100));expect(contexts).toHaveLength(3);expect(contexts.reduce((n,c)=>n+c.observations.reduce((m:number,p:any)=>m+p.reviews.length,0),0)).toBe(100);});
test('without a study objective, raw comments remain available and no AI request is made',async()=>{const data=fixture(),fetcher=jest.fn();expect(await analyzePlacesReviews(data,fetcher)).toMatchObject({status:'OBJECTIVE_REQUIRED',inputReviews:2});expect(fetcher).not.toHaveBeenCalled();expect(data.otros[0].reviews).toHaveLength(2);});
test('the real analysis request carries the confirmed objective and context; all output remains pending',async()=>{
 let calls=0;const fetcher=jest.fn(async()=>{const o=output();o.assessments.pop();return new Response(JSON.stringify({candidates:[{finishReason:'STOP',content:{parts:[{text:JSON.stringify(calls++===0?classified():o)}]}}]}),{status:200});});
 const key=process.env.GEMINI_API_KEY;process.env.GEMINI_API_KEY='TEST_ONLY';try{const r=await analyzePlacesReviews(fixture(),fetcher,async()=>{},criteria);expect(r).toMatchObject({status:'ANALYZED',inputReviews:2,omittedReviews:0,studyObjective:{id:'analysis-objective-v1'},assessments:[{relevance:'RELATED'},{relevance:'NOT_RELATED'}],reviewStatus:'PENDING_REVIEW'});expect((fetcher.mock.calls[0] as any)[1].body).toContain(criteria.instruction);}finally{if(key===undefined)delete process.env.GEMINI_API_KEY;else process.env.GEMINI_API_KEY=key;}
});
test('the context builder uses persisted predecessor sources and never its own OSINT as corroboration',()=>{
 const c=buildPlacesStudyCriteria({purpose:{id:'analysis-objective-v1',version:1,text:criteria.instruction},fingerprint:'qa',records:[{id:'field-1',step:'album',path:'photos/1/context',kind:'PERSISTED_SOURCE',content:'Observación declarada de una acera con objetos que requieren verificación.'},{id:'osint-1',step:'cifa',path:'source',kind:'PERSISTED_SOURCE',content:'La reseña recién adquirida no puede corroborarse a sí misma.'}]});expect(c?.supportingInputs?.map(r=>r.source)).toEqual(['FIELD']);expect(c?.instruction).toBe(criteria.instruction);
});
test('a theme may reference every review in a batch; native allowlists still reject invented reviews',()=>{
 const context=buildPlacesReviewBatches(fixture(40))[0],o={themes:[{theme:'Contexto pendiente de revisión',reviewHandles:Array.from({length:40},(_,i)=>'R'+(i+1))}],limitations:[]};
 expect(validatePlacesReviewAnalysis(context,o)[0].reviewIds).toHaveLength(40);o.themes[0].reviewHandles[39]='R999';expect(()=>validatePlacesReviewAnalysis(context,o)).toThrow('REFERENCE_INVALID');
});
test('irrelevant comments are retained without spending a second model call to manufacture a cross',async()=>{
 const o=classified();o.assessments.forEach(a=>{a.relevance='NOT_RELATED';});const fetcher=jest.fn(async()=>new Response(JSON.stringify({candidates:[{finishReason:'STOP',content:{parts:[{text:JSON.stringify(o)}]}}]}),{status:200}));
 const key=process.env.GEMINI_API_KEY;process.env.GEMINI_API_KEY='TEST_ONLY';try{const r=await analyzePlacesReviews(fixture(),fetcher,async()=>{},criteria);expect(r.status).toBe('ANALYZED');expect(r.themes).toEqual([]);expect(r.assessments).toHaveLength(2);expect(fetcher).toHaveBeenCalledTimes(1);}finally{if(key===undefined)delete process.env.GEMINI_API_KEY;else process.env.GEMINI_API_KEY=key;}
});
test('large native inventories and georeferences remain in the study context',()=>{
 const c=buildPlacesStudyCriteria({purpose:{text:criteria.instruction},fingerprint:'large-qa',records:Array.from({length:400},(_,i)=>({id:'denue-'+i,step:'denue',path:'businesses/'+i,kind:'PERSISTED_SOURCE',content:JSON.stringify({name:'Establecimiento sintético '+i,description:'Referencia literal de directorio. '.repeat(15)})})),businesses:[{id:'native-1',name:'Sintético',lat:21,lng:-102,activityCode:'123'}],statuses:{denue:'PERSISTED'}});
 expect(c?.supportingInputs?.length).toBe(401);expect(c?.supportingInputs?.at(-1)?.text).toContain('"lat":21');expect(c?.supportingInputs?.at(-1)?.text).toContain('cercanía no verifica identidad');
});
test('unsupported relevance is uncertain and cannot proceed to cross-source analysis',()=>{const context=buildPlacesReviewBatches(fixture())[0],o=classified();expect(validatePlacesReviewRelevance(context,o,criteria)[0].relevance).toBe('RELATED');o.assessments[0].evidenceExcerpt='Hecho inventado';expect(validatePlacesReviewRelevance(context,o,criteria)[0]).toMatchObject({relevance:'UNCERTAIN',evidenceExcerpt:null,objectiveAspect:null});});
