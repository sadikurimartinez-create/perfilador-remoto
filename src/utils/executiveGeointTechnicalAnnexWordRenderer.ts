import {canonicalSemanticDigest} from './canonicalSemanticDigest';
import {institutionalDecisionSummary} from './institutionalDecisionSummary';
import {uniqueInstitutionalParagraphs} from './institutionalEditorialPolish';
import {institutionalEditorialText,reportReference} from './institutionalEditorialPolish';
import {institutionalContentKey} from './institutionalReportChapterPolicy';
import {fitDocumentImage} from './documentImageBounds';
import {COMPACT_ANNEX_PROFILE} from './institutionalTechnicalBacking';
import {renderAnnexConsultation} from './technicalAnnexConsultationRenderer';
import {
  AlignmentType,
  Document,
  ImageRun,
  PageBreak,
  Paragraph,
  TextRun,
} from "docx";
import type {
  ExecutiveGeointTechnicalAnnexModel,
  ExecutiveGeointTechnicalAnnexSection,
  TechnicalAnnexRecord,
} from "@/utils/executiveGeointTechnicalAnnexModel";
import {
  FlowControlManager,
  HeaderFooterManager,
  InstitutionalBrandManager,
  PageFormatManager,
} from "@/utils/documentCompositionEngine";
import { buildNumeroExpedienteFilename } from "@/utils/documentIdentity";
import type { ExecutiveGeointWordVisualAsset } from "@/utils/executiveGeointWordRenderer";
import { sanitizeVisibleDocumentText } from "@/utils/visibleDocumentSanitizer";
import { TECHNICAL_ANNEX_OFFICIAL_TITLE, formatInstitutionalDate } from "@/utils/institutionalDocumentIdentity";
import { renderStructuredTable } from "@/utils/documentTableRenderer";
import { assertReconciledDocumentSemanticAudit, canonicalSemanticValue } from "./institutionalDocumentSemanticIntegrity";

export interface TechnicalAnnexWordRenderResult {
  document: Document;
  children: any[];
  sectionChildren?:Array<{sectionId:string;children:any[]}>;
  filename: string;
  renderAudit: {
    headerFooterManagerReused: true;
    compactComposition: true;
    externalCalls: false;
    aiCalls: false;
    secondReportEngine: false;
    modelMutated: boolean;
    renderedSectionIds: string[];
    renderedVisualIds: string[];
    missingVisualAssetIds: string[];
  };
}

function clean(value: unknown): string {
  const labels:Record<string,string>={OBSERVATION:'Observación',FIELD_PHOTO:'Fotografía de campo',EVIDENCIA_VISUAL_SELECCIONADA:'Evidencia visual incorporada',STREET_VIEW:'Google Street View',GOOGLE_STREET_VIEW:'Google Street View',PLACES:'Google Places',GOOGLE_PLACES:'Google Places',INEGI_DENUE:'INEGI DENUE',OBSERVED:'Dato observado',DERIVED:'Dato derivado',PROSPECTIVE:'Escenario prospectivo',LIMITATION:'Limitación',HYPOTHESIS:'Hipótesis',HUMAN_VALIDATED_RELATION:'Relación revisada por PPC'};
  return institutionalEditorialText(sanitizeVisibleDocumentText(typeof value==='string'&&labels[value]?labels[value]:value,"",{allowOfficialSources:true}));
}

function para(text: string, options: { bold?: boolean; size?: number; color?: string; align?: any; preserveSource?:boolean } = {}) {
  return new Paragraph(
    FlowControlManager.applyFlowRules({
      alignment: options.align,
      spacing: { after: 90 },
      children: [
        new TextRun({
          text: (options.preserveSource?sanitizeVisibleDocumentText(text):clean(text)) || "NO DISPONIBLE EN EL EXPEDIENTE",
          bold: options.bold,
          size: options.size ?? 18,
          color: options.color ?? "222222",
          font: "Calibri",
        }),
      ],
    }, options.bold ? "TITLE" : "PARAGRAPH")
  );
}

function compactCell(value: unknown): string {
  return clean(value);
}

function visibleRecordLabel(value: string): string {
  const labels:Record<string,string>={OBSERVATION:'Observación',CONTEXT:'Contexto',ANALYSIS:'Análisis',CONCLUSION:'Conclusión',INSTRUCTION:'Instrucción',EVIDENCE:'Evidencia',RECOMMENDATION:'Recomendación',SOURCE_CONTENT_NOT_CORROBORATED:'Contenido de fuente pendiente de corroboración'};
  if(labels[value.toUpperCase()])return labels[value.toUpperCase()];
  if (["FOTOGRAFIA_DE_CAMPO", "FIELD_PHOTO", "FOTOGRAFIA_CAMPO"].includes(value.toUpperCase())) {
    return "Fotografía de campo";
  }
  return value.replace(/_/g, " ");
}

function renderRecords(records: TechnicalAnnexRecord[]): any[] {
  if (!records.length) return [];
  return [
    renderStructuredTable({
      headers: ["REFERENCIA", "FUENTE Y TIPO", "FECHA REGISTRADA", "SOPORTE DOCUMENTAL", "SELECCIÓN PARA SÍNTESIS"],
      rows: records.map((record) => [
        compactCell(reportReference(record.referenceLabel || record.recordId)),
        compactCell(record.sourceType)+" · "+visibleRecordLabel(record.contentRole || "OBSERVATION"),
        record.registeredAt||record.capturedAt ? formatInstitutionalDate(record.registeredAt||record.capturedAt) : "No registrada",
        clean(record.traceabilityStatus || "NO CONSIGNADO"),
        record.selectedForExecutiveBody ? "Seleccionada" : "Sin selección registrada",
      ]),
    }, { columnWidths: [21, 27, 18, 18, 16] }),
  ];
}

function renderEvidenceDossier(record: TechnicalAnnexRecord): any[] {
  const children = [
    para(`FICHA DE EVIDENCIA - ${record.referenceLabel || record.recordId}`, { bold: true, size: 20, color: "0D2B52" }),
    para(`Título: ${visibleRecordLabel(record.title)}`),
    para(`Tipo: ${visibleRecordLabel(record.contentRole || "OBSERVATION")}. Fuente: ${visibleRecordLabel(record.sourceType)}.`),
    para(`${record.dateLabel||"Fecha de captura"}: ${record.registeredAt||record.capturedAt ? formatInstitutionalDate(record.registeredAt||record.capturedAt) : "No registrada"}. Trazabilidad: ${record.traceabilityStatus || "NO CONSIGNADO"}.`),
  ];
  if (record.locationLabel) children.push(para(`Ubicación: ${record.locationLabel}.`));
  if (record.panoramaId) children.push(para(`Panorama: ${record.panoramaId}. Orientación: ${record.heading ?? "NO CONSIGNADA"}°. Inclinación: ${record.pitch ?? "NO CONSIGNADA"}°. FOV: ${record.fov ?? "NO CONSIGNADO"}°.`));
  if (record.contextOriginal) children.push(para(`Contexto original aportado (transcripción): ${record.contextOriginal}`,{preserveSource:true}));
  if (record.instructionOriginal) {
    children.push(para(`Instrucción original de análisis: ${record.instructionOriginal}`));
  } else if (record.narrativeSegmentationStatus === "NOT_SEPARABLE") {
    children.push(para("Clasificación narrativa no separable automáticamente."));
  }
  if (record.validatedAnalysis) {
    children.push(para(`Síntesis analítica validada: ${record.validatedAnalysis}`));
  } else if (!record.contextOriginal && !record.instructionOriginal) {
    children.push(para("Alcance: observación incorporada; no constituye por sí sola una conclusión validada."));
  }
  if (record.limitations.length) children.push(para(`Limitaciones: ${record.limitations.join("; ")}`));
  return children;
}

function renderFactTable(facts: ExecutiveGeointTechnicalAnnexSection["facts"]): any[] {
  if (!facts.length) return [];
  return [renderStructuredTable({
    headers: ["CAMPO", "VALOR"],
    rows: facts.map((fact) => [clean(fact.label), clean(fact.value)]),
  }, { columnWidths: [28, 72] })];
}

/** Large SCINCE inventories flow across pages without allocating a cell/row tree per observation. */
function renderScinceFacts(facts: ExecutiveGeointTechnicalAnnexSection['facts']): Paragraph[] {
  return facts.map(fact => new Paragraph({
    spacing: { after: 60 },
    children: [new TextRun({ text: clean(fact.label) + ': ', bold: true, size: 18, font: 'Calibri' }),
      new TextRun({ text: clean(fact.value), size: 18, font: 'Calibri' })],
  }));
}

function renderGovernedTables(tables: ExecutiveGeointTechnicalAnnexSection["tables"]): any[] {
  return (tables || []).flatMap((table) => [new Paragraph({spacing:{before:40,after:40},...(/^Cuadro 2\./.test(table.headers[0])?{pageBreakBefore:true}:{}),children:[]}),renderStructuredTable({...table,rows:table.rows.map(row=>row.map(value=>clean(String(value))))}, {
    repeatHeader: true,
    preventRowSplit: true,
    ...(table.headers.length===6&&/entorno urbano/i.test(table.headers[0])?{columnWidths:[36,13,13,13,13,12]}:table.headers.length===2?{columnWidths:[68,32]}:table.headers.length===3&&table.headers[0]==='Actividad económica reportada'?{columnWidths:[64,18,18]}:{}),
  }),new Paragraph({spacing:{before:40,after:40},children:[]})]);
}

function renderAsset(asset: ExecutiveGeointWordVisualAsset, caption: string, map = false, visualId = "", maxHeight=map?340:280): any[] {
  return [new Paragraph({
    alignment: AlignmentType.CENTER,
    spacing: { after: 80 },
    keepNext: true,
    children: [new ImageRun({
      altText: { title: visualId, name: visualId, description: caption },
      data: asset.data,
      type: asset.type || "png",
      transformation: fitDocumentImage(asset.width,asset.height,map?500:360,maxHeight),
    } as any)],
  }), para(caption, { size: 16, align: AlignmentType.CENTER })];
}

function renderSection(
  section: ExecutiveGeointTechnicalAnnexSection,
  annexModel: ExecutiveGeointTechnicalAnnexModel,
  assets: Record<string, ExecutiveGeointWordVisualAsset | null | undefined>,
  renderedVisualIds: string[],
  missingVisualAssetIds: string[],
  inheritedVisualIds:Set<string>=new Set()
): any[] {
  const children: any[] = [
    para(section.title, { bold: true, size: 22, color: "0D2B52" }),
    ...section.content.map((item) => para(item)),
    ...(section.sectionId === 'scince' ? renderScinceFacts(section.facts) : renderFactTable(section.facts)),
    ...renderGovernedTables(section.tables),
    ...(section.tables.some(table=>/^Cuadro [12]\./.test(table.headers[0]))?[para('Cifras aproximadas del entorno en 2020; pueden incluir población fuera del área. Edad, vivienda y servicios conservan su año censal. «Al menos» indica información incompleta. En el cuadro urbano se cuentan manzanas según la presencia del servicio en sus calles. «No especificado» y «No aplica» se conservan por separado. Detalle y fuentes en los datos integrados.',{size:16})]:[]),
    ...(["documentary-captures", "field-photographs", "street-view", "incidence", "temporal-comparisons"].includes(section.sectionId)
      ? []
      : renderRecords(section.records)),
  ];
  if (section.sectionId === "canonical-geography") {
    const id = annexModel.executiveReportReference.principalMapId;
    if(inheritedVisualIds.has(id)){children.push(para('Véase el mapa territorial incorporado en este capítulo.'));}
    else if (assets[id]?.data?.byteLength) {
      const scaleLabel = annexModel.executiveReportReference.principalMapScaleLabel;
      const caption = scaleLabel
        ? `Mapa territorial principal del expediente. Escala: ${scaleLabel}.`
        : "Mapa territorial principal del expediente.";
      children.push(...renderAsset(assets[id]!, caption, true, id));
      renderedVisualIds.push(id);
    } else {
      children.push(para("Activo cartografico no resuelto para este anexo."));
      missingVisualAssetIds.push(id);
    }
  }
  if (["documentary-captures", "field-photographs", "street-view", "incidence", "temporal-comparisons"].includes(section.sectionId)) {
    for (const record of section.records) {
      const asset = assets[record.recordId];
      if(inheritedVisualIds.has(record.recordId)){children.push(...renderEvidenceDossier(record),para('Referencia gráfica incorporada en el apartado de evidencia de este informe.'));continue;}
      if (!asset?.data?.byteLength) {
        children.push(...renderEvidenceDossier(annexModel.technicalMetadata.semanticIntegrity?.enforced
          ? { ...record, title: "Registro visual", contextOriginal: "", instructionOriginal: record.instructionOriginal, validatedAnalysis: "" }
          : record));
        children.push(para("Activo visual no disponible para publicación; la ficha conserva únicamente su contexto y trazabilidad."));
        if (record.visualReference) missingVisualAssetIds.push(record.recordId);
        continue;
      }
      children.push(...(section.sectionId === "incidence" ? [para("Producto descriptivo del snapshot admitido; no constituye evidencia criminal ni inferencia causal.")] : renderEvidenceDossier(record)));
      children.push(...renderAsset(asset, `${visibleRecordLabel(record.title)}. Fuente: ${visibleRecordLabel(record.sourceType)}. Referencia: ${record.referenceLabel || record.recordId}.`, false, record.recordId));
      renderedVisualIds.push(record.recordId);
    }
  }
  for(const chart of section.charts??[]){const asset=assets[chart.visualId];if(!asset?.data?.byteLength)throw Error('DESCRIPTIVE_CHART_ASSET_REQUIRED:'+chart.visualId);children.push(...renderAsset(asset,chart.title+'. Fuente: '+chart.source+'. '+chart.note,true,chart.visualId,500));if(chart.reading)children.push(para(chart.reading));renderedVisualIds.push(chart.visualId);}
  return children;
}


export function renderExecutiveGeointTechnicalAnnexWordDocument(
  annexModel: ExecutiveGeointTechnicalAnnexModel,
  options: {
    exportMode?: "INSTITUTIONAL" | "DRAFT";
    projectName?: string;
    integrated?: boolean;
    editorialRevision?:'V5'|'FULL_V1';
    printProfile?:typeof COMPACT_ANNEX_PROFILE;
    externalCover?:boolean;
    alreadyRenderedVisualIds?:string[];
    alreadyCoveredContent?:string[];
    visualAssetsById?: Record<string, ExecutiveGeointWordVisualAsset | null | undefined>;
    institutionalLogos?: { sspe?: ArrayBuffer | Uint8Array | null; ceipol?: ArrayBuffer | Uint8Array | null };
  } = {}
): TechnicalAnnexWordRenderResult {
  if (options.exportMode !== "DRAFT") {
    assertReconciledDocumentSemanticAudit(annexModel.technicalMetadata.semanticIntegrity);
    if (annexModel.technicalMetadata.reservedSections !== canonicalSemanticValue(annexModel.sections)) throw new Error("P5_BLOCKED:ANNEX_CONTENT_CHANGED");
  }
  const snapshot = canonicalSemanticDigest(annexModel, true);
  const consultation=options.printProfile===COMPACT_ANNEX_PROFILE;
  if(consultation&&annexModel.technicalMetadata.printProfile!==COMPACT_ANNEX_PROFILE)throw Error('ANNEX_PRINT_PROFILE_MISMATCH');
  FlowControlManager.reset();
  const inheritedVisualIds=new Set(options.integrated?options.alreadyRenderedVisualIds||[]:[]);
  const renderedVisualIds: string[] = [...inheritedVisualIds];
  const missingVisualAssetIds: string[] = [];
  const contentKey=(text:string)=>institutionalContentKey(options.editorialRevision==='FULL_V1'?uniqueInstitutionalParagraphs(text):text);
  const covered=new Set((options.integrated?options.alreadyCoveredContent||[]:[]).map(contentKey));
  const bodySections = annexModel.sections.filter(section=>section.sectionId!=='identity').map(section=>options.integrated?{...section,content:section.content.filter(text=>!covered.has(contentKey(text)))}:section);
  const printableSections=options.editorialRevision==='V5'?bodySections.filter(section=>section.sectionId!=='technical-traceability'&&!(['denue-analytical','incidence','prospective-products'].includes(section.sectionId)&&!section.records.length&&!section.facts.length&&!section.tables.length&&section.content.every(text=>!text||text==='NO DISPONIBLE EN EL EXPEDIENTE'))).map(section=>section.sectionId==='multisource-correlation'?{...section,content:section.content.filter(text=>!/^Provenance|^Referencia de integración:|^Brecha:/.test(text))}:section.sectionId==='sources-limitations'?{...section,content:section.content.filter(text=>!/^Declaraciones de límite:|^Referencia SHA-256|^Red vial INEGI/.test(text)).map(text=>text.replace(/ · SWEEP-[A-Za-z0-9-]+/g,''))}:section):bodySections;
  const growthScenario=annexModel.sections.find(section=>section.censusGrowthScenario)?.censusGrowthScenario;
  const sectionChildren=consultation?[{sectionId:'technical-consultation',children:renderAnnexConsultation(annexModel,options.visualAssetsById||{},renderedVisualIds,missingVisualAssetIds,{para,renderAsset,visibleRecordLabel})}]:printableSections.filter(section=>options.editorialRevision!=='FULL_V1'||section.sectionId!=='technical-traceability').map(section=>options.editorialRevision==='V5'?institutionalDecisionSummary(section,growthScenario):section).filter(section=>section.content.length||section.records.length||section.facts.length||section.tables.length||section.charts?.length||section.sectionId==='canonical-geography').map(section=>({sectionId:section.sectionId,children:renderSection(section,annexModel,options.visualAssetsById||{},renderedVisualIds,missingVisualAssetIds,inheritedVisualIds)}));
  const children = [
    ...(options.integrated||options.externalCover?[]:[...(options.exportMode==='DRAFT'?[para('BORRADOR — NO ES PAQUETE INSTITUCIONAL')]:[]),
    ...InstitutionalBrandManager.createCoverIdentity(TECHNICAL_ANNEX_OFFICIAL_TITLE,options.institutionalLogos),
    para('Número de expediente: '+annexModel.identity.numeroExpediente,{bold:true,align:AlignmentType.CENTER,preserveSource:true}),
    para('Nombre del expediente: '+annexModel.identity.nombreExpediente,{align:AlignmentType.CENTER}),
    para('Clasificación: '+annexModel.identity.clasificacion,{align:AlignmentType.CENTER}),
    para('Fecha de emisión: '+formatInstitutionalDate(annexModel.identity.fecha),{align:AlignmentType.CENTER}),new Paragraph({children:[new PageBreak()]})]),
    ...sectionChildren.flatMap(section=>section.children),
  ];
  const watermarkBuffer = InstitutionalBrandManager.generateWatermarkBuffer();
  const complete=annexModel.technicalMetadata.completeSourceDocumentModel;
  if(complete&&!consultation){
    children.push(para('SOPORTE VISUAL ÍNTEGRO DE LA PROYECCIÓN EJECUTIVA',{bold:true,size:24}));
    for(const placement of complete.visualPlacements){if(renderedVisualIds.includes(placement.visualId))continue;const asset=options.visualAssetsById?.[placement.visualId];if(asset?.data?.byteLength){children.push(...renderAsset(asset,placement.caption,placement.placementRole==='PRINCIPAL_TERRITORIAL_MAP',placement.visualId));renderedVisualIds.push(placement.visualId);}else if(complete.semanticIntegrity?.requiredVisualIds.includes(placement.visualId)){missingVisualAssetIds.push(placement.visualId);}}
    const cover=complete.scinceCover,id='scince-cover-territorial-map',asset=options.visualAssetsById?.[id];
    if(cover?.status==='READY'){
      if(!asset?.data?.byteLength)throw Error('SCINCE_COVER_REQUIRED_MAP_MISSING');
      if(!renderedVisualIds.includes(id)){children.push(...renderAsset(asset,'SCINCE: área contextual y geografía canónica. Unidades completas; año 2020.',true,id));renderedVisualIds.push(id);}
      children.push(renderStructuredTable({headers:['Indicador censal 2020','Valor de referencia','Universo y cobertura'],rows:cover.indicators.map(i=>[i.label,i.displayValue,i.provenance.universe])},{repeatHeader:true,preventRowSplit:true}));
    }
  }
  if (options.exportMode !== "DRAFT") {
    const required = annexModel.technicalMetadata.semanticIntegrity!.requiredVisualIds;
    const nativeIds = annexModel.sections.filter(section => ["documentary-captures", "field-photographs", "street-view", "incidence", "temporal-comparisons"].includes(section.sectionId)).flatMap(section => section.records.map(record => record.recordId));
    for (const id of [annexModel.executiveReportReference.principalMapId, ...nativeIds.filter(id => required.includes(id))]) {
      if (!renderedVisualIds.includes(id) || missingVisualAssetIds.includes(id)) throw new Error(`P5_BLOCKED:REQUIRED_VISUAL_NOT_RENDERED:${id}`);
    }
  }
  const document = new Document({
    sections: [
      {
        properties: {
          titlePage: true,
          page: {
            size: { width: PageFormatManager.width, height: PageFormatManager.height },
            margin: PageFormatManager.margins,
          },
        },
        headers: {
          default: HeaderFooterManager.createDefaultHeader(watermarkBuffer, TECHNICAL_ANNEX_OFFICIAL_TITLE),
          first: HeaderFooterManager.createFirstPageHeader(),
        },
        footers: {
          default: HeaderFooterManager.createDefaultFooter(annexModel.identity.fecha, annexModel.identity.numeroExpediente, { includeDate: false,handlingCode:(annexModel.technicalMetadata.completeSourceDocumentModel?.technicalMetadata as any)?.analyticalCycleBinding?.technicalHandlingCode }),
          first: annexModel.technicalMetadata.completeSourceDocumentModel?.technicalMetadata.analyticalCycleBinding?.technicalHandlingCode?HeaderFooterManager.createDefaultFooter(annexModel.identity.fecha, annexModel.identity.numeroExpediente, {includeDate:false,handlingCode:annexModel.technicalMetadata.completeSourceDocumentModel?.technicalMetadata.analyticalCycleBinding?.technicalHandlingCode}):HeaderFooterManager.createFirstPageFooter(),
        },
        children,
      },
    ],
  });

  return {
    document,
    children,
    sectionChildren,
    filename: buildNumeroExpedienteFilename({
      numeroExpediente: annexModel.identity.numeroExpediente,
      projectName: `ANEXO_TECNICO_${options.projectName || annexModel.identity.nombreExpediente}`,
      extension: "docx",
    }),
    renderAudit: {
      headerFooterManagerReused: true,
      compactComposition: true,
      externalCalls: false,
      aiCalls: false,
      secondReportEngine: false,
      modelMutated: canonicalSemanticDigest(annexModel, true) !== snapshot,
      renderedSectionIds: sectionChildren.map((section) => section.sectionId),
      renderedVisualIds,
      missingVisualAssetIds,
    },
  };
}
