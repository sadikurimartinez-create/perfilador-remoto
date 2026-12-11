import { spatialCorridorIndices } from "./linearSpatialPath";
import { buildCanonicalProjectGeography, getCanonicalGeographyCoordinates, corridorVertexRole, type CanonicalProjectGeography } from './canonicalProjectGeography';
import { assessPolygonIntegrity } from '../components/cabinet/cabinetPolygonGeometry';
import type { TerritorialEvidenceReference } from './territorialEvidenceReference';

type Image = { territorialRef?: TerritorialEvidenceReference | null; replacedByInitialPhotoId?: string; isIndependentPoi?: boolean };
export function planExpedienteImageDeletion(projectId: string, geography: CanonicalProjectGeography | null | undefined, photo: Image) {
  const ref = photo.territorialRef;
  if (!ref || photo.replacedByInitialPhotoId) return null;
  if (!geography || geography.validationStatus !== 'VALID') throw Error('La geografía debe estar validada antes de retirar una imagen territorial.');
  const points = getCanonicalGeographyCoordinates(geography);
  const index = ref.order - 1;
  if (ref.geometryType === 'individual' || geography.type === 'INDIVIDUAL') throw Error('La imagen central es necesaria para la geografía individual. Puedes reemplazarla.');
  if (!Number.isInteger(index) || !points[index] || (geography.type === 'CORRIDOR' ? ref.geometryType !== 'lineal' : ref.geometryType !== 'poligono')) throw Error('La referencia de la imagen no coincide con la geografía.');
  if (geography.type === 'CORRIDOR' && (index === 0 || index === points.length - 1)) throw Error('Los nodos inicial y final son necesarios. Puedes reemplazar sus imágenes.');
  if (geography.geometry.type !== 'LineString' && geography.geometry.type !== 'Polygon') throw Error('Esta geografía requiere revisión antes de retirar vértices.');
  const remaining = points.filter((_, i) => i !== index);
  if (geography.type === 'POLYGON' && !assessPolygonIntegrity(remaining).isValid) throw Error('No se puede borrar: el polígono debe conservar al menos tres vértices, área válida y ninguna intersección.');
  const indices = geography.type === 'CORRIDOR' ? spatialCorridorIndices(remaining) : remaining.map((_,i)=>i);
  const mappedOrder = (order: number) => indices.indexOf((order > ref.order ? order - 1 : order) - 1) + 1;
  const next = buildCanonicalProjectGeography({projectId, type: geography.type, points: indices.map(i=>remaining[i]), geographyId: geography.geographyId, source: 'HUMAN_MAP_VERTEX'});
  if (next.validationStatus !== 'VALID') throw Error('La eliminación dejaría una geografía inválida.');
  next.createdAt = geography.createdAt;
  if (geography.sourceRefs) next.sourceRefs = geography.sourceRefs.filter(item => item.order !== ref.order).map(item => ({...item, order: mappedOrder(item.order)}));
  return { geography: next, shiftRef(other: TerritorialEvidenceReference): TerritorialEvidenceReference | null {
    if (other.nodeId === ref.nodeId || other.order === ref.order) return null;
    const order = mappedOrder(other.order);
    return other.geometryType === 'lineal' ? {...other, order, role: corridorVertexRole(order - 1, remaining.length)} : {...other, order} as TerritorialEvidenceReference;
  } };
}

export function imageDeletionBlockReason(projectId: string, geography: CanonicalProjectGeography | null | undefined, photo: Image) {
  try { planExpedienteImageDeletion(projectId, geography, photo); return ''; }
  catch (error) { return error instanceof Error ? error.message : 'No se puede borrar esta imagen sin afectar la geografía.'; }
}
