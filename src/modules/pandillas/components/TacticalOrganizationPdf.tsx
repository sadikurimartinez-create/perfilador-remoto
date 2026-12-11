'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from "react-dom";
import styles from './TacticalOrganizationPdf.module.css';
import { pagesFor, type Node as PaginationNode, type Page as PaginationPage } from '../organizationCanonicalPagination';
import { restoreOrganizationLayout } from '../organizationLayoutRestore';
import type { OrganizationLayoutDocument, OrganizationLayoutPosition } from '../organizationLayoutContract';
import type { CurrentOrganizationMember } from '../organizationLayoutMemberMatch';
export interface OrganizationRecoveryInput {
  layout: OrganizationLayoutDocument;
  gangId: string;
  dossierVersion: string;
  custodyProjectId: string;
  selectionGeneration: number;
  currentMembers: CurrentOrganizationMember[];
}

/** A stable, verified identity is required for an evidentiary relationship. */
export type TacticalMember = {
  id?: string;
  nombre: string;
  alias?: string;
  edad?: string | number;
  rol?: string;
  estatusPandilla?: string;
  blancoPrioritario?:boolean;motivoBlancoPrioritario?:string;otraClasificacionPrioritaria?:string;
  fotografiaUrl?: string;
  primaryUrl?: string;
  documentaryPhotoState?: import('../organizationDocumentaryEvidence').DocumentaryPhotoState;
  situacionJuridica?: string;
  nivelRiesgo?: 'ALTO' | 'MEDIO' | 'BAJO' | 'NO EVALUADO';
};
export type VerifiedRelationship = {
  sourceId: string;
  targetId: string;
  kind: 'SUBORDINACION_VERIFICADA' | 'VINCULO_DOCUMENTADO';
  evidenceReference: string;
};
export type TacticalOrganizationSnapshot = {
  /** Optional scope supplied with verified recovery context, never inferred from labels. */
  layoutScope?: {gangId: string; dossierVersion: string; custodyProjectId: string; selectionGeneration: number};
  gangName: string;
  generatedAt: string;
  members: readonly TacticalMember[];
  folio?: string;
  classification?: string;
  actorLabel?: string;
  sessionTrace?: string;
  /** Only relationships established and verified elsewhere; never inferred from role. */
  relationships?: readonly VerifiedRelationship[];
  documentaryExport?: boolean;
};
type Node = PaginationNode<TacticalMember>;
type Page = PaginationPage<TacticalMember>;
const PAGE_W = 930;
const GRAPH_H = 554;
const CARD_W = 172;
const CARD_H = 144;
const Y = [19, 205, 391] as const;

/** Optional structural input from an authorized source. Does not authenticate it.
 * No source is wired in the live UI; synthetic inputs are used only in tests.
 */
export function resolveTacticalLayoutPositions(snapshot: TacticalOrganizationSnapshot, recovery?: OrganizationRecoveryInput) {
  if (!recovery || snapshot.layoutScope?.gangId !== recovery.gangId || snapshot.layoutScope.dossierVersion !== recovery.dossierVersion
    || !recovery.custodyProjectId || snapshot.layoutScope.custodyProjectId !== recovery.custodyProjectId
    || !Number.isSafeInteger(recovery.selectionGeneration) || recovery.selectionGeneration < 0
    || snapshot.layoutScope.selectionGeneration !== recovery.selectionGeneration
    || recovery.layout.gangId !== recovery.gangId || recovery.layout.pageWidth !== PAGE_W || recovery.layout.pageHeight !== GRAPH_H) return undefined;
  const members = snapshot.members;
  const ids = members.map(member => member.id);
  if (!ids.every(id => typeof id === 'string' && /^[-A-Za-z0-9_]{1,128}$/.test(id)) || new Set(ids).size !== members.length
    || recovery.currentMembers.length !== members.length || recovery.currentMembers.some(member => !ids.includes(member.memberIdentityId ?? undefined))) return undefined;
  const restored = restoreOrganizationLayout(recovery.layout, recovery.currentMembers, recovery.dossierVersion);
  if (!restored.restored) return undefined;
  const pages = pagesFor(members);
  const expectedPages = new Map(pages.flatMap(page => page.nodes.map(node => [node.member.id!, page.number] as const)));
  if (restored.positions.some(p => expectedPages.get(p.memberIdentityId) !== p.page)) return undefined;
  return new Map(restored.positions.map(p => [p.memberIdentityId, {...p}]));
}
function position(node: Node, page: Page): { x: number; y: number } {
  const siblings = page.nodes.filter(n => n.tier === node.tier);
  const index = siblings.findIndex(n => n.index === node.index);
  const originalSpacing = PAGE_W / (siblings.length + 1);
  if (originalSpacing >= CARD_W) {
    return { x: (index + 1) * originalSpacing - CARD_W / 2, y: Y[node.tier] };
  }
  // Dense rows must distribute the free width, not treat cards as points.
  const spacing = CARD_W + (PAGE_W - siblings.length * CARD_W) / (siblings.length + 1);
  const firstX = (PAGE_W - CARD_W - (siblings.length - 1) * spacing) / 2;
  return { x: firstX + index * spacing, y: Y[node.tier] };
}
type EditingContext = Omit<OrganizationRecoveryInput, 'layout'>;
type LocalDesign = {snapshot: TacticalOrganizationSnapshot; context: EditingContext; positions: OrganizationLayoutPosition[]; editing: boolean};
/** Structural verification only; this does not authenticate R4 or authorize SAVE. */
export function validatedManualPositions(snapshot: TacticalOrganizationSnapshot, context: EditingContext | undefined, values: OrganizationLayoutPosition[]) {
  if (!context || !snapshot.members.length) return undefined;
  const resolved = resolveTacticalLayoutPositions(snapshot, {...context, layout: {schemaVersion: 1, gangId: context.gangId,
    dossierVersion: context.dossierVersion, pageWidth: PAGE_W, pageHeight: GRAPH_H, positions: values}});
  if (!resolved) return undefined;
  const positions = [...resolved].map(([memberIdentityId, value]) => ({...value, memberIdentityId}));
  for (let i = 0; i < positions.length; i++) for (let j = i + 1; j < positions.length; j++) {
    const a = positions[i], b = positions[j];
    if (a.page === b.page && a.x < b.x + CARD_W && a.x + CARD_W > b.x && a.y < b.y + CARD_H && a.y + CARD_H > b.y) return undefined;
  }
  return positions;
}
function automaticPositions(snapshot: TacticalOrganizationSnapshot): OrganizationLayoutPosition[] {
  return pagesFor(snapshot.members).flatMap(page => page.nodes.map(node => ({memberIdentityId: node.member.id!, page: page.number, ...position(node, page)})));
}
function moveManualCard(snapshot: TacticalOrganizationSnapshot, context: EditingContext, positions: OrganizationLayoutPosition[],
  id: string, page: number, x: number, y: number) {
  if (!positions.some(p => p.memberIdentityId === id && p.page === page)) return undefined;
  return validatedManualPositions(snapshot, context, positions.map(p => p.memberIdentityId === id ? {...p, x, y} : {...p}));
}
function canonicalDrag(origin: {x: number; y: number}, start: {x: number; y: number}, current: {x: number; y: number}, scale: number) {
  if (!Number.isFinite(scale) || scale <= 0) return undefined;
  return {x: origin.x + (current.x - start.x) / scale, y: origin.y + (current.y - start.y) / scale};
}
/**
 * E25.4E - Resolver coordenadas sin inferir identidad.
 * Por defecto conserva el algoritmo automatico existente.
 * Las posiciones externas deberan validarse antes de su uso.
 */
function resolveOrganizationPosition(
  node: Node,
  page: Page,
  verifiedPositions?: ReadonlyMap<string, { page: number; x: number; y: number }>,
): { x: number; y: number } {
  const identityId = node.member.id?.trim();

  if (identityId && verifiedPositions) {
    const saved = verifiedPositions.get(identityId);

    if (
      saved &&
      saved.page === page.number &&
      Number.isFinite(saved.x) &&
      Number.isFinite(saved.y) &&
      saved.x >= 0 &&
      saved.y >= 0 &&
      saved.x + CARD_W <= PAGE_W &&
      saved.y + CARD_H <= GRAPH_H
    ) {
      return { x: saved.x, y: saved.y };
    }
  }

  return position(node, page);
}

function connector(source: Node, target: Node, page: Page, positions?: ReturnType<typeof resolveTacticalLayoutPositions>): string {
  const a = resolveOrganizationPosition(source, page, positions), b = resolveOrganizationPosition(target, page, positions);
  const ax = a.x + CARD_W / 2, bx = b.x + CARD_W / 2;
  const sy = a.y + CARD_H, ty = b.y;
  const mid = sy + (ty - sy) / 2;
  return `M ${ax} ${sy} V ${mid} H ${bx} V ${ty}`;
}
function safePhoto(url?: string): string | undefined {
  if (!url) return undefined;
  // No arbitrary data/blob schemes in report export; same-origin or https only.
  if (url.startsWith('/') && !url.startsWith('//')) return url;
  if (/^https:\/\//i.test(url)) return url;
  return undefined;
}
function MemberCard({ node, x, y, interaction }: { node: Node; x: number; y: number; interaction?: React.HTMLAttributes<HTMLElement> }) {
  const m = node.member;
  const src = safePhoto(m.primaryUrl) || safePhoto(m.fotografiaUrl);
  const [broken, setBroken] = useState(false);
  useEffect(() => setBroken(false), [src]);
  const role = m.estatusPandilla || m.rol || 'FUNCIÓN NO DETERMINADA';
  return <article data-member-identity={m.id} {...interaction} className={`${styles.node} ${styles[`tier${node.tier}`]}`} style={{ left: x, top: y, ...(interaction ? {touchAction: 'none', cursor: 'move'} : {}) }}>
    <div className={styles.role} title={role}>{role}</div>
    <div className={styles.nodeBody}>
      <div className={styles.portrait} data-documentary-portrait>{src && !broken
        ? <img src={src} alt="Fotografía documental" onError={() => setBroken(true)} referrerPolicy="no-referrer" />
        : <span>{m.documentaryPhotoState==='LEGACY_UNCERTIFIED'?'LEGACY NO CERTIFICADO':m.documentaryPhotoState==='EXPIRED'?'EVIDENCIA VENCIDA':m.documentaryPhotoState==='UNAUTHORIZED'?'FOTO NO AUTORIZADA':'FOTO AUSENTE'}</span>}</div>
      <div className={styles.details}>
        <>{m.blancoPrioritario&&<span className={styles.risk} title={m.motivoBlancoPrioritario}>BLANCO PRIORITARIO</span>}</><strong className={styles.alias}>{m.alias?.trim() || 'SIN ALIAS REGISTRADO'}</strong>
        <span className={styles.name}>{m.nombre || 'Nombre no registrado'}</span>
        <span className={styles.small}>Edad: {m.edad ?? 'No registrada'}</span>
        <span className={styles.small}>Situación: {m.situacionJuridica || 'No documentada'}</span>
        <span className={styles.risk}>Riesgo: {m.nivelRiesgo || 'NO EVALUADO'}</span>
      </div>
    </div>
  </article>;
}
export function GraphPage({ page, snapshot, pageCount, positions, interaction }: { page: Page; snapshot: TacticalOrganizationSnapshot; pageCount: number; positions?: ReturnType<typeof resolveTacticalLayoutPositions>; interaction?: (node: Node, page: Page) => React.HTMLAttributes<HTMLElement> }) {
  const byId = new Map(page.nodes.filter(n => !!n.member.id).map(n => [n.member.id!, n]));
  const paths = (snapshot.relationships || []).flatMap((edge, index) => {
    const from = byId.get(edge.sourceId), to = byId.get(edge.targetId);
    if (!from || !to || from.tier >= to.tier || !edge.evidenceReference?.trim()) return [];
    return [{ edge, path: connector(from, to, page, positions), key: `${index}-${edge.sourceId}-${edge.targetId}` }];
  });
  return <section data-appearance-fixed className={styles.page} aria-label={`Página ${page.number + 1} del organigrama`}>
    <header className={styles.header}>
      <div className={styles.seal}>SSPE<br />CEIPOL</div>
      <div className={styles.heading}>
        <small>SECRETARÍA DE SEGURIDAD PÚBLICA DEL ESTADO · CEIPOL</small>
        <h2>ORGANIGRAMA ANALÍTICO DE PANDILLA</h2>
        <div>{snapshot.gangName} · Folio: {snapshot.folio || 'NO ASIGNADO'}</div>
      </div>
      <div className={styles.classification}>{snapshot.classification || 'CLASIFICACIÓN PENDIENTE'}</div>
    </header>
    <div className={styles.info}>
      <span className={styles.reportMetadata}>Generado: {snapshot.generatedAt} (hora declarada del reporte) · Integrantes: {snapshot.members.length} · Página {page.number + 1} de {pageCount}</span>
      <div className={styles.levelLegend} aria-label="Niveles registrados">
        <span className={styles.band}>NIVEL 1 · LIDERAZGO REGISTRADO</span>
        <span className={styles.band}>NIVEL 2 · MANDOS REGISTRADOS</span>
        <span className={styles.band}>NIVEL 3 · OTRAS FUNCIONES / SIN NIVEL ACREDITADO</span>
      </div>
    </div>
    <div className={styles.graph}>
      <svg className={styles.edges} viewBox={`0 0 ${PAGE_W} ${GRAPH_H}`} aria-label="Relaciones documentadas">
        {paths.map(({ edge, path, key }) => <path key={key} d={path}
          className={edge.kind === 'SUBORDINACION_VERIFICADA' ? styles.subordinate : styles.associative} />)}
      </svg>
      {page.nodes.map(node => { const { x, y } = resolveOrganizationPosition(node, page, positions); return <MemberCard key={node.key} node={node} x={x} y={y} interaction={interaction?.(node, page)} />; })}
      {!page.nodes.length && <p className={styles.empty}>Sin integrantes registrados.</p>}
    </div>
    <footer className={styles.footer}>
      <div><strong>{snapshot.documentaryExport?'GENERACIÓN TÉCNICA · ACEPTACIÓN INSTITUCIONAL PENDIENTE':'DOCUMENTO INSTITUCIONAL · USO RESTRINGIDO'}</strong>
        <span> Funciones: los niveles reflejan funciones registradas; no acreditan por sí mismos mando, subordinación ni participación delictiva.</span></div>
      <div>{snapshot.documentaryExport?'RELACIONES SIN FUENTE ACREDITADA: CONECTORES DESHABILITADOS. Fotos: PRIMARY R4 / legacy excluido / ausente / vencida / no autorizada.':'Vínculos: líneas continuas, subordinación verificada; discontinuas, vínculo documentado. Sin línea no significa ausencia de relación.'}</div>
      <div>Analista: {snapshot.actorLabel || 'NO CONSIGNADO'} · Traza: {snapshot.sessionTrace || 'NO CONSIGNADA'} · Página {page.number + 1}/{pageCount}</div>
    </footer>
  </section>;
}
async function printTacticalOrganization(
  source: HTMLDivElement | null
): Promise<void> {
  if (!source) return;

  const pages = Array.from(
    source.querySelectorAll<HTMLElement>('[aria-label^="Página "]')
  ).filter(element => element.tagName === 'SECTION');

  if (!pages.length) {
    alert('No se encontraron hojas del organigrama.');
    return;
  }

  const iframe = document.createElement('iframe');

  iframe.title = 'Documento de impresión del organigrama';
  iframe.style.cssText =
    'position:fixed;left:0;top:0;width:1px;height:1px;border:0;opacity:0;pointer-events:none;';

  document.body.appendChild(iframe);

  try {
    const doc = iframe.contentDocument;
    const win = iframe.contentWindow;

    if (!doc || !win) {
      throw new Error('PRINT_CONTEXT_UNAVAILABLE');
    }

    doc.open();
    doc.write(
      '<!doctype html><html><head><meta charset="utf-8">' +
      '<title>Organigrama de pandilla</title></head><body></body></html>'
    );
    doc.close();

    const pendingStyles: Promise<void>[] = [];

    document.head.querySelectorAll(
      'link[rel="stylesheet"],style'
    ).forEach(element => {
      const copy = doc.importNode(element, true);

      if (copy.tagName === 'LINK') {
        const link = copy as HTMLLinkElement;

        pendingStyles.push(
          new Promise<void>(resolve => {
            link.onload = () => resolve();
            link.onerror = () => resolve();
            setTimeout(resolve, 3000);
          })
        );
      }

      doc.head.appendChild(copy);
    });

    const style = doc.createElement('style');

    style.textContent = `
      @page {
        size: letter landscape;
        margin: 12mm 15mm;
      }

      html, body {
        margin: 0 !important;
        padding: 0 !important;
        width: auto !important;
        min-width: 0 !important;
        background: #fff !important;
        overflow: visible !important;
      }

      [data-org-print-sheet] {
        display: block !important;
        margin: 0 auto !important;
        padding: 0 !important;
        width: 930px !important;
        height: 718px !important;
        max-width: none !important;
        overflow: hidden !important;
        break-after: page;
        page-break-after: always;
        position: relative !important;
        transform: none !important;
        zoom: 1 !important;
        print-color-adjust: exact !important;
        -webkit-print-color-adjust: exact !important;
      }

      [data-org-print-sheet]:last-child {
        break-after: auto !important;
        page-break-after: auto !important;
      }
    `;

    doc.head.appendChild(style);

    for (const page of pages) {
      const cloned = doc.importNode(page, true) as HTMLElement;

      cloned.setAttribute('data-org-print-sheet', 'true');
      cloned.style.removeProperty('zoom');
      cloned.style.removeProperty('transform');

      doc.body.appendChild(cloned);
    }

    if (doc.querySelectorAll('[data-org-print-sheet]').length !== pages.length) {
      throw new Error('PRINT_PAGE_COUNT_MISMATCH');
    }

    await Promise.all(pendingStyles);

    if (doc.fonts?.ready) {
      await doc.fonts.ready;
    }

    await Promise.all(
      Array.from(doc.images).map(img => {
        if (img.complete) return Promise.resolve();

        return new Promise<void>(resolve => {
          img.onload = () => resolve();
          img.onerror = () => resolve();
          setTimeout(resolve, 5000);
        });
      })
    );

    const cleanup = () => {
      if (iframe.isConnected) iframe.remove();
    };

    win.addEventListener('afterprint', () => {
      setTimeout(cleanup, 1000);
    }, { once: true });

    win.focus();
    win.print();

    setTimeout(cleanup, 120000);

  } catch (error) {
    iframe.remove();
    console.error('ORGANIZATION_PRINT_FAILED', error);
    alert('No fue posible preparar el PDF del organigrama.');
  }
}
/** Dedicated printable document. Does not save, associate photos, or grant WRITE. */
export function TacticalOrganizationPdf({ snapshot, onClose, recovery, editingContext, onPositionsValidated, positionsActionLabel, positionsActionPending, positionsActionStatus, onDownloadPdf }: {
  snapshot: TacticalOrganizationSnapshot; onClose: () => void; recovery?: OrganizationRecoveryInput;
  editingContext?: EditingContext; onPositionsValidated?: (positions: OrganizationLayoutPosition[]) => void;
  onDownloadPdf?:(snapshot:TacticalOrganizationSnapshot,positions:OrganizationLayoutPosition[],context:EditingContext,signal:AbortSignal)=>Promise<void>;
  positionsActionLabel?: string; positionsActionPending?: boolean;
  positionsActionStatus?: {state: 'VALIDATED' | 'PENDING' | 'CONFIRMED' | 'REJECTED' | 'CANCELLED'; code?: string; confirmedPositions?: OrganizationLayoutPosition[]};
}) {
  const recovered = useMemo(() => resolveTacticalLayoutPositions(snapshot, recovery), [snapshot, recovery]);
  const context = editingContext ?? recovery;
  const [confirmed, setConfirmed] = useState<{snapshot: TacticalOrganizationSnapshot; context: EditingContext; positions: OrganizationLayoutPosition[]} | null>(null);
  const committed = confirmed?.snapshot === snapshot && confirmed.context === context ? confirmed.positions : undefined;
  const baseline = useMemo(() => committed ?? (recovered ? [...recovered].map(([memberIdentityId, p]) => ({...p, memberIdentityId})) : automaticPositions(snapshot)), [snapshot, recovered, committed]);
  const eligible = validatedManualPositions(snapshot, context, baseline);
  const [local, setLocal] = useState<LocalDesign | null>(null);
  const current = local?.snapshot === snapshot && local.context === context && eligible ? local : null;
  const positions = current ? new Map(current.positions.map(p => [p.memberIdentityId, p])) : committed ? new Map(committed.map(p => [p.memberIdentityId, p])) : recovered;
  const [pdfBusy,setPdfBusy]=useState(false),[pdfError,setPdfError]=useState<string|null>(null);
  const pdfAttempt=useRef<AbortController|null>(null);
  useEffect(()=>{pdfAttempt.current?.abort();pdfAttempt.current=null;setPdfBusy(false);setPdfError(null);return()=>{pdfAttempt.current?.abort();};},[snapshot,context]);
  const drag = useRef<{pointer: number; id: string; page: number; start: {x: number; y: number}; origin: {x: number; y: number}; scale: number; before: OrganizationLayoutPosition[]} | null>(null);
  const close = () => {pdfAttempt.current?.abort();drag.current = null; setLocal(null); onClose();};
  useEffect(() => {drag.current = null; setLocal(null); setConfirmed(null); return () => {drag.current = null;};}, [snapshot, context]);
  useEffect(() => {
    if (positionsActionStatus?.state !== 'CONFIRMED' || !positionsActionStatus.confirmedPositions || !context) return;
    const validated = validatedManualPositions(snapshot, context, positionsActionStatus.confirmedPositions);
    if (validated) setConfirmed({snapshot, context, positions: validated.map(p => ({...p}))});
  }, [snapshot, context, positionsActionStatus]);
  const pages = useMemo(() => pagesFor(snapshot.members), [snapshot.members]);
  const [active, setActive] = useState(0);
  const shell = useRef<HTMLDivElement>(null);
  const viewportRef = useRef<HTMLDivElement>(null);
  const [previewScale, setPreviewScale] = useState(1);

  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) return;

    const resize = () => {
      const availableWidth = Math.max(1, viewport.clientWidth - 52);

      // Ajustar al ancho, no a la altura del visor.
      // El contenido vertical se consulta desplazando la vista.
      const next = Math.min(1, availableWidth / 930);

      setPreviewScale(Math.max(0.1, next));
    };

    resize();

    const observer = new ResizeObserver(resize);
    observer.observe(viewport);

    return () => observer.disconnect();
  }, []);
  const interaction = current?.editing ? (node: Node, page: Page): React.HTMLAttributes<HTMLElement> => ({
    onDragStart: e => e.preventDefault(),
    onPointerDown: e => {
      if (e.button !== 0 || drag.current || !context) return;
      const scale = e.currentTarget.getBoundingClientRect().width / CARD_W;
      if (!Number.isFinite(scale) || scale <= 0) return;
      const origin = resolveOrganizationPosition(node, page, positions);
      drag.current = {pointer: e.pointerId, id: node.member.id!, page: page.number, start: {x: e.clientX, y: e.clientY}, origin, scale, before: current.positions.map(p => ({...p}))};
      e.currentTarget.setPointerCapture(e.pointerId); e.preventDefault();
    },
    onPointerMove: e => {
      const d = drag.current;
      if (!d || d.pointer !== e.pointerId || d.page !== active || !context) return;
      const point = canonicalDrag(d.origin, d.start, {x: e.clientX, y: e.clientY}, d.scale);
      if (!point) return;
      setLocal(previous => {
        if (!previous || previous.snapshot !== snapshot || previous.context !== context || !previous.editing) return previous;
        const moved = moveManualCard(snapshot, context, previous.positions, d.id, d.page, point.x, point.y);
        return moved ? {...previous, positions: moved} : previous;
      });
    },
    onPointerUp: e => {if (drag.current?.pointer === e.pointerId) drag.current = null;},
    onPointerCancel: e => {
      const d = drag.current; if (!d || d.pointer !== e.pointerId) return;
      drag.current = null; setLocal(previous => previous?.snapshot === snapshot && previous.context === context ? {...previous, positions: d.before} : previous);
    },
    onLostPointerCapture: () => {drag.current = null;},
  }) : undefined;
  const changePage = (next: number) => {drag.current = null; setActive(next);};
  useEffect(() => { const handler = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', handler); return () => document.removeEventListener('keydown', handler); }, [onClose]);
  return createPortal(<div className={styles.overlay} role="dialog" aria-modal="true" aria-label="Organigrama de pandilla" ref={shell}>
    <div className={styles.toolbar}>
      <strong>Vista previa del organigrama</strong>
      <span>Página {active + 1} de {pages.length}</span>
      <button type="button" disabled={active === 0} onClick={() => changePage(Math.max(0, active - 1))}>Anterior</button>
      <button type="button" disabled={active === pages.length - 1} onClick={() => changePage(Math.min(pages.length - 1, active + 1))}>Siguiente</button>
      <button type="button" disabled={!eligible || !!current?.editing} onClick={() => {if (eligible && context) setLocal({snapshot, context, positions: current?.positions ?? eligible, editing: true});}}>Editar distribución</button>
      <button type="button" disabled={!current} onClick={() => {drag.current = null; setLocal(null);}}>Cancelar cambios</button>
      <button type="button" disabled={!eligible} onClick={() => {
        drag.current = null; const automatic = validatedManualPositions(snapshot, context, automaticPositions(snapshot));
        if (automatic && context) setLocal({snapshot, context, positions: automatic, editing: !!current?.editing});
      }}>Restaurar automática</button>
      {onPositionsValidated && <button aria-busy={!!positionsActionPending} type="button" disabled={!eligible || positionsActionPending} onClick={() => {
        const validated = validatedManualPositions(snapshot, context, current?.positions ?? baseline);
        if (validated) onPositionsValidated(validated.map(p => ({...p})));
      }}>{positionsActionLabel ?? 'Obtener posiciones validadas'}</button>}
      {current?.editing && <span>Cambios locales en memoria.</span>}
      {positionsActionStatus && <span role="status">{positionsActionStatus.state === 'PENDING' ? 'Solicitud de guardado enviada.'
        : positionsActionStatus.state === 'CONFIRMED' ? (positionsActionStatus.confirmedPositions?.every(p => {
          const value = positions?.get(p.memberIdentityId); return value?.page === p.page && value.x === p.x && value.y === p.y;
        }) ? 'Guardado confirmado por el proveedor.' : 'Cambios locales sin guardar.')
        : positionsActionStatus.state === 'REJECTED' ? `Guardado rechazado (${positionsActionStatus.code}). Los cambios locales se conservan.`
        : positionsActionStatus.state === 'CANCELLED' ? 'Solicitud cancelada; no se confirma el guardado.' : 'Posiciones validadas.'}</span>}
      {!eligible && <span>Edición no disponible: se requiere contexto y binding R4 completo y vigente con geometría válida.</span>}
      <button aria-busy={pdfBusy} type="button" disabled={!onDownloadPdf||!eligible||!context||!!current?.editing||pdfBusy||positionsActionPending||!!current?.positions.some(p=>!eligible.some(v=>v.memberIdentityId===p.memberIdentityId&&v.page===p.page&&v.x===p.x&&v.y===p.y))} onClick={async()=>{
        if(!onDownloadPdf||!eligible||!context||pdfAttempt.current)return;const attempt=new AbortController();pdfAttempt.current=attempt;setPdfBusy(true);setPdfError(null);
        try{await onDownloadPdf(snapshot,eligible,context,attempt.signal);}catch{if(!attempt.signal.aborted)setPdfError('Exportación bloqueada: se requiere evidencia autorizada, vigente y completa; no se descargó un PDF.');}
        finally{if(pdfAttempt.current===attempt){pdfAttempt.current=null;setPdfBusy(false);}}
      }}>{pdfBusy?'Preparando PDF…':'Descargar PDF directo'}</button>
      {!onDownloadPdf&&<span>PDF deshabilitado: falta proveedor documental autorizado.</span>}
      {pdfError&&<span role="status">{pdfError}</span>}
      <button type="button" className={styles.close} onClick={close} autoFocus>Cerrar organigrama ✕</button>
    </div>
    <div className={styles.viewport} ref={viewportRef}>
      {pages.map((page, index) => <div key={page.number} data-org-preview="true" style={{ zoom: previewScale }} className={`${styles.previewPage} ${index !== active ? styles.hiddenPreviewPage : ''}`}>
        <GraphPage page={page} snapshot={snapshot} pageCount={pages.length} positions={positions} interaction={index === active ? interaction : undefined}/>
      </div>)}
    </div>
  </div>, document.body);
}
