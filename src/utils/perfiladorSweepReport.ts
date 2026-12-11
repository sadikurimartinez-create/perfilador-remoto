import type { CanonicalProjectGeography } from "./canonicalProjectGeography";
import { perfiladorGeographyFingerprint, planPerfiladorSweepCoverage } from "./perfiladorSweepCoverage";

export function reviewedPerfiladorSweeps(sweeps: unknown, geography?: CanonicalProjectGeography | null, radiusMeters?: number): string[] {
  if (!Array.isArray(sweeps) || !geography || geography.validationStatus !== "VALID") return [];
  const fingerprint = perfiladorGeographyFingerprint(geography,radiusMeters);
  return sweeps.flatMap(sweep => {
    const output = sweep?.perfiladorResult;
    if (output?.geographyFingerprint !== fingerprint || sweep.lifecycleStatus !== "CERTIFIED" ||
        sweep.humanValidationStatus !== "APPROVED" || !sweep.validatedAt || !sweep.validatedBy) return [];
    if (output.kind === "MULTIMODAL") {
      const { analysis, observations, sources, limitations } = output.result;
      return [`Barrido multimodal revisado · ${sweep.id}`, analysis,
        ...observations.map((item: string) => `Observación · ${item}`),
        ...sources.map((item: any) => `Fuente ${item.id} · ${item.label} · ${item.reference || item.provider}`),
        ...limitations.map((item: string) => `Alcance · ${item}`)];
    }
    if (output.kind === "STREET_VIEW" && Array.isArray(output.result.sectors)) {
      const sectors = output.result.sectors;
      return [`Barrido vial Street View revisado · ${sweep.id}`,
        `Sectores terminados · ${sectors.length} de ${planPerfiladorSweepCoverage(geography,radiusMeters).length}`,
        "Los totales se contabilizan por sector. Se incluyen hasta 24 panorámicas representativas en el anexo.",
        ...sectors.flatMap((sector: any) => [
          `Sector ${sector.sector + 1} · ${sector.counts.analyzed} analizadas, ${sector.counts.noImagery} sin imagen, ${sector.counts.outsideArea} fuera del área, ${sector.counts.duplicates} repetidas y ${sector.counts.failed} fallidas.`,
          `Red vial INEGI · ${sector.roadReferenceYear ?? "año no disponible"} · ${sector.roadSourceSha256 ?? "huella no disponible"}`,
          ...sector.observations.flatMap((item: any) => [
            `Panorámica ${item.panoId} · ${item.date || "fecha no disponible"} · ${item.coordinates.lat}, ${item.coordinates.lng}`,
            ...item.captures.map((capture: any) => `Vista ${capture.heading}° · ${capture.labels.join(", ") || "sin etiquetas"} · SHA-256 ${capture.sha256}`),
          ]),
        ])];
    }
    return [];
  });
}
