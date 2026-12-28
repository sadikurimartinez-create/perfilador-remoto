import {canonicalCycleBinding,type CanonicalCycleAdmission} from './canonicalCycleDocument';
import type {ExecutiveGeointTechnicalAnnexModel} from './executiveGeointTechnicalAnnexModel';
import {assertAutomaticProduct,type PerfiladorAutomaticProduct} from './perfiladorAutomaticProductDocument';

export function attachAutomaticRssReportSupport(annex:ExecutiveGeointTechnicalAnnexModel,product:PerfiladorAutomaticProduct){
 assertAutomaticProduct(product,annex.identity.projectId);const backing=product.nativeBacking?.rss;if(backing?.schema!=='RSS_CUSTODIAL_BACKING_V1')return;
 const section=annex.sections.find(s=>s.sectionId==='osint');if(!section)throw Error('RSS_REPORT_OSINT_SECTION_MISSING');
 const used=new Set(product.sourceIds),existing=new Set(section.records.map(r=>r.recordId));
 for(const row of backing.records??[]){const a=row.content;if(!used.has(row.id)||a?.schema!=='PERFILADOR_RSS_DOCUMENTARY_REFERENCE_V1'||!Array.isArray(a.nativeCaptureRefs)||a.nativeCaptureRefs.some((p:any)=>typeof p!=='string'||!p.startsWith('projects/'+annex.identity.projectId+'/rss_captures/')))throw Error('RSS_REPORT_SOURCE_BINDING_INVALID');if(existing.has(row.id))continue;existing.add(row.id);
  section.records.push({recordId:row.id,title:a.title,summary:a.description,sourceType:'RSS_PRESS_OR_FORUM_REFERENCE',selectedForExecutiveBody:false,registeredAt:a.acquiredAt,dateLabel:'Publicación del editor: '+a.publishedAt,referenceLabel:a.sourceReference,traceabilityIds:a.nativeCaptureRefs,technicalIds:{nativeId:a.id,nativeCaptureRefs:a.nativeCaptureRefs,nativeArchiveRefs:a.nativeArchiveRefs,publishedAt:a.publishedAt,acquiredAt:a.acquiredAt,productId:product.binding.productId},provenance:{schema:'AUTOMATIC_RSS_REFERENCE_V1',publisher:a.source,sourceReference:a.sourceReference,publishedAt:a.publishedAt,acquiredAt:a.acquiredAt,automaticProductBinding:product.binding},limitations:['La prensa o el foro no acreditan un hecho confirmado ni su ubicación exacta.','Publicación y recepción no son fecha del hecho.',...(a.excerptTruncated?['Extracto parcial; original conservado bajo custodia.']:[])],traceabilityStatus:'Referencia utilizada en el análisis automático; sin evaluación o aceptación humana inventada.'});
 }
 section.status='READY';section.content=section.content.filter(s=>s!=='NO DISPONIBLE EN EL EXPEDIENTE');section.content.push('RSS contrastados con los módulos guardados y el objetivo. Se conservan clase de fuente, fechas, límites y originales; no equivalen a hechos confirmados.');annex.technicalInventory.osintCount=section.records.length;
}

/** The caller supplies a freshly server-resolved acceptance. A pending capture
 * cannot enter this projection merely because it exists in the case. */
export function attachAcceptedRssReportSupport(annex:ExecutiveGeointTechnicalAnnexModel,admission:CanonicalCycleAdmission){
  const backing=admission.nativeBacking as any;if(backing?.schema!=='RSS_CUSTODIAL_BACKING_V1')return;
  const binding=canonicalCycleBinding(admission);
  if(admission.cycle.projectId!==annex.identity.projectId)throw Error('RSS_REPORT_PROJECT_MISMATCH');
  const section=annex.sections.find(s=>s.sectionId==='osint');if(!section)throw Error('RSS_REPORT_OSINT_SECTION_MISSING');
  if(!binding.documentaryEvidence.some(e=>e.source==='OSINT'))throw Error('RSS_REPORT_OSINT_ADMISSION_REQUIRED');
  const existing=new Set(section.records.map(r=>r.recordId));
  for(const row of backing.records??[]){
    const a=row.content;
    if(a?.schema!=='PERFILADOR_RSS_DOCUMENTARY_REFERENCE_V1'||!/^rss:[a-f0-9]{64}$/.test(a.id)||row.id!=='cifa:rss:'+a.id||!Array.isArray(a.nativeCaptureRefs)||a.nativeCaptureRefs.some((p:string)=>!p.startsWith('projects/'+annex.identity.projectId+'/rss_captures/')))throw Error('RSS_REPORT_SOURCE_BINDING_INVALID');
    if(existing.has(row.id))continue;existing.add(row.id);
    section.records.push({recordId:row.id,title:a.title,summary:a.description,sourceType:'RSS_PRESS_OR_FORUM_REFERENCE',selectedForExecutiveBody:false,
      registeredAt:a.acquiredAt,dateLabel:'Publicación informada por el editor: '+a.publishedAt,referenceLabel:a.sourceReference,
      traceabilityIds:a.nativeCaptureRefs,technicalIds:{nativeId:a.id,nativeCaptureRefs:a.nativeCaptureRefs,nativeArchiveRefs:a.nativeArchiveRefs,publishedAt:a.publishedAt,acquiredAt:a.acquiredAt,cycleId:admission.cycle.id},
      provenance:{schema:'ACCEPTED_RSS_REFERENCE_V1',publisher:a.source,sourceReference:a.sourceReference,publishedAt:a.publishedAt,acquiredAt:a.acquiredAt,analyticalAcceptance:binding},
      limitations:['Publicación no acredita fecha del hecho; coincidencia textual no geocodifica el evento.','Una republicación no constituye corroboración independiente.',...(a.excerptTruncated?['El extracto es parcial; consultar el original bajo custodia.']:[])],
      traceabilityStatus:'Referencia seleccionada en el ciclo aceptado; su contenido conserva los límites de la fuente.'});
  }
  section.status='READY';section.content=section.content.filter(t=>t!=='NO DISPONIBLE EN EL EXPEDIENTE');
  section.content.push('Referencias RSS seleccionadas para el análisis aceptado. Fecha editorial y recepción son distintas de la fecha del hecho. Los originales y los extractos completos de esta captura permanecen en el respaldo de la misma edición.');
  annex.technicalInventory.osintCount=section.records.length;
}
