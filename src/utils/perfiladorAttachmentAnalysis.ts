export interface PerfiladorAttachmentAnalysis {
  status: "READY" | "UNSUPPORTED" | "SIZE_LIMIT";
  context: string;
  sha256: string;
  sourceIds: string[];
  approvedAt: string | null;
  approvedBy: string | null;
  summary?: string;
  matches?: Array<{ excerpt: string; locator: string; relevance: string }>;
  limitations?: string[];
}

export interface ReviewedPerfiladorAttachment extends PerfiladorAttachmentAnalysis {
  id: string;
  name: string;
  summary: string;
}

export function reviewedPerfiladorAttachments(documents: unknown, projectId: string): ReviewedPerfiladorAttachment[] {
  if (!Array.isArray(documents)) return [];
  return documents.flatMap(document => {
    const analysis = document?.perfiladorAnalysis as PerfiladorAttachmentAnalysis | undefined;
    if (!analysis || analysis.status !== "READY" || !analysis.approvedAt || !analysis.approvedBy ||
        !analysis.summary?.trim() || document.deleted || document.lifecycleDeletionPending ||
        document.multimodalEvidence?.expedienteId !== projectId || document.context !== analysis.context ||
        document.multimodalEvidence?.forensicIntegrity?.rawSha256 !== analysis.sha256) return [];
    return [{ ...analysis, id: document.id, name: document.name, summary: analysis.summary }];
  });
}
