"use server";

import { createHash } from "crypto";
import { cookies } from "next/headers";
import { getInstitutionalAdminBucket, getInstitutionalAdminDb } from "@/lib/firebaseAdmin";
import { analyzeReportInput, type ReportInputPart } from "@/lib/reportInputAnalysis";
import { readOfficeDocument } from "@/modules/incidence-analysis/documentReading";
import { inspectAnalysisXlsx, readAnalysisXlsx } from "@/modules/incidence-analysis/xlsxTable";
import { authorizeInstitutionalProjectAccess } from "@/services/institutionalProjectAccessService";
import { classifyReportAttachment } from "@/services/pandillasReportAttachmentService";
import type { PerfiladorAttachmentAnalysis } from "@/utils/perfiladorAttachmentAnalysis";
import { isPandillasEvidence } from "@/utils/perfiladorEvidenceScope";

async function readParts(bytes: Buffer, name: string): Promise<ReportInputPart[]> {
  if (/\.pptx$/i.test(name) || /\.docx$/i.test(name)) {
    const { blocks, limitations } = await readOfficeDocument(bytes, /\.pptx$/i.test(name) ? "PPTX" : "DOCX", {maximumExpandedBytes:128*1024*1024});
    return [{ text: JSON.stringify({ blocks, limitations }) }];
  }
  if (/\.xlsx$/i.test(name)) {
    const workbook = await inspectAnalysisXlsx(bytes);
    const sheets = [];
    for (const sheet of workbook.sheets.slice(0, 12)) {
      const { table, rowOrdinals } = await readAnalysisXlsx(bytes, "CONTEXT", sheet.name);
      sheets.push({ sheet: sheet.name, totalRows: table.length, sample: table.slice(0, 30).map((cells, index) => ({ row: rowOrdinals[index], cells })) });
    }
    return sheets.length ? [{ text: JSON.stringify({ totalSheets: workbook.sheets.length, sheets }).slice(0, 120000) }] : [];
  }
  const kind = classifyReportAttachment(bytes, name);
  if (kind.format === "TXT") {
    const text = bytes.toString("utf8");
    return [{ text: JSON.stringify({ truncated: text.length > 100000, text: text.slice(0, 100000) }) }];
  }
  return kind.mime ? [{ inlineData: { mimeType: kind.mime, data: bytes.toString("base64") } }] : [];
}

export async function processPerfiladorAttachment(projectId: string, documentId: string, action: "ANALYZE" | "APPROVE" = "ANALYZE", revisedContext?: string): Promise<PerfiladorAttachmentAnalysis> {
  if (!/^[\w-]{1,150}$/.test(documentId) || !["ANALYZE", "APPROVE"].includes(action)) throw Error("La solicitud del anexo es inválida.");
  if (revisedContext !== undefined && (action !== "ANALYZE" || typeof revisedContext !== "string" || !revisedContext.trim() || revisedContext.length > 12000)) {
    throw Error("Indica el contexto del anexo en un máximo de 12,000 caracteres.");
  }
  const sessionToken = (await cookies()).get("ceipol_session")?.value;
  const authorize = () => authorizeInstitutionalProjectAccess({ sessionToken, projectId, action: "WRITE" });
  const access = await authorize();
  if (!access.allowed) throw Error("No hay permiso de escritura para procesar el anexo.");
  const db = getInstitutionalAdminDb();
  const project = db.collection("projects").doc(access.projectId);
  const target = project.collection("documents").doc(documentId);
  const snapshot = await target.get();
  const file = snapshot.data();
  const expectedPrefix = `projects/${access.projectId}/documents/`;
  const path = file?.storagePath;
  const sha256 = file?.multimodalEvidence?.forensicIntegrity?.rawSha256;
  if (!file || file.deleted || file.lifecycleDeletionPending || isPandillasEvidence(file) || file.reportSource ||
      file.multimodalEvidence?.expedienteId !== access.projectId || typeof file.name !== "string" ||
      typeof file.context !== "string" || typeof path !== "string" || !path.startsWith(expectedPrefix) ||
      !/^[^/\\]+$/.test(path.slice(expectedPrefix.length)) || !/^[a-f0-9]{64}$/i.test(sha256 ?? "")) {
    throw Error("El anexo no tiene un original verificable en este expediente.");
  }
  const context = revisedContext ?? file.context;
  const prior = file.perfiladorAnalysis as PerfiladorAttachmentAnalysis | undefined;
  let result: PerfiladorAttachmentAnalysis;
  if (action === "APPROVE") {
    if (!prior || prior.status !== "READY" || prior.context !== context || prior.sha256 !== sha256) {
      throw Error("Procesa el anexo con el contexto actual antes de aprobarlo.");
    }
    result = { ...prior, approvedAt: new Date().toISOString(), approvedBy: access.actor.institutionalUserId };
  } else {
    const object = getInstitutionalAdminBucket().file(path);
    const [metadata] = await object.getMetadata();
    const size = Number(metadata.size);
    const generation = String(metadata.generation);
    if (!Number.isSafeInteger(size) || size < 1 || !/^[1-9]\d*$/.test(generation)) throw Error("El original del anexo es inválido.");
    result = { status: "UNSUPPORTED", context, sha256, sourceIds: [], approvedAt: null, approvedBy: null };
    if (size > 50 * 1024 * 1024) {
      result.status = "SIZE_LIMIT";
    } else {
      const [bytes] = await getInstitutionalAdminBucket().file(path, { generation }).download({ validation: "crc32c" });
      if (bytes.length !== size || createHash("sha256").update(bytes).digest("hex") !== sha256) {
        throw Error("El contenido del anexo no coincide con su huella de integridad.");
      }
      const parts = await readParts(bytes, file.name);
      if (parts.length) {
        const [parent, documents, photos] = await Promise.all([
          project.get(), project.collection("documents").limit(60).get(), project.collection("photos").limit(40).get(),
        ]);
        const sources = [
          ...documents.docs.flatMap(row => {
            const data = row.data();
            const analysis = data.perfiladorAnalysis as PerfiladorAttachmentAnalysis | undefined;
            if (row.id === documentId || data.deleted || data.lifecycleDeletionPending || isPandillasEvidence(data) || analysis?.status !== "READY" ||
                analysis.context !== data.context || analysis.sha256 !== data.multimodalEvidence?.forensicIntegrity?.rawSha256) return [];
            return [{ id: `documento/${row.id}`, reviewed: Boolean(analysis.approvedAt), text: analysis.summary?.slice(0, 1200) ?? "" }];
          }),
          ...photos.docs.flatMap(row => {
            const data = row.data();
            return !data.deleted && !data.lifecycleDeletionPending && !data.replacedByInitialPhotoId && typeof data.comentario === "string" && data.comentario.trim()
              ? [{ id: `foto/${row.id}`, text: data.comentario.slice(0, 500) }] : [];
          }),
        ].slice(0, 30);
        const caseData = parent.data();
        const description = String(caseData?.descripcion ?? "").slice(0, 1500);
        if (Array.isArray(caseData?.findings)) {
          for (const finding of caseData.findings.slice(0, 15)) {
            const id = finding?.findingId ?? finding?.id;
            const description = finding?.description ?? finding?.summary ?? finding?.text;
            if (typeof id === "string" && /^[\w-]{1,150}$/.test(id) && typeof description === "string" && description.trim() &&
                !finding.deleted && !finding.lifecycleDeletionPending) {
              sources.push({ id: `hallazgo/${id}`, text: description.slice(0, 1000) });
            }
          }
        }
        const analysis = await analyzeReportInput([...parts, { text: JSON.stringify({ description, sources }) }],
          "Lee el archivo principal y distingue qué dice de cómo se relaciona con los registros del expediente. " +
          "En el resumen separa hallazgos propios, coincidencias, contradicciones y vacíos. Cita los identificadores de los registros usados. " +
          "Los comentarios de fotos y otros anexos pueden ser alegaciones. Declara si faltan fuentes para el cruce. " +
          "En cada extracto indica su localizador verificable. Contexto del analista: " + context.slice(0, 1300));
        result = { ...result, status: "READY", sourceIds: sources.map(source => source.id), summary: analysis.summary,
          matches: analysis.matches, limitations: analysis.limitations };
      }
    }
  }
  const fresh = await authorize();
  if (!fresh.allowed || fresh.actor.institutionalUserId !== access.actor.institutionalUserId) throw Error("El acceso al expediente cambió.");
  await db.runTransaction(async transaction => {
    const current = await transaction.get(target);
    if (!current.updateTime?.isEqual(snapshot.updateTime!) || !current.exists) throw Error("El anexo cambió. Vuelve a procesarlo.");
    transaction.update(target, { context, perfiladorAnalysis: result });
  });
  return result;
}
