import { queryDenue } from "./denueClient";
import type { DenueSearchResult as DenueQueryResult } from "./denueClient";
export type { DenueUnit } from "./denueClient";
export type DenueSearchResult = Pick<DenueQueryResult, "unidades" | "query" | "coverage">;

/** All establishments in the requested circle, using the shared DENUE contract. */
export async function searchDenueAround(lat: number, lng: number, radiusMeters: number, textoBusqueda = "todos") {
  if (!process.env.INEGI_DENUE_TOKEN?.trim()) return null;
  const { unidades, query, coverage } = await queryDenue(lat, lng, radiusMeters, textoBusqueda);
  return { unidades, query, coverage };
}
