import {Paragraph} from 'docx';
import type {ExecutiveGeointTechnicalAnnexModel} from './executiveGeointTechnicalAnnexModel';
import type {ExecutiveGeointWordVisualAsset} from './executiveGeointWordRenderer';
import {renderStructuredTable} from './documentTableRenderer';
import {formatInstitutionalDate} from './institutionalDocumentIdentity';
const documentaryDate=(value:string|undefined)=>!value?'no consignada':/T\d{2}:\d{2}/.test(value)&&Number.isFinite(Date.parse(value))?
  new Intl.DateTimeFormat('es-MX',{timeZone:'America/Mexico_City',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:false}).format(new Date(value))+' (America/Mexico_City)':formatInstitutionalDate(value);

/** A reading view, never a replacement for the immutable complete annex model.
 * All source values remain in the attached and separately downloadable data ZIP. */
export function renderAnnexConsultation(annex:ExecutiveGeointTechnicalAnnexModel,assets:Record<string,ExecutiveGeointWordVisualAsset|null|undefined>,rendered:string[],missing:string[],helpers:{para:(text:string,options?:any)=>Paragraph;renderAsset:(asset:ExecutiveGeointWordVisualAsset,caption:string,map?:boolean,visualId?:string,maxHeight?:number)=>any[];visibleRecordLabel:(value:string)=>string}){
  const {para,renderAsset,visibleRecordLabel}=helpers;
  if(!annex.technicalMetadata.completeSourceDocumentModel)throw Error('ANNEX_COMPLETE_BACKING_REQUIRED');
  const sections=annex.sections.filter(s=>s.sectionId!=='identity');
  const out:any[]=[para('ANEXO TÉCNICO · GUÍA DE CONSULTA',{bold:true,size:24}),
    para('Número de expediente: '+annex.identity.numeroExpediente,{bold:true,preserveSource:true}),
    para('Nombre del expediente: '+annex.identity.nombreExpediente),
    para('Esta vista conserva los soportes visuales y localiza los datos completos. En el historial del informe, descarga «Datos completos ZIP» de esta misma versión para consultar tablas censales íntegras, inventarios CSV, hashes, exclusiones, fichas y textos originales. El mismo ZIP está integrado en este Word.'),
    para('El índice expresa el estado documental registrado; no acredita ausencia de hechos, aceptación analítica, certificación ni difusión.'),
    renderStructuredTable({headers:['Apartado / ruta en el ZIP','Estado registrado','Contenido completo'],rows:sections.map(s=>[
      s.title+'\napartados/'+s.sectionId+'/',s.status,
      `${s.records.length} registros · ${s.facts.length} campos · ${s.tables.length} tablas · ${s.charts?.length??0} gráficas`,
    ])},{columnWidths:[48,24,28],repeatHeader:true,preventRowSplit:true}),
  ];
  const draw=(id:string,caption:string,map=false,height=300)=>{const asset=assets[id];if(!asset?.data?.byteLength){missing.push(id);throw Error('ANNEX_REQUIRED_ASSET_MISSING:'+id);}out.push(...renderAsset(asset,caption,map,id,height));rendered.push(id);};
  out.push(para('Ámbito territorial y referencia cartográfica',{bold:true,size:22}));
  for(const text of sections.find(s=>s.sectionId==='canonical-geography')?.content??[])out.push(para(text));
  draw(annex.executiveReportReference.principalMapId,'Mapa territorial del expediente. '+(annex.executiveReportReference.principalMapScaleLabel?'Escala: '+annex.executiveReportReference.principalMapScaleLabel+'.':''),true,320);
  const inventory=sections.find(s=>s.sectionId==='documentary-captures')?.records??[];
  const coveredIds=new Set(inventory.flatMap(r=>(r.technicalIds.identityIds as string[])??[]));
  const photos=[...inventory,...sections.filter(s=>['field-photographs','street-view','temporal-comparisons','incidence'].includes(s.sectionId)).flatMap(s=>s.records).filter(r=>!coveredIds.has(r.recordId)&&(r.visualReference||assets[r.recordId]?.data?.byteLength))];
  const uniquePhotos=[...new Map(photos.map(r=>[r.recordId,r])).values()];
  if(uniquePhotos.length){
    out.push(para('Catálogo visual completo · '+uniquePhotos.length+' capturas',{bold:true,size:22}),para('Cada captura conserva aquí su contextualización íntegra y estado documental. Una toma estática no acredita persistencia ni causalidad. El respaldo ZIP conserva además el linaje y los metadatos completos.'));
    const narrative=(label:string,value:string|undefined)=>{if(!value?.trim())return;
      // Flowing paragraphs, not an unsplittable table cell or an editorial cap.
      const chunks=value.match(/[\s\S]{1,1200}(?:\s|$)|[\s\S]{1,1200}/g)??[value];
      chunks.forEach((chunk,i)=>out.push(para((i===0?label+': ':'')+chunk,{preserveSource:true})));
    };
    for(const [index,r]of uniquePhotos.entries()){
      out.push(para('Fotografía '+(index+1)+' · '+visibleRecordLabel(r.title),{bold:true}));
      draw(r.recordId,'Fotografía '+(index+1)+' · '+visibleRecordLabel(r.sourceType),false,190);
      out.push(para('Captura: '+documentaryDate(r.capturedAt)+' · Registro: '+documentaryDate(r.registeredAt),{size:16}));
      const provenance=r.provenance as any;
      if(provenance?.geographyRole)out.push(para('Función geográfica: '+visibleRecordLabel(provenance.geographyRole),{size:16}));
      if(provenance?.reviewState)out.push(para('Revisión registrada: '+visibleRecordLabel(provenance.reviewState),{size:16}));
      narrative('Ubicación',r.locationLabel);
      const coordinates=r.coordinates as any;
      if(Number.isFinite(coordinates?.lat)&&Number.isFinite(coordinates?.lng))out.push(para('Coordenadas registradas: '+coordinates.lat+', '+coordinates.lng,{size:16}));
      narrative('Contextualización aportada por el analista',r.contextOriginal||r.summary);
      narrative('Instrucción registrada; no constituye un hecho observado',r.instructionOriginal);
      narrative('Análisis validado',r.validatedAnalysis);
      narrative('Estado documental',r.traceabilityStatus);
      for(const limit of r.limitations)narrative('Límite',limit);
    }
  }
  const attachments=sections.find(s=>s.sectionId==='documentary-attachments');
  if(attachments?.records.length){out.push(para(attachments.title,{bold:true,size:22}),...attachments.content.map(t=>para(t)));
    for(const r of attachments.records){out.push(para(r.title,{bold:true,preserveSource:true}),para('Original en el ZIP: originales/'+r.recordId+'.bin',{size:16}));
      for(const chunk of (r.contextOriginal||'Sin contextualización registrada.').match(/[\s\S]{1,1200}(?:\s|$)|[\s\S]{1,1200}/g)??[])out.push(para(chunk,{preserveSource:true}));
      out.push(para(r.traceabilityStatus||'Registro documental; no acredita admisión analítica.',{size:16}));}
  }
  for(const section of sections){if(!section.charts?.length)continue;
    out.push(para(section.title+' · distribuciones completas',{bold:true,size:22}));
    for(const chart of section.charts){draw(chart.visualId,chart.title+'. Fuente: '+chart.source+'. '+chart.note,true,300);if(chart.reading)out.push(para(chart.reading));}
  }
  const rss=sections.find(s=>s.sectionId==='osint')?.records.filter(r=>['ACCEPTED_RSS_REFERENCE_V1','AUTOMATIC_RSS_REFERENCE_V1'].includes((r.provenance as any)?.schema))??[];
  if(rss.length){out.push(para('Fuentes abiertas · referencias RSS utilizadas',{bold:true,size:22}),
    para('Localizador del respaldo del análisis. La publicación periodística no acredita por sí sola un hecho, su fecha ni su ubicación dentro del área. Las fichas y los originales están en el ZIP de esta edición.'),
    renderStructuredTable({headers:['Medio y publicación','Fechas de fuente y recepción','Referencia de respaldo'],rows:rss.map(r=>{
      const p=r.provenance as any;return [String(p.publisher)+'\n'+r.title,'Publicación: '+documentaryDate(p.publishedAt)+'\nRecepción: '+documentaryDate(p.acquiredAt),r.recordId+'\napartados/osint/fichas.json'];
    })},{columnWidths:[46,32,22],repeatHeader:true,preventRowSplit:true}));}
  const complete=annex.technicalMetadata.completeSourceDocumentModel;
  const remaining=complete.visualPlacements.filter(p=>!rendered.includes(p.visualId));
  if(remaining.length)out.push(para('Soportes visuales adicionales',{bold:true,size:22}));
  for(const p of remaining)if(assets[p.visualId]?.data?.byteLength)draw(p.visualId,p.caption,p.placementRole==='PRINCIPAL_TERRITORIAL_MAP');else if(complete.semanticIntegrity?.requiredVisualIds.includes(p.visualId)){missing.push(p.visualId);throw Error('ANNEX_REQUIRED_ASSET_MISSING:'+p.visualId);}
  if(complete.scinceCover?.status==='READY'&&!rendered.includes('scince-cover-territorial-map'))draw('scince-cover-territorial-map','Área contextual censal; unidades completas, año 2020. Las tablas íntegras y los universos están en apartados/scince/.',true,320);
  const tables=annex.sections.find(s=>s.sectionId==='technical-traceability')?.tables??[];
  const refIndex=tables.findIndex(t=>t.headers[0]==='Referencia ejecutiva'),refs=tables[refIndex];
  if(refs?.rows.length)out.push(para('Localizador de afirmaciones del ejecutivo',{bold:true,size:22}),
    para('Cada referencia remite al párrafo íntegro y sus fuentes en apartados/technical-traceability/tabla-'+(refIndex+1)+'.csv y en institutional-trace.json. Aquí se evita duplicar el texto del documento A.'),
    renderStructuredTable({headers:['Referencia','Apartado de origen','Fila en tabla de respaldo'],rows:refs.rows.map((r,i)=>[String(r[0]),String(r[1]),String(i+1)])},{columnWidths:[28,52,20],repeatHeader:true,preventRowSplit:true}));
  const limits=sections.find(s=>s.sectionId==='sources-limitations');
  if(limits)out.push(para(limits.title,{bold:true,size:22}),...limits.content.map(t=>para(t)));
  return out;
}
