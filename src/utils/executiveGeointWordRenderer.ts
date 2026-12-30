import {canonicalSemanticDigest} from './canonicalSemanticDigest';
import {assertInvisibleDoctrine} from '../prompts/doctrinaInvisible';
import {institutionalEditorialText} from './institutionalEditorialPolish';
import {compactInstitutionalCover,type DocumentEmblems} from './unifiedReportPresentation';
import {documentCoverFields} from './unifiedReportPresentation';
import {documentClassificationExplanation,type DocumentGovernance} from './documentGovernance';
import {INSTITUTIONAL_EDITORIAL_DETAIL_CHAPTER,INSTITUTIONAL_EDITORIAL_CHAPTERS,INSTITUTIONAL_DETAIL_CHAPTER} from './institutionalReportChapterPolicy';
import {fitDocumentImage} from './documentImageBounds';
import {
  AlignmentType,
  Document,
  ImageRun,
  PageBreak,
  Paragraph,
  Table,TableRow,TableCell,WidthType,BorderStyle,
  TextRun, Bookmark, InternalHyperlink, PageReference, HeadingLevel, TabStopType,
} from "docx";
import type {
  ExecutiveDocumentSection,
  ExecutiveDocumentSectionId,
  ExecutiveGeointReportDocumentModel,
} from "@/utils/executiveGeointReportDocumentModel";
import type { ExecutiveVisualComposition } from "@/utils/executiveVisualComposition";
import type { ExecutiveCanonicalTerritorialMapSpec } from "@/utils/executiveCanonicalTerritorialMap";
import {
  FlowControlManager,
  HeaderFooterManager,
  InstitutionalBrandManager,
  PageFormatManager,
} from "@/utils/documentCompositionEngine";
import { buildNumeroExpedienteFilename, resolveVisibleNumeroExpediente } from "@/utils/documentIdentity";
import { sanitizeVisibleDocumentText } from "@/utils/visibleDocumentSanitizer";
import { reconcileDocumentSemanticAudit, assertReconciledDocumentSemanticAudit } from "./institutionalDocumentSemanticIntegrity";
import { EXECUTIVE_GEOINT_OFFICIAL_TITLE, formatInstitutionalDate } from "@/utils/institutionalDocumentIdentity";
import { renderStructuredTable } from "@/utils/documentTableRenderer";

export interface ExecutiveGeointWordVisualAsset {
  data: ArrayBuffer | Uint8Array;
  type?: "png" | "jpg" | "jpeg" | "gif" | "bmp";
  width?: number;
  height?: number;
}

export type ExecutiveGeointWordImageResolver = (
  reference: string,
  maxWidth: number,
  maxHeight: number,
  narrative?: string,
  evidenceId?: string
) => Promise<ExecutiveGeointWordVisualAsset | null>;

export interface ExecutiveGeointWordRenderResult {
  document: Document;
  children: any[];
  filename: string;
  visibleNumeroExpediente: string;
  renderAudit: {
    sectionOrder: ExecutiveDocumentSectionId[];
    skippedOptionalSections: ExecutiveDocumentSectionId[];
    incompleteSections: ExecutiveDocumentSectionId[];
    renderedVisualIds: string[];
    missingVisualAssetIds: string[];
    headerFooterManagerReused: true;
    externalCalls: false;
    aiCalls: false;
    geometryGenerated: false;
    documentModelMutated: boolean;
  };
}

interface RenderOptions {
  chapterLayout?:'V3'|'OPERATIONAL_V1'|'DOCTRINAL_V1';documentGovernance?:DocumentGovernance;documentEmblems?:DocumentEmblems;
  supplementary?: {children:any[];sections?:Array<{sectionId:string;children:any[]}>;renderedVisualIds:string[];missingVisualAssetIds:string[]};
  exportMode?: "INSTITUTIONAL" | "DRAFT";
  projectName?: string;
  ceipolId?: string;
  visualAssetsById?: Record<string, ExecutiveGeointWordVisualAsset | null | undefined>;
  institutionalLogos?: { sspe?: ArrayBuffer | Uint8Array | null; ceipol?: ArrayBuffer | Uint8Array | null };
}

interface VisualAssetBuildOptions {
  onAssetState?: (visualId: string, state: "ASSET_RENDERED" | "ASSET_MISSING" | "ASSET_UNAVAILABLE" | "ASSET_INVALID" | "ASSET_EXCLUDED") => void;
  resolveImage?: ExecutiveGeointWordImageResolver;
  resolvePrincipalMapImage?: ExecutiveGeointWordImageResolver;
  strictPrincipalMapAssets?: boolean;
  principalMapSpec?: ExecutiveCanonicalTerritorialMapSpec | null;
}

const TECHNICAL_VISIBLE_TERMS =
  /\b(projectId|sourceItemId|traceabilityId|traceabilityIds|geographyId|lineage|payload|modelVersion|SOURCE_FACT|ANALYTICAL_PROJECTION|PENDING|APPROVED|STALE|Gate|ADR-022|ADR-023|ADR-024|ADR-025)\b/gi;

function clean(value: unknown): string {
  return typeof value === "string" ? value.replace(/\s+/g, " ").trim() : "";
}

export function sanitizeExecutiveGeointWordText(value: unknown, fallback = ""): string {
  const text = clean(value) || fallback;
  return sanitizeVisibleDocumentText(text
    .replace(TECHNICAL_VISIBLE_TERMS, "")
    .replace(/\b(?:project|sourceItem|traceability|trace|geo|evidence|finding)-[A-Za-z0-9_-]+\b/gi, "")
    .replace(/\s+/g, " ")
    .trim(), fallback);
}

function paragraph(text: string, options: { bold?: boolean; size?: number; color?: string; align?: any; spacingAfter?: number; preserveText?: boolean } = {}) {
  return new Paragraph(
    FlowControlManager.applyFlowRules({
      alignment: options.align,
      spacing: { after: options.spacingAfter ?? 120 },
      children: [
        new TextRun({
          text: options.preserveText
            ? sanitizeVisibleDocumentText(text, "Condicion institucional no disponible.", { preserveWhitespace: true })
            : sanitizeExecutiveGeointWordText(text, "Condicion institucional no disponible."),
          bold: options.bold,
          size: options.size ?? 20,
          color: options.color ?? "222222",
          font: "Calibri",
        }),
      ],
    }, options.bold ? "TITLE" : "PARAGRAPH")
  );
}

function sectionTitle(section: ExecutiveDocumentSection) {
  return paragraph(section.title.toUpperCase(), { bold: true, size: 24, color: "0D2B52", spacingAfter: 90 });
}

function renderCover(documentModel: ExecutiveGeointReportDocumentModel, visibleNumeroExpediente: string, options: RenderOptions, audit: ExecutiveGeointWordRenderResult['renderAudit']): any[] {
  const cover = documentModel.scinceCover;
  const children: any[] = [
    ...InstitutionalBrandManager.createCoverIdentity(
      documentModel.presentation.documentTitle || EXECUTIVE_GEOINT_OFFICIAL_TITLE,
      options.institutionalLogos,
      !!cover
    ),
    paragraph(`Número de expediente: ${visibleNumeroExpediente}`, { bold: true, align: AlignmentType.CENTER, spacingAfter: cover ? 40 : 120,preserveText:true }),
    paragraph(`Clasificación: ${documentModel.identity.clasificacion}`, { align: AlignmentType.CENTER, spacingAfter: cover ? 40 : 120 }),
    paragraph(`Fecha de emisión: ${formatInstitutionalDate(documentModel.identity.fechaEmision)}`, { align: AlignmentType.CENTER, spacingAfter: cover ? 40 : 120 }),
  ];
  if (!cover) return children; // Previously generated immutable models keep their original cover.
  if(cover.status!=='READY'&&documentModel.presentation.coverAvailabilityText)return [...children,paragraph('INFORMACIÓN SOCIODEMOGRÁFICA INCOMPLETA',{bold:true,color:'0D2B52'}),paragraph(documentModel.presentation.coverAvailabilityText)];
  if (cover.status !== 'READY') return [...children, paragraph('CONTEXTUALIZACIÓN SCINCE INCOMPLETA', { bold: true, color: '0D2B52' }),
    paragraph(cover.limitations.join(' ')), paragraph(`Estado documental: ${cover.reason}`, { preserveText: true })];
  const mapId = 'scince-cover-territorial-map';
  const asset = options.visualAssetsById?.[mapId];
  if (!asset?.data?.byteLength) throw new Error('SCINCE_COVER_REQUIRED_MAP_MISSING');
  audit.renderedVisualIds.push(mapId);
  // Reserve room for the complete indicator table and methodology on the same
  // governed cover. Ten indicators need one more row than contextual totals.
  const mapHeight = cover.indicators.length > 8 ? 280 : 300;
  children.push(new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 60 },
    children: [new ImageRun({ data: asset.data, type: asset.type, transformation: {width:mapHeight*4/3,height:mapHeight},
      altText: { title: mapId, name: mapId, description: 'Geografía canónica y área SCINCE; sin evidencias.' } } as any)] }));
  children.push(paragraph(cover.presentationMode==='CONTEXTUAL_TOTALS'?'PERFIL SOCIODEMOGRÁFICO · TOTALES DE REFERENCIA 2020':'PERFIL SOCIODEMOGRÁFICO DE LA GEOGRAFÍA ANALIZADA', { bold: true, size: 20, color: '0D2B52', spacingAfter: 60 }));
  const rows: string[][] = [];
  for (let i = 0; i < cover.indicators.length; i += 2) {
    const left = cover.indicators[i], right = cover.indicators[i + 1];
    rows.push([left.label, left.displayValue, right?.label || '—', right?.displayValue || '—']);
  }
  children.push(renderStructuredTable({ headers: ['Indicador', 'Valor 2020', 'Indicador', 'Valor 2020'], rows }, { columnWidths: [30, 20, 30, 20], repeatHeader: false }));
  children.push(...cover.methodology.map(text => paragraph(text, { size: 18, spacingAfter: 35, preserveText: true })));
  return children;
}

function renderSectionContent(section: ExecutiveDocumentSection): any[] {
  if (section.status === "OPTIONAL_SUPPRESSED") return [];
  const items = section.content;
  return [
    sectionTitle(section),
    ...items.map((item, index) => paragraph(item, {
      preserveText: section.sectionId === "initial-hypothesis" && index < 2,
    })),
  ];
}

function renderVisualPlacement(
  placement: ExecutiveGeointReportDocumentModel["visualPlacements"][number],
  visualAssetsById: RenderOptions["visualAssetsById"],
  audit: ExecutiveGeointWordRenderResult["renderAudit"],compact=false,compactHeight=180,operationalCaption=false
): any[] {
  const captionParts = [
    placement.caption,
    placement.visualClass && !operationalCaption ? `Tipo de visual: ${placement.visualClass.replace(/_/g, " ")}.` : "",
    placement.visibleSourceLabel ? `Fuente: ${placement.visibleSourceLabel}.` : "",
    placement.cartographicMetadata?.geometryLabel ? `Geometría representada: ${placement.cartographicMetadata.geometryLabel}.` : "",
    placement.cartographicMetadata?.legendLabel ? `Leyenda: ${placement.cartographicMetadata.legendLabel}.` : "",
    placement.cartographicMetadata?.scaleLabel ? `Escala: ${placement.cartographicMetadata.scaleLabel}.` : "",
    placement.cartographicMetadata?.orientationLabel ? `Orientación: ${placement.cartographicMetadata.orientationLabel}.` : "",
  ].filter(Boolean).join(" ");
  const asset = visualAssetsById?.[placement.visualId];
  if (!asset?.data?.byteLength) {
    audit.missingVisualAssetIds.push(placement.visualId);
    return [];
  }

  audit.renderedVisualIds.push(placement.visualId);
  const rendered: any[] = [
    paragraph(placement.headline, { bold: true, size: 20, color: "0D2B52" }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 100 },
      keepNext: true,
      children: [
        new ImageRun({
          altText: { title: placement.visualId, name: placement.visualId, description: placement.caption },
          data: asset.data,
          type: asset.type || "png",
          transformation: fitDocumentImage(asset.width,asset.height,placement.placementRole === 'PRINCIPAL_TERRITORIAL_MAP'||placement.visualId.startsWith('executive-chart-')?500:420,compact?(placement.placementRole === 'PRINCIPAL_TERRITORIAL_MAP'?Math.max(240,compactHeight):compactHeight):placement.placementRole === 'PRINCIPAL_TERRITORIAL_MAP'?440:280),
        } as any),
      ],
    }),
    paragraph(institutionalEditorialText(compact&&placement.placementRole!=='PRINCIPAL_TERRITORIAL_MAP'?placement.caption:captionParts), { size: 18, color: "5B6573", align: AlignmentType.CENTER }),
  ];
  if (placement.companionTable&&!compact) {
    rendered.push(renderStructuredTable(placement.companionTable, {
      columnWidths: [6, 16, 13, 13, 9, 14, 15, 14],
      repeatHeader: true,
      preventRowSplit: true,
    }));
  }
  return rendered;
}

function placementsForSection(documentModel: ExecutiveGeointReportDocumentModel, sectionId: ExecutiveDocumentSectionId) {
  return documentModel.visualPlacements
    .filter((placement) => placement.sectionId === sectionId);
}

function fitImageWithin(
  width: number | undefined,
  height: number | undefined,
  maxWidth: number,
  maxHeight: number
): { width: number; height: number } {
  if (!width || !height || width <= 0 || height <= 0) {
    return { width: maxWidth, height: maxHeight };
  }

  const scale = Math.min(maxWidth / width, maxHeight / height, 1);
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

function visualAssetFromDataUrl(
  reference: string | null | undefined,
  maxWidth: number,
  maxHeight: number
): ExecutiveGeointWordVisualAsset | null {
  if (!reference || !reference.startsWith("data:image/")) return null;
  const match = reference.match(/^data:image\/(png|jpg|jpeg|gif|bmp);base64,(.+)$/i);
  if (!match) return null;
  const [, type, base64] = match;
  const buffer = Buffer.from(base64, "base64");
  const format = type.toLowerCase();
  const validSignature = format === "png" ? buffer.length >= 24 && buffer.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10])) :
    format === "jpg" || format === "jpeg" ? buffer.length >= 3 && buffer[0] === 255 && buffer[1] === 216 && buffer[2] === 255 :
    format === "gif" ? /^GIF8[79]a$/.test(buffer.toString("ascii", 0, 6)) : buffer.toString("ascii", 0, 2) === "BM";
  if (!validSignature) return null;
  const pngWidth = buffer.length >= 24 && buffer.toString("ascii", 1, 4) === "PNG" ? buffer.readUInt32BE(16) : undefined;
  const pngHeight = buffer.length >= 24 && buffer.toString("ascii", 1, 4) === "PNG" ? buffer.readUInt32BE(20) : undefined;
  const fitted = fitImageWithin(pngWidth, pngHeight, maxWidth, maxHeight);
  return {
    data: buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength),
    type: type.toLowerCase() as ExecutiveGeointWordVisualAsset["type"],
    width: fitted.width,
    height: fitted.height,
  };
}

function isResolvableExternalReference(reference: string | null | undefined): reference is string {
  return Boolean(reference && /^(https?:\/\/|blob:|\/|\.\/|\.\.\/|[A-Za-z]:\\)/.test(reference));
}

async function resolveGovernedVisualReference(
  reference: string | null | undefined,
  options: VisualAssetBuildOptions,
  maxWidth: number,
  maxHeight: number,
  narrative: string,
  evidenceId: string
): Promise<ExecutiveGeointWordVisualAsset | null> {
  try {
    const dataUrlAsset = visualAssetFromDataUrl(reference, maxWidth, maxHeight);
    if (dataUrlAsset) { options.onAssetState?.(evidenceId, "ASSET_RENDERED"); return dataUrlAsset; }
    if (!reference) { options.onAssetState?.(evidenceId, "ASSET_MISSING"); return null; }
    if (!isResolvableExternalReference(reference)) { options.onAssetState?.(evidenceId, "ASSET_INVALID"); return null; }
    if (!options.resolveImage) { options.onAssetState?.(evidenceId, "ASSET_UNAVAILABLE"); return null; }
    const asset = await options.resolveImage(reference, maxWidth, maxHeight, narrative, evidenceId);
    options.onAssetState?.(evidenceId, asset?.data?.byteLength ? "ASSET_RENDERED" : "ASSET_MISSING");
    return asset?.data?.byteLength ? asset : null;
  } catch { options.onAssetState?.(evidenceId, "ASSET_UNAVAILABLE"); return null; }
}

function principalMapAssetLooksReal(asset: ExecutiveGeointWordVisualAsset | null): asset is ExecutiveGeointWordVisualAsset {
  if (!asset?.data) return false;
  const byteLength = asset.data instanceof Uint8Array ? asset.data.byteLength : asset.data.byteLength;
  if (byteLength < 1024) return false;
  if (asset.width !== undefined && asset.width < 300) return false;
  if (asset.height !== undefined && asset.height < 180) return false;
  return true;
}

async function resolvePrincipalTerritorialMapReference(
  reference: string | null | undefined,
  options: VisualAssetBuildOptions,
  narrative: string,
  evidenceId: string
): Promise<ExecutiveGeointWordVisualAsset | null> {
  const resolverOptions = {
    ...options,
    resolveImage: options.resolvePrincipalMapImage || options.resolveImage,
  };
  const asset = await resolveGovernedVisualReference(reference, resolverOptions, 500, 280, narrative, evidenceId);
  if (!options.strictPrincipalMapAssets) return asset;
  if (!principalMapAssetLooksReal(asset)) { options.onAssetState?.(evidenceId, "ASSET_INVALID"); return null; }
  return asset;
}

export async function buildExecutiveGeointWordVisualAssets(
  visualComposition: ExecutiveVisualComposition,
  options: VisualAssetBuildOptions = {}
): Promise<Record<string, ExecutiveGeointWordVisualAsset>> {
  const assets: Record<string, ExecutiveGeointWordVisualAsset> = {};
  visualComposition.selectionAudit.excludedItems.forEach(item => options.onAssetState?.(item.itemId, "ASSET_EXCLUDED"));
  if (visualComposition.principalTerritorialMap.status === "NO_CANONICAL_GEOGRAPHY" ||
    (visualComposition.principalTerritorialMap.status === "MAP_RENDER_REQUIRED" && !options.principalMapSpec)) {
    options.onAssetState?.(visualComposition.principalTerritorialMap.mapId, "ASSET_MISSING");
  }
  if (options.principalMapSpec && options.principalMapSpec.technicalMetadata.geographyId !== visualComposition.principalTerritorialMap.technicalMetadata.geographyId) {
    throw new Error("EXECUTIVE_GEOINT_BLOCKED:MAP_ASSET_GEOGRAPHY_MISMATCH");
  }
  if (visualComposition.principalTerritorialMap.status === "READY_FROM_GOVERNED_VISUAL") {
    const principalAsset = await resolvePrincipalTerritorialMapReference(
      visualComposition.principalTerritorialMap.visualReference,
      options,
      visualComposition.principalTerritorialMap.caption,
      visualComposition.principalTerritorialMap.mapId
    );
    if (principalAsset) assets[visualComposition.principalTerritorialMap.mapId] = principalAsset;
  }
  if (visualComposition.principalTerritorialMap.status === "MAP_RENDER_REQUIRED" && options.principalMapSpec) {
    const mapSpec = options.principalMapSpec;
    console.info("[EXECUTIVE MAP] SPEC_REUSED=OK");
    const principalAsset = await resolvePrincipalTerritorialMapReference(
      mapSpec.imageUrl,
      options,
      visualComposition.principalTerritorialMap.caption,
      visualComposition.principalTerritorialMap.mapId
    );
    if (principalAsset) assets[visualComposition.principalTerritorialMap.mapId] = principalAsset;
  }
  for (const visual of visualComposition.secondaryVisuals) {
    const asset = await resolveGovernedVisualReference(
      visual.visualReference,
      options,
      420,
      240,
      visual.caption,
      visual.visualId
    );
    if (asset) assets[visual.visualId] = asset;
  }
  return assets;
}

export function assertExecutiveGeointPrincipalMapRendered(renderResult: ExecutiveGeointWordRenderResult) {
  const rendered = renderResult.renderAudit.renderedVisualIds.includes("principal-territorial-map");
  const missing = renderResult.renderAudit.missingVisualAssetIds.includes("principal-territorial-map");
  if (!rendered || missing) {
    throw new Error("EXECUTIVE_GEOINT_BLOCKED:PRINCIPAL_TERRITORIAL_MAP_REQUIRED");
  }
}

function reportBookmark(id:string){return 'report_'+id.replace(/-/g,'_');}
function doctrinalBody(model:ExecutiveGeointReportDocumentModel,options:RenderOptions,audit:ExecutiveGeointWordRenderResult['renderAudit']){
 const selection=model.technicalMetadata.operationalSelection,g=options.documentGovernance;
 if(selection?.profile!=='DOCTRINAL_8_12_V1'||!selection.pages||!g||!options.documentEmblems)throw Error('OPERATIONAL_EXECUTIVE_GOVERNANCE_REQUIRED');
 const out:any[]=[],p=(t:string,bold=false)=>{assertInvisibleDoctrine(t);return paragraph(t,{size:20,bold,spacingAfter:85,preserveText:true});};
 const title=(t:string,page?:number)=>new Paragraph({spacing:{after:130},keepNext:true,children:[new Bookmark({id:reportBookmark(page===undefined?'doctrinal_index':'doctrinal_'+page),children:[new TextRun({text:t,font:'Arial',bold:true,size:26,color:'142E48'})]})]});
 for(const page of selection.pages){
  if(page.number>1)out.push(new Paragraph({children:[new PageBreak()]}));
  if(page.number===1){
   out.push(new Paragraph({alignment:AlignmentType.CENTER,spacing:{after:60},children:[options.documentEmblems.sspe,options.documentEmblems.ceipol,options.documentEmblems.module].flatMap((data,i)=>[...(i?[new TextRun('        ')]:[]),new ImageRun({type:'png',data,transformation:{width:40,height:40}})])}));
  }
  out.push(title(page.title,page.number));
  if(page.number===1){
   out.push(p(`Número de expediente: ${g.folio}`,true));
   const control=documentCoverFields(g).filter(([label])=>label!=='Folio del expediente');
   out.push(paragraph(control.map(([label,value])=>`${label}: ${value}`).join(' · '),{size:18,spacingAfter:70,preserveText:true}));
   if(g.classificationReview)out.push(paragraph(documentClassificationExplanation(g),{size:17,spacingAfter:65,preserveText:true}));
   out.push(paragraph('Propuesta para revisión humana. Generación, certificación y publicación son estados distintos.',{size:17,spacingAfter:90,preserveText:true}));
  }
  if(page.number===2)for(const id of page.visualIds){const v=model.visualPlacements.find(v=>v.visualId===id)!;out.push(...renderVisualPlacement(v,options.visualAssetsById,audit,true,360,true));}
  const rows=selection.paragraphs.filter(r=>r.page===page.number);
  for(const row of rows){const claim=model.semanticIntegrity!.narrativeClaims.find(c=>c.claimId===row.claimId);if(!claim)throw Error('OPERATIONAL_EXECUTIVE_REFERENCE_UNRESOLVED');out.push(p(claim.text));if(!audit.sectionOrder.includes(row.sectionId))audit.sectionOrder.push(row.sectionId);}
  if(page.number===5){
   const photos=page.visualIds.map(id=>model.visualPlacements.find(v=>v.visualId===id)!);
   const tableRows:TableRow[]=[];
   for(let i=0;i<photos.length;i+=2){
    const cells=photos.slice(i,i+2).map(v=>{const asset=options.visualAssetsById?.[v.visualId];if(!asset?.data?.byteLength)throw Error('EXECUTIVE_PHOTOGRAPH_ASSET_REQUIRED:'+v.visualId);assertInvisibleDoctrine(v.caption);audit.renderedVisualIds.push(v.visualId);return new TableCell({width:{size:50,type:WidthType.PERCENTAGE},margins:{top:100,bottom:100,left:100,right:100},children:[new Paragraph({alignment:AlignmentType.CENTER,spacing:{after:60},children:[new ImageRun({type:asset.type==='jpeg'?'jpg':asset.type||'png',data:asset.data,transformation:fitDocumentImage(asset.width,asset.height,215,160),altText:{title:v.visualId,name:v.visualId,description:v.caption}})]}),paragraph(v.caption,{size:18,spacingAfter:65,preserveText:true})]});});
    if(cells.length===1)cells.push(new TableCell({width:{size:50,type:WidthType.PERCENTAGE},children:[new Paragraph('')]}));
    tableRows.push(new TableRow({cantSplit:true,children:cells}));
   }
   if(tableRows.length)out.push(new Table({width:{size:100,type:WidthType.PERCENTAGE},borders:{top:{style:BorderStyle.NONE},bottom:{style:BorderStyle.NONE},left:{style:BorderStyle.NONE},right:{style:BorderStyle.NONE},insideHorizontal:{style:BorderStyle.NONE},insideVertical:{style:BorderStyle.NONE}},rows:tableRows}));
   out.push(p('Cada imagen documenta lo visible en su toma. Fecha, ubicación, declaración del analista e interpretación se conservan diferenciadas en el anexo; no se infieren recurrencia ni condiciones nocturnas de una fotografía diurna.'));
  }else if(page.number!==2){for(const id of page.visualIds){const v=model.visualPlacements.find(v=>v.visualId===id)!;out.push(...renderVisualPlacement(v,options.visualAssetsById,audit,true,320,true));}}
  for(const note of page.notes)out.push(p(note));
  if(page.number===1){
   out.push(new Paragraph({children:[new PageBreak()]}),title('Índice'));
   for(const entry of selection.pages){
    const anchor=reportBookmark('doctrinal_'+entry.number);
    out.push(new Paragraph({spacing:{after:180},tabStops:[{type:TabStopType.RIGHT,position:8800}],children:[new InternalHyperlink({anchor,children:[new TextRun({text:entry.number===1?'Síntesis y dictamen operativo':entry.title,font:'Arial',size:21})]}),new TextRun('\t'),new PageReference(anchor)]}));
   }
   out.push(p('El anexo técnico se entrega por separado en la misma versión. Conserva el catálogo visual completo, las distribuciones y los localizadores del respaldo documental.'));
  }
 }
 return out;
}
function operationalBody(model:ExecutiveGeointReportDocumentModel,options:RenderOptions,audit:ExecutiveGeointWordRenderResult['renderAudit']){
 const selection=model.technicalMetadata.operationalSelection,g=options.documentGovernance;
 if(!selection||!g||!options.documentEmblems)throw Error('OPERATIONAL_EXECUTIVE_GOVERNANCE_REQUIRED');
 const out:any[]=[],p=(text:string,bold=false)=>paragraph(text,{size:20,...(bold?{bold:true}:{}),spacingAfter:70,preserveText:true});
 const title=(text:string)=>paragraph(text,{bold:true,size:24,color:'142E48',spacingAfter:100});
 const sectionOrder=new Set<ExecutiveDocumentSectionId>();
 const emittedActions=new Set<string>();
 const emit=(page:number)=>{for(const entry of selection.paragraphs.filter(e=>e.page===page)){
   const section=model.sections.find(s=>s.sectionId===entry.sectionId)!,index=selection.paragraphs.filter(e=>e.sectionId===entry.sectionId).indexOf(entry),text=section.content[index];
   if(!text)throw Error('OPERATIONAL_EXECUTIVE_REFERENCE_UNRESOLVED');
   if(!sectionOrder.has(section.sectionId)){out.push(p(section.title,true));sectionOrder.add(section.sectionId);audit.sectionOrder.push(section.sectionId);if(section.status==='INCOMPLETE')audit.incompleteSections.push(section.sectionId);}
   if(entry.sectionId==='decision-implications'&&model.technicalMetadata.operationalSynthesis?.entries.some(e=>e.claim.claimId===entry.claimId)){
     if(emittedActions.has(entry.sectionId))continue;emittedActions.add(entry.sectionId);
     const rows=selection.paragraphs.filter(e=>e.sectionId===entry.sectionId).map(e=>{
       const i=selection.paragraphs.filter(r=>r.sectionId===e.sectionId).indexOf(e),body=section.content[i],owner=body.indexOf('Responsable propuesto: '),evidence=body.indexOf('Evidencia de cumplimiento: ');
       if(owner<0||evidence<owner)throw Error('OPERATIONAL_ACTION_STRUCTURE_INVALID');
       return [`${body.slice(0,owner).trim()} Respaldo ${e.reference}.`,body.slice(owner,evidence).trim(),body.slice(evidence).trim()];
     });
     out.push(renderStructuredTable({headers:['Comprobación propuesta','Responsable propuesto','Evidencia y validación'],rows},{columnWidths:[48,22,30],repeatHeader:true,preventRowSplit:true,cleanMarkdown:false}));
   }else out.push(p(text),paragraph(`Respaldo ${entry.reference} · misma versión del expediente técnico`,{size:16,color:'586B7B',spacingAfter:70}));
 }};
 out.push(new Paragraph({alignment:AlignmentType.CENTER,spacing:{after:60},children:[options.documentEmblems.sspe,options.documentEmblems.ceipol,options.documentEmblems.module].reduce((runs:any[],data,i)=>runs.concat(...(i?[new TextRun('        ')]:[]),new ImageRun({type:'png',data,transformation:{width:48,height:48}})),[])}),title('INFORME EJECUTIVO OPERATIVO'),p(`Número de expediente: ${model.identity.numeroExpediente}`,true));
 for(const [label,value]of documentCoverFields(g))if(label!=='Folio del expediente')out.push(paragraph(`${label}: ${value}`,{size:18,spacingAfter:35,preserveText:true}));
 out.push(paragraph(documentClassificationExplanation(g),{size:17,spacingAfter:60,preserveText:true}),p('Producto para revisión humana; la generación no equivale a certificación ni publicación.'));
 if(options.exportMode==='DRAFT')out.push(p('BORRADOR DE TRABAJO — muestra local; no sustituye la versión institucional.'));
 emit(1);
 if(model.technicalMetadata.operationalSynthesis?.entries.length)out.push(paragraph('Las citas proceden de contextualizaciones incorporadas. La fecha de captura y la ubicación deben cotejarse con cada evidencia; su incorporación no confirma actualidad ni hechos delictivos.',{size:17,spacingAfter:65,preserveText:true}));
 if(!selection.paragraphs.some(e=>e.sectionId==='priority-findings'))out.push(p('No se seleccionaron hallazgos breves con soporte suficiente para esta proyección. El respaldo conserva los insumos y las razones de selección; se requiere valoración de la PPC.'));
 out.push(new Paragraph({children:[new PageBreak()]}),title('SOPORTE TERRITORIAL Y EVIDENCIA'));
 const maps=model.visualPlacements.filter(v=>v.placementRole==='PRINCIPAL_TERRITORIAL_MAP'),support=model.visualPlacements.filter(v=>v.placementRole!=='PRINCIPAL_TERRITORIAL_MAP');
 maps.forEach(v=>out.push(...renderVisualPlacement(v,options.visualAssetsById,audit,true)));emit(2);
 if(support.length===1)out.push(...renderVisualPlacement(support[0],options.visualAssetsById,audit,true));
 out.push(new Paragraph({children:[new PageBreak()]}),title('DECISIONES Y COMPROBACIONES PARA VALORACIÓN'));emit(3);
 out.push(p('Las propuestas requieren valoración de la PPC. Para su ejecución se documentarán responsable, horario operativo confirmado y evidencia de cumplimiento. Los vacíos de fuente no acreditan ausencia de hechos.'));
 out.push(p(`Respaldo completo: ${g.folio}-v.${g.version}-anexo. Las referencias R identifican párrafos y sus fuentes en el índice técnico de esta misma versión.`));
 if(support.length>1){out.push(new Paragraph({children:[new PageBreak()]}),title('EVIDENCIA INDISPENSABLE DE CONTRASTE'));support.forEach(v=>{
   const refs=selection.paragraphs.filter(e=>model.semanticIntegrity!.narrativeClaims.find(c=>c.claimId===e.claimId)?.visualIds.includes(v.visualId)&&e.sectionId==='priority-findings').map(e=>e.reference);
   if(refs.length)out.push(paragraph(`Soporte de ${refs.join(', ')}; fuentes y contextualización íntegra en el respaldo.`,{size:17,spacingAfter:45,preserveText:true}));
   out.push(...renderVisualPlacement(v,options.visualAssetsById,audit,true,support.length>=3?135:180));
 });}
 return out;
}
function editorialHeading(id:string,title:string){return new Paragraph({heading:HeadingLevel.HEADING_1,spacing:{before:160,after:100},keepNext:true,children:[new Bookmark({id:reportBookmark(id),children:[new TextRun({text:title,font:'Arial',size:25,bold:true,color:'142E48'})]})]});}
function editorialBody(model:ExecutiveGeointReportDocumentModel,options:RenderOptions,audit:ExecutiveGeointWordRenderResult['renderAudit']){
 if(!options.documentGovernance||!options.documentEmblems)throw Error('EDITORIAL_COVER_GOVERNANCE_REQUIRED');
 const buckets=new Map<string,any[]>(),put=(id:string,...items:any[])=>buckets.set(id,[...(buckets.get(id)||[]),...items]);

 const details=options.supplementary?.sections||[];
 const chapters=INSTITUTIONAL_EDITORIAL_CHAPTERS.map(([id,title])=>[id,model.technicalMetadata.objectiveNarrativeEdition?(id==='hypothesis-trace'?'0. Objetivo del análisis y trazabilidad':id==='hypothesis-status'?'2. Alcance y estado del análisis':title):title] as const);
 const summary:any[]=[];
 for(const section of [...model.sections].sort((a,b)=>a.order-b.order)){audit.sectionOrder.push(section.sectionId);if(section.sectionId==='cover')continue;if(section.status==='OPTIONAL_SUPPRESSED'){audit.skippedOptionalSections.push(section.sectionId);continue;}if(section.status==='INCOMPLETE')audit.incompleteSections.push(section.sectionId);
  section.content.forEach((text,index)=>{if(section.sectionId==='executive-panorama'&&text.startsWith('Aproximación espacial censal')&&details.some(detail=>detail.sectionId==='scince'))return;if(index===0&&section.sectionId==='descriptive-closure')put('conclusions',paragraph('Balance descriptivo y comprobaciones propuestas',{bold:true,size:22}));if(index===0&&section.sectionId==='validated-conclusions')put('conclusions',paragraph(section.status==='INCOMPLETE'?'Estado del cierre institucional':'Conclusiones institucionales validadas',{bold:true,size:22}));if(/^Cartografía canónica disponible/.test(text))return;const item=paragraph(section.sectionId==='initial-hypothesis'&&index<2?text:institutionalEditorialText(text),{preserveText:section.sectionId==='initial-hypothesis'&&index<2});if(section.sectionId==='executive-panorama'){summary.push(item);return;}let chapter=section.sectionId==='initial-hypothesis'?(index===0||index>=6?'hypothesis-trace':'hypothesis-status'):section.sectionId==='territorial-situation'?(index<2?'territory':'statistics'):section.sectionId==='key-evidence'?(/Imagen de referencia|Imagen histórica|Comparación temporal|Street View/i.test(text)?'streetview':'photos'):section.sectionId==='validated-conclusions'||section.sectionId==='decision-implications'||section.sectionId==='descriptive-closure'?'conclusions':section.sectionId==='multisource-analysis'?(/^Registro OSINT/.test(text)?'osint':/^Pandillas:/.test(text)?'gangs':'integration'):'integration';put(chapter,item);});
 }
 const inherited=new Set(options.supplementary?.renderedVisualIds||[]);
 for(const detail of details){if(detail.sectionId==='canonical-geography')continue;put(INSTITUTIONAL_EDITORIAL_DETAIL_CHAPTER[detail.sectionId]||'method',...detail.children);}
 for(const placement of model.visualPlacements){if(placement.visualId==='scince-cover-territorial-map')continue;if(inherited.has(placement.visualId)&&placement.placementRole!=='PRINCIPAL_TERRITORIAL_MAP')continue;put(placement.placementRole==='PRINCIPAL_TERRITORIAL_MAP'?'maps':placement.visualClass==='STREET_VIEW'||/toma-[12]$/.test(placement.visualId)?'streetview':'photos',...renderVisualPlacement(placement,options.visualAssetsById,audit));}
 const contextMap=options.visualAssetsById?.['scince-cover-territorial-map'];if(contextMap?.data)put('maps',new Paragraph({children:[new PageBreak()]}),paragraph('Área contextual y geografía del expediente',{bold:true}),new Paragraph({alignment:AlignmentType.CENTER,keepNext:true,children:[new ImageRun({type:contextMap.type==='jpeg'?'jpg':contextMap.type||'png',data:contextMap.data,transformation:{width:500,height:375},altText:{title:'scince-cover-territorial-map',name:'scince-cover-territorial-map',description:'Área contextual y geografía del expediente'}})]}),paragraph('Fuente: Google Maps e INEGI SCINCE. El área celeste identifica la consulta contextual; el trazo azul representa la geografía rectora. En corredores, I y F indican los extremos y los puntos numerados identifican nodos intermedios. Norte hacia la parte superior. El contexto censal no sustituye la unidad de estudio.'));
 const map=options.visualAssetsById?.['scince-cover-territorial-map'];if(model.scinceCover?.status==='READY'){if(!map?.data)throw Error('SCINCE_COVER_REQUIRED_MAP_MISSING');audit.renderedVisualIds.push('scince-cover-territorial-map');}
 const output=compactInstitutionalCover(options.documentGovernance,'INFORME INSTITUCIONAL DE PERFILAMIENTO TERRITORIAL',options.documentEmblems,model.scinceCover,map?.data?map:undefined);
 output.push(new Paragraph({children:[new PageBreak()]}),editorialHeading('index','Índice'));
 for(const [id,title]of [["summary","Resumen ejecutivo"],...chapters])output.push(new Paragraph({spacing:{after:95},tabStops:[{type:TabStopType.RIGHT,position:8800}],children:[new InternalHyperlink({anchor:reportBookmark(id),children:[new TextRun({text:title,font:'Arial',size:21})]}),new TextRun('\t'),new PageReference(reportBookmark(id))]}));
 output.push(new Paragraph({children:[new PageBreak()]}),editorialHeading('summary','Resumen ejecutivo'),...summary);
 for(const [id,title]of chapters){if(id==='statistics')output.push(new Paragraph({children:[new PageBreak()]}));output.push(editorialHeading(id,title));const items=buckets.get(id)||[];output.push(...(items.length?items:[paragraph('No consta contenido incorporado y admisible para este apartado. Su incorporación requiere revisión de la PPC.')]));}
 audit.renderedVisualIds=[...new Set([...audit.renderedVisualIds,...(options.supplementary?.renderedVisualIds||[])])];audit.missingVisualAssetIds=[...new Set([...audit.missingVisualAssetIds,...(options.supplementary?.missingVisualAssetIds||[])])];return output;
}

export function renderExecutiveGeointWordDocument(
  documentModel: ExecutiveGeointReportDocumentModel,
  options: RenderOptions = {}
): ExecutiveGeointWordRenderResult {
  if (options.exportMode !== "DRAFT") assertReconciledDocumentSemanticAudit(documentModel.semanticIntegrity);
  const snapshot = canonicalSemanticDigest(documentModel, true);
  const visibleNumeroExpediente = resolveVisibleNumeroExpediente({
    numeroExpediente: documentModel.identity.numeroExpediente,
    ceipolId: options.ceipolId,
  });
  const audit: ExecutiveGeointWordRenderResult["renderAudit"] = {
    sectionOrder: [],
    skippedOptionalSections: [],
    incompleteSections: [],
    renderedVisualIds: [],
    missingVisualAssetIds: [],
    headerFooterManagerReused: true,
    externalCalls: false,
    aiCalls: false,
    geometryGenerated: false,
    documentModelMutated: false,
  };
  FlowControlManager.reset();

  const children: any[] = options.chapterLayout==='DOCTRINAL_V1'?doctrinalBody(documentModel,options,audit):options.chapterLayout==='OPERATIONAL_V1'?operationalBody(documentModel,options,audit):options.chapterLayout==='V3'?editorialBody(documentModel,options,audit):options.exportMode === "DRAFT" ? [new Paragraph("BORRADOR — NO ES PAQUETE INSTITUCIONAL")] : [];
  const emittedDetails=new Set<string>();
  const orderedSections = [...documentModel.sections].sort((a, b) => a.order - b.order);
  for (const section of options.chapterLayout?[]:orderedSections) {
    audit.sectionOrder.push(section.sectionId);
    if (section.status === "OPTIONAL_SUPPRESSED") {
      audit.skippedOptionalSections.push(section.sectionId);
      continue;
    }
    if (section.status === "INCOMPLETE") audit.incompleteSections.push(section.sectionId);
    if (section.sectionId === "cover") {
      children.push(...renderCover(documentModel, visibleNumeroExpediente, options, audit));
      children.push(new Paragraph({ children: [new PageBreak()] }));
    } else {
      children.push(...renderSectionContent(section));
    }
    for (const placement of placementsForSection(documentModel, section.sectionId).filter(p => p.visualId !== 'scince-cover-territorial-map')) {
      children.push(...renderVisualPlacement(placement, options.visualAssetsById, audit));
    }
    for(const detail of options.supplementary?.sections||[]){if(INSTITUTIONAL_DETAIL_CHAPTER[detail.sectionId]===section.sectionId){children.push(...detail.children);emittedDetails.add(detail.sectionId);}}
  }

  if(options.supplementary&&options.chapterLayout!=='V3'){if(options.supplementary.sections){const remaining=options.supplementary.sections.filter(s=>!emittedDetails.has(s.sectionId));if(remaining.length)children.push(paragraph('8. FUENTES, MÉTODO Y LIMITACIONES',{bold:true,size:24,color:'0D2B52'}),...remaining.reduce((all:any[],s)=>[...all,...s.children],[]));}else children.push(new Paragraph({children:[new PageBreak()]}),...options.supplementary.children);audit.renderedVisualIds=[...new Set([...audit.renderedVisualIds,...options.supplementary.renderedVisualIds])];audit.missingVisualAssetIds=[...new Set([...audit.missingVisualAssetIds,...options.supplementary.missingVisualAssetIds])];}
  if (documentModel.semanticIntegrity?.enforced) {
    reconcileDocumentSemanticAudit(documentModel.semanticIntegrity, audit, documentModel.sections, documentModel.visualPlacements);
  }
  audit.documentModelMutated = canonicalSemanticDigest(documentModel, true) !== snapshot;
  const watermarkBuffer = InstitutionalBrandManager.generateWatermarkBuffer();
  const document = new Document({features:{updateFields:true},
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
          default: HeaderFooterManager.createDefaultHeader(watermarkBuffer, ['OPERATIONAL_V1','DOCTRINAL_V1'].includes(options.chapterLayout||'')?'INFORME EJECUTIVO OPERATIVO':options.chapterLayout==='V3'?'INFORME INSTITUCIONAL DE PERFILAMIENTO TERRITORIAL':EXECUTIVE_GEOINT_OFFICIAL_TITLE),
          first: HeaderFooterManager.createFirstPageHeader(),
        },
        footers: {
          default: HeaderFooterManager.createDefaultFooter(documentModel.identity.fechaEmision, visibleNumeroExpediente, { includeDate: false, handlingCode:documentModel.technicalMetadata?.analyticalCycleBinding?.handlingCode }),
          first: documentModel.technicalMetadata?.analyticalCycleBinding?.handlingCode?HeaderFooterManager.createDefaultFooter(documentModel.identity.fechaEmision, visibleNumeroExpediente, {includeDate:false,handlingCode:documentModel.technicalMetadata?.analyticalCycleBinding?.handlingCode}):HeaderFooterManager.createFirstPageFooter(),
        },
        children,
      },
    ],
  });

  return {
    document,
    children,
    filename: buildNumeroExpedienteFilename({
      numeroExpediente: visibleNumeroExpediente,
      ceipolId: options.ceipolId,
      projectName: options.projectName || documentModel.presentation.documentTitle,
      extension: "docx",
    }),
    visibleNumeroExpediente,
    renderAudit: audit,
  };
}
