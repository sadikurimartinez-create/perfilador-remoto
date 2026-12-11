import "server-only";
import { signSession, verifySession } from "@/utils/authCrypto";

export function issuePerfiladorSweepReceipt(input: {
  projectId: string; actorId: string; geographyFingerprint: string;
  kind: "MULTIMODAL" | "STREET_VIEW"; result: Record<string, unknown>;
}) {
  return signSession({ ...input, purpose: "PERFILADOR_SWEEP_RESULT_V1" });
}

export function readPerfiladorSweepReceipt(token: unknown, projectId: string, actorId: string, geographyFingerprint: string) {
  const payload = typeof token === "string" && token.length <= 250000 ? verifySession(token) : null;
  if (!payload || payload.purpose !== "PERFILADOR_SWEEP_RESULT_V1" || payload.projectId !== projectId ||
      payload.actorId !== actorId || payload.geographyFingerprint !== geographyFingerprint ||
      !["MULTIMODAL", "STREET_VIEW"].includes(payload.kind)) throw Error("PERFILADOR_SWEEP_RECEIPT_INVALID");
  return { kind: payload.kind as "MULTIMODAL" | "STREET_VIEW", geographyFingerprint, result: payload.result };
}

export function readPerfiladorSweepReceipts(receipt: unknown, projectId: string, actorId: string, geographyFingerprint: string) {
  const tokens = Array.isArray(receipt) ? receipt : [receipt];
  if (!tokens.length || tokens.length > 36) throw Error("PERFILADOR_SWEEP_RECEIPT_INVALID");
  const sectors = tokens.map(token => readPerfiladorSweepReceipt(token, projectId, actorId, geographyFingerprint));
  if (!Array.isArray(receipt) && sectors[0].kind === "MULTIMODAL") return sectors[0];
  if (sectors.some(sector => sector.kind !== "STREET_VIEW") ||
      new Set(sectors.map(sector => sector.result.sector)).size !== sectors.length) throw Error("PERFILADOR_SWEEP_RECEIPT_INVALID");
  const seen = new Set<string>();
  const results = sectors.map(({ result }) => ({
    ...result,
    observations: result.observations.filter((observation: { panoId: string }) => {
      if (seen.size >= 24 || seen.has(observation.panoId)) return false;
      seen.add(observation.panoId);
      return true;
    }),
  }));
  return { kind: "STREET_VIEW" as const, geographyFingerprint, result: { sectors: results } };
}
