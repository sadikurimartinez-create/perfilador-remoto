jest.mock('server-only',()=>({}),{virtual:true});
jest.mock('../src/lib/googleWebRuntime',()=>({createGoogleWebRuntime:()=>({project:'synthetic-qa',auth:{getAccessToken:async()=> 'synthetic-token'}})}));
import {buildCanonicalProjectGeography} from '../src/utils/canonicalProjectGeography';
import {preparePerfiladorMultimodalSweep,parsePerfiladorMultimodalResult,packMultimodalQueryContexts} from '../src/services/perfiladorMultimodalSweep';
import {generatePerfiladorMultimodalDraft} from '../src/services/perfiladorMultimodalGeneration';

const originalEnv={...process.env};
beforeEach(()=>{process.env.GCP_PROJECT_ID='synthetic-qa';process.env.GCP_CLIENT_EMAIL='synthetic@example.invalid';process.env.GCP_PRIVATE_KEY='synthetic-fixture';process.env.PERFILADOR_VISUAL_MODEL='gemini-3.5-flash';delete process.env.PERFILADOR_AUTOMATIC_PRODUCT_MODEL;delete process.env.GEMINI_API_KEY;});
afterEach(()=>{process.env={...originalEnv};});
async function input(extra:Array<{alias:string;step:string;path:string;kind:string;text:string}>=[]){
 const geography=buildCanonicalProjectGeography({projectId:'qa',geographyId:'geo',type:'INDIVIDUAL',now:1,points:[{lat:21.88,lng:-102.29}]}),steps=['album','scince','denue','incidence','gangs','cifa'];
 const rows=steps.map((step,i)=>({alias:'R'+i,step,path:step+'/observations/a',kind:'PERSISTED_SOURCE',text:JSON.stringify({text:'Referencia original de '+step+' con alcance documental y vigencia limitada.'})}));
 rows.push(...extra);
 const prepared=await preparePerfiladorMultimodalSweep({queries:[{subject:'Objetivo documentado',action:'Contrastar los datos guardados',environment:'Ámbito confirmado',imageBase64:'AAAA',sourceEvidenceId:'photo'}],caseContext:{schema:'ORDERED_DIRECT_CONTEXT_V2',stage:'report',inputFingerprint:'a'.repeat(64),inputSha256:'b'.repeat(64),sourceCount:rows.length,aliases:rows.map(r=>({alias:r.alias,sourceId:'native:'+r.step})),aliasEvidence:rows,payload:{originals:rows}}},geography,{automaticProduct:true});
 return {prepared,parts:[{text:prepared.prompt},{text:'Imagen IMAGE_1'},prepared.images[0]]};
}
function draft(complete=false){return {
 analysis:'Síntesis documental de fuentes guardadas con sus límites originales.',sourceIds:['IMAGE_1','PREVIOUS_CONTEXT'],observations:[],
 operationalJudgment:{confidence:{level:'BAJO',reason:'Las fuentes tienen alcances distintos y requieren verificación.'},alternatives:[{kind:'MAIN',explanation:'El entorno podría requerir una verificación de sus accesos.',sourceIds:['R2'],weakeningEvidence:'Un recorrido fechado que documente condiciones diferentes.'},{kind:'ALTERNATIVE',explanation:'La diferencia puede deberse al momento de las observaciones.',sourceIds:['R3'],weakeningEvidence:'Registros comparables en el mismo periodo de observación.'}],sensitiveAssumption:'La compatibilidad de las fechas debe comprobarse antes de interpretar coincidencias.',actions:[{kind:'SITUACIONAL',sourceIds:['R2'],place:'Ámbito confirmado del estudio',time:'Horario pendiente de confirmar',responsible:'Área operativa propuesta',purpose:'Verificar los accesos mediante recorrido documentado.',proportionality:'Comprobación documental sin atribuir conductas individuales.',measure:'Bitácora fechada de observaciones y fuentes.'}]},
 geointProduct:{schema:'PERFILADOR_GEOINT_PRODUCT_V1',geographyId:'geo',objectiveAnswer:'Los registros guardados orientan una comprobación territorial conservando sus límites de fecha y cobertura.',objectiveSourceIds:complete?['R0','R1','R2','R3','R4','R5']:['R2','R3'],relations:[{id:'G1',kind:'INFORMATION_GAP',sourceIds:complete?['R2','R3']:['R2'],statement:'El registro económico y la incidencia requieren ubicaciones y fechas comparables antes de proponer una correspondencia territorial.',limitation:'Las referencias documentales no prueban causalidad ni coincidencia puntual.'}],checks:[{relationIds:['G1'],action:'Solicitar una comprobación fechada del ámbito de las fuentes.',completionEvidence:'Registro con alcance territorial y fechas verificables.'}],limitations:['Las fuentes conservan sus límites de cobertura y adquisición.']}
};}
const response=(value:unknown)=>new Response(JSON.stringify({candidates:[{finishReason:'STOP',content:{parts:[{text:JSON.stringify(value)}]}}]}),{status:200,headers:{'content-type':'application/json'}});

test('the actual transport repairs missing layers and a missing cross-module relation within two requests',async()=>{
 const {prepared,parts}=await input(),fetcher=jest.fn().mockResolvedValueOnce(response(draft())).mockResolvedValueOnce(response(draft(true)));
 expect(prepared.prompt).toContain('DOS módulos distintos');
 const output=await generatePerfiladorMultimodalDraft(parts,prepared,{automaticProduct:true,fetcher:fetcher as any});
 expect(fetcher).toHaveBeenCalledTimes(2);const prompt=JSON.parse(fetcher.mock.calls[1][1].body).contents[0].parts[0].text;
 expect(fetcher.mock.calls.every(([url])=>String(url).includes('/models/gemini-3.8-flash:generateContent'))).toBe(true);
 expect(prompt).toContain('ADMITTED_LAYER_NOT_CONTRASTED:album');expect(prompt).toContain('CROSS_MODULE_RELATION_REQUIRED');expect(prompt).toContain('DOS módulos distintos');
 expect(parsePerfiladorMultimodalResult(JSON.parse(output.text),prepared).data.geointProduct.reviewStatus).toBe('MACHINE_GROUNDED');
 expect(output.groundingReview.status).toBe('COMPLETED');expect(output.generationAudit.rejections).toEqual(expect.arrayContaining([expect.objectContaining({stage:'INITIAL_GROUNDING',code:'MULTIMODAL_GEOINT_SCOPE_EXCEEDED'})]));
});

test('a rejected second response retains exact failed fields and its private content without a third request',async()=>{
 const {prepared,parts}=await input(),fetcher=jest.fn().mockResolvedValueOnce(response(draft())).mockResolvedValueOnce(response(draft()));
 await expect(generatePerfiladorMultimodalDraft(parts,prepared,{automaticProduct:true,fetcher:fetcher as any})).rejects.toMatchObject({message:'GOOGLE_AI_UNAVAILABLE',generationAudit:{rejections:expect.arrayContaining([expect.objectContaining({stage:'REVIEW_SCOPED',text:JSON.stringify(draft()),code:'MULTIMODAL_GEOINT_SCOPE_EXCEEDED',issues:expect.arrayContaining([{field:'geointProduct.relations',reason:'CROSS_MODULE_RELATION_REQUIRED'}])})])}});
 expect(fetcher).toHaveBeenCalledTimes(2);
});

test('the complete automatic product preserves sixteen factual supports without changing local-sweep limits or trusting unknown citations',async()=>{
 const extra=Array.from({length:60},(_,i)=>({alias:'R'+(i+6),step:'denue',path:'denue/observations/'+i,kind:'PERSISTED_SOURCE',text:JSON.stringify({text:'Registro económico documentado.'})}));
 const {prepared,parts}=await input(extra),first=draft(true),fixed=draft(true);first.geointProduct.objectiveSourceIds=Array.from({length:13},(_,i)=>'R'+i);fixed.geointProduct.objectiveSourceIds=Array.from({length:16},(_,i)=>'R'+i);
 expect(()=>parsePerfiladorMultimodalResult(fixed,prepared)).not.toThrow();
 expect(()=>parsePerfiladorMultimodalResult(fixed,{...prepared,automaticProduct:false})).toThrow('MULTIMODAL_GEOINT_PRODUCT_INVALID');
 const fetcher=jest.fn().mockResolvedValueOnce(response(first)).mockResolvedValueOnce(response(fixed)),output=await generatePerfiladorMultimodalDraft(parts,prepared,{automaticProduct:true,fetcher:fetcher as any});
 const review=JSON.parse(fetcher.mock.calls[1][1].body).contents[0].parts[0].text;
 expect(review).toContain('R12');expect(output.generationAudit.initialDraft).toBe(JSON.stringify(first));expect(JSON.parse(output.text).geointProduct.objectiveSourceIds).toEqual(fixed.geointProduct.objectiveSourceIds);expect(fetcher).toHaveBeenCalledTimes(2);
 fixed.geointProduct.objectiveSourceIds=Array.from({length:65},(_,i)=>'R'+i);expect(()=>parsePerfiladorMultimodalResult(fixed,prepared)).toThrow('MULTIMODAL_GEOINT_PRODUCT_INVALID');
 fixed.geointProduct.objectiveSourceIds=['R0','R0'];expect(()=>parsePerfiladorMultimodalResult(fixed,prepared)).toThrow('MULTIMODAL_GEOINT_PRODUCT_INVALID');
 fixed.geointProduct.objectiveSourceIds=['R999'];expect(()=>parsePerfiladorMultimodalResult(fixed,prepared,{intermediateDraft:true})).toThrow('MULTIMODAL_GEOINT_PRODUCT_INVALID');
});

test('structural failures in the initial native attempts also retain private rejection diagnostics',async()=>{
 const {prepared,parts}=await input(),invalid=draft(true);invalid.geointProduct.geographyId='different';const fetcher=jest.fn().mockImplementation(async()=>response(invalid));
 await expect(generatePerfiladorMultimodalDraft(parts,prepared,{automaticProduct:true,fetcher:fetcher as any})).rejects.toMatchObject({message:'GOOGLE_AI_UNAVAILABLE',generationAudit:{rejections:expect.arrayContaining([expect.objectContaining({stage:'INITIAL_STRUCTURE',code:'MULTIMODAL_GEOINT_PRODUCT_INVALID',text:JSON.stringify(invalid)})])}});
 expect(fetcher).toHaveBeenCalledTimes(2);
});

test('real-case rejection categories get explicit final repair directions and must pass the unchanged gates',async()=>{
 const {prepared,parts}=await input(),bad=draft(true),fixed=draft(true);
 bad.operationalJudgment.alternatives[0].explanation='Las obstrucciones físicas facilitan conductas delictivas al reducir la visibilidad.';bad.geointProduct.objectiveSourceIds=bad.geointProduct.objectiveSourceIds.filter(id=>id!=='R0');
 fixed.operationalJudgment.alternatives[0].explanation='Si se confirma la obstrucción, podría requerirse una verificación preventiva del acceso.';
 const fetcher=jest.fn().mockResolvedValueOnce(response(bad)).mockResolvedValueOnce(response(fixed)),output=await generatePerfiladorMultimodalDraft(parts,prepared,{automaticProduct:true,fetcher:fetcher as any});
 const review=JSON.parse(fetcher.mock.calls[1][1].body).contents[0].parts[0].text;
 expect(review.lastIndexOf('INSTRUCCIONES FINALES DEL SERVIDOR')).toBeGreaterThan(review.lastIndexOf(JSON.stringify(bad)));
 expect(review).toContain('operationalJudgment.alternatives.0.explanation: REESCRIBE');expect(review).toContain('Un condicional en weakeningEvidence no corrige explanation');expect(review).toContain('falta la capa album. Lee sus originales R0');
 expect(prepared.prompt.trimEnd().endsWith(']')).toBe(true);expect(prepared.prompt).toContain('VERIFICACIÓN FINAL:');
 expect(output.groundingReview.status).toBe('COMPLETED');expect(fetcher).toHaveBeenCalledTimes(2);
});

test('a conditional night-inspection hypothesis survives while unsupported movement and supervision claims are repaired',async()=>{
 const {prepared,parts}=await input(),bad=draft(true),fixed=draft(true);
 const alternative={...bad.operationalJudgment.alternatives[1],explanation:'Si se confirma que las áreas abiertas presentan baja iluminación nocturna, esto podría facilitar condiciones de oportunidad.',weakeningEvidence:'Que las inspecciones nocturnas demuestren una cobertura efectiva del alumbrado público.'};bad.operationalJudgment.alternatives[1]=alternative;fixed.operationalJudgment.alternatives[1]=alternative;
 bad.geointProduct.objectiveAnswer='El entorno tiene áreas de baja vigilancia natural. Los comercios generan flujos peatonales cotidianos.';
 const fetcher=jest.fn().mockResolvedValueOnce(response(bad)).mockResolvedValueOnce(response(fixed)),output=await generatePerfiladorMultimodalDraft(parts,prepared,{automaticProduct:true,fetcher:fetcher as any});
 const review=JSON.parse(fetcher.mock.calls[1][1].body).contents[0].parts[0].text;
 expect(review).toContain('UNMEASURED_INTENSITY');expect(review).toContain('UNMEASURED_ROUTINE_FLOW');expect(review).not.toContain('CURRENT_LIGHTING_UNVERIFIED');expect(review).toContain('no acreditan flujos peatonales cotidianos');
 expect(JSON.parse(output.text).operationalJudgment.alternatives[1]).toEqual(alternative);expect(output.groundingReview.status).toBe('COMPLETED');expect(fetcher).toHaveBeenCalledTimes(2);
});

test('prospective refutation is not a measured flow and cannot excuse factual claims elsewhere',async()=>{
 const {prepared}=await input(),p=draft(true),future='Evidencia de recorridos preventivos continuos o inspecciones que acrediten libre tránsito peatonal continuo sin incidentes hacia el arroyo vehicular.';
 p.operationalJudgment.alternatives[0].weakeningEvidence=future;
 expect(()=>parsePerfiladorMultimodalResult(p,prepared)).not.toThrow();
 p.operationalJudgment.alternatives[0].weakeningEvidence='Las inspecciones acreditan libre tránsito peatonal continuo en el tramo.';
 expect(()=>parsePerfiladorMultimodalResult(p,prepared)).toThrow('MULTIMODAL_GEOINT_SCOPE_EXCEEDED');
 p.operationalJudgment.alternatives[0].weakeningEvidence=future;
 p.geointProduct.objectiveAnswer='El contexto sustenta patrullaje preventivo focalizado en los corredores de mayor circulación, sin generalizar el riesgo a todo el polígono.';
 p.operationalJudgment.sensitiveAssumption='Se asume que la visibilidad nocturna decae de forma crítica frente a lo observado de día; una inspección técnica refutaría la necesidad de intervención.';
 try{parsePerfiladorMultimodalResult(p,prepared);throw Error('EXPECTED_REJECTION');}catch(e){expect((e as any).issues).toEqual(expect.arrayContaining([{field:'geointProduct.objectiveAnswer',reason:'STATIC_PHOTO_HAS_NO_BEHAVIOURAL_MEASUREMENT'},{field:'operationalJudgment.sensitiveAssumption',reason:'CURRENT_LIGHTING_UNVERIFIED'}]));expect((e as any).issues).not.toEqual(expect.arrayContaining([expect.objectContaining({field:'operationalJudgment.alternatives.0.weakeningEvidence'})]));}
 p.geointProduct.objectiveAnswer=draft(true).geointProduct.objectiveAnswer;
 p.operationalJudgment.sensitiveAssumption='Se asume que la infraestructura de alumbrado visible en el día presenta deficiencias funcionales nocturnas; una inspección técnica refutaría la intervención.';
 expect(()=>parsePerfiladorMultimodalResult(p,prepared)).toThrow('MULTIMODAL_GEOINT_SCOPE_EXCEEDED');
});

test('a proposed lighting census is an inspection while an unsupported installation or factual deficit stays blocked',async()=>{
 const {prepared}=await input(),p=draft(true),action=p.operationalJudgment.actions[0];
 for(const purpose of ['Efectuar censo lumínico para revisar cobertura antes de instalar nuevas luminarias.','Realizar censo luminico del alumbrado antes de proponer una intervención.','Realizar medición fotométrica de las luminarias antes de proponer cambios.']){action.purpose=purpose;expect(()=>parsePerfiladorMultimodalResult(p,prepared)).not.toThrow();}
 for(const purpose of ['Instalar nuevas luminarias en el tramo.','Revisar las obras de instalación de nuevas luminarias.']){action.purpose=purpose;expect(()=>parsePerfiladorMultimodalResult(p,prepared)).toThrow('MULTIMODAL_GEOINT_SCOPE_EXCEEDED');}
 action.purpose='Efectuar censo lumínico para revisar cobertura antes de instalar nuevas luminarias.';p.operationalJudgment.sensitiveAssumption='La infraestructura de alumbrado presenta deficiencias funcionales nocturnas.';expect(()=>parsePerfiladorMultimodalResult(p,prepared)).toThrow('MULTIMODAL_GEOINT_SCOPE_EXCEEDED');
});

test('visible barriers constrain physical continuity without asserting measured pedestrian throughput',async()=>{
 const {prepared}=await input(),p=draft(true);
 p.geointProduct.objectiveAnswer='Las imágenes muestran ocupación de aceras por actividades comerciales y zonas de obra que restringen la circulación peatonal continua.';expect(()=>parsePerfiladorMultimodalResult(p,prepared)).not.toThrow();
 for(const text of ['Las imágenes muestran circulación peatonal continua.','Las obras generan circulación peatonal continua.','Las zonas de obra que restringen la circulación peatonal continua presentan mayor flujo vehicular.','Las obras restringen la circulación vehicular constante.']){p.geointProduct.objectiveAnswer=text;expect(()=>parsePerfiladorMultimodalResult(p,prepared)).toThrow('MULTIMODAL_GEOINT_SCOPE_EXCEEDED');}
});

test('an unrelated later conditional cannot qualify a factual traffic assertion',async()=>{
 const {prepared}=await input(),p=draft(true);
 for(const text of ['Se observan vialidades principales de tránsito continuo y materiales que pueden restringir el paso peatonal.','La fotografía muestra flujo constante. Las obras podrían requerir una inspección.','El tránsito continuo puede generar oportunidades.']){p.geointProduct.objectiveAnswer=text;expect(()=>parsePerfiladorMultimodalResult(p,prepared)).toThrow('MULTIMODAL_GEOINT_SCOPE_EXCEEDED');}
 for(const text of ['Podría existir tránsito continuo; se requiere un aforo fechado para comprobarlo.','El tránsito continuo podría verificarse mediante aforos; no se ha medido.','La imagen no permite acreditar un tránsito continuo.']){p.geointProduct.objectiveAnswer=text;expect(()=>parsePerfiladorMultimodalResult(p,prepared)).not.toThrow();}
});

test('hashes and contract labels cannot masquerade as factual layer coverage or positive support',async()=>{
 const extra=[{alias:'R6',step:'scince',path:'scinceNamedReview/snapshotFingerprint',kind:'PERSISTED_SOURCE',text:JSON.stringify('a'.repeat(64))},{alias:'R7',step:'gangs',path:'perfiladorPandillasCross/catalogSnapshotHash',kind:'PERSISTED_SOURCE',text:JSON.stringify('b'.repeat(64))},{alias:'R8',step:'incidence',path:'crimeIncidenceExportContract/analyticalLevel',kind:'PERSISTED_SOURCE',text:JSON.stringify('AGGREGATE_RECORDS')}];
 const {prepared,parts}=await input(extra),bad=draft(true),fixed=draft(true);
 bad.geointProduct.objectiveSourceIds=['R0','R6','R2','R8','R7','R5'];bad.geointProduct.relations[0].kind='SPATIAL_CO_OCCURRENCE';bad.geointProduct.relations[0].sourceIds=['R6','R2'];bad.operationalJudgment.actions[0].sourceIds=['R8'];
 bad.operationalJudgment.alternatives[1].explanation='Si se confirma que la vegetación facilita el ocultamiento, se explicaría la recurrencia de detenciones en zonas abiertas.';
 bad.geointProduct.checks[0].action='Proponer una inspección nocturna en los cruces con mayor registro de reportes.';
 expect(extra.every(row=>prepared.sourceRestrictions.has(row.alias))).toBe(true);expect(prepared.admittedLayers.every(layer=>layer.sourceIds.every(id=>!['R6','R7','R8'].includes(id)))).toBe(true);
 const fetcher=jest.fn().mockResolvedValueOnce(response(bad)).mockResolvedValueOnce(response(fixed)),output=await generatePerfiladorMultimodalDraft(parts,prepared,{automaticProduct:true,fetcher:fetcher as any});
 const review=JSON.parse(fetcher.mock.calls[1][1].body).contents[0].parts[0].text;
 expect(review).toContain('SOURCE_NOT_ADMITTED_FOR_FACTUAL_SUPPORT');expect(review).toContain('ADMITTED_LAYER_NOT_CONTRASTED:scince');expect(review).toContain('ADMITTED_LAYER_NOT_CONTRASTED:gangs');expect(review).toContain('UNVERIFIED_POINT_EVENT_PREMISE');expect(review).toContain('geointProduct.checks.0.action');expect(review).toContain('No cambies sólo el alias');
 expect(output.groundingReview.status).toBe('COMPLETED');expect(fetcher).toHaveBeenCalledTimes(2);
});

test('an unmeasured routine flow cannot escape through the short narrative or observations',async()=>{
 const {prepared}=await input();const bad:any=draft(true);bad.analysis='Los comercios generan flujos peatonales cotidianos en la zona.';bad.observations=['La avenida presenta circulación diaria.'];
 expect(()=>parsePerfiladorMultimodalResult(bad,prepared)).toThrow('MULTIMODAL_GEOINT_SCOPE_EXCEEDED');try{parsePerfiladorMultimodalResult(bad,prepared);}catch(error){expect((error as any).issues).toEqual(expect.arrayContaining([{field:'sourceNarrative',reason:'UNMEASURED_ROUTINE_FLOW'},{field:'observations.0',reason:'UNMEASURED_ROUTINE_FLOW'}]));}
});

test('the complete official census projection remains factual under its historical fingerprint locator',async()=>{
 const census={projection:'OFFICIAL_CENSUS_REVIEW_AND_COMPLETE_UNIT_REFERENCES',review:{referenceTotals:{population:100}},unitReferences:[['AGEB','unit','PARTIAL']],humanReview:{decision:'INCORPORATED'}};
 const {prepared}=await input([{alias:'R6',step:'scince',path:'scinceNamedReview/snapshotFingerprint',kind:'PERSISTED_SOURCE',text:JSON.stringify(census)}]);
 expect(prepared.sourceRestrictions.has('R6')).toBe(false);expect(prepared.admittedLayers.find(layer=>layer.step==='scince')?.sourceIds).toContain('R6');expect(prepared.sourceTexts.get('R6')).toBe(JSON.stringify(census));
 const result=draft(true);result.geointProduct.objectiveSourceIds=result.geointProduct.objectiveSourceIds.map(id=>id==='R1'?'R6':id);expect(()=>parsePerfiladorMultimodalResult(result,prepared)).not.toThrow();
});

test('a rejected optional relation is retired within the same two requests and both final source gates still pass',async()=>{
 const {prepared,parts}=await input(),first=draft(true),second=draft(true);second.geointProduct.relations=[{id:'G0',kind:'SPATIAL_OBSERVATION',sourceIds:['R0'],statement:'La imagen muestra una vialidad con circulación constante.',limitation:'El encuadre conserva su alcance original.'},...second.geointProduct.relations];
 const raw=JSON.stringify(second),fetcher=jest.fn().mockResolvedValueOnce(response(first)).mockResolvedValueOnce(response(second)),output=await generatePerfiladorMultimodalDraft(parts,prepared,{automaticProduct:true,fetcher:fetcher as any});
 expect(fetcher).toHaveBeenCalledTimes(2);expect(JSON.parse(output.text).geointProduct.relations).toEqual(first.geointProduct.relations);expect(output.generationAudit.optionalProposalRetirement).toMatchObject({originalText:raw,acceptedText:output.text});expect(output.groundingReview.retiredOptionalProposals).toContainEqual({field:'geointProduct.relations.0.statement',reason:'STATIC_PHOTO_HAS_NO_BEHAVIOURAL_MEASUREMENT'});expect(parsePerfiladorMultimodalResult(JSON.parse(output.text),prepared).data.geointProduct.reviewStatus).toBe('MACHINE_GROUNDED');
});
test('retiring the only cross-module relation cannot downgrade the required final analysis',async()=>{
 const {prepared,parts}=await input(),second=draft(true);second.geointProduct.relations[0].statement='Las fuentes muestran una vialidad con circulación constante.';second.geointProduct.relations.push({id:'G2',kind:'SPATIAL_OBSERVATION',sourceIds:['R2'],statement:'El registro documenta un establecimiento dentro del ámbito de consulta.',limitation:'La referencia no acredita actividad ni afluencia actual.'});
 const fetcher=jest.fn().mockResolvedValueOnce(response(draft(true))).mockResolvedValueOnce(response(second));await expect(generatePerfiladorMultimodalDraft(parts,prepared,{automaticProduct:true,fetcher:fetcher as any})).rejects.toThrow('GOOGLE_AI_UNAVAILABLE');expect(fetcher).toHaveBeenCalledTimes(2);
});

test('repeated capture instructions are shared without losing sparse image labels, unique instructions or metadata',()=>{
 const queries=[{id:'QUERY_1',subject:'Objetivo original',action:'Cruzar fuentes originales',environment:'Ámbito declarado',imageId:'IMAGE_1',storedImageMetadata:{captureDate:'2026-01-01'}},{id:'QUERY_2',subject:'Objetivo original',action:'Cruzar fuentes originales',environment:'Ámbito declarado',imageId:null,storedImageMetadata:null},{id:'QUERY_3',subject:'Objetivo original',action:'Cruzar fuentes originales',environment:'Ámbito declarado',imageId:'IMAGE_3',storedImageMetadata:{originalId:'photo-3'}},{id:'QUERY_4',subject:'Objetivo distinto',action:'Otra comprobación',environment:'Otro contexto',imageId:'IMAGE_4',storedImageMetadata:{originalId:'photo-4'}}],before=JSON.stringify(queries),packed=packMultimodalQueryContexts(queries);
 const decoded=packed.queries.map(({queryContext,...row})=>({...row,...packed.queryContexts[queryContext]}));expect(decoded).toEqual(queries);expect(packed.queryContexts).toHaveLength(2);expect(packed.queries.map(row=>row.imageId)).toEqual(['IMAGE_1',null,'IMAGE_3','IMAGE_4']);expect(JSON.stringify(queries)).toBe(before);
});
