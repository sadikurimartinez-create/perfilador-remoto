'use client';

import React from 'react';
import { Polygon } from '@react-google-maps/api';
import type { InfluenceCategoryCode } from '@/types/pandillasInfluenceZones';

export const TERRITORY_SYMBOLS: Record<InfluenceCategoryCode, { label: string; color: string }> = {
  ORIGEN: { label: 'Origen', color: '#2563eb' },
  RINA_CONFLICTO_DOCUMENTADO: { label: 'Riña/conflicto documentado', color: '#b45309' },
  DIVERSION_CONVIVENCIA: { label: 'Diversión/convivencia', color: '#7c3aed' },
  REUNION: { label: 'Reunión', color: '#0f766e' },
  OTRA_APROBADA: { label: 'Otra categoría documentada', color: '#475569' },
};
type Position = [number, number];
export type TerritoryGeometry = { type: 'Polygon'; coordinates: Position[][] }
  | { type: 'MultiPolygon'; coordinates: Position[][][] };
export interface SyntheticTerritoryShape {
  associationId: string; masterGangId: string; lifecycleStatus: 'ACTIVE' | 'RETIRED';
  categoryCode: InfluenceCategoryCode; source: 'SYNTHETIC_TEST_ONLY'; geometry: TerritoryGeometry;
}

/** Format conversion only: preserves every part and ring, never repairs boundaries.
 * Opposite winding for inner rings is required by Google Maps Polygon paths.
 */
export function territoryPaths(geometry: TerritoryGeometry): google.maps.LatLngLiteral[][][] {
  const parts = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates;
  return parts.map(rings => {
    if (!rings.length) throw new Error('TERRITORY_GEOMETRY_INVALID');
    return rings.map((ring, index) => {
      if (ring.length < 4 || ring.some(p => p.length !== 2 || !p.every(Number.isFinite)
        || Math.abs(p[0]) > 180 || Math.abs(p[1]) > 90)
        || ring[0][0] !== ring[ring.length - 1][0] || ring[0][1] !== ring[ring.length - 1][1]) {
        throw new Error('TERRITORY_GEOMETRY_INVALID');
      }
      const area = ring.slice(1).reduce((sum, p, i) => sum + ring[i][0] * p[1] - p[0] * ring[i][1], 0);
      if (!area) throw new Error('TERRITORY_GEOMETRY_INVALID');
      const points = (area > 0) === (index === 0) ? ring : [...ring].reverse();
      return points.map(([lng, lat]) => ({ lat, lng }));
    });
  });
}

/** No production geometry source exists. Synthetic admission is test-runtime only;
 * there is no client/environment switch that enables institutional geometry.
 */
export function PandillasTerritoryLayer({ gangId, syntheticShapes = [] }: {
  gangId: string; syntheticShapes?: readonly SyntheticTerritoryShape[];
}) {
  if (process.env.NODE_ENV !== 'test') return null;
  return <>{syntheticShapes.filter(shape => gangId && shape.masterGangId === gangId
    && shape.lifecycleStatus === 'ACTIVE' && shape.source === 'SYNTHETIC_TEST_ONLY').flatMap(shape => {
    const symbol = TERRITORY_SYMBOLS[shape.categoryCode];
    if (!symbol) return [];
    let parts: google.maps.LatLngLiteral[][][];
    try { parts = territoryPaths(shape.geometry); } catch { return []; }
    return parts.map((paths, part) => <Polygon key={`${gangId}:${shape.associationId}:${part}`}
      paths={paths} options={{ fillColor: symbol.color, fillOpacity: 0.28, strokeColor: symbol.color,
        strokeOpacity: 0.9, strokeWeight: 2, clickable: false, zIndex: 2 }} />);
  })}</>;
}

export function PandillasTerritoryLegend({ gangId, activeCount, demonstration = false }: {
  gangId: string; activeCount: number; demonstration?: boolean;
}) {
  const synthetic = demonstration && process.env.NODE_ENV === 'test';
  return <aside aria-label="Asentamientos documentados" className="rounded-lg border border-slate-700 bg-slate-950 p-3 text-xs text-slate-200">
    <strong>{synthetic ? 'DEMOSTRACIÓN SINTÉTICA — SIN VALOR INSTITUCIONAL' : 'Asentamientos documentados — sombreado bloqueado'}</strong>
    <p>{gangId ? `${activeCount} asociaciones ACTIVE de la pandilla seleccionada.` : 'Seleccione una pandilla MASTER.'}</p>
    <p>{synthetic ? 'Polígonos ficticios; no representan asentamientos reales.' : 'Referencias nominales no acreditadas. Sin geometrías autorizadas para visualización.'}</p>
    <ul className="flex flex-wrap gap-3" aria-label="Simbología de categorías">
      {Object.entries(TERRITORY_SYMBOLS).map(([code, symbol]) => <li key={code}>
        <span aria-hidden="true" style={{ backgroundColor: symbol.color, display: 'inline-block', width: 12, height: 12, marginRight: 6 }} />{symbol.label}
      </li>)}
    </ul>
    <p>Las categorías documentales no acreditan pertenencia, control criminal ni peligrosidad territorial.</p>
  </aside>;
}
