import { ExternalProviderError, classifyHttpFailure, invalidProviderResponse } from "@/utils/externalProviderError";

export const DENUE_MAX_RADIUS_METERS = 5000;
export type DenueUnit = {
  id: string; nombre: string; razonSocial?: string; actividad?: string;
  lat: number; lng: number; fuente: "DENUE_INEGI";
};
export type DenueSearchResult = {
  unidades: DenueUnit[];
  records: Record<string, unknown>[];
  query: { lat: number; lng: number; radiusMeters: number; condition: string };
  coverage: { received: number; invalid: number; outsideRadius: number; duplicates: number };
};

export function denueDistanceMeters(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const radians = Math.PI / 180;
  const dLat = (b.lat - a.lat) * radians, dLng = (b.lng - a.lng) * radians;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * radians) * Math.cos(b.lat * radians) * Math.sin(dLng / 2) ** 2;
  return 6371000 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(Math.max(0, 1 - h)));
}

export function validateDenueQuery(lat: number, lng: number, radius: number) {
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180 || (lat === 0 && lng === 0)) {
    throw new ExternalProviderError({ reason: "INVALID_REQUEST", technicalCode: "DENUE_INVALID_COORDINATES" });
  }
  // Never replace a colony's coverage radius with a default or truncate it.
  if (!Number.isFinite(radius) || radius < 1 || radius > DENUE_MAX_RADIUS_METERS) {
    throw new ExternalProviderError({ reason: "INVALID_REQUEST", technicalCode: "DENUE_RADIUS_OUT_OF_RANGE" });
  }
}

function normalizedRecord(value: unknown): { unit: DenueUnit; record: Record<string, unknown> } | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const raw = value as Record<string, unknown>;
  const fields = Object.fromEntries(Object.entries(raw).map(([key, val]) => [key.toLowerCase(), val]));
  const text = (key: string) => typeof fields[key] === "string" ? String(fields[key]).trim() : typeof fields[key] === "number" ? String(fields[key]) : "";
  const id = text("id") || text("clee"), nombre = text("nombre");
  const latText = text("latitud"), lngText = text("longitud");
  const lat = Number(latText.replace(",", ".")), lng = Number(lngText.replace(",", "."));
  if (!id || !nombre || !latText || !lngText || !Number.isFinite(lat) || !Number.isFinite(lng) ||
    lat < -90 || lat > 90 || lng < -180 || lng > 180 || (lat === 0 && lng === 0)) return null;
  const razonSocial = text("razon_social") || text("raz_social"), actividad = text("clase_actividad");
  return {
    unit: { id, nombre, razonSocial: razonSocial || undefined, actividad: actividad || undefined, lat, lng, fuente: "DENUE_INEGI" },
    record: { ...raw, Id: id, Nombre: nombre, Razon_social: razonSocial, Clase_actividad: actividad, Latitud: lat, Longitud: lng },
  };
}

export async function queryDenue(lat: number, lng: number, radiusMeters: number, condition = "todos"): Promise<DenueSearchResult> {
  validateDenueQuery(lat, lng, radiusMeters);
  const token = process.env.INEGI_DENUE_TOKEN?.trim();
  if (!token) throw new ExternalProviderError({ reason: "AUTH_FAILED", technicalCode: "DENUE_TOKEN_NOT_CONFIGURED" });
  const radius = Math.ceil(radiusMeters);
  const response = await fetch(`https://www.inegi.org.mx/app/api/denue/v1/consulta/Buscar/${encodeURIComponent(condition.trim() || "todos")}/${lat},${lng}/${radius}/${encodeURIComponent(token)}`, {
    signal: AbortSignal.timeout(15000), cache: "no-store",
  });
  if (!response.ok) throw classifyHttpFailure(response.status);
  const body = (await response.text()).replace(/^\uFEFF/, "").trim();
  if (/token.{0,30}(?:inv[aá]lid|no.{0,8}v[aá]lid)/i.test(body) && body.length < 300) {
    throw new ExternalProviderError({ reason: "AUTH_FAILED", technicalCode: "DENUE_TOKEN_REJECTED" });
  }
  let parsed: unknown;
  try { parsed = JSON.parse(body); }
  catch {
    if (/^no hay resultados\.?$/i.test(body)) parsed = [];
    else throw invalidProviderResponse();
  }
  if (typeof parsed === "string" && /^no hay resultados\.?$/i.test(parsed.trim())) parsed = [];
  if (!Array.isArray(parsed) || parsed.some(value => !value || typeof value !== "object" || Array.isArray(value))) throw invalidProviderResponse();
  const result: DenueSearchResult = {
    unidades: [], records: [], query: { lat, lng, radiusMeters: radius, condition: condition.trim() || "todos" },
    coverage: { received: parsed.length, invalid: 0, outsideRadius: 0, duplicates: 0 },
  };
  const seen = new Set<string>();
  for (const value of parsed) {
    const normalized = normalizedRecord(value);
    if (!normalized) { result.coverage.invalid++; continue; }
    if (denueDistanceMeters({ lat, lng }, normalized.unit) > radiusMeters) { result.coverage.outsideRadius++; continue; }
    if (seen.has(normalized.unit.id)) { result.coverage.duplicates++; continue; }
    seen.add(normalized.unit.id);
    result.unidades.push(normalized.unit); result.records.push(normalized.record);
  }
  if (parsed.length > 0 && result.coverage.invalid === parsed.length) throw invalidProviderResponse();
  return result;
}
