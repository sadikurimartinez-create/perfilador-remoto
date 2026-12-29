import {canonicalSemanticDigest} from './canonicalSemanticDigest';
import type {ExecutiveGeointReportDocumentModel} from './executiveGeointReportDocumentModel';
export const AUTOMATIC_PRODUCT_CONTRACT='PERFILADOR_SIX_STAGE_PRODUCT_V1' as const;
export const automaticProductHash=(value:unknown)=>canonicalSemanticDigest(value).replace(/^sha256:/,'');
export interface AutomaticProductBinding {
 schema:typeof AUTOMATIC_PRODUCT_CONTRACT;productId:string;projectId:string;inputFingerprint:string;outputHash:string;generatedAt:string;
 handlingCode:1|2|3|4|5;technicalHandlingCode:4|5;audience:string;
}
export interface PerfiladorAutomaticProduct {
 schema:typeof AUTOMATIC_PRODUCT_CONTRACT;state:'GENERATED';binding:AutomaticProductBinding;data:any;
 model:string;provider:string;machineProcessing:any;sourceIds:string[];imageBindings:any[];nativeBacking?:any;
}
export function assertAutomaticProduct(value:any,projectId:string):asserts value is PerfiladorAutomaticProduct {
 const b=value?.binding;
 if(value?.schema!==AUTOMATIC_PRODUCT_CONTRACT||value.state!=='GENERATED'||b?.schema!==AUTOMATIC_PRODUCT_CONTRACT||b.projectId!==projectId||!/^[a-f0-9]{64}$/.test(b.productId)||!/^[a-f0-9]{64}$/.test(b.inputFingerprint)||automaticProductHash(value.data)!==b.outputHash||!Number.isFinite(Date.parse(b.generatedAt))||![1,2,3,4,5].includes(b.handlingCode)||![4,5].includes(b.technicalHandlingCode)||!b.audience||!Array.isArray(value.sourceIds)||!value.data?.geointProduct||!value.data?.operationalJudgment)throw Error('AUTOMATIC_PRODUCT_BINDING_INVALID');
}
export function automaticProductParagraphs(value:PerfiladorAutomaticProduct){
 const p=value.data.geointProduct,j=value.data.operationalJudgment;
 return ['Dictamen operativo: '+p.objectiveAnswer,'Confianza en el juicio: '+j.confidence.level+'. '+j.confidence.reason,
 'Probabilidad del escenario: no estimable como frecuencia de hechos individuales con las fuentes disponibles.',
 ...p.relations.map((r:any,i:number)=>'Relación territorial G'+(i+1)+': '+r.statement+' Límite: '+r.limitation),
 ...j.alternatives.map((a:any)=>'Explicación '+(a.kind==='MAIN'?'principal':'alternativa')+': '+a.explanation+' Contraste: '+a.weakeningEvidence),
 'Supuesto sensible: '+j.sensitiveAssumption,
 ...j.actions.map((a:any)=>'Acción '+a.kind.toLowerCase()+' propuesta: '+a.purpose+' Lugar: '+a.place+'. Horario: '+a.time+'. Responsable propuesto: '+a.responsible+'. Proporcionalidad: '+a.proportionality+'. Cumplimiento: '+a.measure),
 ...p.checks.map((c:any)=>'Verificación propuesta: '+c.action+' Evidencia de cumplimiento: '+c.completionEvidence),
 ...p.limitations.map((s:string)=>'Limitación del producto: '+s),...(value.data.serverSourceDisclosures??[]).map((s:string)=>'Limitación documental: '+s)];
}
/** Automatic processing is explicit. No human acceptance, 4x4 assessment or
 * certification is invented to satisfy the historical cycle contract. */
export function attachAutomaticProductDocument(model:ExecutiveGeointReportDocumentModel,product:PerfiladorAutomaticProduct){
 assertAutomaticProduct(product,model.technicalMetadata.sourceProjectId);
 const ref='automatic-product-'+product.binding.productId,a=model.semanticIntegrity!;
 (a.sourceRegistry??=[]).push({referenceId:ref,source:{schema:AUTOMATIC_PRODUCT_CONTRACT,binding:product.binding,data:product.data,machineProcessing:product.machineProcessing,humanAcceptanceRequired:false}});
 let section=model.sections.find(s=>s.sectionId==='additional-context');
 if(!section){section={sectionId:'additional-context',order:10,title:'Análisis integrado del objetivo',role:'Cruce automático de los módulos del expediente',content:[],densityPolicy:{targetPages:'Síntesis ejecutiva y respaldo íntegro separado'},status:'READY'};model.sections.push(section);model.technicalMetadata.sectionCount=model.sections.length;}
 for(const [i,text]of automaticProductParagraphs(product).entries()){
  const index=section.content.length;section.content.push(text);
  a.narrativeClaims.push({claimId:ref+'-'+i,sectionId:section.sectionId,paragraphIndex:index,text,state:'DERIVED',sourceIds:[ref],evidenceIds:product.sourceIds,findingIds:[],analysisIds:[product.binding.productId],relationIds:[],visualIds:[],geographyId:product.data.geographyId,validation:{status:'MACHINE_GROUNDED',contract:AUTOMATIC_PRODUCT_CONTRACT},provenance:{sources:[{sourceReferenceId:ref}],automaticProductBinding:product.binding},numericAssertions:[]});
 }
 a.sourceAssertions.push({sourceId:ref,provenance:{schemaVersion:'DOCUMENT_CLAIM_REFERENCES_V1',claimIds:a.narrativeClaims.filter(c=>c.analysisIds.includes(product.binding.productId)).map(c=>c.claimId)}});
 model.technicalMetadata.automaticProductBinding=product.binding;model.presentation.visibleText=model.sections.flatMap(s=>s.content);
}
