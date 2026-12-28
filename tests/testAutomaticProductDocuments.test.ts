jest.mock('server-only',()=>({}),{virtual:true});
import {Packer} from 'docx';
import {readFileSync} from 'node:fs';
import {p6Fixture} from './p6InstitutionalFixture';
import {attachAutomaticProductDocument,automaticProductHash,AUTOMATIC_PRODUCT_CONTRACT,type PerfiladorAutomaticProduct} from '../src/utils/perfiladorAutomaticProductDocument';
import {reconcileMaterializedDocument} from '../src/utils/institutionalDocumentSemanticIntegrity';
import {renderExecutiveGeointWordDocument} from '../src/utils/executiveGeointWordRenderer';
import {renderInstitutionalPdfFromDocx} from '../src/utils/institutionalPdfRenderer';
import {prepareNativeCanonicalDigest} from '../src/utils/canonicalSemanticDigest';
function product(projectId:string):PerfiladorAutomaticProduct{
 const data={geographyId:'geo',geointProduct:{objectiveAnswer:'Verificar las condiciones documentadas del acceso antes de decidir una intervención.',relations:[{statement:'La captura y el directorio permiten contrastar el ámbito del acceso sin demostrar flujo peatonal.',limitation:'Una fotografía no acredita persistencia ni la operación actual del establecimiento.'}],checks:[{action:'Realizar una observación fechada del acceso y comparar sus condiciones.',completionEvidence:'Ficha de campo con fecha, punto de observación y fotografías contextualizadas.'}],limitations:['Las fuentes tienen coberturas y fechas distintas; no acreditan causalidad.']},operationalJudgment:{confidence:{level:'BAJO',reason:'El soporte disponible es documental y puntual.'},alternatives:[{kind:'MAIN',explanation:'La condición podría permanecer en el acceso.',weakeningEvidence:'Una observación posterior encuentra el acceso despejado.'},{kind:'ALTERNATIVE',explanation:'La condición podría haber sido transitoria.',weakeningEvidence:'Falta una observación comparable que compruebe persistencia.'}],sensitiveAssumption:'El acceso requiere comprobación de ubicación y fecha.',actions:[{kind:'SITUACIONAL',purpose:'Verificar la continuidad del acceso documentado.',place:'Acceso del área del estudio',time:'Horario pendiente de confirmación',responsible:'Área de prevención, por confirmar',proportionality:'Verificación de campo sin atribuir conductas delictivas.',measure:'Registro fechado del estado del acceso.'}]}};
 return {schema:AUTOMATIC_PRODUCT_CONTRACT,state:'GENERATED',binding:{schema:AUTOMATIC_PRODUCT_CONTRACT,projectId,productId:'a'.repeat(64),inputFingerprint:'b'.repeat(64),outputHash:automaticProductHash(data),generatedAt:'2026-12-28T18:00:00Z',handlingCode:4,technicalHandlingCode:5,audience:'Unidad de prevención'},data,sourceIds:['photo','denue'],imageBindings:[],model:'TEST_ONLY',provider:'TEST_ONLY',machineProcessing:{humanAcceptanceCreated:false}};
}
test('automatic analysis enters the real Word/PDF renderer without fabricating human acceptance or changing the original evidence',async()=>{
 await prepareNativeCanonicalDigest();const f=p6Fixture('POLYGON',{objectiveOnly:true}),before=JSON.stringify(f.data),value=product(f.data.projectId);attachAutomaticProductDocument(f.document,value);
 f.document.semanticIntegrity=reconcileMaterializedDocument(f.document,f.assets);
 const rendered=renderExecutiveGeointWordDocument(f.document,{visualAssetsById:f.assets,institutionalLogos:{sspe:readFileSync('tests/fixtures/p6/logo-ssp.png'),ceipol:readFileSync('tests/fixtures/p6/logo-ceipol.png')}}),bytes=await Packer.toBuffer(rendered.document);
 const pdf=await renderInstitutionalPdfFromDocx(bytes,{kind:'EXECUTIVE_REPORT',projectId:f.data.projectId,numeroExpediente:f.document.identity.numeroExpediente,documentModel:f.document,semanticIntegrity:f.document.semanticIntegrity,requiredVisualIds:f.document.semanticIntegrity.requiredVisualIds,renderedVisualIds:rendered.renderAudit.renderedVisualIds,missingVisualAssetIds:rendered.renderAudit.missingVisualAssetIds,state:'GENERATED',certified:false,published:false});
 expect(pdf.parity.textBlocks.join(' ')).toContain(value.data.geointProduct.objectiveAnswer);expect(pdf.parity.textBlocks.join(' ')).toContain('Acción situacional propuesta');expect(pdf.parity.status).toBe('PASS');expect(f.document.technicalMetadata.automaticProductBinding).toEqual(value.binding);expect(f.document.technicalMetadata.analyticalCycleBinding).toBeUndefined();expect(JSON.stringify(f.data)).toBe(before);
},180000);
test('altering a cached analytical result cannot acquire a document binding by supplying a flag',async()=>{
 await prepareNativeCanonicalDigest();const f=p6Fixture('INDIVIDUAL',{objectiveOnly:true}),value=product(f.data.projectId);value.data.geointProduct.objectiveAnswer='Una afirmación diferente sin el respaldo ni la huella correctos.';
 expect(()=>attachAutomaticProductDocument(f.document,value)).toThrow('AUTOMATIC_PRODUCT_BINDING_INVALID');
});
