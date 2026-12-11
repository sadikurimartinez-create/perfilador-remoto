'use client';
import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { CEIPOLButton } from '@/components/ui/CEIPOLButton';
import { dossierPhotoSource } from '../photo-evidence/dossierPhotoDisplay';
import type { GangMember } from '../pandillas.mapper';
import styles from './GangOrganizationPrintView.module.css';

export const GANG_ROLE_OPTIONS: NonNullable<GangMember['estatusPandilla']>[] = [
  'Líder', 'Segundo al mando', 'Sicario', 'Narcomenudista', 'Distribuidor', 'Halcón',
  'Chofer', 'Reclutador', 'Vigilante', 'Operador', 'Encargado de punto', 'Enlace',
  'Logística', 'Integrante', 'Colaborador externo', 'Exintegrante', 'No determinado', 'Otro',
];
export function getGangRoleVisualStyle(status?: string) {
  return status === 'Sicario' ? 'sicario' : status === 'Líder' ? 'leader'
    : status === 'Segundo al mando' ? 'deputy'
    : status === 'Narcomenudista' ? 'amber' : status === 'Distribuidor' ? 'purple'
    : ['Halcón', 'Vigilante'].includes(status || '') ? 'cyan'
    : ['Chofer', 'Logística', 'Enlace'].includes(status || '') ? 'slate'
    : status === 'No determinado' ? 'muted' : 'neutral';
}
export type OrganizationMember = Readonly<Pick<GangMember, 'nombre' | 'alias' | 'edad' | 'rol' | 'estatusPandilla' | 'fotografiaUrl' | 'blancoPrioritario' | 'motivoBlancoPrioritario' | 'otraClasificacionPrioritaria'> & { primaryUrl?: string; id?: string }>;
export type GangOrganizationSnapshot = Readonly<{ gangName: string; generatedAt: string; members: readonly OrganizationMember[] }>;
export function createGangOrganizationSnapshot(gangName: string, members: readonly GangMember[], primaryUrls: readonly (string | undefined)[], generatedAt = new Date().toLocaleString('es-MX', { timeZone: 'America/Mexico_City' }), identityBindings?: ReadonlyMap<GangMember, string>): GangOrganizationSnapshot {
  // E25.7B: solo correspondencia estructural completa.
  // Este generador NO autentica identidad ni concede permisos institucionales.
  const uniqueMembers = new Set(members);
  const candidateIds = identityBindings && uniqueMembers.size === members.length
    && identityBindings.size === members.length
    ? members.map(member => identityBindings.get(member))
    : null;
  const acceptedIds = candidateIds
    && candidateIds.every((id): id is string =>
      typeof id === 'string' && /^[-A-Za-z0-9_]{1,128}$/.test(id))
    && new Set(candidateIds).size === members.length
    ? candidateIds
    : null;
  return Object.freeze({ gangName, generatedAt, members: Object.freeze(members.map((m, i) => Object.freeze({
    nombre: m.nombre, alias: m.alias, edad: m.edad, rol: m.rol,
    blancoPrioritario:m.blancoPrioritario,motivoBlancoPrioritario:m.motivoBlancoPrioritario,otraClasificacionPrioritaria:m.otraClasificacionPrioritaria,
    estatusPandilla: m.estatusPandilla, fotografiaUrl: m.fotografiaUrl, primaryUrl: primaryUrls[i],
    ...(acceptedIds ? { id: acceptedIds[i] } : {}),
  }))) });
}
// CSS pixels at 96 dpi. Letter landscape, minus the browser's 6 mm margins.
export const ORGANIZATION_LAYOUT_POLICY = Object.freeze({
  width: (279.4 - 12) * 96 / 25.4, height: (215.9 - 12) * 96 / 25.4,
  padding: 12, header: 112, footer: 34, gap: 12,
  minimumCardWidth: 220, minimumPhotoHeight: 72, fontSize: 11, lineHeight: 14,
  grids: [[1, 1], [2, 1], [2, 2], [3, 2], [3, 3], [4, 3]] as const,
});
export type OrganizationLayout = { columns: number; rows: number; capacity: number; cardWidth: number; cardHeight: number; photoHeight: number };
function requiredCardHeight(member: OrganizationMember, width: number, photoHeight: number) {
  // Conservative wrapping budget, including explicit newlines and long unbroken words.
  const lines = (value: string) => value.split(/\r?\n/).reduce((sum, line) => sum + Math.max(1, Math.ceil(line.length * 8 / (width - 32))), 0);
  const main = member.estatusPandilla || member.rol || 'Función no registrada';
  const extra = !!member.rol && member.rol !== member.estatusPandilla;
  return photoHeight + 16 + 18 + (extra ? 16 : 8) + 14 * (
    lines(member.nombre || 'Nombre no registrado') + (member.alias ? lines(`Alias: ${member.alias}`) : 0)
    + lines(main) + (extra ? lines(`Rol: ${member.rol}`) : 0)
    + (member.edad !== undefined && member.edad !== '' ? 1 : 0));
}
export function getOrganizationLayout(members: readonly OrganizationMember[]): OrganizationLayout {
  const p = ORGANIZATION_LAYOUT_POLICY;
  const desired = p.grids.findIndex(([columns, rows]) => columns * rows >= Math.max(1, members.length));
  const candidates = p.grids.slice(0, desired < 0 ? p.grids.length : desired + 1).reverse();
  for (const [columns, rows] of candidates) {
    const cardWidth = (p.width - p.padding * 2 - p.gap * (columns - 1)) / columns;
    const cardHeight = (p.height - p.padding * 2 - p.header - p.footer - p.gap * (rows + 1)) / rows;
    const photoHeight = rows === 1 ? 144 : rows === 2 ? 104 : p.minimumPhotoHeight;
    if (cardWidth >= p.minimumCardWidth && members.slice(0, columns * rows).every(m => requiredCardHeight(m, cardWidth, photoHeight) <= cardHeight)) {
      return { columns, rows, capacity: columns * rows, cardWidth, cardHeight, photoHeight };
    }
  }
  // Never truncate an exceptionally large documentary field. Print preparation checks actual overflow.
  return { columns: 1, rows: 1, capacity: 1, cardWidth: p.width - 24, cardHeight: p.height - 210, photoHeight: 144 };
}
export function organizationPages(snapshot: GangOrganizationSnapshot) {
  const pages: { members: readonly OrganizationMember[]; layout: OrganizationLayout; start: number }[] = [];
  for (let i = 0; i < snapshot.members.length;) {
    const layout = getOrganizationLayout(snapshot.members.slice(i));
    const members = snapshot.members.slice(i, i + layout.capacity);
    pages.push({ members, layout, start: i + 1 });
    i += members.length;
  }
  return pages.length ? pages : [{ members: [], layout: getOrganizationLayout([]), start: 0 }];
}
export function getOrganizationPreviewScale(width: number, height: number, zoom = 1) {
  const p = ORGANIZATION_LAYOUT_POLICY;
  return Math.max(0.01, Math.min(Math.max(1, width - 32) / p.width, Math.max(1, height - 32) / p.height)) * zoom;
}
export function organizationPageIndex(current: number, delta: number, count: number) {
  return Math.max(0, Math.min(Math.max(0, count - 1), current + delta));
}
function OrganizationPhoto({ member }: { member: OrganizationMember }) {
  const [failed, setFailed] = useState<string[]>([]);
  const src = dossierPhotoSource(member.primaryUrl, member.fotografiaUrl, failed);
  return src ? <img src={src} alt={`Fotografía de ${member.nombre}`} referrerPolicy="no-referrer"
    onError={() => setFailed(prior => [...prior, src])} /> : <span className={styles.placeholder}>Fotografía no disponible</span>;
}
export function GangOrganizationPages({ snapshot, activePage = 0 }: { snapshot: GangOrganizationSnapshot; activePage?: number }) {
  const pages = organizationPages(snapshot);
  return <>{pages.map((page, pageIndex) => <section data-appearance-fixed className={styles.page} data-active={pageIndex === activePage} key={pageIndex}
    style={{ '--page-width': `${ORGANIZATION_LAYOUT_POLICY.width}px`, '--page-height': `${ORGANIZATION_LAYOUT_POLICY.height}px`, '--photo-height': `${page.layout.photoHeight}px` } as React.CSSProperties}>
    <header className={styles.header}><strong>SECRETARÍA DE SEGURIDAD PÚBLICA DEL ESTADO<br />CEIPOL</strong>
      <strong>ORGANIGRAMA DOCUMENTAL DE PANDILLA</strong></header>
    <h1 className={styles.root}>{snapshot.gangName}</h1>
    <div className={styles.metadata}><span>Total: {snapshot.members.length} integrantes</span><span>{snapshot.generatedAt}</span>
      <span>Página {pageIndex + 1} de {pages.length}</span>
      {page.members.length > 0 && <span>Integrantes {page.start}–{page.start + page.members.length - 1}{pageIndex > 0 ? ' · Continuación' : ''}</span>}</div>
    <div className={styles.grid} style={{ gridTemplateColumns: `repeat(${page.layout.columns}, minmax(0, 1fr))`, gridTemplateRows: `repeat(${page.layout.rows}, minmax(0, 1fr))` }}>
      {!page.members.length && <p>Sin integrantes registrados.</p>}{page.members.map((m, index) => <article key={page.start + index}
      className={`${styles.card} ${styles[getGangRoleVisualStyle(m.estatusPandilla || m.rol)]}`}>
      <div className={styles.photo}><OrganizationPhoto member={m} /></div>{m.blancoPrioritario&&<span className={styles.badge} title={m.motivoBlancoPrioritario}>BLANCO PRIORITARIO</span>}
      {m.alias && <div className={styles.alias}>Alias: {m.alias}</div>}
      <strong className={styles.memberName}>{m.nombre || 'Nombre no registrado'}</strong>
      {m.edad !== undefined && m.edad !== '' && <div>Edad: {m.edad}</div>}
      <span className={styles.badge}>{(m.estatusPandilla || m.rol) === 'Sicario' ? 'SICARIO' : m.estatusPandilla || m.rol || 'Función no registrada'}</span>
      {m.rol && m.rol !== m.estatusPandilla && <span className={styles.badge}>Rol: {m.rol}</span>}
    </article>)}</div>
    <p className={styles.legend}>Los conectores representan pertenencia documental a la pandilla. No implican relaciones de mando salvo registro expreso.</p>
  </section>)}</>;
}
export async function waitForPrintableImages(root: HTMLElement) {
  await Promise.all(Array.from(root.querySelectorAll('img')).map(img => img.complete ? Promise.resolve() : new Promise<void>((resolve, reject) => {
    const cleanup = () => { clearTimeout(timer); img.removeEventListener('load', done); img.removeEventListener('error', done); };
    const done = () => { cleanup(); resolve(); };
    const timer = setTimeout(() => { cleanup(); reject(new Error('PRINT_IMAGE_TIMEOUT')); }, 20000);
    img.addEventListener('load', done, { once: true }); img.addEventListener('error', done, { once: true });
    if (img.complete) done();
  })));
}
export function organizationPdfFilename(gangName: string, date = new Date()) {
  const name = gangName.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-zA-Z0-9_-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80) || 'pandilla';
  return `organigrama-${name}-${date.toISOString().replace(/[:.]/g, '-')}.pdf`;
}

/** Read-only local artifact. Capture one existing page at a time, independently of preview zoom. */
export async function downloadOrganizationPdf(root: HTMLElement, gangName: string, isActive = () => true) {
  const [{ default: capture }, { jsPDF }] = await Promise.all([import('html2canvas'), import('jspdf')]);
  const pdf = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'letter', compress: true });
  const host = document.createElement('div');
  host.setAttribute('aria-hidden', 'true');
  host.setAttribute('data-organization-pdf-scratch', '');
  Object.assign(host.style, { position: 'fixed', left: '0', top: '0', zIndex: '-1', pointerEvents: 'none' });
  document.body.appendChild(host);
  try {
    const pages = Array.from(root.querySelectorAll<HTMLElement>(`section.${styles.page}`));
    if (!pages.length) throw new Error('PDF_EMPTY');
    for (const [index, source] of pages.entries()) {
      if (!isActive()) throw new Error('PDF_CANCELLED');
      const page = source.cloneNode(true) as HTMLElement;
      page.classList.add(styles.pdfPage);
      host.replaceChildren(page);
      const sourceImages = Array.from(source.querySelectorAll('img'));
      const images = Array.from(page.querySelectorAll('img'));
      // Reuse only the already resolved/displayed source, without introducing any proxy or new permissions.
      for (const [imageIndex, image] of images.entries()) {
        const original = sourceImages[imageIndex];
        if (!original.complete || !original.naturalWidth) throw new Error('PDF_IMAGE_UNAVAILABLE');
        const url = original.currentSrc || original.src;
        const response = await fetch(url, { cache: 'no-store', credentials: new URL(url, location.href).origin === location.origin ? 'same-origin' : 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(20000) })
          .catch(() => { throw new Error('PDF_IMAGE_UNAVAILABLE'); });
        if (!response.ok) throw new Error('PDF_IMAGE_UNAVAILABLE');
        const blob = await response.blob();
        if (!/^image\/(png|jpeg|webp)$/.test(blob.type) || !blob.size || blob.size > 10 * 1024 * 1024) throw new Error('PDF_IMAGE_UNAVAILABLE');
        image.src = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result));
          reader.onerror = () => reject(new Error('PDF_IMAGE_UNAVAILABLE'));
          reader.readAsDataURL(blob);
        });
        await image.decode();
        // html2canvas does not implement object-fit; encode the existing contain geometry explicitly.
        const frame = image.parentElement!;
        const ratio = Math.min(frame.clientWidth / image.naturalWidth, frame.clientHeight / image.naturalHeight);
        image.style.width = `${image.naturalWidth * ratio}px`;
        image.style.height = `${image.naturalHeight * ratio}px`;
      }
      const overflow = [page, ...Array.from(page.querySelectorAll<HTMLElement>('article'))].some(element => element.scrollHeight > element.clientHeight + 1 || element.scrollWidth > element.clientWidth + 1);
      if (overflow) throw new Error('PDF_TEXT_OVERFLOW');
      if (!isActive()) throw new Error('PDF_CANCELLED');
      const canvas = await capture(page, { scale: 2, backgroundColor: '#ffffff', logging: false, allowTaint: false, useCORS: false, scrollX: 0, scrollY: 0, width: Math.ceil(ORGANIZATION_LAYOUT_POLICY.width), height: Math.ceil(ORGANIZATION_LAYOUT_POLICY.height) });
      try {
        if (index > 0) pdf.addPage('letter', 'landscape');
        pdf.addImage(canvas.toDataURL('image/png'), 'PNG', 6, 6, 267.4, 203.9);
      } finally { canvas.width = 0; canvas.height = 0; }
    }
    if (!isActive()) throw new Error('PDF_CANCELLED');
    await pdf.save(organizationPdfFilename(gangName), { returnPromise: true });
  } finally {
    host.remove();
  }
}

export function GangOrganizationPrintView({ snapshot, onClose }: { snapshot: GangOrganizationSnapshot; onClose: () => void }) {
  const root = useRef<HTMLDivElement>(null);
  const alive = useRef(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const viewport = useRef<HTMLDivElement>(null);
  const [viewportSize, setViewportSize] = useState({ width: 1000, height: 700 });
  const [activePage, setActivePage] = useState(0);
  const [zoom, setZoom] = useState(1);
  const pages = organizationPages(snapshot);
  const scale = getOrganizationPreviewScale(viewportSize.width, viewportSize.height, zoom);
  useEffect(() => {
    const element = viewport.current;
    if (!element) return;
    const resize = () => setViewportSize({ width: element.clientWidth, height: element.clientHeight });
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  useEffect(() => { setActivePage(0); setZoom(1); }, [snapshot]);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  const download = async () => {
    setBusy(true); setError('');
    try {
      if (document.fonts) await document.fonts.ready;
      // React may replace a failed PRIMARY with legacy; wait again after repaint.
      for (let i = 0; i < 3 && alive.current; i++) {
        if (root.current) await waitForPrintableImages(root.current);
        await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
      }
      if (alive.current && root.current) {
        await downloadOrganizationPdf(root.current, snapshot.gangName, () => alive.current);
      }
    } catch (failure) {
      if (alive.current) setError(failure instanceof Error && failure.message === 'PDF_TEXT_OVERFLOW'
        ? 'Un campo documental excede el área legible de carta horizontal. No se generó el PDF para evitar recortarlo.'
        : failure instanceof Error && failure.message === 'PDF_IMAGE_UNAVAILABLE'
          ? 'No se pudo incorporar una fotografía al PDF. Actualice el organigrama e intente nuevamente.'
          : 'No se pudo generar el PDF del organigrama. Intente nuevamente.');
    }
    finally { if (alive.current) setBusy(false); }
  };
  return createPortal(<div data-gang-print-root className={styles.overlay} role="dialog" aria-modal="true" aria-label="Organigrama de la pandilla">
    <div className={styles.modal}>
      <div className={styles.toolbar}><strong>ORGANIGRAMA — {snapshot.gangName}</strong>
        <CEIPOLButton loading={busy} onClick={() => void download()}>DESCARGAR ORGANIGRAMA</CEIPOLButton>
        <CEIPOLButton variant="secondary" onClick={() => setZoom(1)}>AJUSTAR</CEIPOLButton>
        <CEIPOLButton variant="secondary" aria-label="Reducir zoom" onClick={() => setZoom(value => Math.max(.5, value - .1))}>−</CEIPOLButton>
        <CEIPOLButton variant="secondary" aria-label="Aumentar zoom" onClick={() => setZoom(value => Math.min(2, value + .1))}>+</CEIPOLButton>
        <span>{Math.round(scale * 100)}%</span><CEIPOLButton variant="secondary" onClick={onClose}>CERRAR</CEIPOLButton>
      </div>
      <div className={styles.navigation}>
        <CEIPOLButton variant="secondary" disabled={activePage === 0} onClick={() => setActivePage(value => organizationPageIndex(value, -1, pages.length))}>← Página anterior</CEIPOLButton>
        <span>Página {activePage + 1} de {pages.length}</span>
        <CEIPOLButton variant="secondary" disabled={activePage === pages.length - 1} onClick={() => setActivePage(value => organizationPageIndex(value, 1, pages.length))}>Página siguiente →</CEIPOLButton>
      </div>
      <div className={styles.viewport} ref={viewport}><div className={styles.stage} style={{ width: ORGANIZATION_LAYOUT_POLICY.width * scale, height: ORGANIZATION_LAYOUT_POLICY.height * scale }}>
        <div className={styles.document} ref={root} style={{ transform: `scale(${scale})` }}><GangOrganizationPages snapshot={snapshot} activePage={activePage} /></div>
      </div></div>
      <div className={styles.notice}>{error && <p role="alert">{error}</p>}PDF carta horizontal · Descarga directa · Consulta documental</div>
    </div>
  </div>, document.body);
}
