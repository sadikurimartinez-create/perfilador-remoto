import { spatialCorridorIndices } from "./linearSpatialPath";
import { buildCanonicalProjectGeography, getCanonicalGeographyCoordinates, corridorVertexRole, type CanonicalProjectGeography } from "./canonicalProjectGeography";
import type { TerritorialEvidenceReference } from "./territorialEvidenceReference";

type Point = { lat: number; lng: number };
type XY = { x: number; y: number };

function project(point: Point, origin: Point): XY {
  return { x: (((point.lng - origin.lng + 540) % 360) - 180) * 111320 * Math.cos(origin.lat * Math.PI / 180), y: (point.lat - origin.lat) * 111320 };
}

function segmentPosition(start: Point, end: Point, point: Point) {
  const b = project(end, start), p = project(point, start);
  const length = Math.hypot(b.x, b.y);
  return { length, along: (p.x * b.x + p.y * b.y) / length, offset: Math.abs(p.x * b.y - p.y * b.x) / length };
}

function crosses(a: XY, b: XY, c: XY, d: XY) {
  const side = (p: XY, q: XY, r: XY) => Math.sign((q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x));
  const overlaps = (a: number, b: number, c: number, d: number) => Math.max(Math.min(a, b), Math.min(c, d)) <= Math.min(Math.max(a, b), Math.max(c, d));
  return overlaps(a.x, b.x, c.x, d.x) && overlaps(a.y, b.y, c.y, d.y) &&
    side(a, b, c) * side(a, b, d) <= 0 && side(c, d, a) * side(c, d, b) <= 0;
}

function perimeter(points: Point[], minimumEdgeMeters = 1) {
  const xy = points.map(point => project(point, points[0]));
  const count = xy.length;
  let area = 0;
  for (let i = 0; i < count; i++) {
    const a = xy[i], b = xy[(i + 1) % xy.length];
    const length = Math.hypot(b.x - a.x, b.y - a.y);
    if (length === 0 || length < minimumEdgeMeters) throw Error("Preventivo: dos vértices consecutivos coinciden o están demasiado juntos.");
    for (let j = i + 2; j < count; j++) {
      if (i === 0 && j === count - 1) continue;
      if (crosses(a, b, xy[j], xy[(j + 1) % xy.length])) throw Error("Preventivo: la geografía resultante tiene tramos que se cruzan.");
    }
    area += a.x * b.y - a.y * b.x;
  }
  return area / 2;
}

function validatePolygon(before: Point[], after: Point[]) {
  if (after.length < 3) throw Error("Preventivo: el polígono requiere al menos tres vértices.");
  const area = perimeter(before);
  const ratio = perimeter(after) / area;
  if (!Number.isFinite(ratio) || ratio < 0.65 || ratio > 1.35) {
    throw Error("Preventivo: el cambio deforma el perímetro del polígono o cambia su orientación.");
  }
}

export function replaceExpedienteNode(projectId: string, geography: CanonicalProjectGeography, ref: TerritorialEvidenceReference, point: Point) {
  const points = getCanonicalGeographyCoordinates(geography);
  const index = (geography.sourceRefs?.find(source => source.id === ref.nodeId)?.order ?? ref.order) - 1;
  if (geography.validationStatus !== "VALID" || !points[index] || geography.geometry.type === "MultiPolygon") {
    throw Error("Preventivo: la geografía del nodo requiere revisión antes del reemplazo.");
  }
  if (!Number.isFinite(point.lat) || !Number.isFinite(point.lng) || Math.abs(point.lat) > 90 || Math.abs(point.lng) > 180) {
    throw Error("El reemplazo requiere coordenadas válidas.");
  }
  points[index] = point;
  if (geography.type === "POLYGON" && perimeter(points, 0) === 0) {
    throw Error("Preventivo: los vértices deben encerrar un área.");
  }
  const next = buildCanonicalProjectGeography({ projectId, type: geography.type, points, geographyId: geography.geographyId, source: "HUMAN_MAP_VERTEX" });
  if (next.validationStatus !== "VALID") throw Error("Preventivo: la geografía resultante no es válida.");
  return { ...next, createdAt: geography.createdAt, sourceRefs: geography.sourceRefs };
}

export function insertExpedienteNode(projectId: string, geography: CanonicalProjectGeography, afterOrder: number, point: { lat: number; lng: number }, nodeId: string) {
  const points = getCanonicalGeographyCoordinates(geography);
  if (geography.validationStatus !== "VALID" || (geography.geometry.type !== "LineString" && geography.geometry.type !== "Polygon") ||
      !Number.isInteger(afterOrder) || afterOrder < 1 || afterOrder > points.length ||
      (geography.type === "CORRIDOR" && afterOrder === points.length) ||
      !Number.isFinite(point.lat) || !Number.isFinite(point.lng) || Math.abs(point.lat) > 90 || Math.abs(point.lng) > 180 ||
      points.some(p => p.lat === point.lat && p.lng === point.lng)) throw Error("Seleccione un tramo válido y una ubicación nueva para el nodo.");
  const before = [...points];
  if (geography.type === "POLYGON") {
    const segment = segmentPosition(points[afterOrder - 1], points[afterOrder % points.length], point);
    const allowance = Math.max(10, Math.min(50, segment.length * 0.1));
    if (!(segment.along > 1 && segment.along < segment.length - 1 && segment.offset <= allowance)) {
      throw Error(`Preventivo: el vértice debe ubicarse entre los vértices ${afterOrder} y ${afterOrder % points.length + 1}, dentro del margen del tramo (${Math.round(allowance)} m).`);
    }
  }
  const insertIndex = geography.type === "CORRIDOR" ? points.length - 1 : afterOrder;
  points.splice(insertIndex, 0, point);
  if (geography.type === "POLYGON") validatePolygon(before, points);
  const indices = geography.type === "CORRIDOR" ? spatialCorridorIndices(points) : points.map((_,i)=>i);
  const mappedOrder = (order: number) => indices.indexOf(order - 1) + 1;
  const oldOrder = (order: number) => order > insertIndex ? order + 1 : order;
  const addedOrder = mappedOrder(insertIndex + 1);
  const next = buildCanonicalProjectGeography({ projectId, type: geography.type, points: indices.map(index=>points[index]), geographyId: geography.geographyId, source: "HUMAN_MAP_VERTEX" });
  if (next.validationStatus !== "VALID") throw Error("La geografía resultante no es válida.");
  next.createdAt = geography.createdAt;
  next.sourceRefs = geography.sourceRefs?.map(ref => ({ ...ref, order: mappedOrder(oldOrder(ref.order)) }));
  next.sourceRefs?.push({ type: "TERRITORIAL_VERTEX", id: nodeId, order: addedOrder, humanValidated: true, ...(geography.type === "CORRIDOR" ? { role: "INTERMEDIATE" as const } : {}) });
  const reference = (order: number, id: string): TerritorialEvidenceReference => geography.type === "CORRIDOR"
    ? { geometryType: "lineal", nodeId: id, order, role: corridorVertexRole(order - 1, points.length) }
    : { geometryType: "poligono", nodeId: id, order, role: "VERTEX" };
  return { geography: next, addedRef: reference(addedOrder, nodeId), shiftRef(ref: TerritorialEvidenceReference) {
    return ref.geometryType === "individual" ? ref : reference(mappedOrder(oldOrder(ref.order)), ref.nodeId);
  } };
}
