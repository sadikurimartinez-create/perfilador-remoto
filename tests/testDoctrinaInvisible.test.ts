jest.mock('server-only',()=>({}),{virtual:true});
import {assertInvisibleDoctrine} from '../src/prompts/doctrinaInvisible';
import {executiveDescriptiveCharts,type InstitutionalDescriptiveChart} from '../src/utils/institutionalDescriptiveCharts';
import {validateOperationalJudgment,assertDescriptiveSourceScope} from '../src/services/perfiladorMultimodalSweep';
import {redactInstitutionalExport} from '../src/utils/institutionalExportRedaction';
import {buildCanonicalProjectGeography} from '../src/utils/canonicalProjectGeography';
import {buildExecutiveCanonicalTerritorialMapSpec} from '../src/utils/executiveCanonicalTerritorialMap';
import {operationalNarrativeSpans} from '../src/utils/operationalExecutiveProjection';

test.each(['Según Wilson y Kelling, el desorden explica el fenómeno.','Desde la teoría de las actividades rutinarias.','La literatura señala una oportunidad.','El modelo ICD 203 confirma la conclusión.'])('academic exposition is excluded: %s',text=>expect(()=>assertInvisibleDoctrine(text)).toThrow('NON_OPERATIONAL_PROSE'));
test('operational sources and real location names are not erased',()=>{
 expect(()=>assertInvisibleDoctrine('Revisar la visibilidad en calle Wilson durante el horario confirmado; registrar obstáculos y fecha de la observación.')).not.toThrow();
});
test('executive citations remain in backing while the observation and its limit retain exact literal source spans',()=>{
 const original='Relación territorial G1: Se observa un acceso obstruido. Fuentes: IMAGE_4, R522. Límite: La toma no acredita persistencia.';
 const spans=operationalNarrativeSpans(original);
 expect(spans.map(s=>s.text)).toEqual(['Relación territorial G1: Se observa un acceso obstruido.','Límite: La toma no acredita persistencia.']);
 expect(spans.every(s=>original.slice(s.start,s.start+s.text.length)===s.text)).toBe(true);
 expect(original).toContain('Fuentes: IMAGE_4, R522.');
 expect(operationalNarrativeSpans(original,spans[0].text.length+1)).toEqual([]);
 const ordinary='Respuesta al objetivo: Conservar la cobertura. Fuente: INEGI, censo oficial.';
 expect(operationalNarrativeSpans(ordinary)).toEqual([{text:ordinary,start:0}]);
});
test('private download tokens are absent from the exported backing while case records remain intact',()=>{
 const record={id:'photo-1',url:'https://storage.example/image?id=photo-1&token=TEST_ONLY_SECRET&alt=media',caption:'Cruce documentado',authorization:'Bearer TEST_HEADER_SECRET'},source={record,sameRecord:record,counts:[0,1,null]},before=JSON.stringify(source);
 const exported:any=redactInstitutionalExport(source),encoded=JSON.stringify(exported);
 expect(encoded).not.toContain('TEST_ONLY_SECRET');expect(encoded).not.toContain('TEST_HEADER_SECRET');expect(encoded).toContain('id=photo-1');expect(exported.record.caption).toBe(record.caption);expect(exported.counts).toEqual([0,1,null]);expect(exported.record).toBe(exported.sameRecord);
 expect(JSON.stringify(source)).toBe(before);
});
test('executive map keeps the exact corridor path without inferring nodes or displaying establishment pins',()=>{
 const geography=buildCanonicalProjectGeography({projectId:'qa',geographyId:'qa-geo',type:'CORRIDOR',now:1,points:Array.from({length:8},(_,i)=>({lat:21.88+i/1000,lng:-102.29+i/1000}))}),before=JSON.stringify(geography);
 const normal=buildExecutiveCanonicalTerritorialMapSpec(geography),clean=buildExecutiveCanonicalTerritorialMapSpec(geography,{canonicalNodeMarkers:false});
 expect(clean.paths).toEqual(normal.paths);expect(clean.cartographicScale).toEqual(normal.cartographicScale);expect(clean.denueMarkers).toEqual([]);
 expect(new URL(clean.imageUrl,'https://test.invalid').searchParams.getAll('markers')).toEqual([]);expect(JSON.stringify(geography)).toBe(before);
});
test('executive charts conserve every admitted count and distinguish midnight from missing time',()=>{
 const chart=(id:string,rows:Array<[string,number]>):InstitutionalDescriptiveChart=>({visualId:id,title:'Origen',source:'Fuente',unit:'Registros',note:'Periodo de fuente.',rows:rows.map(([label,value])=>({label,value,displayValue:String(value)}))});
 const originals=[chart('profile-chart-incidence-offences-panel-1',[['A',30],['B',20],['C',15],['D',10],['E',8],['F',6]]),chart('profile-chart-incidence-offences-panel-2',[['G',5]]),chart('profile-chart-incidence-hours-panel-1',[['00:00',30],['01:00',5],['07:00',10]]),chart('profile-chart-incidence-hours-panel-2',[['18:00',8],['Sin hora',2]])],before=JSON.stringify(originals);
 const projected=executiveDescriptiveCharts(originals),offences=projected.find(c=>c.visualId==='executive-chart-incidence-offences')!,hours=projected.find(c=>c.visualId==='executive-chart-incidence-hours')!;
 expect(offences.rows.reduce((s,r)=>s+r.value,0)).toBe(94);expect(offences.rows).toHaveLength(6);
 expect(hours.rows.reduce((s,r)=>s+r.value,0)).toBe(55);
 expect(hours.rows.find(r=>r.label==='Sin hora')?.value).toBe(2);expect(hours.rows.find(r=>r.label.startsWith('00:00'))?.value).toBe(30);
 expect(JSON.stringify(originals)).toBe(before);
});
test('an already aggregated other-activities bucket never displaces the top economic activities',()=>{
 const source:InstitutionalDescriptiveChart={visualId:'profile-chart-denue',title:'Giros',source:'INEGI',unit:'Establecimientos',note:'Fuente',rows:[['Primero',76],['Segundo',74],['Tercero',70],['Cuarto',60],['Quinto',50],['Otras actividades',505]].map(([label,value])=>({label:String(label),value:Number(value),displayValue:String(value)}))};
 const chart=executiveDescriptiveCharts([source])[0];expect(chart.rows.slice(0,3).map(r=>r.label)).toEqual(['Primero','Segundo','Tercero']);expect(chart.rows[3].value).toBe(615);expect(chart.rows.reduce((s,r)=>s+r.value,0)).toBe(835);
});
test('machine judgment cannot elevate confidence or introduce an unadmitted supporting source',()=>{
 const j={confidence:{level:'MEDIO',reason:'Las tomas y los registros tienen alcances temporales distintos.'},alternatives:[{kind:'MAIN',explanation:'La obstrucción observada limita el recorrido peatonal.',sourceIds:['IMAGE_1'],weakeningEvidence:'Falta verificar su permanencia durante el horario de operación.'},{kind:'ALTERNATIVE',explanation:'La ocupación puede ser una maniobra ocasional.',sourceIds:['IMAGE_1'],weakeningEvidence:'No existe una segunda observación comparable.'}],sensitiveAssumption:'La condición sigue presente; una observación despejada cambiaría el juicio.',actions:[{kind:'SITUACIONAL',sourceIds:['IMAGE_1'],place:'Acceso documentado del sitio',time:'Horario pendiente de confirmar',responsible:'Área de movilidad propuesta',purpose:'Comprobar continuidad peatonal y ordenar el paso.',proportionality:'Observar sin atribuir infracciones a personas.',measure:'Ficha fechada con ancho libre y fotografías.'}]};
 expect(validateOperationalJudgment(j,new Set(['IMAGE_1']))).toMatchObject({reviewStatus:'PENDING_HUMAN_REVIEW',certified:false});
 expect(()=>validateOperationalJudgment({...j,confidence:{...j.confidence,level:'ALTO'}},new Set(['IMAGE_1']))).toThrow();
 expect(()=>validateOperationalJudgment(j,new Set(['IMAGE_1']),new Map([['IMAGE_1','EXCLUDED']]))).toThrow('MULTIMODAL_OPERATIONAL_SOURCE_INVALID');
 expect(j).not.toHaveProperty('certified');
});
test.each([
 {objectiveAnswer:'El corredor tiene alta densidad de comercios.',relations:[],limitations:[]},
 {objectiveAnswer:'Se observan tramos con alumbrado público limitado.',relations:[],limitations:[]},
 {objectiveAnswer:'Se describe el entorno documentado.',relations:[],limitations:['DENUE describe giros comerciales autorizados pero no refleja cambios recientes.']},
])('descriptive source scope rejects unsupported measurements or licensing assertions',product=>expect(()=>assertDescriptiveSourceScope(product)).toThrow('MULTIMODAL_GEOINT_SCOPE_EXCEEDED'));
test('source limitations can deny a measurement without being treated as positive evidence',()=>{
 expect(()=>assertDescriptiveSourceScope({objectiveAnswer:'Se propone verificar el recorrido peatonal documentado.',relations:[],limitations:['Sin aforos no puede establecerse una mayor afluencia.']})).not.toThrow();
});
test.each([
 'Los hechos de violencia grave se registran de forma aislada en puntos específicos del polígono.',
 'Las tomas muestran un corredor con circulación constante.',
 'La ocupación de la banqueta está obligando a usuarios a usar el arroyo vehicular.',
])('aggregate counts and static photos do not establish event locations or observed behaviour: %s',objectiveAnswer=>{
 expect(()=>assertDescriptiveSourceScope({objectiveAnswer,relations:[],limitations:[]})).toThrow('MULTIMODAL_GEOINT_SCOPE_EXCEEDED');
});
test('static observation may support a conditional interpretation and a field test',()=>{
 expect(()=>assertDescriptiveSourceScope({objectiveAnswer:'El obstáculo visible puede restringir el paso; se propone verificar las trayectorias efectivas.',relations:[],limitations:[]})).not.toThrow();
});
test('review checks contradicting assumptions and refutation fields as well as the main answer',()=>{
 const product={objectiveAnswer:'La imagen permite describir las condiciones visibles.',relations:[],limitations:[]};
 const judgment={confidence:{reason:'La fecha y el encuadre limitan la interpretación.'},alternatives:[{explanation:'La ocupación podría ser ocasional.',weakeningEvidence:'La iluminación deficiente limita el paso.'}],sensitiveAssumption:'La condición visible sigue presente.',actions:[]};
 expect(()=>assertDescriptiveSourceScope(product,judgment)).toThrow('MULTIMODAL_GEOINT_SCOPE_EXCEEDED');
 judgment.alternatives[0].weakeningEvidence='Una segunda observación despejada debilitaría la hipótesis.';
 judgment.sensitiveAssumption='Se asume que la iluminación es insuficiente basándose en la observación diurna.';
 expect(()=>assertDescriptiveSourceScope(product,judgment)).toThrow('MULTIMODAL_GEOINT_SCOPE_EXCEEDED');
});

test('a conditional lighting alternative with a nocturnal refutation test is not a current diagnosis',()=>{
 const product={objectiveAnswer:'La evidencia permite describir las condiciones visibles.',relations:[],limitations:[]};
 const judgment={confidence:{reason:'Las imágenes diurnas no acreditan la situación nocturna.'},alternatives:[{explanation:'Si se confirma que las áreas abiertas presentan baja iluminación nocturna, esto podría facilitar condiciones de oportunidad.',weakeningEvidence:'Que las inspecciones nocturnas demuestren una cobertura efectiva del alumbrado público.'}],sensitiveAssumption:'La interpretación depende de comprobar las condiciones en campo.',actions:[]};
 expect(()=>assertDescriptiveSourceScope(product,judgment)).not.toThrow();
 judgment.alternatives[0].explanation='Las áreas abiertas presentan baja iluminación nocturna y podrían facilitar condiciones de oportunidad.';
 expect(()=>assertDescriptiveSourceScope(product,judgment)).toThrow('MULTIMODAL_GEOINT_SCOPE_EXCEEDED');
 judgment.alternatives[0].explanation='Si se confirma que las áreas abiertas presentan baja iluminación nocturna, esto podría facilitar condiciones de oportunidad.';judgment.alternatives[0].weakeningEvidence='Una imagen diurna con otro encuadre.';
 expect(()=>assertDescriptiveSourceScope(product,judgment)).toThrow('MULTIMODAL_GEOINT_SCOPE_EXCEEDED');
});

test.each(['Los registros muestran áreas de baja vigilancia natural.','Se observa escasa vigilancia natural en el entorno.','La zona tiene reducida vigilancia natural.','Los comercios generan flujos peatonales cotidianos.','Los servicios generan tránsito vehicular habitual.','La avenida presenta circulación diaria.','Los comercios generan flujos peatonales cotidianos. Se propone verificar los accesos.'])('counts and still photographs cannot establish unmeasured supervision or routine movement: %s',objectiveAnswer=>{
 expect(()=>assertDescriptiveSourceScope({objectiveAnswer,relations:[],limitations:[]})).toThrow('MULTIMODAL_GEOINT_SCOPE_EXCEEDED');
});

test.each(['Los comercios podrían generar flujos peatonales cotidianos, por lo que se requieren aforos para comprobarlo.','No se han medido flujos peatonales cotidianos en el expediente.','Los establecimientos registrados no acreditan flujos peatonales cotidianos.','No se acreditan flujos peatonales cotidianos en este expediente.','No se dispone de aforos para establecer flujos peatonales cotidianos.'])('conditional movement or an explicit measurement gap remains admissible: %s',objectiveAnswer=>{
 expect(()=>assertDescriptiveSourceScope({objectiveAnswer,relations:[],limitations:[]})).not.toThrow();
});

test.each(['No se acredita baja vigilancia natural con una fotografía estática.','Sin aforos no puede establecerse una mayor afluencia.'])('an explicit intensity measurement gap is not a positive measurement: %s',objectiveAnswer=>{
 expect(()=>assertDescriptiveSourceScope({objectiveAnswer,relations:[],limitations:[]})).not.toThrow();
});
test('a measurement denial does not excuse a subsequent positive intensity assertion',()=>{
 expect(()=>assertDescriptiveSourceScope({objectiveAnswer:'No se acredita una mayor afluencia. El entorno presenta baja vigilancia natural.',relations:[],limitations:[]})).toThrow('MULTIMODAL_GEOINT_SCOPE_EXCEEDED');
});

test.each(['Si se confirma que la vegetación facilita el ocultamiento, se explicaría la recurrencia de detenciones en zonas abiertas.','Proponer una inspección nocturna en los cruces con mayor registro de reportes.'])('a conditional mechanism or proposed check does not establish an embedded event-location premise: %s',text=>{
 const product={objectiveAnswer:'La evidencia conserva sus límites documentales.',relations:[],checks:[{action:text,completionEvidence:'Una bitácora de comprobación fechada.'}],limitations:[]};
 expect(()=>assertDescriptiveSourceScope(product)).toThrow('MULTIMODAL_GEOINT_SCOPE_EXCEEDED');
});
test.each(['No se acredita recurrencia de detenciones en zonas abiertas.','Verificar si existen cruces con mayor registro de reportes.'])('a denied or explicitly unverified event-location premise remains a gap: %s',objectiveAnswer=>{
 expect(()=>assertDescriptiveSourceScope({objectiveAnswer,relations:[],limitations:[]})).not.toThrow();
});
