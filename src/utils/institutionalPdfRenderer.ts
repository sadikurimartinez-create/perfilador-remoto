import {encodeInstitutionalTraceGraph,packInstitutionalTraceGraph} from './institutionalTraceGraph';
import {assertInvisibleDoctrine} from '../prompts/doctrinaInvisible';
import {redactInstitutionalExport} from './institutionalExportRedaction';
import {scinceDataAttachment} from "./scinceDataAttachment";
import {PDFDocument,PDFName,PDFRef,PDFRawStream,decodePDFRawStream} from "pdf-lib";
import {canonicalDataZip,bytesBase64} from "./institutionalDataArchive";
import JSZip from "jszip";
import { xml2js, type Element } from "xml-js";
import { jsPDF } from "jspdf";
import {governPdf} from './unifiedReportPresentation';
import type {DocumentGovernance} from './documentGovernance';
import { assertReconciledDocumentSemanticAudit, canonicalSemanticValue, type DocumentSemanticAudit } from "./institutionalDocumentSemanticIntegrity";

type ParagraphBlock = { kind: "PARAGRAPH"; text: string; size: number; bold: boolean; color: string; align: string; before: number; after: number; keepNext: boolean; bookmark?:string; tocTarget?:string };
type ImageBlock = { kind: "IMAGE"; data: Uint8Array; format: "PNG" | "JPEG"; width: number; height: number; visualId: string; sha256: string; row?: { id: string; index: number; count: number } };
type TableBlock = { kind: "TABLE"; widths: number[]; rows: Array<{ header: boolean; cells: Array<{ blocks: DocumentBlock[]; fill: string }> }> };
type DocumentBlock = ParagraphBlock | ImageBlock | TableBlock | { kind: "PAGE_BREAK" };
export interface InstitutionalPdfTrace {
  integratedDocument?:boolean;
  dataAppendixModel?:unknown;
  documentGovernance?:DocumentGovernance;
  kind: "EXECUTIVE_REPORT" | "TECHNICAL_ANNEX";
  projectId: string;
  numeroExpediente: string;
  documentModel: unknown;
  semanticIntegrity: unknown;
  requiredVisualIds: string[];
  renderedVisualIds: string[];
  missingVisualAssetIds: string[];
  state: "GENERATED";
  certified: false;
  published: false;
}
export interface InstitutionalPdfRenderResult {
  blob: Blob;
  trace: InstitutionalPdfTrace;
  parity: { status: "PASS"; sourceDocxSha256: string; pdfSha256: string; textBlocks: string[]; imageHashes: string[]; visualIds: string[]; pageCount: number; format: "LETTER"; orientation: "PORTRAIT" };
}
export function institutionalAnnexRequiredVisualIds(annex: { executiveReportReference: { principalMapId: string }; sections: Array<{ sectionId: string; records: Array<{ recordId: string;visualReference?:string|null }>; charts?:Array<{visualId:string}> }> }, executiveRequiredIds: string[]): string[] {
  const records = annex.sections.filter(section => ["field-photographs", "street-view", "incidence","temporal-comparisons"].includes(section.sectionId)).flatMap(section => section.records);
  return [...new Set([annex.executiveReportReference.principalMapId,...annex.sections.filter(s=>s.sectionId==='documentary-captures').flatMap(s=>s.records.map(r=>r.recordId)), ...annex.sections.flatMap(section=>(section.charts||[]).map(chart=>chart.visualId)), ...records.filter(record => record.visualReference||executiveRequiredIds.includes(record.recordId)).map(record => record.recordId)])];
}
const children = (node: Element | undefined, name?: string): Element[] => (node?.elements || []).filter(item => !name || item.name === name);
function descendants(node: Element | undefined, name: string): Element[] {
  return (node?.elements || []).flatMap(item => [...(item.name === name ? [item] : []), ...descendants(item, name)]);
}
const attr = (node: Element | undefined, key: string): string => String(node?.attributes?.[key] ?? "");
const textOf = (node: Element): string => descendants(node, "w:t").map(item => children(item).map(child => String(child.text ?? "")).join("")).join("");
const xml = (value: string): Element => xml2js(value, { compact: false }) as Element;
const unique = (values: string[]) => [...new Set(values)];
/** Compare normalized XML events with bounded queues, without cloning both trees. */
function equalInstitutionalXml(left: Uint8Array, right: Uint8Array): boolean {
  function reader(bytes: Uint8Array) {
    const source = new TextDecoder().decode(bytes), parser = require('sax').parser(true, { trim: false, normalize: false });
    let offset = 0, head = 0, closed = false, skipped = 0, text = '';
    let tokens: string[] = [];
    const emit = (token: unknown) => tokens.push(JSON.stringify(token));
    const flush = () => { if (/\S/.test(text)) emit(['text', text]); text = ''; };
    parser.onopentag = (tag: {name: string; attributes: Record<string,string>}) => {
      if (skipped) { skipped++; return; }
      flush();
      if (['dcterms:created', 'dcterms:modified'].includes(tag.name)) { skipped = 1; return; }
      const attributes = Object.keys(tag.attributes).filter(key => !(key === 'id' && ['wp:docPr','pic:cNvPr'].includes(tag.name)))
        .sort().map(key => [key, tag.attributes[key]]);
      emit(['open', tag.name, attributes]);
    };
    parser.ontext = (value: string) => { if (!skipped) text += value; };
    parser.onclosetag = (name: string) => { if (skipped) { skipped--; return; } flush(); emit(['close', name]); };
    parser.oncdata = (value: string) => { if (!skipped) { flush(); emit(['cdata',value]); } };
    parser.oncomment = (value: string) => { if (!skipped) { flush(); emit(['comment',value]); } };
    parser.ondoctype = (value: string) => { flush(); emit(['doctype',value]); };
    parser.onprocessinginstruction = (value: {name:string;body:string}) => {
      flush(); emit(['instruction',canonicalSemanticValue(xml(`<?${value.name} ${value.body}?>`))]);
    };
    return {
      get available() { return tokens.length - head; },
      get done() { return closed; },
      take() { return tokens[head++]; },
      fill() {
        if (head === tokens.length) { tokens = []; head = 0; }
        if (offset < source.length) { parser.write(source.slice(offset, offset + 65536)); offset += 65536; }
        else if (!closed) { parser.close(); flush(); closed = true; }
      },
    };
  }
  const a = reader(left), b = reader(right);
  for (;;) {
    if (!a.available && !a.done) a.fill();
    if (!b.available && !b.done) b.fill();
    while (a.available && b.available) if (a.take() !== b.take()) return false;
    if (a.done && b.done) return a.available === 0 && b.available === 0;
    if ((a.done && !a.available && b.available) || (b.done && !b.available && a.available)) return false;
  }
}
/** Compare all OOXML parts, including headers/footers, while allowing packing timestamps and drawing counters. */
export async function assertInstitutionalDocxPhysicalParity(actual: Uint8Array, expected: Uint8Array): Promise<void> {
  const [a, b] = await Promise.all([JSZip.loadAsync(actual), JSZip.loadAsync(expected)]);
  const names = (zip: JSZip) => Object.keys(zip.files).filter(name => !zip.files[name].dir).sort();
  if (canonicalSemanticValue(names(a)) !== canonicalSemanticValue(names(b))) throw new Error("REPORT_PACKAGE_LINEAGE_MISMATCH:P6_DOCX_PARTS");
  for (const name of names(a)) {
    const [left, right] = await Promise.all([a.file(name)!.async("uint8array"), b.file(name)!.async("uint8array")]);
    const equal = /\.(xml|rels)$/.test(name)
      ? equalInstitutionalXml(left, right)
      : await hash(left) === await hash(right);
    if (!equal) throw new Error(`REPORT_PACKAGE_LINEAGE_MISMATCH:P6_DOCX_BYTES:${name}`);
  }
}
async function hash(data: Uint8Array): Promise<string> {
  const exact = Uint8Array.from(data);
  return `sha256:${[...new Uint8Array(await crypto.subtle.digest("SHA-256", exact.buffer))].map(value => value.toString(16).padStart(2, "0")).join("")}`;
}
function normalizePart(base: string, target: string): string {
  const segments: string[] = [];
  for (const item of `${base}/${target}`.split("/")) { if (item === "..") segments.pop(); else if (item && item !== ".") segments.push(item); }
  return segments.join("/");
}
export async function readDocx(bytes: Uint8Array) {
  const zip = await JSZip.loadAsync(bytes);
  const documentXml = await zip.file("word/document.xml")!.async("string");
  // Only page settings need a tree before content conversion. The annex itself
  // is read incrementally below, rather than materialized as millions of XML nodes.
  let sectionXml = "";
  for (const match of documentXml.matchAll(/<w:sectPr\b[^>]*>[\s\S]*?<\/w:sectPr>/g)) sectionXml = match[0];
  const section = descendants(xml(sectionXml), "w:sectPr")[0];
  const size = children(section, "w:pgSz")[0];
  if (Number(attr(size, "w:w")) !== 12240 || Number(attr(size, "w:h")) !== 15840 || attr(size, "w:orient") === "landscape") {
    throw new Error("INSTITUTIONAL_PDF_BLOCKED:LETTER_PORTRAIT_REQUIRED");
  }
  const margins = children(section, "w:pgMar")[0];
  const margin = (side: string, fallback: number) => Number(attr(margins, `w:${side}`)) / 20 || fallback;
  async function readPart(path: string, sourceXml?: string): Promise<DocumentBlock[]> {
    let paragraphNumber = 0;
    const entry = zip.file(path);
    if (!entry) throw new Error(`INSTITUTIONAL_PDF_BLOCKED:DOCX_PART_MISSING:${path}`);
    const slash = path.lastIndexOf("/");
    const base = path.slice(0, slash);
    const relEntry = zip.file(`${base}/_rels/${path.slice(slash + 1)}.rels`);
    const relations = relEntry ? descendants(xml(await relEntry.async("string")), "Relationship") : [];
    async function parse(node: Element): Promise<DocumentBlock[]> {
      if (node.name === "w:p") {
        const paragraphId = `${path}:${paragraphNumber++}`;
        const blocks: DocumentBlock[] = [];
        const properties = children(node, "w:pPr")[0];
        const spacing = children(properties, "w:spacing")[0];
        const run = descendants(node, "w:rPr")[0];
        const content = textOf(node);
        if (children(properties, "w:pageBreakBefore").length) blocks.push({ kind: "PAGE_BREAK" });
        if (content) blocks.push({ kind: "PARAGRAPH", text: content,
          size: Number(attr(children(run, "w:sz")[0], "w:val")) / 2 || 10,
          bold: children(run, "w:b").some(b=>!['0','false','off'].includes(attr(b,'w:val').toLowerCase())), color: attr(children(run, "w:color")[0], "w:val") || "222222",
          align: attr(children(properties, "w:jc")[0], "w:val") || "left",
          before: Number(attr(spacing, "w:before")) / 20 || 0, after: Number(attr(spacing, "w:after")) / 20 || 4,
          keepNext: children(properties, "w:keepNext").length > 0,
          bookmark: attr(descendants(node,'w:bookmarkStart')[0],'w:name') || undefined,
          tocTarget: attr(descendants(node,'w:hyperlink')[0],'w:anchor') || undefined });
        const drawings = descendants(node, "w:drawing");
        for (const [index, drawing] of drawings.entries()) {
          // The trusted cover stamp is an absolute page layer. PDF classification
          // is drawn by governPdf; it must not consume a body image slot or page.
          const docPr=descendants(drawing,'wp:docPr')[0];
          if(attr(docPr,'name')==='UNIFIED_COVER_ACCESS_WATERMARK'&&attr(docPr,'title')==='unified-cover-access-watermark')continue;
          const blip = descendants(drawing, "a:blip")[0];
          const relation = relations.find(item => attr(item, "Id") === attr(blip, "r:embed"));
          if (!relation || attr(relation, "TargetMode") === "External") throw new Error("INSTITUTIONAL_PDF_BLOCKED:EMBEDDED_IMAGE_REQUIRED");
          const media = zip.file(normalizePart(base, attr(relation, "Target")));
          if (!media) throw new Error("INSTITUTIONAL_PDF_BLOCKED:IMAGE_MISSING");
          const data = await media.async("uint8array");
          const extent = descendants(drawing, "wp:extent")[0];
          const format = data[0] === 137 && data[1] === 80 ? "PNG" : data[0] === 255 && data[1] === 216 ? "JPEG" : null;
          if (!format) throw new Error("INSTITUTIONAL_PDF_BLOCKED:IMAGE_FORMAT_UNSUPPORTED");
          blocks.push({ kind: "IMAGE", data, format, width: Number(attr(extent, "cx")) / 12700,
            height: Number(attr(extent, "cy")) / 12700, visualId: attr(descendants(drawing, "wp:docPr")[0], "title"), sha256: await hash(data),
            ...(drawings.length > 1 ? { row: { id: paragraphId, index, count: drawings.length } } : {}) });
        }
        if (descendants(node, "w:br").some(item => attr(item, "w:type") === "page")) blocks.push({ kind: "PAGE_BREAK" });
        // Parsed blocks own all the values needed below; release the XML runs
        // as we advance through a large annex instead of retaining both forms.
        node.elements = undefined;
        return blocks;
      }
      if (node.name === "w:tbl") {
        const firstCells = children(children(node,"w:tr")[0],"w:tc");
        const percentageWidths = firstCells.map(cell => children(children(cell,"w:tcPr")[0],"w:tcW")[0]);
        // docx emits both OOXML fiftieths of a percent and literal percentages.
        const percent = (item: Element) => { const value = attr(item, 'w:w').trim(); return value.endsWith('%') ? Number(value.slice(0, -1)) : Number(value) / 50; };
        const widths = percentageWidths.every(item => attr(item,"w:type") === "pct" && Number.isFinite(percent(item)) && percent(item) > 0)
          ? percentageWidths.map(percent)
          : descendants(children(node,"w:tblGrid")[0],"w:gridCol").map(item => Number(attr(item,"w:w")));
        const rows: TableBlock["rows"] = [];
        for (const row of children(node, "w:tr")) {
          const cells: TableBlock["rows"][number]["cells"] = [];
          for (const cell of children(row, "w:tc")) {
            const blocks: DocumentBlock[] = [];
            for (const item of children(cell).filter(item => item.name !== "w:tcPr")) blocks.push(...await parse(item));
            cells.push({ blocks, fill: attr(descendants(children(cell, "w:tcPr")[0], "w:shd")[0], "w:fill") || "FFFFFF" });
            cell.elements = undefined;
          }
          rows.push({ header: descendants(row, "w:tblHeader").length > 0, cells });
          row.elements = undefined;
        }
        node.elements = undefined;
        return [{ kind: "TABLE", widths, rows }];
      }
      if (["w:document", "w:body", "w:hdr", "w:ftr"].includes(node.name || "") || !node.name) {
        const blocks: DocumentBlock[] = [];
        // Preserve document order without retaining one pending promise per row
        // and decoding every embedded image concurrently.
        for (const item of children(node)) blocks.push(...await parse(item));
        node.elements = undefined;
        return blocks;
      }
      if (node.name === "w:sectPr" || node.type === "declaration") return [];
      throw new Error(`INSTITUTIONAL_PDF_BLOCKED:UNSUPPORTED_DOCX_BLOCK:${node.name}`);
    }
    if (!sourceXml) return parse(xml(await entry.async("string")));
    // sax is xml-js's installed XML tokenizer. Bound the intermediate tree to
    // a body paragraph or one table row, and await each chunk before reading on.
    const tokenizer = require("sax").parser(true, { trim: false, normalize: false });
    const stack: Element[] = [];
    const blocks: DocumentBlock[] = [];
    const tables = new Map<Element, TableBlock>();
    let pending: Array<() => Promise<void>> = [];
    tokenizer.onopentag = (tag: { name: string; attributes: Record<string, string> }) => {
      const node: Element = { type: "element", name: tag.name, attributes: tag.attributes, elements: [] };
      const parent = stack.at(-1);
      if (parent) parent.elements!.push(node);
      stack.push(node);
    };
    tokenizer.ontext = (text: string) => {
      const node = stack.at(-1);
      if (node?.name === "w:t") node.elements!.push({ type: "text", text });
    };
    tokenizer.oncdata = tokenizer.ontext;
    tokenizer.onclosetag = () => {
      const node = stack.pop()!, parent = stack.at(-1);
      if (!parent) return;
      if (node.name === "w:tr" && parent.name === "w:tbl" && stack.at(-2)?.name === "w:body") {
        parent.elements!.pop();
        const prefix = [...children(parent)];
        pending.push(async () => {
          const parsed = (await parse({ type: "element", name: "w:tbl", elements: [...prefix, node] }))[0] as TableBlock;
          const table = tables.get(parent);
          if (table) table.rows.push(...parsed.rows);
          else tables.set(parent, parsed);
        });
      } else if (parent.name === "w:body") {
        parent.elements!.pop();
        pending.push(async () => {
          if (node.name === "w:tbl" && tables.has(node)) {
            blocks.push(tables.get(node)!);
            tables.delete(node);
          } else blocks.push(...await parse(node));
        });
      }
    };
    for (let offset = 0; offset < sourceXml.length; offset += 65536) {
      tokenizer.write(sourceXml.slice(offset, offset + 65536));
      const batch = pending; pending = [];
      for (const consume of batch) await consume();
    }
    tokenizer.close();
    for (const consume of pending) await consume();
    return blocks;
  }
  const docRels = descendants(xml(await zip.file("word/_rels/document.xml.rels")!.async("string")), "Relationship");
  async function auxiliary(name: string): Promise<DocumentBlock[]> {
    const ref = children(section, name).find(item => attr(item, "w:type") === "default");
    if (!ref) return [];
    const relation = docRels.find(item => attr(item, "Id") === attr(ref, "r:id"));
    return relation ? readPart(normalizePart("word", attr(relation, "Target"))) : [];
  }
  return { blocks: await readPart("word/document.xml", documentXml), header: await auxiliary("w:headerReference"),
    left: margin("left", 60), right: margin("right", 56), top: margin("top", 56), bottom: margin("bottom", 56) };
}
const blockTexts = (blocks: DocumentBlock[]): string[] => blocks.flatMap(block => block.kind === "PARAGRAPH" ? [block.text] : block.kind === "TABLE" ? block.rows.flatMap(row => row.cells.flatMap(cell => blockTexts(cell.blocks))) : []);
const blockImages = (blocks: DocumentBlock[]): ImageBlock[] => blocks.flatMap(block => block.kind === "IMAGE" ? [block] : block.kind === "TABLE" ? block.rows.flatMap(row => row.cells.flatMap(cell => blockImages(cell.blocks))) : []);

/** Deterministic metadata container. Credential-free canonical trace stays inside the PDF. */
export async function buildInstitutionalPdfTraceMetadata(trace:InstitutionalPdfTrace):Promise<string> {
  const startedAt=Date.now();
  const editorial=(trace.documentModel as any)?.technicalMetadata?.editorialContract||(trace.documentModel as any)?.technicalMetadata?.completeSourceDocumentModel?.technicalMetadata?.editorialContract;
  const exportTrace=redactInstitutionalExport(trace);
  const graph=['INSTITUTIONAL_CHAPTERS_V3','INSTITUTIONAL_CHAPTERS_V4','INSTITUTIONAL_CHAPTERS_V5'].includes(editorial||'')?packInstitutionalTraceGraph(encodeInstitutionalTraceGraph(exportTrace)):null;
  const archive=graph ? await (await import('./institutionalNativeDataArchive')).canonicalDataZipNative(graph) : canonicalDataZip(exportTrace);
  const payload=bytesBase64(archive);
  if(typeof window==='undefined')console.info('[REPORT TRACE]',JSON.stringify({elapsedMs:Date.now()-startedAt,nodes:graph?.nodes.length??0,archiveBytes:archive.length}));
  return '<institutionalTrace schemaVersion="'+(graph?'INSTITUTIONAL_PDF_TRACE_GRAPH_V3':'INSTITUTIONAL_PDF_TRACE_ZIP_V1')+'" encoding="ZIP_BASE64" entry="institutional-trace.json">'+payload+'</institutionalTrace>';
}

/** OOXML is the common physical representation; no briefing, dataset query or visual re-selection. */
export async function renderInstitutionalPdfFromDocx(bytes: Uint8Array, trace: InstitutionalPdfTrace): Promise<InstitutionalPdfRenderResult> {
  assertReconciledDocumentSemanticAudit(trace.semanticIntegrity as DocumentSemanticAudit | undefined);
  if (trace.state !== "GENERATED" || trace.certified || trace.published || !trace.projectId || !trace.numeroExpediente) throw new Error("INSTITUTIONAL_PDF_BLOCKED:GENERATED_IDENTITY_REQUIRED");
  const source = await readDocx(bytes);
  const doctrinal=trace.kind==='EXECUTIVE_REPORT'&&(trace.documentModel as any)?.technicalMetadata?.operationalSelection?.profile==='DOCTRINAL_8_12_V1';
  if(doctrinal)assertInvisibleDoctrine(blockTexts(source.blocks).join('\n'));
  const model = trace.documentModel as { identity?: { numeroExpediente?: string; projectId?: string }; technicalMetadata?: { sourceProjectId?: string } };
  if (model?.identity?.numeroExpediente !== trace.numeroExpediente ||
    (model.identity?.projectId || model.technicalMetadata?.sourceProjectId) !== trace.projectId ||
    !blockTexts(source.blocks).includes(`Número de expediente: ${trace.numeroExpediente}`)) {
    throw new Error("INSTITUTIONAL_PDF_BLOCKED:MODEL_IDENTITY_PARITY_REQUIRED");
  }
  const images = blockImages(source.blocks);
  const visualIds = unique(images.map(image => image.visualId).filter(Boolean));
  if (trace.requiredVisualIds.some(id => !visualIds.includes(id) || trace.missingVisualAssetIds.includes(id)) ||
    trace.renderedVisualIds.some(id => !visualIds.includes(id)) || visualIds.some(id => !trace.renderedVisualIds.includes(id))) {
    throw new Error("INSTITUTIONAL_PDF_BLOCKED:VISUAL_PARITY_REQUIRED");
  }
  const pdf = new jsPDF({ orientation: "portrait", unit: "pt", format: "letter", compress: true });
  pdf.setFileId((await hash(bytes)).slice(7, 39));
  const emittedAt = (trace.documentModel as any)?.identity?.fechaEmision || (trace.documentModel as any)?.identity?.fecha;
  const creationDate = new Date(emittedAt);
  if (!Number.isFinite(creationDate.getTime())) throw new Error("INSTITUTIONAL_PDF_BLOCKED:EMISSION_DATE_REQUIRED");
  pdf.setCreationDate(creationDate);
  const width = 612, height = 792;
  const available = width - source.left - source.right;
  let y = source.top, pageHasBody = false;
  let coverBoundarySeen = false;
  const governedCover = trace.kind === 'EXECUTIVE_REPORT' && !!(trace.documentModel as any)?.scinceCover;
  const written: string[] = [];
  const drawn: string[] = [];
  const headingPages=new Map<string,number>();
  const indexEntries:Array<{target:string;page:number;y:number}>=[];
  const nextPage = () => {
    if (governedCover && !coverBoundarySeen) throw new Error('INSTITUTIONAL_PDF_BLOCKED:SCINCE_COVER_OVERFLOW');
    pdf.addPage("letter", "portrait"); y = source.top; pageHasBody = false;
  };
  const ensure = (needed: number) => { if (y + needed > height - source.bottom && pageHasBody) nextPage(); };
  function style(block: ParagraphBlock) { pdf.setFont("helvetica", block.bold ? "bold" : "normal"); pdf.setFontSize(block.size); pdf.setTextColor(`#${/^[0-9a-f]{6}$/i.test(block.color) ? block.color : "222222"}`); }
  function lines(block: ParagraphBlock, cellWidth = available): string[] { style(block); return pdf.splitTextToSize(block.text, cellWidth) as string[]; }
  function paragraph(block: ParagraphBlock) {
    const wrapped = lines(block); const lineHeight = block.size * 1.25;
    ensure(block.before + lineHeight * Math.min(wrapped.length, 2) + (block.keepNext ? 22 : 0)); y += block.before;
    if(block.bookmark){headingPages.set(block.bookmark,pdf.getNumberOfPages());pdf.outline.add(null,block.text,{pageNumber:pdf.getNumberOfPages()});}
    if(block.tocTarget)indexEntries.push({target:block.tocTarget,page:pdf.getNumberOfPages(),y:y+block.size});
    for (const line of wrapped) {
      ensure(lineHeight); style(block);
      const align = block.align === "center" ? "center" : block.align === "right" ? "right" : "left";
      pdf.text(line, align === "center" ? source.left + available / 2 : align === "right" ? width - source.right : source.left, y + block.size, { align });
      y += lineHeight; pageHasBody = true;
    }
    y += block.after; written.push(block.text);
  }
  function image(block: ImageBlock, next?: DocumentBlock) {
    const maxHeight = height - source.top - source.bottom - 70;
    const scale = Math.min(1, available / block.width, maxHeight / block.height);
    const w = block.width * scale, h = block.height * scale;
    if (!Number.isFinite(w + h) || w <= 0 || h <= 0) throw new Error("INSTITUTIONAL_PDF_BLOCKED:IMAGE_DIMENSIONS_INVALID");
    const captionSpace = next?.kind === "PARAGRAPH" ? lines(next).length * next.size * 1.25 + next.after : 0;
    ensure(h + Math.min(captionSpace, 70) + 8);
    pdf.addImage(block.data, block.format, source.left + (available - w) / 2, y, w, h);
    y += h + 8; pageHasBody = true; drawn.push(block.sha256);
  }
  function table(block: TableBlock) {
    const columnCount = Math.max(...block.rows.map(row => row.cells.length));
    const weights = block.widths.length === columnCount ? block.widths : Array(columnCount).fill(1);
    const total = weights.reduce((sum, value) => sum + value, 0);
    const widths = weights.map(value => available * value / total);
    const headers = block.rows.filter(row => row.header);
    const maximumImageHeight=doctrinal?160:80;
    const prepare = (row: TableBlock["rows"][number]) => row.cells.map((cell, index) => {
      const paragraphs = cell.blocks.filter((item): item is ParagraphBlock => item.kind === "PARAGRAPH");
      const cellImages = blockImages(cell.blocks);
      const wrapped = paragraphs.flatMap(item => { const small = { ...item, size: Math.min(item.size, 9) }; return lines(small, widths[index] - 12).map(text => ({ text, size: small.size, color: small.color, bold: small.bold })); });
      return { ...cell, wrapped, cellImages, height: 12 + wrapped.reduce((sum, line) => sum + line.size * 1.25, 0) + cellImages.reduce((sum, image) => sum + Math.min(image.height,maximumImageHeight,(widths[index]-12)*image.height/image.width) + 6, 0) };
    });
    function tallRowDraw(row: TableBlock["rows"][number],cells:ReturnType<typeof prepare>,repeat:boolean) {
      const pageHeight=height-source.top-source.bottom;
      const headerHeight=headers.reduce((sum,h)=>sum+Math.max(20,...prepare(h).map(c=>c.height)),0);
      const repeatHeaders=!row.header&&headerHeight<pageHeight-100;
      const nextFragmentPage=()=>{nextPage();if(repeatHeaders)for(const header of headers)rowDraw(header,true);};
      if(pageHasBody&&y+Math.min(Math.max(...cells.map(c=>c.height)),pageHeight-(repeatHeaders?headerHeight:0))>height-source.bottom)nextFragmentPage();
      const states=cells.map(()=>({image:0,line:0,drawn:[] as string[]}));
      const pending=()=>states.some((state,index)=>state.image<cells[index].cellImages.length||state.line<cells[index].wrapped.length);
      while(pending()){
        const free=height-source.bottom-y;let progress=false;
        const fragments=cells.map((cell,index)=>{
          const state=states[index],images:Array<{image:ImageBlock;scale:number}>=[],wrapped:typeof cell.wrapped=[];let used=6;
          while(state.image<cell.cellImages.length){const image=cell.cellImages[state.image],scale=Math.min(1,Math.max(1,widths[index]-12)/image.width,maximumImageHeight/image.height),space=image.height*scale+6;if(used+space+6>free)break;images.push({image,scale});used+=space;state.image++;progress=true;}
          if(state.image===cell.cellImages.length)while(state.line<cell.wrapped.length){const line=cell.wrapped[state.line],space=line.size*1.25;if(used+space+6>free)break;wrapped.push(line);used+=space;state.line++;progress=true;}
          return {images,wrapped,height:used+6};
        });
        if(!progress){if(y<=source.top)throw Error('INSTITUTIONAL_PDF_BLOCKED:TABLE_ROW_FLOW_INCOMPLETE');nextFragmentPage();continue;}
        const fragmentHeight=Math.max(20,...fragments.map(f=>f.height));let x=source.left;
        fragments.forEach((fragment,index)=>{const cell=cells[index];pdf.setFillColor('#'+(/^[0-9a-f]{6}$/i.test(cell.fill)?cell.fill:'FFFFFF'));pdf.setDrawColor('#D9D9D9');pdf.rect(x,y,widths[index],fragmentHeight,'FD');let cursor=y+6;
          for(const {image,scale} of fragment.images){pdf.addImage(image.data,image.format,x+(widths[index]-image.width*scale)/2,cursor,image.width*scale,image.height*scale);cursor+=image.height*scale+6;states[index].drawn.push(image.sha256);}
          for(const line of fragment.wrapped){pdf.setFont('helvetica',line.bold?'bold':'normal');pdf.setFontSize(line.size);pdf.setTextColor('#'+(/^[0-9a-f]{6}$/i.test(line.color)?line.color:'222222'));pdf.text(line.text,x+6,cursor+line.size);cursor+=line.size*1.25;}x+=widths[index];
        });
        y+=fragmentHeight;pageHasBody=true;if(pending())nextFragmentPage();
      }
      if(!repeat)cells.forEach((cell,index)=>{if(states[index].image!==cell.cellImages.length||states[index].line!==cell.wrapped.length)throw Error('INSTITUTIONAL_PDF_BLOCKED:TABLE_ROW_FLOW_INCOMPLETE');drawn.push(...states[index].drawn);written.push(...blockTexts(cell.blocks));});
    }
    function rowDraw(row: TableBlock["rows"][number], repeat = false) {
      const cells = prepare(row); const rowHeight = Math.max(20, ...cells.map(cell => cell.height));
      const headerHeight=row.header?0:headers.reduce((sum,h)=>sum+Math.max(20,...prepare(h).map(c=>c.height)),0);
      if(rowHeight>height-source.top-source.bottom-headerHeight){tallRowDraw(row,cells,repeat);return;}
      if (y + rowHeight > height - source.bottom && pageHasBody) { nextPage(); if (!repeat && !row.header) for (const header of headers) rowDraw(header, true); }
      let x = source.left;
      cells.forEach((cell, index) => {
        pdf.setFillColor(`#${/^[0-9a-f]{6}$/i.test(cell.fill) ? cell.fill : "FFFFFF"}`); pdf.setDrawColor("#D9D9D9");
        pdf.rect(x, y, widths[index], rowHeight, "FD"); let cursor = y + 6;
        for (const img of cell.cellImages) {
          const scale = Math.min(1, (widths[index] - 12) / img.width, maximumImageHeight / img.height);
          pdf.addImage(img.data, img.format, x + (widths[index] - img.width * scale) / 2, cursor, img.width * scale, img.height * scale);
          cursor += img.height * scale + 6; if (!repeat) drawn.push(img.sha256);
        }
        for (const line of cell.wrapped) { pdf.setFont("helvetica", line.bold ? "bold" : "normal"); pdf.setFontSize(line.size); pdf.setTextColor(`#${/^[0-9a-f]{6}$/i.test(line.color) ? line.color : "222222"}`); pdf.text(line.text, x + 6, cursor + line.size); cursor += line.size * 1.25; }
        if (!repeat) written.push(...blockTexts(cell.blocks)); x += widths[index];
      });
      y += rowHeight; pageHasBody = true;
    }
    if (['INSTITUTIONAL_CHAPTERS_V3','INSTITUTIONAL_CHAPTERS_V4','INSTITUTIONAL_CHAPTERS_V5'].includes((trace.documentModel as any)?.technicalMetadata?.editorialContract||'') && block.rows[0]?.header) {
      const firstDataRow = block.rows.find(row => !row.header);
      if (firstDataRow) {
        const headerHeight = headers.reduce((sum, row) => sum + Math.max(20, ...prepare(row).map(cell => cell.height)), 0);
        const firstHeight = Math.max(20, ...prepare(firstDataRow).map(cell => cell.height));
        ensure(Math.min(height - source.top - source.bottom, headerHeight + firstHeight));
      }
    }
    for (const row of block.rows) rowDraw(row);
    y += 8;
  }
  source.blocks.forEach((block, index) => {
    if (block.kind === "PARAGRAPH") {
      const following = source.blocks[index + 1];
      if (block.keepNext && following?.kind === "PARAGRAPH") {
        let needed=block.before+lines(block).length*block.size*1.25+block.after;
        for(let next=index+1;next<source.blocks.length;next++){
          const paragraph=source.blocks[next];if(paragraph.kind!=="PARAGRAPH")break;
          const count=lines(paragraph).length;
          needed+=paragraph.before+Math.min(count,2)*paragraph.size*1.25+paragraph.after;
          if(count>2){if(paragraph.keepNext)needed+=22;break;}
          if(!paragraph.keepNext)break;
        }
        ensure(Math.min(needed,height-source.top-source.bottom));
      }
      if (block.keepNext && following?.kind === "IMAGE") {
        const scale = Math.min(1, available / following.width, (height-source.top-source.bottom-70)/following.height);
        const caption = source.blocks[index+2];
        const captionHeight = caption?.kind === "PARAGRAPH" ? Math.min(70, lines(caption).length*caption.size*1.25+caption.after) : 0;
        ensure(block.before+lines(block).length*block.size*1.25+block.after+following.height*scale+captionHeight+8);
      }
      if (block.keepNext && following?.kind === "TABLE") {
        const columns = Math.max(...following.rows.map(row=>row.cells.length));
        const weights = following.widths.length===columns ? following.widths : Array(columns).fill(1);
        const total = weights.reduce((sum,n)=>sum+n,0);
        const preview = following.rows.slice(0,2).reduce((sum,row)=>sum+Math.max(20,...row.cells.map((cell,col)=>12+cell.blocks.reduce((h,item)=>h+(item.kind==="PARAGRAPH" ? lines({...item,size:Math.min(item.size,9)},available*weights[col]/total-12).length*Math.min(item.size,9)*1.25:0),0))),0);
        ensure(block.before+lines(block).length*block.size*1.25+block.after+preview);
      }
      paragraph(block);
    }
    else if (block.kind === "IMAGE") {
      if (!block.row) image(block, source.blocks[index + 1]);
      else if (block.row.index === 0) {
        const row = source.blocks.slice(index, index + block.row.count) as ImageBlock[];
        const gap = 36, totalWidth = row.reduce((sum, item) => sum + item.width, 0) + gap * (row.length - 1);
        const scale = Math.min(1, available / totalWidth), rowHeight = Math.max(...row.map(item => item.height)) * scale;
        ensure(rowHeight + 8); let x = source.left + (available - totalWidth * scale) / 2;
        for (const item of row) { pdf.addImage(item.data, item.format, x, y, item.width * scale, item.height * scale); x += (item.width + gap) * scale; drawn.push(item.sha256); }
        y += rowHeight + 8; pageHasBody = true;
      }
    }
    else if (block.kind === "TABLE") table(block);
    else if (pageHasBody) { coverBoundarySeen = true; nextPage(); }
  });
  if (!pageHasBody && pdf.getNumberOfPages() > 1) pdf.deletePage(pdf.getNumberOfPages());
  const pages = pdf.getNumberOfPages();
  if(doctrinal&&(pages<8||pages>12))throw Object.assign(Error('EXECUTIVE_EDITORIAL_PAGE_RANGE'),{field:'executiveReport',pageCount:pages,minimum:8,maximum:12});
  for(const entry of indexEntries){const destination=headingPages.get(entry.target);if(!destination)throw Error('INSTITUTIONAL_PDF_BLOCKED:INDEX_TARGET_MISSING');pdf.setPage(entry.page);pdf.setFont('helvetica','normal');pdf.setFontSize(10);pdf.setTextColor('#142E48');pdf.text(String(destination),width-source.right,entry.y,{align:'right'});pdf.link(source.left,entry.y-11,available,15,{pageNumber:destination});}
  for (let page = 2; page <= pages; page++) {
    pdf.setPage(page); pdf.setFont("helvetica", "normal"); pdf.setFontSize(7.5); pdf.setTextColor("#5B6573");
    pdf.text(blockTexts(source.header).join(" "), source.left, 30, { align: "left", maxWidth: available });
    pdf.setDrawColor("#D9DEE5"); pdf.line(source.left, 37, width - source.right, 37);
    pdf.line(source.left, height - 40, width - source.right, height - 40);
    pdf.text(`Página ${page} de ${pages} | EXP: ${trace.numeroExpediente.slice(0, 30)}`, width - source.right, height - 28, { align: "right" });
  }
  const expectedText = blockTexts(source.blocks);
  if (JSON.stringify(written) !== JSON.stringify(expectedText) || JSON.stringify(drawn) !== JSON.stringify(images.map(item => item.sha256))) throw new Error("INSTITUTIONAL_PDF_BLOCKED:CONTENT_PARITY_FAILED");
  pdf.setProperties({ title: trace.kind === "EXECUTIVE_REPORT" ? "INFORME EJECUTIVO GEOINT" : "ANEXO TÉCNICO GEOINT", author: "SSPE-CEIPOL", subject: `GENERATED | ${trace.numeroExpediente}` });
  pdf.addMetadata(await buildInstitutionalPdfTraceMetadata(trace));
  let data = new Uint8Array(pdf.output("arraybuffer"));
  if(trace.documentGovernance){
    if(images.length<3)throw Error('DOCUMENT_EMBLEM_UNAVAILABLE');
    const logos={sspe:images[0].data,ceipol:images[1].data,module:images[2].data};
    data=new Uint8Array(await governPdf(data,trace.documentGovernance,trace.kind==='EXECUTIVE_REPORT'?'Informe institucional':'Anexo técnico',logos,true,['INSTITUTIONAL_CHAPTERS_V3','INSTITUTIONAL_CHAPTERS_V4','INSTITUTIONAL_CHAPTERS_V5'].includes((trace.documentModel as any)?.technicalMetadata?.editorialContract||'')));
  }
  const attachment=await scinceDataAttachment(trace,true);
  const technicalBacking=trace.kind==='TECHNICAL_ANNEX'?await (await JSZip.loadAsync(bytes)).file('institutional-backing.zip')?.async('uint8array'):undefined;
  if(attachment||technicalBacking){const document=await PDFDocument.load(data,{updateMetadata:false});
    if(attachment)await document.attach(attachment,"Datos-SCINCE.zip",{mimeType:"application/zip",description:"Detalle completo de datos y fuentes SCINCE",creationDate,modificationDate:creationDate});
    if(technicalBacking)await document.attach(technicalBacking,'Datos-completos.zip',{mimeType:'application/zip',description:'El mismo respaldo íntegro del Word: datos, contextos y originales documentales. Conserva su manejo y clasificación.',creationDate,modificationDate:creationDate});
    const ref=document.catalog.get(PDFName.of('Metadata'));
    if(ref instanceof PDFRef){const stream=document.context.lookup(ref);if(stream instanceof PDFRawStream)document.context.assign(ref,document.context.flateStream(decodePDFRawStream(stream).decode(),{Type:'Metadata',Subtype:'XML'}));}
    data=new Uint8Array(await document.save({useObjectStreams:true}));}
  return { blob: new Blob([data], { type: "application/pdf" }), trace,
    parity: { status: "PASS", sourceDocxSha256: await hash(bytes), pdfSha256: await hash(data), textBlocks: expectedText,
      imageHashes: drawn, visualIds, pageCount: pages, format: "LETTER", orientation: "PORTRAIT" } };
}
