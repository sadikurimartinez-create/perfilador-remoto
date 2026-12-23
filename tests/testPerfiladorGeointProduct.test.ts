jest.mock('server-only',()=>({}),{virtual:true});
import {buildCanonicalProjectGeography} from '../src/utils/canonicalProjectGeography';
import {preparePerfiladorMultimodalSweep,parsePerfiladorMultimodalResult,validatePerfiladorGeointProduct,PERFILADOR_GEOINT_PRODUCT} from '../src/services/perfiladorMultimodalSweep';

function product(){return {schema:PERFILADOR_GEOINT_PRODUCT,geographyId:'geo',objectiveSourceIds:['IMAGE_1','R0','R1'],objectiveAnswer:'La evidencia permite describir accesos documentados, conservando los límites de fecha y cobertura.',relations:[{id:'G1',kind:'SPATIAL_OBSERVATION',statement:'La imagen documenta un acceso dentro del encuadre suministrado.',sourceIds:['IMAGE_1'],limitation:'La toma no prueba duración ni condiciones fuera del encuadre.'},{id:'G2',kind:'SPATIAL_CO_OCCURRENCE',statement:'Los registros suministrados conservan una relación espacial explícita por verificar.',sourceIds:['R0','R1'],limitation:'La proximidad no acredita causalidad ni riesgo.'}],checks:[{relationIds:['G1'],action:'Revisar el punto y la vigencia de la imagen con la persona analista.',completionEvidence:'Ficha de verificación con fecha y referencias de fuente.'}],limitations:['Producto propuesto pendiente de revisión y decisión humana.']};}

test.each(['INDIVIDUAL','CORRIDOR','POLYGON'] as const)('%s reaches the model as its exact canonical geometry, distinct from the context radius',async type=>{
 const geo=buildCanonicalProjectGeography({projectId:'qa',geographyId:'geo',type,now:1,points:type==='INDIVIDUAL'?[{lat:21.88,lng:-102.29}]:type==='CORRIDOR'?[{lat:21.88,lng:-102.29},{lat:21.89,lng:-102.28}]:[{lat:21.88,lng:-102.29},{lat:21.88,lng:-102.28},{lat:21.89,lng:-102.28}]});
 const prepared=await preparePerfiladorMultimodalSweep({queries:[{subject:'Acceso observado',action:'Contrastar la evidencia',environment:'Ámbito confirmado',imageBase64:'AAAA',sourceEvidenceId:'photo'}],caseContext:{schema:'ORDERED_DIRECT_CONTEXT_V2',inputFingerprint:'a'.repeat(64),aliases:[{alias:'R0',sourceId:'source0'},{alias:'R1',sourceId:'source1'}],aliasEvidence:[{alias:'R0',text:'{"records":100}',step:'incidence',path:'crimeIncidenceExportContract',kind:'PERSISTED_SOURCE'}],quantitativeReadings:[{id:'counts',title:'Incidencia',source:'Fuente admitida',note:'Acervo histórico, no tasa de riesgo.',rows:[{label:'Fraude y Extorsión',value:255,displayValue:'255'},{label:'Robo de Motocicleta',value:17,displayValue:'17'}],reading:'Lectura calculada por el servidor.'}],payload:{}}},geo);
 expect(prepared.canonicalGeography.geometry).toEqual(geo.geometry);expect(prepared.prompt).toContain(JSON.stringify(geo.geometry));expect(prepared.limitations[0]).toContain('no sustituye su geometría');expect(prepared.limitations[0]).not.toContain('Círculo rector');
 expect(prepared.prompt).toContain('"path":"crimeIncidenceExportContract"');expect(prepared.prompt).toContain('"value":{"records":100}');expect(prepared.prompt).toContain('"guideIsExhaustive":false');
 const parsed=parsePerfiladorMultimodalResult({analysis:'Análisis documental de los accesos suministrados, pendiente de revisión.',sourceIds:['IMAGE_1','PREVIOUS_CONTEXT'],observations:[],geointProduct:product()},prepared);
 expect(parsed.data.geointProduct.reviewStatus).toBe('PENDING_HUMAN_REVIEW');expect(parsed.data.geointProduct.certified).toBe(false);expect(parsed.data.analysis).toContain('Respuesta al objetivo:');expect(parsed.data.analysis).toContain('Evidencia de cumplimiento:');
 expect(parsed.data.sources).toEqual(expect.arrayContaining([expect.objectContaining({id:'R0',reference:'source0'}),expect.objectContaining({id:'R1',reference:'source1'}),expect.objectContaining({id:'IMAGE_1',reference:'photo'})]));
 expect(parsed.data.analysis).toContain('R0 · source0');expect(parsed.data.analysis).toContain('R1 · source1');
 expect(parsed.data.analysis).toContain('Fraude y Extorsión: 255; Robo de Motocicleta: 17');
 const schema=prepared.outputSchema;
 expect(schema.required).toEqual(['analysis','sourceIds','observations','geointProduct']);
 expect((schema.properties.geointProduct as any).properties.geographyId.enum).toEqual(['geo']);
 expect((schema.properties.geointProduct as any).properties.relations.items.required).toEqual(['id','kind','statement','sourceIds','limitation']);
 expect((schema.properties.geointProduct as any).properties.relations.items.properties.kind.enum).toContain('INFORMATION_GAP');
});

test.each(['unknown-source','wrong-geography','single-source-correlation','invented-coordinate','fake-review','unbound-check','too-many-relations','too-many-checks'])('%s cannot become an admissible GEOINT product',kind=>{
 const p:any=product();if(kind==='unknown-source')p.relations[0].sourceIds=['INVENTED'];if(kind==='wrong-geography')p.geographyId='other';if(kind==='single-source-correlation')p.relations[1].sourceIds=['R0'];if(kind==='invented-coordinate')p.relations[0].coordinates={lat:1,lng:1};if(kind==='fake-review')p.reviewStatus='APPROVED';if(kind==='unbound-check')p.checks[0].relationIds=['missing'];
 if(kind==='too-many-relations')p.relations=Array.from({length:13},(_,i)=>({...p.relations[0],id:'G'+i}));if(kind==='too-many-checks')p.checks=Array.from({length:9},()=>p.checks[0]);
 expect(()=>validatePerfiladorGeointProduct(p,'geo',new Set(['IMAGE_1','R0','R1']))).toThrow(/MULTIMODAL_GEOINT_/);
});

test('a generic narrative without a structured, evidence-bound product is insufficient for a new result',()=>{
 expect(()=>validatePerfiladorGeointProduct({analysis:'Una descripción genérica del entorno'},'geo',new Set(['R0']))).toThrow('MULTIMODAL_GEOINT_PRODUCT_INVALID');
});

test('a relation cannot introduce a measurement absent from its cited sources',()=>{
 const p=product();p.relations[0].statement='La fuente registra una separación de 950 metros respecto al acceso.';
 expect(()=>validatePerfiladorGeointProduct(p,'geo',new Set(['IMAGE_1','R0','R1']),new Map([['IMAGE_1','Distancia observada 100 metros.']]))).toThrow('MULTIMODAL_GEOINT_UNSUPPORTED_NUMBER');
});

test('digits embedded in provider names are not treated as quantities',()=>{
 const p=product();p.relations[0].statement='La referencia C5i se conserva como nombre del proveedor, sin introducir una medida.';
 expect(()=>validatePerfiladorGeointProduct(p,'geo',new Set(['IMAGE_1','R0','R1']),new Map())).not.toThrow();
});

test('excluded sources and pending model proposals cannot support positive relations',()=>{
 for(const restriction of ['EXCLUDED_FROM_ANALYTICAL_USE','PENDING_MODEL_PROPOSAL']){
  const p=product(),known=new Set(['IMAGE_1','R0','R1']),restrictions=new Map([['R1',restriction]]);
  expect(()=>validatePerfiladorGeointProduct(p,'geo',known,undefined,restrictions)).toThrow('MULTIMODAL_GEOINT_SOURCE_NOT_ADMITTED');
  p.relations[1].kind='INFORMATION_GAP';expect(()=>validatePerfiladorGeointProduct(p,'geo',known,undefined,restrictions)).not.toThrow();
 }
});

test('even an existing quantity stays out of AI prose to preserve its category binding',()=>{
 const p=product();p.objectiveAnswer='La categoría registrada contiene 255 reportes dentro del universo admitido.';
 expect(()=>validatePerfiladorGeointProduct(p,'geo',new Set(['IMAGE_1','R0','R1']),new Map([['R0','{"Fraude y Extorsión":255}']]))).toThrow('MULTIMODAL_GEOINT_UNSUPPORTED_NUMBER');
});

test('a quantity attached to its unit cannot bypass the prose boundary',()=>{
 const p=product();p.relations[0].statement='La separación del acceso a la vialidad es de 950m según la descripción.';
 expect(()=>validatePerfiladorGeointProduct(p,'geo',new Set(['IMAGE_1','R0','R1']))).toThrow('MULTIMODAL_GEOINT_UNSUPPORTED_NUMBER');
});

test('an undated image cannot become one side of a temporal contrast',()=>{
 const p=product();p.relations[1].kind='TEMPORAL_CONTRAST';p.relations[1].sourceIds=['IMAGE_1','R0'];
 expect(()=>validatePerfiladorGeointProduct(p,'geo',new Set(['IMAGE_1','R0','R1']))).toThrow('MULTIMODAL_GEOINT_TEMPORAL_BASIS_MISSING');
});

test.each(['not-a-date','2099-01-01T00:00:00Z','2026-02-31'])('invalid or future capture date %s is not a temporal basis',async captureDate=>{
 const geo=buildCanonicalProjectGeography({projectId:'qa',geographyId:'geo',type:'INDIVIDUAL',now:1,points:[{lat:21.88,lng:-102.29}]});
 const prepared=await preparePerfiladorMultimodalSweep({queries:[{subject:'Acceso observado',action:'Contrastar la evidencia',environment:'Ámbito confirmado',imageBase64:'AAAA',storedImageMetadata:{captureDate,createdAt:'2020-01-01T00:00:00Z'}}]},geo);
 expect(prepared.datedImageIds.has('IMAGE_1')).toBe(false);
});
