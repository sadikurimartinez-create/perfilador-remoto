import {buildEvidenceLineage} from "./evidenceLineage";
import type { TemporalComparisonRecord } from "@/types/geointTemporalComparison";

export function projectApprovedTemporalComparisons(project: Record<string, any>, stored: Record<string, any>) {
  const records: TemporalComparisonRecord[] = stored.storedTemporalComparisons ?? [];
  if (!records.length) return;

  const knownIds = new Set(records.map(record => record.id));
  const existing = (project.temporalComparisons ?? []).filter(
    (item: any) => !knownIds.has(item.comparisonId || item.id),
  );
  const sourceImages: any[] = [...(stored.album ?? []), ...(project.photoEvidence ?? [])];
  const approved = records.flatMap(record => {
    const review = record.analystValidation;
    if (record.expedienteId !== stored.id || review?.status !== "APPROVED_EVIDENCE" ||
        !review.reviewerId || !review.reviewedAt || !review.comments?.trim() ||
        !record.spatialValidation?.compatible || !record.temporalValidation?.valid ||
        !record.evidenceA?.sourceEvidenceId || !record.evidenceB?.sourceEvidenceId ||
        record.evidenceA.sourceEvidenceId === record.evidenceB.sourceEvidenceId) return [];

    const captures = [record.evidenceA, record.evidenceB].map(evidence => {
      const photo = sourceImages.find(item => !item.deleted && !item.lifecycleDeletionPending &&
        (item.expedienteId || item.projectId || stored.id) === stored.id &&
        item.sourceEvidenceId === evidence.sourceEvidenceId && item.traceabilityId === evidence.traceabilityId);
      const url = photo?.previewUrl || photo?.url;
      return typeof url === "string" && url ? { url, captureDate: evidence.captureDate } : null;
    });
    if (!captures[0] || !captures[1]) return [];

    const comment = review.comments.trim();
    const recommendation = /^Recomendación:[ \t]*([^\r\n]+)$/im.exec(comment)?.[1].trim();
    const observation = recommendation ? comment.replace(/^Recomendación:[^\r\n]*$/im, "").trim() : comment;
    return [{
      id: record.id,
      comparisonId: record.id,
      expedienteId: stored.id,
      geographyId: project.canonicalGeography?.geographyId,
      sourceEvidenceId: record.sourceEvidenceId,
      traceabilityId: record.traceabilityId,
      comparedEvidenceIds: [record.evidenceA.sourceEvidenceId, record.evidenceB.sourceEvidenceId],
      status: "APPROVED_EVIDENCE",
      sourceType: "TEMPORAL_COMPARISON",
      sourceReference: `projects/${stored.id}/geoint_temporal_comparisons/${record.id}`,
      analysisIds: [record.id],
      lineage: [record.evidenceA,record.evidenceB].flatMap(evidence=>buildEvidenceLineage({sourceId:record.id,sourceReference:`projects/${stored.id}/geoint_temporal_comparisons/${record.id}`,evidenceId:evidence.sourceEvidenceId,analysisId:record.id,geographyId:project.canonicalGeography?.geographyId})),
      evidenceIds: [record.evidenceA.sourceEvidenceId, record.evidenceB.sourceEvidenceId],
      visualIds: [record.id + "-toma-1", record.id + "-toma-2"],
      transformation: "Comparación temporal de dos capturas registradas, con revisión humana aprobada.",
      provenance: { comparisonId: record.id, traceabilityId: record.traceabilityId,
        sourceEvidenceIds: [record.evidenceA.sourceEvidenceId, record.evidenceB.sourceEvidenceId],
        captures: [record.evidenceA,record.evidenceB].map(evidence=>({sourceEvidenceId:evidence.sourceEvidenceId,traceabilityId:evidence.traceabilityId,captureDate:evidence.captureDate??null})),
        sourceReference: `projects/${stored.id}/geoint_temporal_comparisons/${record.id}`,
        humanReview: { reviewerId: review.reviewerId, reviewedAt: review.reviewedAt, comments: review.comments } },
      title: "Comparación temporal",
      description: comment,
      summary: observation || comment,
      observation: observation || comment,
      ...(recommendation ? { recommendation } : {}),
      temporalReportCaptures: captures,
    }];
  });
  project.temporalComparisons = [...existing, ...approved];
  if (project.iaAnalysis?.temporalComparisons != null) {
    project.iaAnalysis = { ...project.iaAnalysis, temporalComparisons: project.temporalComparisons };
  }
}
