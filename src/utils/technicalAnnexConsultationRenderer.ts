import {Paragraph,ImageRun,Table,TableRow,TableCell,WidthType,BorderStyle,AlignmentType} from 'docx';
import type {ExecutiveGeointTechnicalAnnexModel} from './executiveGeointTechnicalAnnexModel';
import type {ExecutiveGeointWordVisualAsset} from './executiveGeointWordRenderer';
import {renderStructuredTable} from './documentTableRenderer';
import {fitDocumentImage} from './documentImageBounds';
import {formatInstitutionalDate} from './institutionalDocumentIdentity';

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
  const photos=sections.filter(s=>['field-photographs','street-view','temporal-comparisons','incidence'].includes(s.sectionId)).flatMap(s=>s.records).filter(r=>r.visualReference||assets[r.recordId]?.data?.byteLength);
  const uniquePhotos=[...new Map(photos.map(r=>[r.recordId,r])).values()];
  if(uniquePhotos.length){
    out.push(para('Catálogo visual',{bold:true,size:22}),para('Las fichas completas, contextualizaciones, instrucciones, decisiones y límites de cada toma se conservan en apartados/ y en institutional-trace.json. Una toma estática no acredita persistencia ni causalidad.'));
    const rows:TableRow[]=[];
    for(let i=0;i<uniquePhotos.length;i+=2){const cells=uniquePhotos.slice(i,i+2).map(r=>{
      const asset=assets[r.recordId];if(!asset?.data?.byteLength){missing.push(r.recordId);throw Error('ANNEX_REQUIRED_ASSET_MISSING:'+r.recordId);}rendered.push(r.recordId);
      return new TableCell({width:{size:50,type:WidthType.PERCENTAGE},margins:{top:100,bottom:100,left:100,right:100},children:[
        new Paragraph({alignment:AlignmentType.CENTER,children:[new ImageRun({data:asset.data,type:asset.type==='jpeg'?'jpg':asset.type||'png',transformation:fitDocumentImage(asset.width,asset.height,215,160),altText:{title:r.recordId,name:r.recordId,description:r.title}})]}),
        para((r.referenceLabel||r.recordId)+' · '+visibleRecordLabel(r.title),{size:18}),
        para('Fuente: '+visibleRecordLabel(r.sourceType)+'. '+(r.registeredAt||r.capturedAt?formatInstitutionalDate(r.registeredAt||r.capturedAt):'Fecha no registrada')+'.',{size:16}),
      ]});});
      if(cells.length===1)cells.push(new TableCell({children:[new Paragraph('')]}));rows.push(new TableRow({cantSplit:true,children:cells}));
    }
    out.push(new Table({width:{size:100,type:WidthType.PERCENTAGE},borders:Object.fromEntries(['top','bottom','left','right','insideHorizontal','insideVertical'].map(k=>[k,{style:BorderStyle.NONE}])),rows}));
  }
  for(const section of sections){if(!section.charts?.length)continue;
    out.push(para(section.title+' · distribuciones completas',{bold:true,size:22}));
    for(const chart of section.charts){draw(chart.visualId,chart.title+'. Fuente: '+chart.source+'. '+chart.note,true,300);if(chart.reading)out.push(para(chart.reading));}
  }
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
