import { validateDenueQuery } from "@/lib/denueClient";

/** The colony coverage circle supplied by the territorial workflow, not the case's map center. */
export interface PandillasDenueArea {
  colonyName: string;
  center: { lat: number; lng: number };
  radiusMeters: number;
}

export function requirePandillasDenueArea(area: PandillasDenueArea | null | undefined): PandillasDenueArea {
  if (!area || typeof area.colonyName !== "string" || !area.colonyName.trim() || !area.center) {
    throw new Error("DENUE_COLONY_COVERAGE_REQUIRED: Defina la colonia, su centroide y el radio que cubre todo su territorio antes del barrido.");
  }
  validateDenueQuery(area.center.lat, area.center.lng, area.radiusMeters);
  return { colonyName: area.colonyName.trim(), center: { ...area.center }, radiusMeters: area.radiusMeters };
}
