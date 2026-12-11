import type { AlbumPhoto, Project } from "@/context/ProjectContext";

type RecordNode = { id: string; label: string; color: string };

export function buildHypothesisGraph(project?: (Project & { evidence?: any[] }) | null, album: AlbumPhoto[] = []) {
  const nodes: RecordNode[] = [];
  const links: { source: string; target: string; label: string }[] = [];
  const hypothesis = project?.canonicalHypothesis;
  if (!hypothesis?.text?.trim()) return { nodes, links };
  nodes.push({ id: "hypothesis", label: "Hipótesis del expediente", color: "#a855f7" });
  const add = (kind: string, id: string, label: string, relation: string, color: string) => {
    const key = kind + "/" + id;
    if (!nodes.some(node => node.id === key)) nodes.push({ id: key, label, color });
    if (!links.some(link => link.source === key && link.label === relation)) links.push({ source: key, target: "hypothesis", label: relation });
  };
  for (const [evidenceIds, findingIds, relation] of [
    [hypothesis.supportingEvidenceIds, hypothesis.supportingFindingIds, "Apoyo registrado"],
    [hypothesis.contradictingEvidenceIds, hypothesis.contradictingFindingIds, "Contraste registrado"],
  ] as const) {
    for (const id of evidenceIds ?? []) {
      const photo = album.find(item => !item.deleted && !item.replacedByInitialPhotoId &&
        [item.id, item.evidenceId, item.sourceEvidenceId].includes(id));
      if (photo) add("evidence", photo.id, photo.tipo || "Evidencia " + photo.id, relation, "#eab308");
      else {
        const evidence = project?.evidence?.find((item: any) => !item.deleted && !item.lifecycleDeletionPending &&
          [item.id, item.evidenceId, item.sourceEvidenceId].includes(id));
        if (evidence) add("evidence", evidence.evidenceId || evidence.id || id, evidence.title || evidence.titulo || "Evidencia " + id, relation, "#eab308");
      }
    }
    for (const id of findingIds ?? []) {
      const finding = (project?.findings ?? []).find((item: any) => !item.deleted && !item.lifecycleDeletionPending && (item.findingId || item.id) === id);
      if (finding) add("finding", id, finding.title || finding.titulo || "Hallazgo " + id, relation, "#3b82f6");
    }
  }
  return { nodes, links };
}

