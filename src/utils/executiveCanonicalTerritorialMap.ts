import {
  getCanonicalGeographyCoordinates,
  getCanonicalMapViewport,
  type CanonicalGeometry,
  type CanonicalProjectGeography,
  type LatLngPoint,
} from "@/utils/canonicalProjectGeography";
import {
  buildGovernedCartographicDecision,
  CARTOGRAPHIC_LOGICAL_HEIGHT,
  CARTOGRAPHIC_LOGICAL_WIDTH,
  CARTOGRAPHIC_STATIC_MAP_SCALE,
  type GovernedCartographicScale,
  type GovernedCartographicViewport,
} from "@/utils/governedCartographicScale";
import {
  adaptDenueDisplayPlanToMapRendering,
  type DenueGovernedMapRendering,
} from "@/utils/denueGovernedMapRendering";
import type { DenueCartographicDisplayPlan } from "@/utils/denueCartographicDisplaySelection";
import type { GovernedCartographicProduct } from "@/utils/governedCartographicProduct";

export interface ExecutiveCanonicalTerritorialMapSpec {
  mapId: "principal-territorial-map";
  provider: "GOOGLE_STATIC_MAPS";
  imageUrl: string;
  viewport: ReturnType<typeof getCanonicalMapViewport> & GovernedCartographicViewport;
  cartographicScale: GovernedCartographicScale;
  geometryType: CanonicalGeometry["type"];
  paths: LatLngPoint[][];
  pathMetadata: Array<{
    componentIndex: number;
    ringIndex: number;
    role: "LINE" | "OUTER_RING" | "INTERIOR_RING";
    vertexCount: number;
  }>;
  markers: LatLngPoint[];
  denueMarkers: DenueGovernedMapRendering["markers"];
  coordinateCount: number;
  legend: DenueGovernedMapRendering["legend"] | null;
  denueRenderAudit: DenueGovernedMapRendering["audit"] | null;
  technicalMetadata: {
    geographyId: string;
    source: "CanonicalProjectGeography";
    syntheticGeometry: false;
    usedCanonicalViewport: true;
    externalAnalyticalCalls: false;
    aiCalls: false;
  };
}

const GOOGLE_STATIC_MAPS_URL_MAX_LENGTH = 16384;
const DEFAULT_STATIC_MAP_SIZE = `${CARTOGRAPHIC_LOGICAL_WIDTH}x${CARTOGRAPHIC_LOGICAL_HEIGHT}`;

function isFiniteCoordinate(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function isValidPoint(point: LatLngPoint): boolean {
  return isFiniteCoordinate(point.lat) && isFiniteCoordinate(point.lng) && point.lat >= -90 && point.lat <= 90 && point.lng >= -180 && point.lng <= 180;
}

function fromPosition(position: [number, number]): LatLngPoint {
  return { lat: position[1], lng: position[0] };
}

function samePoint(a: LatLngPoint, b: LatLngPoint): boolean {
  return a.lat === b.lat && a.lng === b.lng;
}

function closeRing(points: LatLngPoint[]): LatLngPoint[] {
  if (points.length === 0) return points;
  return samePoint(points[0], points[points.length - 1]) ? points : [...points, points[0]];
}

function geometryPaths(geometry: CanonicalGeometry): LatLngPoint[][] {
  if (geometry.type === "Point") return [];
  if (geometry.type === "LineString") return [geometry.coordinates.map(fromPosition)];
  if (geometry.type === "Polygon") return geometry.coordinates.map((ring) => closeRing(ring.map(fromPosition)));
  return geometry.coordinates.flatMap((polygon) => polygon.map((ring) => closeRing(ring.map(fromPosition))));
}

function geometryPathMetadata(geometry: CanonicalGeometry, paths: LatLngPoint[][]): ExecutiveCanonicalTerritorialMapSpec["pathMetadata"] {
  if (geometry.type === "Point") return [];
  if (geometry.type === "LineString") {
    return paths.map((path) => ({
      componentIndex: 0,
      ringIndex: 0,
      role: "LINE" as const,
      vertexCount: path.length,
    }));
  }
  if (geometry.type === "Polygon") {
    return paths.map((path, ringIndex) => ({
      componentIndex: 0,
      ringIndex,
      role: ringIndex === 0 ? "OUTER_RING" as const : "INTERIOR_RING" as const,
      vertexCount: path.length,
    }));
  }
  return geometry.coordinates.flatMap((polygon, componentIndex) =>
    polygon.map((ring, ringIndex) => ({
      componentIndex,
      ringIndex,
      role: ringIndex === 0 ? "OUTER_RING" as const : "INTERIOR_RING" as const,
      vertexCount: closeRing(ring.map(fromPosition)).length,
    }))
  );
}

function hasInteriorRings(pathMetadata: ExecutiveCanonicalTerritorialMapSpec["pathMetadata"]): boolean {
  return pathMetadata.some((path) => path.role === "INTERIOR_RING");
}

function validateGeography(geography: CanonicalProjectGeography) {
  if (!geography.geographyId || !geography.geographyId.trim()) throw new Error("CANONICAL_MAP_GEOGRAPHY_ID_REQUIRED");
  if (geography.validationStatus !== "VALID") throw new Error("CANONICAL_MAP_VALID_GEOGRAPHY_REQUIRED");
  const coordinates = getCanonicalGeographyCoordinates(geography);
  if (!coordinates.length || coordinates.some((point) => !isValidPoint(point))) throw new Error("CANONICAL_MAP_REAL_COORDINATES_REQUIRED");
  if (geography.geometry.type === "LineString" && geography.geometry.coordinates.length < 2) throw new Error("CANONICAL_MAP_LINESTRING_INVALID");
  if (geography.geometry.type === "Polygon" && geometryPaths(geography.geometry).some((ring) => ring.length < 4)) throw new Error("CANONICAL_MAP_POLYGON_INVALID");
  if (geography.geometry.type === "MultiPolygon" && geometryPaths(geography.geometry).some((ring) => ring.length < 4)) throw new Error("CANONICAL_MAP_MULTIPOLYGON_INVALID");
}

function pointParam(point: LatLngPoint): string {
  return `${point.lat},${point.lng}`;
}

function appendCanonicalShape(
  params: URLSearchParams,
  geography: CanonicalProjectGeography,
  paths: LatLngPoint[][],
  markers: LatLngPoint[],
  pathMetadata: ExecutiveCanonicalTerritorialMapSpec["pathMetadata"]
) {
  if (geography.geometry.type === "Point") {
    params.append("markers", `color:red|label:A|${pointParam(markers[0])}`);
    return;
  }
  const outlineOnly = hasInteriorRings(pathMetadata) || geography.geometry.type === "LineString";
  for (const path of paths) {
    const style = outlineOnly ? "color:0x0D2B52ff|weight:4" : "color:0x0D2B52ff|weight:4|fillcolor:0x0D2B5233";
    params.append("path", `${style}|${path.map(pointParam).join("|")}`);
  }
}

function appendDenueMarkers(params: URLSearchParams, rendering: DenueGovernedMapRendering | null): void {
  if (!rendering?.markers.length) return;
  params.append("markers", [
    "size:tiny",
    "color:0x5B6573",
    ...rendering.markers.map((marker) => pointParam(marker.position)),
  ].join("|"));
}

export function buildExecutiveCanonicalTerritorialMapSpec(
  geography: CanonicalProjectGeography,
  options: {
    apiKey?: string;
    canonicalNodeMarkers?:boolean;
    denue?: { product: GovernedCartographicProduct; displayPlan: DenueCartographicDisplayPlan };
  } = {}
): ExecutiveCanonicalTerritorialMapSpec {
  const snapshot = JSON.stringify(geography);
  validateGeography(geography);
  const viewport = getCanonicalMapViewport(geography);
  const coordinates = getCanonicalGeographyCoordinates(geography);
  if (!viewport.center) throw new Error("CANONICAL_MAP_CENTER_REQUIRED");
  const governed = buildGovernedCartographicDecision({
    center: viewport.center,
    points: coordinates,
    fitMode: viewport.fitMode,
  });
  const paths = geometryPaths(geography.geometry);
  const pathMetadata = geometryPathMetadata(geography.geometry, paths);
  const markers = geography.geometry.type === "Point" ? coordinates : [];
  const denueResult = options.denue
    ? adaptDenueDisplayPlanToMapRendering(options.denue.product, options.denue.displayPlan)
    : null;
  if (denueResult?.status === "REJECTED") {
    throw new Error(`DENUE_MAP_RENDER_REJECTED:${denueResult.reasons.join(",")}`);
  }
  const denueRendering = denueResult?.rendering || null;
  if (denueRendering && denueRendering.audit.geographyId !== geography.geographyId) {
    throw new Error("DENUE_MAP_RENDER_REJECTED:DENUE_CANONICAL_GEOGRAPHY_ID_MISMATCH");
  }
  const params = new URLSearchParams();
  params.set("provider", "google-static-map");
  params.set("size", DEFAULT_STATIC_MAP_SIZE);
  params.set("scale", String(CARTOGRAPHIC_STATIC_MAP_SCALE));
  params.set("maptype", "roadmap");
  params.set("center", pointParam(governed.viewport.center));
  params.set("zoom", String(governed.viewport.zoom));
  appendCanonicalShape(params, geography, paths, markers, pathMetadata);
  if(geography.geometry.type==='LineString'&&paths[0]?.length&&options.canonicalNodeMarkers!==false){const points=paths[0];params.append('markers','color:0x142e48|label:I|'+pointParam(points[0]));params.append('markers','color:0x142e48|label:F|'+pointParam(points[points.length-1]));points.slice(1,-1).forEach((point,index)=>params.append('markers','color:0x17618a|size:mid|'+(index<9?'label:'+String(index+1)+'|':'')+pointParam(point)));}
  appendDenueMarkers(params, denueRendering);
  const imageUrl = `/api/proxy-image?${params.toString()}`;
  const modeledProviderUrl = `https://maps.googleapis.com/maps/api/staticmap?${params.toString()}&key=SERVER_SIDE`;
  if (modeledProviderUrl.length > GOOGLE_STATIC_MAPS_URL_MAX_LENGTH) throw new Error("CANONICAL_MAP_URL_TOO_LONG");
  if (JSON.stringify(geography) !== snapshot) throw new Error("CANONICAL_MAP_GEOGRAPHY_MUTATION_DETECTED");
  return {
    mapId: "principal-territorial-map",
    provider: "GOOGLE_STATIC_MAPS",
    imageUrl,
    viewport: { ...viewport, ...governed.viewport },
    cartographicScale: governed.cartographicScale,
    geometryType: geography.geometry.type,
    paths,
    pathMetadata,
    markers,
    denueMarkers: denueRendering?.markers || [],
    coordinateCount: paths.reduce((count, path) => count + path.length, markers.length) + (denueRendering?.markers.length || 0),
    legend: denueRendering?.legend || null,
    denueRenderAudit: denueRendering?.audit || null,
    technicalMetadata: {
      geographyId: geography.geographyId,
      source: "CanonicalProjectGeography",
      syntheticGeometry: false,
      usedCanonicalViewport: true,
      externalAnalyticalCalls: false,
      aiCalls: false,
    },
  };
}
