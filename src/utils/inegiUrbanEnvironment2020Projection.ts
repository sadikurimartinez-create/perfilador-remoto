import source from '@/data/inegi/urban-environment-2020-ags.json';
import type {ScinceUnitDetail} from '@/types/scinceMultiunit';
import type {DiagnosticSource,DiagnosticUrbanEnvironment} from '@/modules/pandillas/polygonDiagnostic';
export function projectUrbanEnvironment2020(units:ScinceUnitDetail[],records:Record<string,number[]>=source.records){
 const selected=new Map<string,ScinceUnitDetail>();
 for(const unit of units)if(unit.unitType==='MANZANA'&&unit.relation!=='TOUCHES_ONLY')selected.set(unit.inegiCode,unit);
 const rows=[...selected.values()].filter(unit=>records[unit.inegiCode]).map(unit=>({cvegeo:unit.inegiCode,relation:unit.relation,values:records[unit.inegiCode]}));
 const evidence={sourceUrl:source.sourceUrl,packageSha256:source.packageSha256,dictionarySha256:source.dictionarySha256,csvSha256:source.csvSha256,columns:source.columns,rows};
 if(!rows.length)return {view:{status:'UNAVAILABLE',reason:'URBAN_ENVIRONMENT_NO_MATCHING_MANZANAS'} as DiagnosticSource<DiagnosticUrbanEnvironment>,evidence};
 const category={1:'all',2:'some',3:'none',8:'notApplicable',9:'notSpecified'} as const;
 const features=source.columns.map((code,index)=>{
  const counts={all:0,some:0,none:0,notSpecified:0,notApplicable:0};
  for(const row of rows){const key=category[row.values[index] as keyof typeof category];if(!key)throw Error('URBAN_ENVIRONMENT_SOURCE_INVALID');counts[key]++;}
  return {code,label:(source.definitions as Record<string,string>)[code],...counts};
 });
 const view:DiagnosticSource<DiagnosticUrbanEnvironment>={status:'READY',data:{year:2020,sourceUrl:source.sourceUrl,packageSha256:source.packageSha256,
  requestedManzanas:selected.size,matchedManzanas:rows.length,partiallyIntersectedManzanas:rows.filter(row=>!['ANALYSIS_COVERS_UNIT','EQUAL_FOOTPRINT'].includes(row.relation)).length,features,
  limitations:['Los valores cuentan manzanas según la disponibilidad en sus vialidades circundantes; no cuentan frentes ni personas.',
   'Se incluyen las manzanas oficiales que intersectan el polígono; las parcialmente intersectadas conservan la clasificación de toda la manzana. Las manzanas sin coincidencia de clave se declaran fuera de cobertura.',
   'Referencia 2020. No especificado y no aplica son categorías distintas; ninguna se convierte en ausencia de infraestructura. No describe las condiciones actuales ni acredita riesgo delictivo.']}};
 return {view,evidence};
}
