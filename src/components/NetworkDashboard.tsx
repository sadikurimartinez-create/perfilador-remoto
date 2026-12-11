"use client";

import { useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { useProject, type AlbumPhoto, type Project } from "@/context/ProjectContext";

import { buildHypothesisGraph } from "@/utils/perfiladorHypothesisGraph";
import { classifyDynamicModuleFailure } from "@/utils/dynamicModuleFailure";

const ForceGraph2DFallback = () => <p role="status" className="p-6 text-sm text-slate-400">El motor gráfico no está disponible. Los vínculos registrados se muestran en la lista inferior.</p>;
const ForceGraph = dynamic<any>(() => import('react-force-graph-2d').catch(error => {
  console.warn('[HIG_RENDERER_UNAVAILABLE]', classifyDynamicModuleFailure(error));
  return ForceGraph2DFallback;
}), { ssr: false });

export const NetworkDashboard = ({ project, album }: { project?: Project | null; album?: AlbumPhoto[] }) => {
  const { isReadOnly, saveHumanHypothesis } = useProject();
  const [selected, setSelected] = useState("");
  const [relation, setRelation] = useState("support");
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const hypothesis = project?.canonicalHypothesis;
  const choices = [
    ...(album ?? []).filter(item => !item.deleted && !item.replacedByInitialPhotoId).map(item => ({
      kind: "evidence", id: item.evidenceId || item.id, label: item.tipo || "Evidencia " + item.id,
    })),
    ...(project?.findings ?? []).filter(item => !item.deleted && !item.lifecycleDeletionPending && (item.findingId || item.id))
      .map(item => ({ kind: "finding", id: item.findingId || item.id, label: item.title || item.titulo || "Hallazgo " + (item.findingId || item.id) })),
  ];
  const graphData = useMemo(() => buildHypothesisGraph(project, album), [project, album]);
  const canvasData = useMemo(() => ({
    nodes: graphData.nodes.map(node => ({ ...node })),
    links: graphData.links.map(link => ({ ...link })),
  }), [graphData]);
  async function saveLink() {
    const choice = choices.find(item => item.kind + "/" + item.id === selected);
    if (!choice || !hypothesis || saving || isReadOnly) return;
    const links = {
      supportingEvidenceIds: [...(hypothesis.supportingEvidenceIds ?? [])],
      contradictingEvidenceIds: [...(hypothesis.contradictingEvidenceIds ?? [])],
      supportingFindingIds: [...(hypothesis.supportingFindingIds ?? [])],
      contradictingFindingIds: [...(hypothesis.contradictingFindingIds ?? [])],
    };
    const support = choice.kind === "evidence" ? "supportingEvidenceIds" : "supportingFindingIds";
    const contrast = choice.kind === "evidence" ? "contradictingEvidenceIds" : "contradictingFindingIds";
    links[support] = links[support].filter(id => id !== choice.id);
    links[contrast] = links[contrast].filter(id => id !== choice.id);
    if (relation === "support") links[support].push(choice.id);
    if (relation === "contrast") links[contrast].push(choice.id);
    setSaving(true);
    setMessage("");
    try {
      await saveHumanHypothesis(hypothesis.text, links);
      setMessage("Vínculo actualizado en la hipótesis.");
    } catch {
      setMessage("No se pudo guardar el vínculo.");
    } finally {
      setSaving(false);
    }
  }
  return <div className="space-y-3 rounded-lg border border-slate-800 bg-slate-900 p-4">
    {graphData.links.length ? <>
      <div className="overflow-hidden rounded-md bg-slate-950">
        <ForceGraph graphData={canvasData} height={340} nodeLabel={(node: unknown) =>
          String((node as { label?: string }).label ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")}
          nodeColor="color" linkLabel="label" />
      </div>
      <ul className="space-y-1 text-xs text-slate-300">
        {graphData.links.map((link, index) => <li key={index}>
          {graphData.nodes.find(node => node.id === link.source)?.label} · {link.label}
        </li>)}
      </ul>
    </> : <p role="status" className="text-sm text-slate-300">
      {graphData.nodes.length ? "La hipótesis aún no tiene vínculos resolubles con evidencias o hallazgos vigentes." : "El expediente aún no tiene una hipótesis registrada."}
    </p>}
    {!isReadOnly && hypothesis?.text && choices.length > 0 && <div className="flex flex-wrap items-end gap-2 text-xs text-slate-200">
      <label className="grid gap-1">Evidencia o hallazgo
        <select className="rounded bg-slate-950 p-2" value={selected} onChange={event => setSelected(event.target.value)} disabled={saving}>
          <option value="">Selecciona un registro</option>
          {choices.map((item, index) => <option key={index} value={item.kind + "/" + item.id}>{item.label} · {item.id}</option>)}
        </select>
      </label>
      <label className="grid gap-1">Relación con la hipótesis
        <select className="rounded bg-slate-950 p-2" value={relation} onChange={event => setRelation(event.target.value)} disabled={saving}>
          <option value="support">Apoyo</option>
          <option value="contrast">Contraste</option>
          <option value="remove">Quitar vínculo</option>
        </select>
      </label>
      <button type="button" className="rounded bg-sky-700 px-3 py-2 disabled:opacity-50" disabled={!selected || saving} onClick={() => void saveLink()}>
        Guardar vínculo
      </button>
    </div>}
    {message && <p role="status" className="text-xs text-slate-300">{message}</p>}
  </div>;
};
