type Point = { lat: number; lng: number };
import type { CanonicalProjectGeography } from './canonicalProjectGeography';
import type { TerritorialEvidenceReference } from './territorialEvidenceReference';
function distance(a: Point, b: Point) {
  const r = Math.PI / 180, dLat = (b.lat - a.lat) * r, dLng = (b.lng - a.lng) * r;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLng / 2) ** 2;
  return 12742000 * Math.asin(Math.min(1, Math.sqrt(h)));
}

// Endpoints are fixed. Intermediate identity and capture order never determine
// the route: use proximity, then remove avoidable crossings/backtracking.
export function spatialCorridorIndices(points: Point[]): number[] {
  if (points.length < 3 || new Set(points.map(p=>p.lat.toFixed(7)+","+p.lng.toFixed(7))).size !== points.length) return points.map((_, index) => index);
  const remaining = points.map((_, i) => i).slice(1, -1).sort((a, b) => points[a].lat - points[b].lat || points[a].lng - points[b].lng);
  const path = [0];
  while (remaining.length) {
    let nearest = 0;
    for (let i = 1; i < remaining.length; i++) if (distance(points[path[path.length - 1]], points[remaining[i]]) < distance(points[path[path.length - 1]], points[remaining[nearest]]) - 0.001) nearest = i;
    path.push(remaining.splice(nearest, 1)[0]);
  }
  path.push(points.length - 1);
  for (let pass = 0; pass < 20; pass++) {
    let improved = false;
    for (let i = 1; i < path.length - 2; i++) for (let j = i + 1; j < path.length - 1; j++) {
      const [a, b, c, d] = [points[path[i - 1]], points[path[i]], points[path[j]], points[path[j + 1]]];
      if (distance(a, c) + distance(b, d) < distance(a, b) + distance(c, d) - 0.001) {
        path.splice(i, j - i + 1, ...path.slice(i, j + 1).reverse()); improved = true;
      }
    }
    if (!improved) break;
  }
  return path;
}

export function intermediateNodeLabel(nodeId: string) {
  let hash = 2166136261;
  for (const char of nodeId) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
  return 'NM-' + (hash >>> 0).toString(16).toUpperCase().padStart(8, '0');
}

export function rawCorridorPoints(value: any): Point[] {
  const geometry = value?.geometry;
  if (geometry?.type !== 'LineString') return [];
  const points = Array.isArray(geometry.coordinates) ? geometry.coordinates.map((p: number[]) => ({lat:p[1],lng:p[0]})) : geometry.points;
  return Array.isArray(points) && points.every(p => typeof p.lat === 'number' && typeof p.lng === 'number' && Number.isFinite(p.lat) && Number.isFinite(p.lng)) ? points : [];
}

export function spatialCorridorReferenceMapper(rawGeography: unknown) {
  const points = rawCorridorPoints(rawGeography);
  const indices = spatialCorridorIndices(points);
  return (ref: TerritorialEvidenceReference | null | undefined): TerritorialEvidenceReference | null | undefined => {
    if (ref?.geometryType !== 'lineal') return ref;
    const index = indices.indexOf(ref.order - 1);
    return index < 0 ? ref : {...ref,order:index+1,role:index===0?'START':index===indices.length-1?'END':'INTERMEDIATE'};
  };
}

export function spatialCorridorReference(ref: TerritorialEvidenceReference | null | undefined, rawGeography: unknown) {
  return spatialCorridorReferenceMapper(rawGeography)(ref);
}

export function spatialCorridorGeography(geography: CanonicalProjectGeography): CanonicalProjectGeography {
  if (geography.type !== 'CORRIDOR' || geography.geometry.type !== 'LineString' || geography.validationStatus !== 'VALID') return geography;
  const indices = spatialCorridorIndices(rawCorridorPoints(geography));
  const coordinates = geography.geometry.coordinates;
  return {...geography,geometry:{type:'LineString',coordinates:indices.map(index=>coordinates[index])},
    ...(geography.sourceRefs ? {sourceRefs:geography.sourceRefs.map(ref=>({...ref,order:indices.indexOf(ref.order-1)+1})).sort((a,b)=>a.order-b.order)} : {})};
}
