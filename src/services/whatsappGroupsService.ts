"use client";

export type WaGroupStatus = "ACTIVO" | "PAUSADO" | "ARCHIVADO";
export type WaGroupMonitorHealth = "EN_LINEA" | "SIN_ACTIVIDAD_RECIENTE" | "BRECHA_ENLACE" | "PAUSADO";
export type WaSourceReliability = "A" | "B" | "C" | "X";
export type WaHandlingCode = 1 | 2 | 3 | 4 | 5;

export interface MonitoredWhatsappGroup {
  id: string;
  groupRef: string;
  alias: string;
  status: WaGroupStatus;
  monitorHealth: WaGroupMonitorHealth;
  sourceReliability: WaSourceReliability;
  handlingCode: WaHandlingCode;
  scopeTags: string[];
  municipioKey: string | null;
  colonia: string | null;
  captureText: boolean;
  captureImages: boolean;
  lastActivityAt: string | null;
  lastCheckedAt: string;
  indexedTextCount: number;
  indexedImageCount: number;
  pendingReviewCount: number;
  operationalNotes: string;
  createdAt: string;
  updatedAt: string;
}

export interface WhatsappGroupInput {
  groupRef: string;
  alias: string;
  status?: WaGroupStatus;
  sourceReliability: WaSourceReliability;
  handlingCode: WaHandlingCode;
  scopeTags: string[];
  municipioKey?: string | null;
  colonia?: string | null;
  captureText?: boolean;
  captureImages?: boolean;
  operationalNotes?: string;
}

const STORAGE_KEY = "eigo_wa_monitored_groups_v1";

export function normalizeWaScopeTags(raw: string[] | string): string[] {
  const list = Array.isArray(raw) ? raw : raw.split(",");
  const cleaned = list
    .map((item) =>
      item
        .normalize("NFKD")
        .replace(/\p{M}/gu, "")
        .replace(/[\u200B-\u200F\u202A-\u202E\u2060\uFEFF]/g, "")
        .toLowerCase()
        .replace(/[^\p{L}\p{N}_:-]+/gu, "-")
        .replace(/^-+|-+$/g, "")
        .trim()
    )
    .filter((tag) => tag.length > 0 && tag.length <= 40);
  return [...new Set(cleaned)].slice(0, 20);
}

export function normalizeOptionalTerritory(val?: string | null): string | null {
  if (!val) return null;
  const trimmed = val
    .replace(/[\x00-\x1f\x7f]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  if (!trimmed) return null;
  return trimmed.slice(0, 120);
}

export function getDefaultWhatsappGroups(): MonitoredWhatsappGroup[] {
  return [];
}


export function describeReliabilityCode(code: WaSourceReliability): string {
  switch (code) {
    case "A":
      return "A — Confiabilidad alta";
    case "B":
      return "B — Usual";
    case "C":
      return "C — Limitada";
    case "X":
      return "X — No evaluable";
  }
}

export function describeHandlingCode(code: WaHandlingCode): string {
  switch (code) {
    case 1:
      return "1 — Seguridad pública";
    case 2:
      return "2 — Gubernamental sanitizado";
    case 3:
      return "3 — Interinstitucional / convenio";
    case 4:
      return "4 — Unidad";
    case 5:
      return "5 — Autorización expresa";
  }
}
export function loadWhatsappGroups(): MonitoredWhatsappGroup[] {
  if (typeof window === "undefined") return getDefaultWhatsappGroups();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const defaults = getDefaultWhatsappGroups();
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(defaults));
      return defaults;
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return getDefaultWhatsappGroups();
    return parsed;
  } catch {
    return getDefaultWhatsappGroups();
  }
}

export function saveWhatsappGroups(groups: MonitoredWhatsappGroup[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(groups));
  } catch {
    // Evitar falla silenciosa en entornos con almacenamiento restringido
  }
}

function buildAutoGroupRef(alias: string): string {
  const slug = alias
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 32);
  return `wa-${slug || "grupo"}-${Date.now().toString(36).slice(-4)}`;
}

export function createWhatsappGroup(
  existing: MonitoredWhatsappGroup[],
  input: WhatsappGroupInput
): { groups: MonitoredWhatsappGroup[]; created?: MonitoredWhatsappGroup; error?: string } {
  const alias = (input.alias ?? "").replace(/[\x00-\x1f\x7f]/g, "").trim();
  if (!alias || alias.length < 2) {
    return { groups: existing, error: "Capture el nombre o alias del grupo (mínimo 2 caracteres)." };
  }
  const rawRef = (input.groupRef ?? "").replace(/[\x00-\x1f\x7f]/g, "").trim();
  const groupRef = rawRef.length > 0 ? rawRef : buildAutoGroupRef(alias);

  const duplicate = existing.some(
    (g) => g.alias.toLowerCase() === alias.toLowerCase() || (rawRef.length > 0 && g.groupRef.toLowerCase() === groupRef.toLowerCase())
  );
  if (duplicate) {
    return { groups: existing, error: "Ya existe un grupo registrado con ese nombre o referencia." };
  }

  const tags = normalizeWaScopeTags(input.scopeTags);
  const nowIso = new Date().toISOString();
  const status: WaGroupStatus = input.status ?? "ACTIVO";

  const created: MonitoredWhatsappGroup = {
    id: "wag-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 6),
    groupRef,
    alias,
    status,
    monitorHealth: status === "ACTIVO" ? "SIN_ACTIVIDAD_RECIENTE" : "PAUSADO",
    sourceReliability: input.sourceReliability,
    handlingCode: input.handlingCode,
    scopeTags: tags.length > 0 ? tags : ["monitoreo-wa"],
    municipioKey: normalizeOptionalTerritory(input.municipioKey),
    colonia: normalizeOptionalTerritory(input.colonia),
    captureText: input.captureText ?? true,
    captureImages: input.captureImages ?? true,
    lastActivityAt: null,
    lastCheckedAt: nowIso,
    indexedTextCount: 0,
    indexedImageCount: 0,
    pendingReviewCount: 0,
    operationalNotes:
      normalizeOptionalTerritory(input.operationalNotes) ??
      "Grupo dado de alta en control autónomo; sujeto a evaluación y curaduría antes de análisis o difusión.",
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  const next = [created, ...existing];
  saveWhatsappGroups(next);
  return { groups: next, created };
}

export function updateWhatsappGroup(
  existing: MonitoredWhatsappGroup[],
  groupId: string,
  patch: Partial<Omit<MonitoredWhatsappGroup, "id" | "createdAt">>
): MonitoredWhatsappGroup[] {
  const nowIso = new Date().toISOString();
  const next = existing.map((group) => {
    if (group.id !== groupId) return group;
    const nextStatus = patch.status ?? group.status;
    const nextHealth: WaGroupMonitorHealth =
      patch.monitorHealth ??
      (nextStatus === "ACTIVO"
        ? group.monitorHealth === "PAUSADO"
          ? "SIN_ACTIVIDAD_RECIENTE"
          : group.monitorHealth
        : "PAUSADO");

    return {
      ...group,
      ...patch,
      alias: patch.alias !== undefined ? patch.alias.trim() || group.alias : group.alias,
      groupRef: patch.groupRef !== undefined ? patch.groupRef.trim() || group.groupRef : group.groupRef,
      scopeTags: patch.scopeTags !== undefined ? normalizeWaScopeTags(patch.scopeTags) : group.scopeTags,
      municipioKey:
        patch.municipioKey !== undefined ? normalizeOptionalTerritory(patch.municipioKey) : group.municipioKey,
      colonia: patch.colonia !== undefined ? normalizeOptionalTerritory(patch.colonia) : group.colonia,
      status: nextStatus,
      monitorHealth: nextHealth,
      lastCheckedAt: patch.lastCheckedAt ?? nowIso,
      updatedAt: nowIso,
    };
  });
  saveWhatsappGroups(next);
  return next;
}

export function deleteWhatsappGroup(existing: MonitoredWhatsappGroup[], groupId: string): MonitoredWhatsappGroup[] {
  const next = existing.filter((group) => group.id !== groupId);
  saveWhatsappGroups(next);
  return next;
}

export async function probeWhatsappGroupMonitor(existing:MonitoredWhatsappGroup[],targetGroupId?:string):Promise<{groups:MonitoredWhatsappGroup[];summary:string;hasGap:boolean;bridgeReachable:boolean}>{
 try{
  const catalog=await fetch('/api/whatsapp-grupos',{cache:'no-store'});if(!catalog.ok)throw Error('CATALOG_UNAVAILABLE');
  const current=await catalog.json();const groups=current.groups as MonitoredWhatsappGroup[];
  const requested=existing.find(g=>g.id===targetGroupId);
  const target=targetGroupId?groups.find(g=>g.id===targetGroupId||g.groupRef===requested?.groupRef):undefined;
  if(targetGroupId&&!target)throw Error('GROUP_NOT_AUTHORIZED');
  const response=await fetch('/api/whatsapp-grupos/sync',{method:'POST',headers:{'Content-Type':'application/json'},cache:'no-store',body:JSON.stringify({requestId:crypto.randomUUID(),...(target?{groupIds:[target.id]}:{})})});
  if(!response.ok)throw Error('SWEEP_UNAVAILABLE');const result=await response.json();saveWhatsappGroups(result.groups);
  return {groups:result.groups,summary:result.jobs.length+' comprobación(es) encolada(s); los contadores corresponden al catálogo operativo.',hasGap:false,bridgeReachable:true};
 }catch{return {groups:existing,summary:'No fue posible consultar el monitoreo operativo. Actualiza la sesión e inténtalo de nuevo.',hasGap:true,bridgeReachable:false};}
}
